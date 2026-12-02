# Deployment steps (browser task — same as BharosaKaj / NASIBA GLOBAL)

Code is complete and locally tested (57/57 e2e checks). The remaining steps
need the owner's logged-in browser sessions (GitHub / Neon / Render), exactly
like the previous two sites. The GitHub connector app cannot create new
repositories (403 "Resource not accessible by integration"), so step 1 must
happen in the browser; after the empty repo exists, files can be pushed with
the connector's push-files from `~/workspace/pawnan-jubo-songho-app/`.

1. **GitHub** — create a new PUBLIC repository named `pawnan-jubo-songho`
   under `huntar009007-ops` (empty — no README). Then push all files from
   `~/workspace/pawnan-jubo-songho-app/` (exclude `node_modules/` and
   `data/`; a local git commit is already prepared). Expected result:
   https://github.com/huntar009007-ops/pawnan-jubo-songho
2. **Neon** — create a free project named `pawnan-jubo-songho` (Singapore
   region, like nasiba-global) and copy the POOLED connection string.
3. **Render** — New Web Service → connect the `pawnan-jubo-songho` repo →
   plan: **Free** (never enter card details) → build `npm install`, start
   `npm start` (render.yaml already declares this) → env vars:
   - `DATABASE_URL` = the Neon pooled string from step 2
   - `ADMIN_MOBILE` = `01608728827` (the owner's club-admin login mobile)
   - `SESSION_SECRET` = let Render generate it (render.yaml does)
   - `NODE_ENV` = `production`
4. Wait for the first deploy to go live, then open
   **https://pawnan-jubo-songho.onrender.com** and verify the landing loads
   (logo, PAWNAN JUBO SONGHO, PPL announcement, gallery). Free-tier cold
   start can take ~50s.
5. Do NOT create any test accounts on production — the owner registers
   himself first (with the ADMIN_MOBILE number above) so he becomes admin;
   real members register themselves after that.
