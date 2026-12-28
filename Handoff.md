# Arizona 8-Man Tournament site: handoff

## What this is
A single-page scorecard and leaderboard for an 8-player golf trip in Arizona (4th annual TTB).
Quota points on days 1 to 3, two-man better ball on day 4. Static site, no build step.

## Files
- `index.html`: the whole app (HTML, CSS, JS in one file).
- `apps-script/Code.gs`: the backend, deployed from a Google Sheet's Apps Script.
- `private.json`: contents for the Private tab (A1). `blank-state.json`: a clean scores state for State!A1.

## Backend
- Web app URL is the `API` constant near the top of the script in `index.html`.
- Two codes, both script properties (Apps Script > Project Settings), both checked server-side:
  `VIEWCODE` (the group code that unlocks the whole site) and `CODE` (the scorekeeper code, needed to save).
- `GET` serves nothing. Everything is `POST` (text/plain body, to avoid a CORS preflight) with `{view, action, ...}`:
  - `read` needs `view`. Returns `{ok, json, at}` and, when `hasPriv` is false, `priv` (the private data JSON).
  - `check` and `save` need `view` and `code`. `save` also takes `json`.
- Sheet tabs: `State` (A1 = scores JSON, B1 = timestamp), `Private` (A1 = itinerary + names JSON, see `private.json`),
  and `Log` (every save, for rollback).
- Private data (itinerary with confirmation numbers and addresses, full names) is NOT in the page source. It is
  fetched after the group code is accepted and cached in the browser's localStorage.
- After editing `Code.gs`: Deploy > Manage deployments > Edit > New version. The URL stays the same.

## State shape (one JSON blob)
`{ s: {d1..d4: {BB: [18 gross scores or null], ...}}, teams: [[a,b] x4], c: {d1..d3: {ld, c1, c2}}, at }`
Player ids: BB BH DR PA CA PM DF CL. Names are in the `NAMES` map. Courses, pars, SI, yardage, quotas, and
course data are constants in the script (`COURSE`, `INFO`, `G12`). The itinerary (`ITIN`) and full names (`NAMES`)
come from the Private tab at runtime.

## Behavior
- The page opens on a group code screen. Phones remember the code in localStorage. Changing `VIEWCODE` signs
  everyone out on their next refresh.
- Everyone with the group code sees the board, scorecards, money and itinerary. The page polls every 12 seconds.
- The flag icon (top right) opens a code prompt. After unlocking, the scorekeeper gets the entry screen.
  Saves are last-write-wins from one device, which is fine for one scorekeeper.
- The scorekeeper code lives only in `sessionStorage` after unlocking, and on the server. It is not in the page source.
- Local cache in `localStorage` lets the page open instantly and survive a brief signal loss.

## Deploy
GitHub Pages: repo Settings > Pages > Deploy from branch > main, root.
Update: edit, commit, push, live in about a minute.

## Known items
- Codes have no lockout for repeated guesses, so use a long group code.
- Friday Talon yardage: itinerary and scorecard now both say 6,115.
- Saturday confirmation number is still "In Rummys email".
- Scoring rules (matches the original workbook): bogey 1, par 2, birdie 4, eagle or better 8. Day 4 uses 100% of
  course handicap = round(index x 125/113 + (69.4 - 71)). Rounds in progress are measured against prorated quota.