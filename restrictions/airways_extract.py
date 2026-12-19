#!/usr/bin/env python3
"""
airways_extract.py - get the fixes of the airways for the RESTRICTIONS viewer from the FAA.

Run this by hand, after sop_extract.py and now and then for new airways, and commit what it writes:

    python restrictions/airways_extract.py

A flight that files "SAWED Q108 SIE" also crosses KALDA, which is on Q108 between the two.
The restrictions of the SOP can be for "KALDA Q108 SIE", so the IDS has to know that.

Downloads the airways of the current 28-day NASR subscription, about 1 MB, or reads a zip
that is already downloaded. Writes airways.json next to this script. It only has the airways
with at least one fix that is in the routings of sop-data.json. Needs nothing but Python.
"""
import argparse, csv, datetime, io, json, re, urllib.request, zipfile
from pathlib import Path

FOLDER = Path(__file__).parent
URL = 'https://nfdc.faa.gov/webContent/28DaySub/extra/{}_AWY_CSV.zip'
A_CYCLE = datetime.date(2024, 1, 25)      # any date on which a subscription started
MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()


def current_url():
    today = datetime.date.today()
    start = today - datetime.timedelta((today - A_CYCLE).days % 28)
    return URL.format(f'{start.day:02}_{MONTHS[start.month - 1]}_{start.year}')


def main():
    ap = argparse.ArgumentParser(description='Get the fixes of the airways that the SOP needs.')
    ap.add_argument('zip', type=Path, nargs='?', help='a downloaded ..._AWY_CSV.zip (default: download the current one)')
    a = ap.parse_args()

    if a.zip:
        content = a.zip.read_bytes()
    else:
        url = current_url()
        print(f'Downloading {url}', flush=True)
        with urllib.request.urlopen(url, timeout=60) as res:
            content = res.read()

    with zipfile.ZipFile(io.BytesIO(content)) as z, z.open('AWY_BASE.csv') as f:
        rows = list(csv.DictReader(io.TextIOWrapper(f, encoding='latin-1')))

    sop = json.loads((FOLDER / 'sop-data.json').read_text())
    sop_tokens = {t for r in sop['rows'] for t in re.findall(r'[A-Z0-9]+', r['routing'].upper())}

    # Alaska and Hawaii have other airways with the same names.
    contiguous = {r['AWY_ID']: r['AIRWAY_STRING'].split() for r in rows if r['AWY_LOCATION'] == 'C'}
    airways = {k: ' '.join(v) for k, v in sorted(contiguous.items()) if sop_tokens & set(v)}
    if not airways:
        raise SystemExit('No airways found. Has the format of the FAA changed?')

    data = {'effective': rows[0]['EFF_DATE'].replace('/', '-'), 'airways': airways}
    (FOLDER / 'airways.json').write_text(json.dumps(data, indent=1) + '\n')

    print(f"{len(airways)} of {len(contiguous)} airways, effective {data['effective']}")
    # Airways of the SOP that were renamed or removed since. Those only match if they are filed as printed.
    missing = sorted(t for t in sop_tokens if re.fullmatch(r'[JQTV]\d+', t) and t not in contiguous)
    if missing:
        print('In the SOP, but not in the FAA data:', ', '.join(missing))


if __name__ == '__main__':
    main()
