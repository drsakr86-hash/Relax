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
- `js/noise.js`: makes the sound loops as samples (pure)
- `js/sound.js`: playing, mixes, sleep timer, sounds and sleep pages
- `js/sleep-log.js`: sleep log typed in by the user
- `js/insights.js`: the local suggestions and weekly summary: fixed rules (pure)
- `js/pages.js`: home, "المزيد", progress, habits, goals and profile
- `js/pwa.js`, `sw.js`, `manifest.webmanifest`: installing, offline use, updates
- `js/app.js`: helpers, navigation and start
- `fonts/`: Tajawal and Amiri, SIL Open Font License

## Data

- IndexedDB `serenmind`: `sessions`, `habitLogs` (one per day), `legacyProfiles`, `moods`, `entries` (daily, feel, worry, thought), `activities`, `habits`, `mixes`, `sleep` (one per night, by the morning's date), plus `meta` and `snapshots` for internal use.
- localStorage `sm_settings`: goals, targets, routines, favourites, session cues, precautions already read. `sm_active`: the running session, removed when it ends. `sm_drafts`: text not saved yet.
- Old keys `sm_u`, `sm_d_<username>`, `sm_lu`, `meditate_users`, `userdata_<username>` are read once and never changed or deleted. Passwords are not copied.
- Old sessions keep their advertised minutes, marked `legacy`, and are counted apart from real time.

To add a store: add its validator to `CLEANERS` in `model.js`, raise `DB_VERSION` in `store.js` and create it in `onupgradeneeded`. Raise `SCHEMA_VERSION` when a backup file changes shape. List a new store in `ADDED_IN`, so older backup files still open.

## Sessions

- Only one session exists at a time. Leaving its page or the app pauses it.
- A session ended early is saved as not completed, and only after 60 real seconds. Its time counts; the session count and streak do not.
- A session cut off by Android is saved the same way at the next start.

## Changing the app

- Run `npm run stamp` after changing any app file. It writes a new version into `sw.js`; without it, phones keep the old files. A test fails when it was forgotten.
- A new version waits until the user taps "تحديث". It replaces only the app's cached files, never records.
- To go back to a version without `sw.js`, do not just delete that file: phones would keep opening the saved copy. Publish a `sw.js` that deletes the `serenmind-` caches and calls `self.registration.unregister()`, and leave it there.
- The page has a content security policy: no inline scripts, no outside addresses.

## Wellness content

- Every tool needs an entry in `docs/EVIDENCE.md` before its text is written: reason, evidence, limits, precautions, references that were opened.
- The app describes what was recorded. It gives no diagnosis or risk score.
- A suggestion states the record it comes from. None may name an illness, judge, or lead to a breath hold.
- `mentionsSelfHarm` only shows the help text sooner. Its result is never stored.

## Tests

`npm run test:unit` needs only Node 22. `npm run test:browser` needs Playwright and Chromium.
