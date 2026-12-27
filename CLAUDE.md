# vZDC IDS

The Information Display System of the Virtual Washington ARTCC (vZDC), a VATSIM facility. One screen gives controllers the weather and ATIS, runways in use, online positions, charts, SOPs, TMU notices and messages, and departure releases. It is for VATSIM only and is not affiliated with vNAS.

Live at ids.vzdc.org.

## Stack and commands

- Next.js 16 (App Router), React 19, MUI 7, Prisma 7 on PostgreSQL, better-auth with VATSIM login, socket.io client, MapLibre.
- `npm run dev` serves on port 3001. `npm run build` runs `prisma generate` and then `next build`. `npm run lint` runs ESLint.
- `npm test` runs the unit tests in `tests`, which only cover hiding conflicts. Before you commit, also run `npx tsc --noEmit`, `npm run lint`, and `npm run build`.
- Database migrations are in `prisma/migrations`. Name new ones like the existing ones, `YYYYMMDDHHMMSS_description`.

## Layout

- `app/page.tsx`: the Facility Picker.
- `app/app/airport/[id]`, `app/app/radar/[id]`, `app/app/tmu`, `app/app/conflict-probing`: the IDS pages. The radar page also serves the enroute IDS, ZDC.
- `app/admin`: settings for airports, radars and sectors, airspaces, flow presets, and the order of facilities.
- `app/api`: routes for the websocket server, the vZDC website (`sectors`, `sector`, `radar`), vATIS flow, OIS sync, and exports.
- `components/Viewer`: one component for each viewer tray tool. The tray buttons are in `components/Tray/ButtonsTray.tsx`.
- `restrictions`: the ZDC SOP data of the RSTR viewer, and the script that builds it from the PDF. Read `restrictions/README.md` before you change it, `lib/restrictions.ts`, or the viewer.
- `lib`: shared logic, such as releases and OIS (`releaseRequest.ts`, `ois.ts`, `oisRelease.ts`, `releaseTime.ts`), messages (`messageStore.ts`, `messages.ts`), TMU templates (`tmuTemplates.ts`), METAR, SIGMETs, and conflicts.

## Related services

- **vzdc_ids_websocket** (`../vzdc_ids_websocket`): sends VATSIM data, vNAS positions, and OIS status to the browsers over socket.io (`NEXT_PUBLIC_WEBSOCKET_URL`). It forwards vATIS flow changes, and it asks the IDS to sync OIS release times at `/api/ois/sync`, using a key derived from the same `OIS_API_TOKEN`.
- **vzdc_conflict_probing** (`../vzdc_conflict_probing`, Python): predicts conflicts and decodes routes. The `CONFLICT_PROBING_*` endpoints point at it, and it runs on port 8000 in development. The IDS uses it for the conflict map, CONF-P, RSTR, and PRD.
- **vzdc_website** and **vzdc_asx** read sectors and positions from the IDS API.
- **OIS** gives automatic release times.

Changes often span these repos. Check whether a change in one needs a matching change in another.

## Rules

- **OIS is live.** Releases from OIS reach real pilots. Leave `OIS_API_TOKEN` empty in development, and never run the app, tests, or screenshot setups against the real OIS URL or token. Never print or commit tokens or `.env` files. The websocket repo is public.
- **Deployment.** Pushing to `master` deploys to production. Pushes to `next` also build and publish Docker images. Work on a branch, and push or open pull requests only when asked. CI builds pull requests to `master` and `next`.
- **Memory and the database.** Production runs on small Kubernetes nodes, about 2 GB each, with Postgres in the cluster. A change must use the same memory as before or less. Keep the database pool small: `DATABASE_POOL_MAX` defaults to 4, and there should be one pool per process. Avoid running many queries in parallel. Before pushing, pressure test the old and new versions in Docker at the same fixed request rate.
- **Viewer state.** The viewer keeps its state in URL search params (`facility${n}`, `startAirport${n}`, `url${n}`, `urlName${n}`). Read them there instead of adding callback props or lifting state.
- **Commits.** Use Conventional Commits with a scope, for example `feat(release): …`, `fix(tmu): …`, or `style(viewer): …`. Write the description in plain lowercase words.

## IDS User Guide

The IDS User Guide teaches controllers how to use the IDS. It is a native Google Doc, "IDS User Guide v1.3.0", in the vZDC shared drive. Edit it there with the Google Docs connector (VATUSA account); ask the user for the link if you do not have it. The Word file `IDS User Guide v1.3.0.docx` next to it is the old copy: do not edit it.

**Regenerate the guide whenever a change might affect it.** This covers any change that a controller can see or that changes how they use the IDS, for example:

- a new, removed, or renamed feature, button, viewer tray option, or page
- a change to how releases, messages, TMU notices, conflict probing, or the Facility Picker behave
- a change to colors, labels, layouts, limits, or wording shown on screen
- anything that makes a screenshot or a sentence in the guide out of date

When you make such a change, tell the user that the guide needs updating, and say which sections and screenshots. Offer to update the guide. Do not change it without asking.

When you regenerate it:

- Update the text, the screenshots, and the version number on the title page.
- Write for controllers. Leave out technical details unless they are needed.
- Change the doc in place, so its link stays the same. Change only the words that change, and guard every write with the doc's revision.
- Link to headings (Insert > Link > Headings), never to bookmarks: heading links stay clickable in the PDF that Google Docs exports.
- Place pictures inline, or in borderless two-column tables, and do not use multi-column sections.
- The contents is a Google Docs table of contents. After a change that adds, renames, or moves a heading, ask the user to refresh it, because the API cannot.
- Check the result in a PDF export (File > Download > PDF, or the Drive connector): every link lands on its heading, the contents shows the right page numbers, and no page is left nearly empty.
- Use made-up data in screenshots only where the real app cannot show it. Never run the app with the real OIS token or URL.
