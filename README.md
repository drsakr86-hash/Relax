# SerenMind

Personal relaxation and mental-wellness app for one user on Android Chrome. Arabic, local only: no accounts, no server, no build step.

- `index.html`, `css/app.css`: page shell and styles
- `js/model.js`: record validation, old-data parsing, backup files, statistics (pure functions)
- `js/store.js`: IndexedDB and settings; the only file that writes storage
- `js/backup.js`: moving old data, export, import and undo screens
- `js/session.js`: the one session clock (pure): real elapsed time, pause, resume, end
- `js/exercises.js`: breathing patterns, precautions, meditation, grounding and muscle relaxation texts
- `js/mind-content.js`: questions and evidence notes of the wellness tools
- `js/mind.js`: mood, written entries and activities
- `js/session-ui.js`: choosing, running and ending an exercise; help page
- `js/scenes.js`: mandala, body and landscape drawings
- `js/sound.js`: sounds and sleep timer
- `js/app.js`: other pages and navigation

## Data

- IndexedDB `serenmind`: `sessions`, `habitLogs` (one per day), `legacyProfiles`, `moods`, `entries` (daily, feel, worry, thought), `activities`, plus `meta` and `snapshots` for internal use.
- localStorage `sm_settings`: goals, session cues, precautions already read. `sm_active`: the running session, removed when it ends. `sm_drafts`: text not saved yet.
- Old keys `sm_u`, `sm_d_<username>`, `sm_lu`, `meditate_users`, `userdata_<username>` are read once and never changed or deleted. Passwords are not copied.
- Old sessions keep their advertised minutes, marked `legacy`, and are counted apart from real time.

To add a store: add its validator to `CLEANERS` in `model.js`, raise `DB_VERSION` in `store.js` and create it in `onupgradeneeded`. Raise `SCHEMA_VERSION` when a backup file changes shape. List a new store in `ADDED_IN`, so older backup files still open.

## Sessions

- Only one session exists at a time. Leaving its page or the app pauses it.
- A session ended early is saved as not completed, and only after 60 real seconds. Its time counts; the session count and streak do not.
- A session cut off by Android is saved the same way at the next start.

## Wellness content

- Every tool needs an entry in `docs/EVIDENCE.md` before its text is written: reason, evidence, limits, precautions, references that were opened.
- The app describes what was recorded. It gives no diagnosis or risk score.
- `mentionsSelfHarm` only shows the help text sooner. Its result is never stored.

## Tests

`npm run test:unit` needs only Node 22. `npm run test:browser` needs Playwright and Chromium.
