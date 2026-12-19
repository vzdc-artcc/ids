# Handoff restrictions data

The **RSTR** viewer of the enroute pages shows the restrictions of the ZDC SOP. Its data comes from the PDF of the SOP, and
from the airways that the FAA publishes. The IDS never reads these itself: someone runs the scripts here by hand, once for
every revision of the SOP, and commits the result.

| File | What it is |
|---|---|
| `sop_extract.py` | Reads the PDF and writes the two `sop-data` files. |
| `sop-data.json` | The data that the IDS uses. Do not edit it by hand, the next run overwrites it. |
| `sop-data.sqlite` | The same data as SQL tables, for looking things up. The IDS does not use it. |
| `airways_extract.py` | Downloads the airways from the FAA and writes `airways.json`. |
| `airways.json` | The fixes of the airways near the routes of the SOP, in order. |

## When there is a new SOP

1. Download the ZDC SOP as a PDF from <https://vzdc.org/publications/downloads>. Keep it out of the repository.
2. Run the script from the root of the repository. It needs Python 3.8 or later, and takes about 15 seconds.

   ```bash
   pip install pdfplumber
   python restrictions/sop_extract.py path/to/sop.pdf
   ```

3. Read the report that it prints (see below).
4. Update the airways, because the new revision can have fixes on other ones (see below):

   ```bash
   python restrictions/airways_extract.py
   ```

5. Check that the new data still fits the types of the IDS:

   ```bash
   npx tsc --noEmit
   ```

6. Open the viewer on an enroute page and compare a few routes with the SOP. Pick some that changed in this revision, and
   try every configuration. The SOP number and date under the timeline must be those of the new revision.
7. Commit `sop-data.json`, `sop-data.sqlite`, and `airways.json`. The data is part of the build, so it goes live with the next deployment.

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

## The airways

A flight that files `SAWED Q108 SIE` also crosses KALDA, which is on Q108 between the two. The SOP has a restriction for
`KALDA Q108 SIE`, so the IDS fills in the fixes of an airway between where a flight joins and leaves it.

`airways_extract.py` needs nothing but Python. It downloads the current 28-day NASR subscription of the FAA, or reads a zip
that is already downloaded: `python restrictions/airways_extract.py path/to/AWY_CSV.zip`. Run it after every new SOP, and when
routes on a new or changed airway do not match.

It also prints the airways of the SOP that the FAA no longer has. Those still match, but only if a flight files the fixes
that the SOP has.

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

## What is not in the data

Some things of the SOP are in the code of the IDS, and need a change by hand:

- **The colors of the sectors**, in `components/Restrictions/SectorBox.tsx`. A new sector is gray until it has one.
- **The configurations** (all split, 3-way, 2-way, combined), in `types/restrictions.ts`, `lib/restrictions.ts`, and
  `components/Viewer/HandoffRestrictions.tsx`.
- **The areas of Potomac** (`CHP`, `JRV`, `MTV`, `SHD`) and **the aircraft types** (`TP`, `PN`, `JET`, ...), in
  `lib/restrictions.ts`.
