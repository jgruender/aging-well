# Reminder server setup (about 10 minutes, free, no card)

The phone can't wake itself up on iPhone, so a tiny free server sends the nudges. It only ever holds reminder times and generic words like "Lunch" and "Time for bed".

1. Make a free account at cloudflare.com.
2. **Workers & Pages → Create → Worker.** Name it `aging-well-reminders`, tap Deploy, then **Edit code**. Replace everything with the contents of `worker/worker.mjs` from this repo, then Deploy.
3. **Storage & databases → KV → Create** a namespace called `aging-well`.
4. Back in the Worker: **Settings → Bindings → Add → KV namespace.** Variable name `KV`, pick `aging-well`.
5. **Settings → Variables and secrets → Add** (type Secret) these four:
   - `APP_KEY`: a passcode you make up. You'll type it into the app.
   - `VAPID_PUBLIC` and `VAPID_PRIVATE`: both are in `worker/vapid.private.txt` on your computer (never uploaded to GitHub).
   - `VAPID_SUBJECT`: `mailto:` plus your email.
6. **Settings → Trigger events → Cron triggers → Add** `* * * * *` (every minute).
7. Copy the worker's address (ends in `workers.dev`).
8. On the iPhone: add Aging Well to the Home Screen and open it from there. **Settings → Reminders:** paste the address and passcode, tap **Turn on**, allow notifications. A test reminder arrives.

If `vapid.private.txt` is lost, run `node tools/make-vapid.mjs` and tell Claude: the public key inside the app must be replaced to match.
