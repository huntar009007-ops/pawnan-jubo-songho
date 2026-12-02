# পাওনান যুব সংঘ — PAWNAN JUBO SONGHO

Standalone public website version of the পাওনান যুব সংঘ club member app
(a local youth club in Pawnan, Hatipara, Bongkhuri, Manikganj Sadar).
Same free stack as NASIBA GLOBAL / BharosaKaj: Node + Express, Neon
Postgres in production (SQLite locally), Render free hosting — $0, no card.

## What works
- **Public landing** — club name PAWNAN JUBO SONGHO (Bengali name below),
  club logo, team-photo banner, the 16 December Pawnan Premier League (PPL)
  announcement (সবাই আমন্ত্রিত), an about section (cricket, football, food
  help, standing beside people, blood donation) and a 7-photo gallery.
- **Accounts** — real registration + login with mobile number + password
  (PBKDF2-hashed). Name, mobile, address, role in club, optional profile
  photo (set at registration, changeable later from Edit Profile).
- **Member list — login only.** The owner explicitly decided registration
  is required: the list, profiles, notices, chat, fund and invites are all
  behind login. Logged-in members can search the list and open profiles
  (photo, name, role, address, mobile, join date).
- **Sole admin** — the account registered with the owner's club-admin
  mobile number (supplied to the server via the `ADMIN_MOBILE` env var,
  never hard-coded) is the only admin, enforced server-side on every
  request. There is no admin-promotion path. The site starts empty; the
  owner registers himself with his own password — no seeded accounts,
  no fake roster.
- **Notice board** — all members read; only the admin posts/edits/deletes.
- **Group chat** — logged-in members; each deletes only their own
  messages, the admin can delete any.
- **Invite a friend** — name + mobile, with a copyable Bengali invitation
  message containing the site's own URL; the list shows who has joined.
- **Fund accounts (ফান্ডের হিসাব)** — everyone views, only the admin
  adds/edits/deletes; total collected at the top.
- **আসা-যাওয়া (admin only)** — registrations, logins and logouts with
  times, plus each member's join date and last login. The admin can also
  remove a member (never himself).
- **Security** — hashed passwords, per-IP login lockout (10 failed tries
  = 15 minutes), security headers, session tokens.

## Run locally
```bash
npm install
ADMIN_MOBILE=<admin mobile> SESSION_SECRET=anylongstring node server/index.js
# open http://localhost:3000
```

## Deploy (GitHub → Neon → Render)
1. Push this repo to GitHub.
2. Create a free Neon project, copy its pooled Postgres connection string.
3. On Render: New Web Service from the repo (build `npm install`, start
   `npm start`), set env vars `DATABASE_URL` (Neon string), `ADMIN_MOBILE`
   (the owner's club-admin mobile number) and `SESSION_SECRET` (random —
   or let render.yaml generate it). Free plan — never enter card details.
4. Open the `*.onrender.com` URL. Note: the free instance sleeps when
   idle; the first visit can take ~1 minute.

## Tests
```bash
npm run test:e2e   # spawns the server on a test port with a throwaway DB — 57 checks
```
