'use strict';
/** End-to-end checks for the Style-2 member social features: bio,
 *  follow/unfollow, verified badge. Spawns the server on its own port
 *  with a throwaway SQLite DB (same file as e2e.js — suites run in
 *  sequence, each wipes it first). */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = 3211;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_FILE = path.join(__dirname, '..', 'data', 'pawnan.db');
let passed = 0, failed = 0;
const failures = [];

function check(name, cond) {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; failures.push(name); console.log('  ✗', name); }
}

async function call(method, p, { token, body } = {}) {
  const res = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function waitUp() {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(BASE + '/'); if (r.ok) return; } catch (_) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('server did not come up');
}

(async () => {
  fs.rmSync(DB_FILE, { force: true });
  const srv = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, PORT: String(PORT), SESSION_SECRET: 'test-secret', ADMIN_MOBILE: '01608728827' },
    stdio: 'pipe',
  });
  srv.stderr.on('data', (d) => process.stderr.write('[server] ' + d));
  try {
    await waitUp();

    /* --- three accounts: member A, member B, admin --- */
    let r = await call('POST', '/api/register', { body: { name: 'সদস্য এ', mobile: '01711111111', password: 'secret1', address: 'পাওনান', roleInClub: 'খেলোয়াড়' } });
    check('member A registers', r.status === 200 && !!r.data.token);
    const aToken = r.data.token;
    const aId = r.data.user.id;
    r = await call('POST', '/api/register', { body: { name: 'সদস্য বি', mobile: '01722222222', password: 'secret1', address: 'পাওনান', roleInClub: 'সদস্য' } });
    check('member B registers', r.status === 200 && !!r.data.token);
    const bToken = r.data.token;
    r = await call('POST', '/api/register', { body: { name: 'Nasir Hossen', mobile: '01608728827', password: 'secret2', address: 'পাওনান', roleInClub: 'অ্যাডমিন' } });
    check('admin registers', r.status === 200 && r.data.user.isAdmin === true);
    const adminToken = r.data.token;

    /* --- bio via PUT /api/me --- */
    r = await call('PUT', '/api/me', { token: aToken, body: { bio: 'ক্রিকেট ভালোবাসি, পাওনানের গর্ব' } });
    check('bio saves via PUT /api/me', r.status === 200 && r.data.user.bio === 'ক্রিকেট ভালোবাসি, পাওনানের গর্ব');
    r = await call('PUT', '/api/me', { token: aToken, body: { bio: 'x'.repeat(161) } });
    check('bio over 160 chars rejected (400)', r.status === 400);
    r = await call('GET', '/api/members', { token: bToken });
    const aInList = r.data.members.find((m) => m.id === aId);
    check('bio appears in member list', r.status === 200 && aInList.bio === 'ক্রিকেট ভালোবাসি, পাওনানের গর্ব');
    check('list carries verified=false + followersCount=0 + following=false',
      aInList.verified === false && aInList.followersCount === 0 && aInList.following === false);

    /* --- follow / unfollow --- */
    r = await call('POST', '/api/members/' + aId + '/follow', { token: aToken });
    check('cannot follow yourself (400)', r.status === 400);
    r = await call('POST', '/api/members/mem_missing/follow', { token: bToken });
    check('follow missing member (404)', r.status === 404);
    r = await call('POST', '/api/members/' + aId + '/follow');
    check('follow without login (401)', r.status === 401);
    r = await call('POST', '/api/members/' + aId + '/follow', { token: bToken });
    check('B follows A', r.status === 200 && r.data.following === true && r.data.followersCount === 1);
    r = await call('POST', '/api/members/' + aId + '/follow', { token: bToken });
    check('follow is idempotent (count stays 1)', r.status === 200 && r.data.followersCount === 1);
    r = await call('GET', '/api/members', { token: bToken });
    const aForB = r.data.members.find((m) => m.id === aId);
    check('list for B: A has followersCount=1, following=true', aForB.followersCount === 1 && aForB.following === true);
    r = await call('GET', '/api/members', { token: aToken });
    const aForA = r.data.members.find((m) => m.id === aId);
    check('list for A: own following=false', aForA.following === false && aForA.followersCount === 1);
    r = await call('GET', '/api/members/' + aId, { token: bToken });
    check('profile detail: bio + followersCount + following + verified fields',
      r.status === 200 && r.data.member.bio === 'ক্রিকেট ভালোবাসি, পাওনানের গর্ব'
      && r.data.member.followersCount === 1 && r.data.member.following === true && r.data.member.verified === false);
    r = await call('POST', '/api/members/' + aId + '/unfollow', { token: bToken });
    check('B unfollows A', r.status === 200 && r.data.following === false && r.data.followersCount === 0);
    r = await call('POST', '/api/members/' + aId + '/unfollow', { token: bToken });
    check('unfollow is idempotent (count stays 0)', r.status === 200 && r.data.followersCount === 0);

    /* --- verified: admin only --- */
    r = await call('POST', '/api/members/' + aId + '/verified', { token: bToken, body: { verified: true } });
    check('member cannot set verified (403)', r.status === 403);
    r = await call('POST', '/api/members/' + aId + '/verified', { token: adminToken, body: { verified: true } });
    check('admin sets verified on', r.status === 200 && r.data.verified === true);
    r = await call('GET', '/api/members/' + aId, { token: bToken });
    check('verified=true reflected in GET member', r.data.member.verified === true);
    r = await call('GET', '/api/members', { token: bToken });
    check('verified=true reflected in list', r.data.members.find((m) => m.id === aId).verified === true);
    r = await call('POST', '/api/members/' + aId + '/verified', { token: adminToken, body: { verified: false } });
    check('admin sets verified off', r.status === 200 && r.data.verified === false);
    r = await call('GET', '/api/members/' + aId, { token: adminToken });
    check('verified=false reflected in GET member', r.data.member.verified === false);

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failures.length) console.log('FAILED:', failures.join(' | '));
    process.exitCode = failed ? 1 : 0;
  } finally {
    srv.kill();
    fs.rmSync(DB_FILE, { force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
