# Aging Well: notes for Claude

A personal iPhone web app (movement, food, water, sleep) for its owner only, never for distribution. It should feel like a helpful assistant that keeps small habits on track, not a streak game.

**This repo is public.** No personal or health details, meal plans, logs, server address or passcode in any file or commit. `*.private.txt` is gitignored.

## Basics
- Plain HTML/CSS/JS, no build step. Live: https://jgruender.github.io/aging-well/ (GitHub Pages from `main`).
- Logic lives in small modules that run in Node and the browser (`plan`, `meals`, `schedule`, `sleep`, `hydration`, `weekly`, `reminders`); `app.js` is the screens.
- Tests: `node --test *.test.js`.
- State is in localStorage `calisthenics.v3` (old name, keep it: renaming loses data). Reminder settings are in `aw.reminders`, outside backups.

## Publishing
- Bump `VERSION` in `app.js` and `CACHE` in `sw.js` together. New JS files go in `sw.js` FILES and `index.html`.
- Run tests, check the change at 375x812 in the browser, commit, push, then confirm the live `sw.js` shows the new number.
- On the phone: Settings → Get the latest version.
- For a local preview, add a `python -m http.server` entry to `.claude/launch.json`. Clear the service worker and storage afterwards.

## Reminders
- The phone builds today's and tomorrow's reminders and syncs them to a Cloudflare Worker (`worker/worker.mjs`, setup in `worker/README.md`). Text stays generic.
- A Worker change does not deploy by pushing: the owner pastes it into Cloudflare.
- Stay on the free plan. Never save to storage on every cron tick (1,000 saves a day).
- Keys are in `worker/vapid.private.txt`, local only.

## Style
- Brevity in all app text. Each area has its own colour (Move green, Eat amber, Drink/Week blue, Sleep violet).

## Open
- Confirm a scheduled reminder arrives with the app closed.
- Meal plan from the nutritionist: convert to the app's paste format (stays on the phone).
- Assumed, to confirm: dinner 5:00pm outside Mon/Tue; morning reminder at planned wake time.
- Possible tidy-ups: remove `mockup-today.html`; duplicate "Drinks today" title on Eat; Walk or dance form and check-in not restyled.
- Never checked on the iPhone: beeps, screen staying awake, offline use, video import.
