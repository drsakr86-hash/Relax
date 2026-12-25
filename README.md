# SerenMind

Personal relaxation and mental-wellness app for one user on Android Chrome. Arabic, local only: no accounts, no server, no build step.

- `index.html`, `css/app.css`: page shell and styles
- `js/model.js`: record validation, old-data parsing, backup files, statistics (pure functions)
- `js/store.js`: IndexedDB and settings; the only file that writes storage
- `js/backup.js`: moving old data, export, import and undo screens
- `js/app.js`: pages, exercises and sounds

## Data

- IndexedDB `serenmind`: `sessions`, `habitLogs` (one per day), `legacyProfiles`, plus `meta` and `snapshots` for internal use.
- localStorage `sm_settings`: goals.
- Old keys `sm_u`, `sm_d_<username>`, `sm_lu`, `meditate_users`, `userdata_<username>` are read once and never changed or deleted. Passwords are not copied.
- Old sessions keep their advertised minutes, marked `legacy`, and are counted apart from real time.

To add a store: add its validator to `CLEANERS` in `model.js`, raise `DB_VERSION` in `store.js` and create it in `onupgradeneeded`. Raise `SCHEMA_VERSION` when a backup file changes shape, and convert older files in `parseBackup`.

## Tests

`npm run test:unit` needs only Node 22. `npm run test:browser` needs Playwright and Chromium.
