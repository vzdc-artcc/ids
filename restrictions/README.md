# Handoff restrictions data

The **RSTR** viewer of the enroute pages shows the restrictions of the ZDC SOP. Its data comes from the PDF of the SOP.
The IDS never reads the PDF: someone runs the script here by hand, once for every revision, and commits the result.

Read this before you change the script, the data, or `lib/restrictions.ts`. In short:

- **The script builds the index.** Everything that can be read or worked out from the SOP is done in `sop_extract.py`,
  so that a new revision of the SOP only needs a new run. Do not hard-code facts of the SOP in the IDS.
- **What the SOP does not say** goes in a JSON file here that the script reads, like `descend-via-sectors.json`, and
  never in the code. The script reports entries that the SOP has made unnecessary or wrong.
- **What the notation of the SOP means**, like `[170-]` or `PHLBO#`, is worked out in `lib/restrictions.ts`. The data
  keeps the text exactly as printed.
- **The SOP is the source of truth.** Where the IDS has to guess, it says so on screen, or asks the controller.

| File | What it is |
|---|---|
| `sop_extract.py` | Reads the PDF and writes the two files below. |
| `sop-data.json` | The data that the IDS uses. Do not edit it by hand, the next run overwrites it. |
| `sop-data.sqlite` | The same data as SQL tables, for looking things up. The IDS does not use it. |
| `descend-via-sectors.json` | What the SOP does not say about which sector hands off each transition of a STAR (see below). Edit it by hand. |

## When there is a new SOP

1. Download the ZDC SOP as a PDF from <https://vzdc.org/publications/downloads>. Keep it out of the repository.
2. Run the script from the root of the repository. It needs Python 3.8 or later, and takes about 15 seconds.

   ```bash
   pip install pdfplumber
   python restrictions/sop_extract.py path/to/sop.pdf
   ```

3. Read the report that it prints (see below). Fix anything under **Descend-via sectors** that is marked `unknown` or
   `stale`.
4. Check that the new data still fits the types of the IDS:

   ```bash
   npx tsc --noEmit
   ```

5. Open the viewer on an enroute page and compare a few routes with the SOP. Pick some that changed in this revision, and
   try every configuration. The SOP number and date under the timeline must be those of the new revision.
6. Commit `sop-data.json` and `sop-data.sqlite`, and `descend-via-sectors.json` if you changed it. The data is part
   of the build, so it goes live with the next deployment.

### Options

| Option | What it does |
|---|---|
| `-o FOLDER` | Writes to another folder, for example to compare with the current data first. |
| `--force` | Reads the PDF again. Without it, a PDF that is already in `sop-data.json` only prints the report. Use this after changing the script. |
| `--no-sqlite` | Does not write `sop-data.sqlite`. |

## The report

**Counts.** They should be close to those of the last revision. For vZDC-ZDC-P-01J they are 14 sectors, 336 given,
165 received, 153 exit, and 37 configuration rows, 19 descend-via rows, and 4 configurations. A count that is zero or
much lower means that the script missed some tables.

**Read problems.**

| Type | Meaning | What to do |
|---|---|---|
| `skipped table` | A restriction table under a heading that the script does not know | Fix the script |
| `unreadable row` | A row with too few cells | Compare with the page, and fix the script |
| `unknown id` | A "to" or "from" that is not a known sector or facility | Often a typo in the SOP, or a new facility |
| `config` | A sector that no position has in a configuration | Check the headings of chapter 3 |
| `self` | A sector that receives from itself | A mistake in the SOP. The IDS skips these rows |
| `unfinished` | A restriction that ends with a comma | A mistake in the SOP. The IDS shows it as printed |

**SOP consistency.** Places where the SOP disagrees with itself, such as a "given" table that differs from the "received"
table of the next sector. These are for the authors of the SOP, and the script is fine. For a handoff that is in several
tables, the IDS shows the "given" table first, then "received", then the exit tables of chapter 5.

## The descend-via sectors

Some STARs have a join-by fix for each transition. The GIBBZ joins at MOSLE from MGW, and at KILMR from JARLO and SITTR.
Each sector that hands the STAR off with "D/V" works some of the transitions, but its D/V line does not say which. The
script works it out, and the report lists the result under **Descend-via sectors**. For each transition, it looks in
this order:

1. **The SOP.** A row into the sector, for the same airport, whose routing names the transition and the STAR. For
   example, the `[HBUDA/THHMP] RAVNN#` rows go into 20, so 20 has THHMP/HBUDA.
2. **`descend-via-sectors.json`**, for what the SOP does not say. The GIBBZ is there:

   ```json
   {"KIAD GIBBZ#": {"05": ["MGW"], "37": ["JARLO", "SITTR"]}}
   ```

3. **Elimination.** If only one sector is left, it has the transitions that are left. That is how 37 gets BKW/HVQ on
   the RAVNN.

After you edit the file, run the script again. It does not need `--force`, because it updates the sectors without
reading the PDF again. The report marks what needs a look:

| Mark | Meaning | What to do |
|---|---|---|
| `unknown` | No sector found for a transition | Add it to `descend-via-sectors.json`. Until then, every sector gets the join-by fix of the transition that was filed |
| `override` | The file also has something that the SOP says | If it agrees, take it out of the file. If not, the SOP wins |
| `stale` | The file has a STAR, transition, or sector that the SOP no longer has | Fix or remove it |

If a new SOP names the transitions on the D/V lines themselves, like `MGW GIBBZ#`, the entries in the file can go.

## How the IDS matches a flight

`findHandoffPath` in `lib/restrictions.ts` keeps the rows whose "for" column fits the destination, the aircraft, the
altitude, and where the flight comes from, and whose routing fits the filed route. Every row is one handoff between two
sectors, so the rows that fit form a chain, and the viewer shows it as a timeline.

### The "for" column

| Text | Meaning |
|---|---|
| `KIAD`, `RIC`, `ELM/HFT/ITH` | Airports. Three letters get a `K` |
| `ACY+` | ACY and its satellites |
| `EWR SATS`, `PHL N SAT`, `CAPE APs` | A group of airports that the SOP does not list (see below) |
| `TP`, `PN`, `JET`, `J`, `P`, `PROP` at the end | Only for those aircraft |
| `[170-]`, `[190-230]`, `[250+]` | Only at those altitudes, in hundreds of feet |
| `(JRV)`, `(PCT)` | Only for traffic from there |
| `O/F` at the end | Left out |

### The routing column

| Text | Meaning |
|---|---|
| `PHLBO#` | Any number of the STAR: PHLBO3, PHLBO4 |
| `A / B` | Two separate routings |
| `ARGAL/LIB` | Either fix |
| `[ZTL] LORAA` | Only for traffic from ZTL. The facilities are those of the SOP, and PCT |
| `OTT [JAYBO] SIE` | JAYBO may or may not be filed |
| `[ARGAL/LIB]` | Either fix, the same as without the brackets |
| `[ZNY CLSD/N90 OPEN]` | A condition. The viewer shows these rows apart, under the timeline |
| `[ANY]`, `[ALL TRANSITIONS]`, `[N OF ...]` | Left out |
| `(ANY)`, `(DIRECT)`, `(ANY EXCEPT VIA GSO)` | Any route, except the one named |

A routing fits if its fixes are in the route in the same order, one after the other. **Loose route matching** in the
viewer also lets other fixes be in between. Where several rows compete for one handoff, the one that names the most fixes
wins.

### The restriction column

Kept as printed. Parts like `J: BUBBI @ 150` or `AOB FL230 (J)` are only for jets, and `P` is for props. `D/V` means
descend via the STAR, also with more text around it, like `D/V, AOB 240`. The viewer adds the bottom altitude and
join-by fix from the descend-via table of chapter 5:

- The table is for the airport of the row, so a satellite of `RDU+` gets those of KRDU.
- Where the STAR has a join-by fix for each transition, the sector that hands off decides which (see below), and the
  viewer shows the transition after it.
- If the route names a transition, only the sectors that hand it off are shown: `MGW GIBBZ6` comes from 05, and not 37.
  Without a transition, like `GIBBZ6`, all of them are. **Arriving from** wins over the route, because the aircraft may
  not be on it.

### Airports that the SOP does not name

The SOP writes many restrictions for a group, like `EWR SATS` or `ACY+`, and never lists the airports in it. So KTEB,
which is one of the `EWR SATS`, would match nothing. When the SOP has no row for the destination at all,
`findGroupDestinations` looks for the group from the route instead:

- Only groups count: names with no airport, like `EWR SATS`, and `+` entries, like `ACY+`.
- The routing has to end where the filed route ends, usually with the STAR. `JAIKE#` fits a route that ends with
  `JAIKE4`. A route that only passes through the fixes of a group does not count.
- The aircraft, altitude, and origin have to fit, as for any row.
- Of the groups that are left, those whose routing names the most fixes win.

One group: the viewer shows its restrictions, and an orange line says which group they are for. Several groups: the
viewer shows nothing until the controller picks one. This happens where the route does not tell the groups apart, like
`PXT V16 ENO V29 DQO`, which `PHL N SAT`, `PHL S SAT`, and `PHL SATS` all have. The IDS never picks one silently.

There is no list of the airports in each group. If the route cannot tell two groups apart, and controllers need the IDS
to, that list would go in a JSON file here, and the script would add it to `sop-data.json`.

## The airways

A flight that files `SAWED Q108 SIE` also crosses KALDA, which is on Q108 between the two. The SOP has a restriction for
`KALDA Q108 SIE`, so the IDS needs to know the fixes on airways. These are not here: `/decode` of vzdc_conflict_probing
gives them, and it updates its FAA data every night. Set its URL in `CONFLICT_PROBING_DECODE_ENDPOINT`.

Airways that the SOP has but the FAA no longer does only match if a flight files the fixes that the SOP has.

## If the layout of the SOP changed

The script finds tables by the text of their headings and column titles, not by page number, so new or moved pages are fine.
New wording is not. These are the places to look in `sop_extract.py`:

- `HEAD`, `CHAP`, `SECT`: the format of headings, like `4–5–3. SECTOR PROCEDURES (RECEIVED)`.
- `HEADERS`: the column titles of every kind of table.
- `build()`: which chapter and heading makes a table "given", "received", "exit", or "configuration", and the position
  headings like `(05/20/32/37/52 @ 32)`.
- `read_grid()`: how the lines of a table become cells. Cells that are merged over several rows are copied to each row.

The script keeps the text exactly as printed. What it means, such as `[170-]`, `PHLBO#`, or `(ANY EXCEPT VIA GSO)`, is
worked out in `lib/restrictions.ts`, so new notation goes there.

## Changing this

**Where a change goes:**

| The change | Where |
|---|---|
| The SOP has a new kind of table, heading, or column | `sop_extract.py`, then run it with `--force` |
| Something more that can be worked out from the SOP | `sop_extract.py`, and a new field in `sop-data.json` and `types/restrictions.ts` |
| A fact that the SOP does not say | A JSON file here that the script reads and checks, like `descend-via-sectors.json` |
| New notation in the text of the SOP | `lib/restrictions.ts`, and the tables above |
| How the viewer looks | `components/Viewer/HandoffRestrictions.tsx` and `components/Restrictions/` |

After you change the script, bump `VERSION` in it, so that a run without `--force` does not keep data from the old
version. A change to `link_descend_via` alone needs no bump, because every run does that part again. Then run it on the current SOP, and compare with the data that is committed. Only what you meant to change
should differ.

**Testing.** There are no unit tests. To check `lib/restrictions.ts` against the real data, put a short script in the
root of the repository, so that the `@/` paths work, run it with `npx tsx`, and delete it:

```ts
import {sop} from "@/lib/sop";
import {addCrossedFixes, findHandoffPath, parseFiledRoute} from "@/lib/restrictions";

const route = addCrossedFixes(parseFiledRoute('MGW GIBBZ6'), []);
const path = findHandoffPath(sop, {destination: 'KIAD', route, config: 'full', origin: '', loose: false});
console.log(JSON.stringify(path, null, 1));
```

`addCrossedFixes` gets no airway fixes here. For routes that use airways, take them from `/decode` of conflict probing,
or check those in the viewer.

These routes cover the special cases. Check them after a change:

| Destination | Route | Expected |
|---|---|---|
| KTEB | `FEALX2 ETECK GRUBR Y299 SEELO GARIC ZORDO Q111 SWNGR JAIKE4` | The restrictions of `EWR SATS` |
| KPNE | `PXT V16 ENO V29 DQO` | The viewer asks for `PHL N SAT`, `PHL S SAT`, or `PHL SATS` |
| KIAD | `MGW GIBBZ6` | Only D/V from 05, joins at MOSLE |
| KIAD | `GIBBZ6` | D/V from 05 joins at MOSLE, from 37 at KILMR |
| KIAD | `MGW GIBBZ6`, arriving from 37 | Only D/V from 37, joins at KILMR |
| KBWI | `BKW RAVNN6` | Only D/V from 37, joins at DNKEY |
| KBWI | `RAVNN6` | D/V from 20 joins at WALKN, from 37 at DNKEY |
| KTTA | `BLOGS3` | The restrictions of `RDU+`, and D/V from 09 joins at BLOGS, like KRDU |

**The user guide.** A change that controllers can see in the viewer also needs the IDS User Guide updated. See
`CLAUDE.md`.

## What is not in the data

Some things of the SOP are in the code of the IDS, and need a change by hand:

- **The colors of the sectors**, in `components/Restrictions/SectorBox.tsx`. A new sector is gray until it has one.
- **The configurations** (all split, 3-way, 2-way, combined), in `types/restrictions.ts`, `lib/restrictions.ts`, and
  `components/Viewer/HandoffRestrictions.tsx`.
- **The areas of Potomac** (`CHP`, `JRV`, `MTV`, `SHD`) and **the aircraft types** (`TP`, `PN`, `JET`, ...), in
  `lib/restrictions.ts`.
