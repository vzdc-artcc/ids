#!/usr/bin/env python3
"""
sop_extract.py - index the vZDC ZDC SOP PDF once into the data of the RESTRICTIONS viewer.

Run this by hand, once for every revision of the SOP, and commit what it writes:

    pip install pdfplumber
    python restrictions/sop_extract.py vZDC-ZDC-P-01J.pdf

Writes next to this script, or to the folder given with -o:
    sop-data.json         everything the IDS needs (types/restrictions.ts, lib/restrictions.ts)
    sop-data.sqlite       the same data as SQL tables, for direct queries. The IDS does not use it

Prints a report: row counts, anything that couldn't be read cleanly, and where the
SOP disagrees with itself. Read it after each new revision.

Reading the PDF takes about 15 seconds. The SHA-256 of the PDF is stored in
sop-data.json; running again on the same file only prints the report unless --force is given.

What it reads (located by heading text, not page numbers, so revisions that add
or move pages still work):
  TBL 1-3-1            sector numbers, identifiers, names, frequencies
  1-3-7, 3-x-x         terminal airspace assumed, per configuration
  Ch 3                 2-way / 3-way positions ("(05/20/32 @ 32)") and their given tables
  Ch 4 x-x-3 / x-x-4   every sector's Received and Given tables
  Ch 5 Sec 2           descend-via bottom altitudes (merged cells filled down)
  Ch 5 Sec 3           TRACON-to-TRACON handoff codes
  Ch 5 Sec 4 / 5       exit restrictions to internal and external facilities
  5-5-11               final ZDC airspace fix by airway
Then it works out which sector hands off each transition of a STAR whose join-by fix depends on the
transition (see link_descend_via), with descend-via-sectors.json for what the SOP does not say.
Each restriction row keeps its text exactly as printed, plus bold (core airport)
and grey-highlight (changed this revision) flags and its page number.
"""
import argparse, hashlib, json, re, sqlite3, sys
from pathlib import Path

try:
    import pdfplumber
except ImportError:
    sys.exit('This tool needs pdfplumber:  pip install pdfplumber')

VERSION = '1.1'
HEAD = re.compile(r'^(\d+)[–-](\d+)[–-](\d+)\.\s+(.+)$')       # 4–5–3. SECTOR PROCEDURES (RECEIVED)
CHAP = re.compile(r'^Chapter (\d+)\.\s+(.+)$')
SECT = re.compile(r'^Section (\d+)\.\s+(.+)$')
NAV_TOP = 60             # page header strip (QRG / ZDC / section buttons) starts above this y
pad = lambda x: '0' + x if re.fullmatch(r'\d', x) else x
norm = lambda s: re.sub(r'\s+', ' ', s or '').strip()


# ---------------------------------------------------------------- PDF tables
def cluster(vals, tol=1.5):
    out = []
    for v in sorted(vals):
        if out and v - out[-1][-1] <= tol:
            out[-1].append(v)
        else:
            out.append([v])
    return [sum(c) / len(c) for c in out]


def read_grid(page, table, words):
    """Read a table from its ruling lines. Cells merged across rows (no line between
    them in that column) get their text copied to every row they cover."""
    x0, top, x1, bottom = table.bbox
    thin = [r for r in page.rects if min(r['width'], r['height']) < 2
            and r['x0'] >= x0 - 2 and r['x1'] <= x1 + 2 and r['top'] >= top - 2 and r['bottom'] <= bottom + 2]
    vert = [r for r in thin if r['height'] > r['width']]
    hor = [r for r in thin if r['width'] >= r['height']]
    xs = cluster([(r['x0'] + r['x1']) / 2 for r in vert])
    ys = cluster([(r['top'] + r['bottom']) / 2 for r in hor])
    cols = [(a, b) for a, b in zip(xs, xs[1:]) if b - a > 4]
    rows = [(a, b) for a, b in zip(ys, ys[1:]) if b - a > 4]
    if not cols or not rows:
        return []

    def has_line(y, c):                      # is there a horizontal rule at y across column c?
        a, b = cols[c]
        cover = sum(max(0, min(h['x1'], b) - max(h['x0'], a)) for h in hor if abs((h['top'] + h['bottom']) / 2 - y) < 1.5)
        return cover >= 0.6 * (b - a)

    def cell_words(c, r0, r1):
        a, b = cols[c]
        t, btm = rows[r0][0], rows[r1][1]
        return [w for w in words if a <= (w['x0'] + w['x1']) / 2 <= b and t <= (w['top'] + w['bottom']) / 2 <= btm]

    def text_of(ws):
        lines = []
        for w in sorted(ws, key=lambda w: (round(w['top']), w['x0'])):
            if lines and abs(w['top'] - lines[-1][0]) < 3:
                lines[-1][1].append(w['text'])
            else:
                lines.append([w['top'], [w['text']]])
        out = ''
        for _, ln in lines:
            seg = ' '.join(ln)
            out = out + seg if out.endswith('/') or not out else out + ' ' + seg   # "RDU/" + "TYI KOHLS#"
        return norm(out)

    grid = [[None] * len(cols) for _ in rows]
    for c in range(len(cols)):
        r = 0
        while r < len(rows):
            r1 = r
            while r1 + 1 < len(rows) and not has_line(rows[r1][1], c):
                r1 += 1
            ws = cell_words(c, r, r1)
            txt = text_of(ws)
            for k in range(r, r1 + 1):
                grid[k][c] = {'text': txt, 'words': ws, 'span': r1 - r + 1}
            r = r1 + 1
    out = []
    for i, (t, b) in enumerate(rows):
        chars = [ch for ch in page.chars if x0 <= ch['x0'] <= x1 and t <= (ch['top'] + ch['bottom']) / 2 <= b and ch['text'].strip()]
        bold = bool(chars) and sum('Bold' in ch['fontname'] for ch in chars) > len(chars) / 2
        out.append({'cells': [g['text'] for g in grid[i]], 'bbox': (x0, t, x1, b), 'bold': bold})
    return out


def is_highlight(r):
    c = r.get('non_stroking_color')
    if not r.get('fill') or c is None or min(r['width'], r['height']) < 4:
        return False
    v = c if isinstance(c, (int, float)) else (c[0] if len(c) == 1 else (c[0] if max(c) - min(c) < 0.01 else None))
    return v is not None and 0.75 <= v <= 0.95          # grey shading marks changed text (1-1-6)


# ---------------------------------------------------------------- walk the document
def scan(pdf):
    """Yield headings and tables in reading order, with the chapter/section they sit in."""
    ctx = {'chapter': None, 'chapterTitle': '', 'section': None, 'sectionTitle': '', 'head': None, 'headTitle': ''}
    full_text = []
    for pn, page in enumerate(pdf.pages, 1):
        lines = page.extract_text_lines()
        full_text.append('\n'.join(l['text'] for l in lines))
        events = []
        for l in lines:
            t = l['text'].strip()
            for kind, rx in (('chapter', CHAP), ('section', SECT), ('head', HEAD)):
                m = rx.match(t)
                if m:
                    events.append((l['top'], kind, m))
                    break
        tables = [t for t in page.find_tables() if t.bbox[1] > NAV_TOP]
        if tables:
            words = page.extract_words(x_tolerance=1.5)
            hl = [r for r in page.rects if is_highlight(r)]
        for t in tables:
            events.append((t.bbox[1], 'table', t))
        events.sort(key=lambda e: e[0])
        for _, kind, obj in events:
            if kind == 'chapter':
                ctx.update(chapter=int(obj.group(1)), chapterTitle=obj.group(2).strip(), section=None, sectionTitle='')
            elif kind == 'section':
                ctx.update(section=int(obj.group(1)), sectionTitle=obj.group(2).strip())
            elif kind == 'head':
                ctx.update(head='-'.join(obj.groups()[:3]), headTitle=obj.group(4).strip())
            else:
                rows = read_grid(page, obj, words)
                for r in rows:
                    x0, t, x1, b = r['bbox']
                    r['changed'] = any(not (h['x1'] < x0 or h['x0'] > x1 or h['bottom'] < t + 1 or h['top'] > b - 1) for h in hl)
                    r['page'] = pn
                yield dict(ctx), rows
    yield {'fulltext': '\n'.join(full_text)}, None


HEADERS = {
    'restr': lambda h: len(h) >= 4 and h[0] == 'FOR' and h[1] == 'ROUTING' and h[2] == 'RESTRICTION',
    'chart': lambda h: h[:4] == ['SECTOR', 'IDENTIFIER', 'NAME', 'FREQUENCY'],
    'assumed': lambda h: h[:2] == ['FACILITY', 'ASSIGNED SECTOR'],
    'dv': lambda h: h[:2] == ['FOR', 'ROUTING'] and any('JOIN' in x for x in h),
    'codes': lambda h: h[:2] == ['HANDOFF TO', 'HANDOFF CODE'],
    'airway': lambda h: h[:2] == ['AIRWAY', 'NEAR BOUNDARY FIX'],
}


def extract(pdf_path):
    pdf = pdfplumber.open(pdf_path)
    tables = []            # (ctx, kind, header, rows)
    last = None
    fulltext = ''
    for ctx, rows in scan(pdf):
        if rows is None:
            fulltext = ctx['fulltext']
            continue
        if not rows:
            continue
        h = [norm(c).upper().replace('FRO M', 'FROM') for c in rows[0]['cells']]
        kind = next((k for k, f in HEADERS.items() if f(h)), None)
        if kind:
            last = {'ctx': ctx, 'kind': kind, 'header': h, 'rows': rows[1:]}
            tables.append(last)
        elif last and len(rows[0]['cells']) == len(last['header']) and ctx.get('head') == last['ctx'].get('head'):
            last['rows'] += rows      # table continued on the next page, no header repeated
        else:
            last = None
    return pdf, tables, fulltext


# ---------------------------------------------------------------- build the dataset
def build(pdf_path):
    pdf, tables, text = extract(pdf_path)
    issues = []
    m = re.search(r'(vZDC-ZDC-P-\w+), effective ([A-Z][a-z]+ \d{1,2}, \d{4})', text)
    doc = {'id': m.group(1) if m else None, 'effective': m.group(2) if m else None, 'pages': len(pdf.pages)}

    sectors = []
    for t in (t for t in tables if t['kind'] == 'chart'):
        for r in t['rows']:
            c = r['cells']
            if re.fullmatch(r'\d{2}', c[0]) and c[1] not in ('', 'N/A'):
                sectors.append({'id': c[0], 'ident': c[1], 'name': c[2], 'freq': c[3]})
    sec_ids = [s['id'] for s in sectors]
    by_name = {s['name'].lower(): s['id'] for s in sectors}

    # configurations: "GORDONSVILLE RESTRICTIONS GIVEN (05/20/32/37/52 @ 32)" under "Section n. 2-Way Consolidation"
    configs = {'full': {s: [s] for s in sec_ids}}
    for t in tables:
        mm = re.search(r'\(([\d/ ]+)@\s*(\d+)\)', t['ctx'].get('headTitle', ''))
        cw = re.match(r'(\d)-Way', t['ctx'].get('sectionTitle', ''))
        if mm and cw and t['ctx'].get('chapter') == 3:
            configs.setdefault(cw.group(1) + 'way', {})[pad(mm.group(2))] = [pad(x.strip()) for x in mm.group(1).split('/') if x.strip()]
    sm = re.search(r'ZDC(\d+) \((\w+)\) is the primary sector where ZDC is worked from a single combined position', text)
    if sm:
        configs['single'] = {sm.group(1): sec_ids}
    for c, posmap in configs.items():
        missing = set(sec_ids) - {s for v in posmap.values() for s in v}
        if missing:
            issues.append({'type': 'config', 'text': f'{c}: sectors not assigned to any position: {", ".join(sorted(missing))}'})

    # terminal airspace assumed
    assumed = {}
    for t in (t for t in tables if t['kind'] == 'assumed'):
        title = t['ctx'].get('headTitle', '')
        cfg = '2way' if '2-WAY' in title else '3way' if '3-WAY' in title else 'full'
        for r in t['rows']:
            fac, who = r['cells'][0], r['cells'][1]
            n = re.search(r'\((\d+)\)', who)
            if fac and n:
                assumed.setdefault(cfg, {})[fac] = pad(n.group(1))

    # facility names
    facilities = {}
    for z, name in re.findall(r'\b(Z[A-Z]{2})\.\s+([A-Za-z ]+?) ARTCC;', text):
        facilities[z] = name.strip() + ' ARTCC'

    def exit_facility(title):
        t = title.strip().upper()
        if (x := re.fullmatch(r'PCT \((\w+)\)', t)):
            facilities[x.group(1)] = f'Potomac TRACON ({x.group(1)})'
            return x.group(1)
        if (x := re.fullmatch(r'(\w+) ARTCC', t)):
            return x.group(1)
        if (x := re.fullmatch(r'(\w+)(?: TRACON)?', t)):
            return x.group(1) if re.search(r'\d', x.group(1)) else x.group(1) + 'z'
        return t

    # restriction rows
    rows = []
    for t in (t for t in tables if t['kind'] == 'restr'):
        ctx = t['ctx']
        ch, title = ctx.get('chapter'), ctx.get('headTitle', '').upper()
        if ch == 4 and 'SECTOR PROCEDURES' in title:
            sm = re.search(r'\((\d+)\)\s*$', ctx.get('sectionTitle', ''))
            owner = pad(sm.group(1)) if sm else None
            kind = 'R' if 'RECEIVED' in title else 'G'
        elif ch == 3 and 'RESTRICTIONS GIVEN' in title:
            mm = re.search(r'@\s*(\d+)\)', title)
            cw = re.match(r'(\d)-Way', ctx.get('sectionTitle', ''))
            kind, owner, cfg = 'C', pad(mm.group(1)), cw.group(1) + 'way'
        elif ch == 5 and 'EXIT RESTRICTIONS' in ctx.get('sectionTitle', '').upper():
            kind, owner = 'X', exit_facility(ctx.get('headTitle', ''))
        else:
            issues.append({'type': 'skipped table', 'src': ctx.get('head'), 'text': title})
            continue
        prev = None
        for r in t['rows']:
            c = r['cells'][:4]
            if len([x for x in c if x]) < 3:
                if any(c):
                    issues.append({'type': 'unreadable row', 'src': ctx.get('head'), 'page': r['page'], 'text': ' | '.join(c)})
                continue
            f, route, restr, other = c
            others = [pad(o.strip()) for o in other.split('/')] if kind == 'X' else [pad(other)]
            if prev and prev['restriction'].endswith(',') and (prev['for'], prev['routing'], prev['other']) == (f, route, others[0]):
                prev['restriction'] += ' ' + restr; prev['rows'] += 1; prev['changed'] |= r['changed']
                continue
            for o in others:
                d = {'id': len(rows), 'src': ctx.get('head'), 'table': kind, 'owner': owner, 'for': f, 'routing': route,
                     'restriction': restr, 'other': o, 'bold': r['bold'], 'changed': r['changed'], 'page': r['page'], 'rows': 1}
                if kind == 'R': d['from'], d['to'] = o, owner
                elif kind in ('G', 'C'): d['from'], d['to'] = owner, o
                else: d['from'], d['to'] = o, owner
                if kind == 'C': d['config'] = cfg
                rows.append(d)
                prev = d

    for d in rows:
        if d['restriction'].endswith(','):
            issues.append({'type': 'unfinished', 'row': d['id'], 'src': d['src'], 'page': d['page'],
                           'text': f"{d['for']} {d['routing']}: '{d['restriction']}' ends with a comma and nothing follows"})
        if d['from'] == d['to']:
            issues.append({'type': 'self', 'row': d['id'], 'src': d['src'], 'page': d['page'],
                           'text': f"{d['for']} {d['routing']}: Received table names its own sector ({d['other']}) as the sender"})
    # name every facility the tables refer to
    for d in rows:
        for x in (d['from'], d['to']):
            if x in sec_ids or x in facilities:
                continue
            if x.endswith('z'):
                facilities[x] = x[:-1] + ' ATCT/TRACON'
            elif re.fullmatch(r'[A-Z]\d{2}', x):
                facilities[x] = x + ' TRACON'
            else:
                facilities[x] = x
                issues.append({'type': 'unknown id', 'src': d['src'], 'page': d['page'], 'text': f'"{x}" is not a sector or a known facility'})

    # descend-via bottom altitudes
    dv = []
    for t in (t for t in tables if t['kind'] == 'dv'):
        for r in t['rows']:
            f, route, alt, join, ho = (r['cells'] + [''] * 5)[:5]
            sm = re.match(r'(\S+)\s*(?:\((.+)\))?', route)
            if not sm or not alt.isdigit():
                continue
            apt = f if len(f) == 4 else 'K' + f
            dv.append({'airport': apt, 'star': sm.group(1), 'via': sm.group(2) or '', 'bottom': int(alt), 'joinBy': join, 'handoff': ho})

    codes = []
    for t in (t for t in tables if t['kind'] == 'codes'):
        frm = re.sub(r'^FROM\s+', '', t['ctx'].get('headTitle', '').upper())
        codes += [{'from': frm, 'to': r['cells'][0], 'code': r['cells'][1]} for r in t['rows'] if r['cells'][0]]
    airways = []
    for t in (t for t in tables if t['kind'] == 'airway'):
        airways += [{'airway': r['cells'][0], 'fix': r['cells'][1], 'facility': r['cells'][2]} for r in t['rows'] if r['cells'][0]]

    data = {'doc': doc, 'sectors': sectors, 'facilities': facilities, 'configs': configs, 'terminalAssumed': assumed,
            'descendVia': dv, 'traconHandoffCodes': codes, 'airwayExitFixes': airways, 'rows': rows, 'extractIssues': issues}
    return data


# ---------------------------------------------------------------- consistency check
def cross_check(data):
    """The same handoff should read the same in the giving sector's Given table, the receiving sector's
    Received table, the Ch 5 exit tables and the Ch 3 tables. Formatting-only differences are ignored."""
    clean = lambda s: re.sub(r'\s+', ' ', str(s or '').upper()).strip()
    nroute = lambda s: re.sub(r'\s*/\s*', '/', clean(s))
    def nrestr(s):
        s = clean(s).replace(',', ' ')
        s = re.sub(r'\s*([@/])\s*', r'\1', s)
        s = re.sub(r'(\d)\s?(KTS?|K)\b', r'\1', s)
        s = re.sub(r'(\d{2,3})[@ ](\d{3})(?= |$)', r'\1/\2', s)
        return re.sub(r'\s+', ' ', s).strip()
    rows, secs = data['rows'], {s['id'] for s in data['sectors']}
    key = lambda r: (r['from'], r['to'], clean(r['for']), nroute(r['routing']))
    def group(t):
        g = {}
        for r in rows:
            if r['table'] == t:
                g.setdefault(key(r), []).append(r)
        return g
    G, R, X = group('G'), group('R'), group('X')
    restr = lambda lst: nrestr(' '.join(r['restriction'] for r in lst))
    exits = {r['to'] for r in rows if r['table'] == 'X'}
    out, seen = [], set()
    def add(kind, a, b=None, note=''):
        ident = (kind,) + tuple(sorted([r['id'] for r in a] + [r['id'] for r in (b or [])]))
        if ident not in seen:
            seen.add(ident)
            out.append({'kind': kind, 'a': a, 'b': b, 'note': note})
    def compare(A, B, applies, where):
        for k, a in A.items():
            if not applies(a[0]):
                continue
            b = B.get(k)
            if b:
                if restr(a) != restr(b):
                    add('restriction differs', a, b)
                continue
            near = next((x for x in B.values() if x[0]['from'] == a[0]['from'] and x[0]['to'] == a[0]['to']
                         and clean(x[0]['for']) == clean(a[0]['for']) and restr(x) == restr(a)), None)
            add('routing differs', a, near) if near else add('missing', a, note='not in ' + where(a[0]))
    compare(G, R, lambda r: r['to'] in secs, lambda r: f"sector {r['to']} Received")
    compare(R, G, lambda r: r['from'] != r['to'], lambda r: f"sector {r['from']} Given")
    compare(G, X, lambda r: r['to'] in exits, lambda r: f"the Ch 5 exit table for {r['to']}")
    compare(X, G, lambda r: True, lambda r: f"sector {r['from']} Given")
    for r in (r for r in rows if r['table'] == 'C'):
        owned = data['configs'][r['config']][r['from']]
        g = [x for x in rows if x['table'] == 'G' and x['from'] in owned and x['to'] == r['to']
             and clean(x['for']) == clean(r['for']) and nroute(x['routing']) == nroute(r['routing'])]
        if not g:
            add('missing', [r], note='no Given row from sectors ' + '/'.join(owned))
        elif not any(restr([x]) == restr([r]) for x in g):
            add('restriction differs', [r], g)
    return out


# ---------------------------------------------------------------- descend-via sectors
OVERRIDES = Path(__file__).parent / 'descend-via-sectors.json'


def load_overrides():
    """{"KIAD GIBBZ#": {"05": ["MGW"], "37": ["JARLO", "SITTR"]}}: the transitions that each sector hands off."""
    if not OVERRIDES.exists():
        return {}
    try:
        return json.loads(OVERRIDES.read_text(encoding='utf-8'))
    except ValueError as e:
        sys.exit(f'{OVERRIDES.name} is not valid JSON: {e}')


def link_descend_via(data, overrides):
    """Some STARs have a join-by fix for each transition, like the GIBBZ: MOSLE from MGW, KILMR from JARLO/SITTR.
    Each sector that hands the STAR off with "D/V" works some of its transitions, but the D/V line does not say which.
    In order, this takes them from:
      1. the SOP: a row into the sector for the same airport whose routing names the transition and the STAR,
         like "[HBUDA/THHMP] RAVNN#" into 20
      2. descend-via-sectors.json, for what the SOP does not say
      3. elimination: if one sector is left, it has the transitions that are left
    Sets 'sectors' on each descend-via row, and returns lines for the report."""
    words = lambda text: set(re.findall(r'[A-Z0-9#]+', text.upper()))
    airports = lambda text: {a if len(a) == 4 else 'K' + a
                             for a in (x.rstrip('+') for x in norm(text).upper().split(' ')[0].split('/')) if a}
    rows = [r for r in data['rows'] if r['table'] in ('G', 'R', 'X')]
    stars = {}
    for d in data['descendVia']:
        d.pop('sectors', None)
        stars.setdefault(f"{d['airport']} {d['star']}", []).append(d)

    lines = []
    for key, dvs in stars.items():
        if len(dvs) < 2 or not all(d['via'] for d in dvs):
            continue
        apt, star = key.split(' ')
        for_star = [r for r in rows if apt in airports(r['for']) and star in words(r['routing'])]
        # "D/V", also with more text, like "D/V, AOB 240"
        senders = sorted({r['from'] for r in for_star if re.search(r'(^|[\s,;])D/V([\s,;]|$)', norm(r['restriction']).upper())})
        fixes = [set(d['via'].split('/')) for d in dvs]
        links = [{s for s in senders if any(r['to'] == s and f & words(r['routing']) for r in for_star)} for f in fixes]
        source = ['SOP' if link else '' for link in links]

        for sector, named in overrides.get(key, {}).items():
            hits = [i for i, f in enumerate(fixes) if f & set(named)]
            if sector not in senders or not hits:
                lines.append(f"  [stale] {OVERRIDES.name}: {key} {sector} {'/'.join(named)} is not a D/V handoff of the SOP")
            for i in hits:
                if source[i] == 'SOP':
                    note = 'agrees with the SOP and can go' if links[i] == {sector} else 'disagrees with the SOP, which wins'
                    lines.append(f"  [override] {OVERRIDES.name}: {key} {sector} {dvs[i]['via']} {note}")
                else:
                    links[i].add(sector)
                    source[i] = OVERRIDES.name

        left = [s for s in senders if not any(s in link for link in links)]
        if len(left) == 1:
            for i, link in enumerate(links):
                if not link:
                    link.add(left[0])
                    source[i] = 'only one left'

        for d, link, src in zip(dvs, links, source):
            if link:
                d['sectors'] = sorted(link)
                lines.append(f"  {key} {d['via']} -> {', '.join(d['sectors'])} ({src})")
            else:
                lines.append(f"  [unknown] {key} {d['via']}: no sector of {', '.join(senders) or 'none'}. "
                             f"Add it to {OVERRIDES.name}")

    for key in overrides:
        if key not in stars:
            lines.append(f"  [stale] {OVERRIDES.name}: {key} has no descend-via rows in the SOP")
    return lines


# ---------------------------------------------------------------- outputs
def write_sqlite(data, path):
    path.unlink(missing_ok=True)
    db = sqlite3.connect(path)
    db.executescript('''
    CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE sectors(id TEXT PRIMARY KEY, ident TEXT, name TEXT, freq TEXT);
    CREATE TABLE facilities(id TEXT PRIMARY KEY, name TEXT);
    CREATE TABLE config_positions(config TEXT, position TEXT, sector TEXT);
    CREATE TABLE terminal_assumed(config TEXT, facility TEXT, sector TEXT);
    CREATE TABLE restrictions(id INTEGER PRIMARY KEY, src TEXT, page INTEGER, tbl TEXT, owner TEXT, config TEXT,
        for_text TEXT, routing TEXT, restriction TEXT, other TEXT, from_id TEXT, to_id TEXT, bold INTEGER, changed INTEGER);
    CREATE TABLE descend_via(airport TEXT, star TEXT, via TEXT, bottom INTEGER, join_by TEXT, handoff TEXT, sectors TEXT);
    CREATE TABLE tracon_handoff_codes(from_fac TEXT, to_fac TEXT, code TEXT);
    CREATE TABLE airway_exit_fixes(airway TEXT, fix TEXT, facility TEXT);
    CREATE INDEX r_for ON restrictions(for_text); CREATE INDEX r_from ON restrictions(from_id); CREATE INDEX r_to ON restrictions(to_id);
    ''')
    db.executemany('INSERT INTO meta VALUES(?,?)', [(k, str(v)) for k, v in data['doc'].items()])
    db.executemany('INSERT INTO sectors VALUES(:id,:ident,:name,:freq)', data['sectors'])
    db.executemany('INSERT INTO facilities VALUES(?,?)', data['facilities'].items())
    db.executemany('INSERT INTO config_positions VALUES(?,?,?)', [(c, p, s) for c, m in data['configs'].items() for p, ss in m.items() for s in ss])
    db.executemany('INSERT INTO terminal_assumed VALUES(?,?,?)', [(c, f, s) for c, m in data['terminalAssumed'].items() for f, s in m.items()])
    db.executemany('INSERT INTO restrictions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                   [(r['id'], r['src'], r['page'], r['table'], r['owner'], r.get('config'), r['for'], r['routing'], r['restriction'],
                     r['other'], r['from'], r['to'], int(r['bold']), int(r['changed'])) for r in data['rows']])
    db.executemany('INSERT INTO descend_via VALUES(?,?,?,?,?,?,?)',
                   [(d['airport'], d['star'], d['via'], d['bottom'], d['joinBy'], d['handoff'], '/'.join(d.get('sectors', [])))
                    for d in data['descendVia']])
    db.executemany('INSERT INTO tracon_handoff_codes VALUES(:from,:to,:code)', data['traconHandoffCodes'])
    db.executemany('INSERT INTO airway_exit_fixes VALUES(:airway,:fix,:facility)', data['airwayExitFixes'])
    db.commit(); db.close()


def report(data, checks, links):
    from collections import Counter
    c = Counter(r['table'] for r in data['rows'])
    names = {'G': 'sector Given', 'R': 'sector Received', 'X': 'Ch 5 exit', 'C': 'Ch 3 configuration'}
    L = [f"{data['doc']['id']} effective {data['doc']['effective']} ({data['doc']['pages']} pages), sha256 {data['doc']['sha256'][:16]}…", '',
         f"Sectors: {len(data['sectors'])}   Configurations: {', '.join(data['configs'])}",
         'Restriction rows: ' + ', '.join(f'{c[k]} {v}' for k, v in names.items()),
         f"Changed this revision (grey): {sum(r['changed'] for r in data['rows'])}   Core airport (bold): {sum(r['bold'] for r in data['rows'])}",
         f"Descend-via rows: {len(data['descendVia'])}   TRACON handoff codes: {len(data['traconHandoffCodes'])}   Airway exit fixes: {len(data['airwayExitFixes'])}", '']
    if data['extractIssues']:
        L.append(f"Read problems ({len(data['extractIssues'])}):")
        L += [f"  [{i['type']}] {i.get('src') or ''} p{i.get('page', '?')}: {i['text']}" for i in data['extractIssues']]
        L.append('')
    if links:
        L.append('Descend-via sectors (the sector that hands off each transition):')
        L += links
        L.append('')
    fmt = lambda a: f"{a[0]['src']} p{a[0]['page']}  {a[0]['for']} | {a[0]['routing']} | {' + '.join(r['restriction'] for r in a)} | {a[0]['from']}->{a[0]['to']}"
    L.append(f'SOP consistency ({len(checks)} findings):')
    for k in ('restriction differs', 'routing differs', 'missing'):
        for x in (x for x in checks if x['kind'] == k):
            L.append(f"  [{k}] {fmt(x['a'])}" + (f"\n      vs {fmt(x['b'])}" if x['b'] else f"  ({x['note']})"))
    return '\n'.join(L) + '\n'


def write(data, a):
    (a.out / 'sop-data.json').write_text(json.dumps(data, separators=(',', ':')))
    if not a.no_sqlite:
        write_sqlite(data, a.out / 'sop-data.sqlite')


def main():
    ap = argparse.ArgumentParser(description='Index the vZDC SOP PDF into JSON and SQLite.')
    ap.add_argument('pdf', type=Path)
    ap.add_argument('-o', '--out', type=Path, default=Path(__file__).parent, help='output folder (default: the folder of this script)')
    ap.add_argument('--force', action='store_true', help='re-read even if this PDF was already indexed')
    ap.add_argument('--no-sqlite', action='store_true')
    a = ap.parse_args()
    sha = hashlib.sha256(a.pdf.read_bytes()).hexdigest()
    a.out.mkdir(parents=True, exist_ok=True)
    jpath = a.out / 'sop-data.json'
    if jpath.exists() and not a.force:
        try:
            old = json.loads(jpath.read_text())
            if old['doc'].get('sha256') == sha and old['doc'].get('extractor') == VERSION:
                # descend-via-sectors.json may have changed, and that needs no new read of the PDF.
                before = json.dumps(old['descendVia'])
                links = link_descend_via(old, load_overrides())
                if json.dumps(old['descendVia']) != before:
                    write(old, a)
                    print(f'Updated the descend-via sectors in {jpath}.')
                print(report(old, cross_check(old), links))
                print(f'{a.pdf.name} is already indexed in {jpath} (use --force to redo).')
                return
        except (ValueError, KeyError):
            pass
    print(f'Reading {a.pdf.name}…', flush=True)
    data = build(a.pdf)
    data['doc'].update(sha256=sha, extractor=VERSION, source=a.pdf.name)
    links = link_descend_via(data, load_overrides())
    write(data, a)
    print(report(data, cross_check(data), links))
    print(f"Wrote sop-data.json{'' if a.no_sqlite else ' and sop-data.sqlite'} to {a.out}")


if __name__ == '__main__':
    main()
