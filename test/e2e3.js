'use strict';
/** End-to-end checks for VIP showcase members: admin adds showcase entries
 *  with/without VIP, VIP sorts first and is flagged, member cannot toggle,
 *  admin toggle flips the flag. Throwaway SQLite DB, own port. */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = 3212;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_FILE = path.join(__dirname, '..', 'data', 'pawnan.db');
let passed = 0, failed = 0;

function check(name, cond) {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; console.log('  ✗', name); }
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
    env: { ...process.env, PORT: String(PORT), ADMIN_MOBILE: '01608728827', SESSION_SECRET: 'test-secret' },
    stdio: 'ignore',
  });
  try {
    await waitUp();
    let r = await call('POST', '/api/register', { body: { name: 'Nasir Hossen', mobile: '01608728827', password: 'secret2', address: 'পাওনান', roleInClub: 'অ্যাডমিন' } });
    const adminToken = r.data.token;
    check('admin registered', !!adminToken);
    r = await call('POST', '/api/register', { body: { name: 'সদস্য এ', mobile: '01711111111', password: 'secret1', address: 'পাওনান', roleInClub: 'সদস্য' } });
    const memberToken = r.data.token;
    check('member registered', !!memberToken);

    r = await call('POST', '/api/admin/showcase', { token: adminToken, body: { name: 'সাধারণ সদস্য', roleLabel: 'সদস্য, পাওনান যুব সংঘ' } });
    check('admin adds normal showcase member', r.status === 200 && !!r.data.id);
    const normalId = r.data.id;
    r = await call('POST', '/api/admin/showcase', { token: adminToken, body: { name: 'সভাপতি সাহেব', roleLabel: 'সভাপতি', vip: true } });
    check('admin adds VIP showcase member', r.status === 200 && !!r.data.id);
    const vipId = r.data.id;

    r = await call('GET', '/api/showcase');
    check('showcase has 2 members', r.data.members && r.data.members.length === 2);
    check('VIP sorts first', r.data.members[0].id === vipId && r.data.members[0].vip === true);
    check('normal member vip=false', r.data.members[1].id === normalId && r.data.members[1].vip === false);

    r = await call('POST', `/api/admin/showcase/${normalId}/vip`, { token: memberToken, body: { vip: true } });
    check('member cannot toggle VIP (403)', r.status === 403);

    r = await call('POST', `/api/admin/showcase/${normalId}/vip`, { token: adminToken, body: { vip: true } });
    check('admin toggles VIP on', r.status === 200 && r.data.vip === true);
    r = await call('GET', '/api/showcase');
    check('toggle reflected in list', r.data.members.find((m) => m.id === normalId).vip === true);

    r = await call('POST', `/api/admin/showcase/${normalId}/vip`, { token: adminToken, body: { vip: false } });
    check('admin toggles VIP off', r.status === 200 && r.data.vip === false);

    r = await call('POST', '/api/admin/showcase/nope/vip', { token: adminToken, body: { vip: true } });
    check('toggle missing member 404', r.status === 404);

    // --- Role (ভূমিকা) permissions: only the admin assigns roles ---
    r = await call('POST', '/api/register', { body: { name: 'সদস্য বি', mobile: '01722222222', password: 'secret1', address: 'পাওনান', roleInClub: 'সভাপতি' } });
    const member2Token = r.data.token; const member2Id = r.data.user && r.data.user.id;
    check('second member registered', !!member2Token && !!member2Id);
    r = await call('GET', '/api/members/' + member2Id, { token: adminToken });
    check('registration role forced to সদস্য', r.data.member && r.data.member.roleInClub === 'সদস্য');
    r = await call('PUT', '/api/me', { token: member2Token, body: { roleInClub: 'সভাপতি' } });
    r = await call('GET', '/api/members/' + member2Id, { token: adminToken });
    check('member self-update cannot change own role', r.data.member && r.data.member.roleInClub === 'সদস্য');
    r = await call('POST', '/api/admin/members/' + member2Id + '/role', { token: member2Token, body: { roleInClub: 'ক্যাশিয়ার' } });
    check('member cannot use admin role endpoint (403)', r.status === 403);
    r = await call('POST', '/api/admin/members/' + member2Id + '/role', { token: adminToken, body: { roleInClub: 'ক্যাশিয়ার' } });
    check('admin sets member role', r.status === 200 && r.data.roleInClub === 'ক্যাশিয়ার');
    r = await call('GET', '/api/members/' + member2Id, { token: adminToken });
    check('new role reflected', r.data.member && r.data.member.roleInClub === 'ক্যাশিয়ার');
  } finally {
    srv.kill();
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
