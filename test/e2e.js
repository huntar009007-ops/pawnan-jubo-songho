'use strict';
/** End-to-end checks for the পাওনান যুব সংঘ club app.
 *  Spawns the server on a test port with a throwaway SQLite DB and walks
 *  the real API: public landing, registration, login, member-list gating,
 *  the sole-admin rule, notices, chat, invites, fund and activity. */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = 3210;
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

    /* --- public landing --- */
    const home = await fetch(BASE + '/');
    const html = await home.text();
    check('landing loads (200)', home.status === 200);
    check('landing shows PAWNAN JUBO SONGHO', html.includes('PAWNAN') && html.includes('JUBO SONGHO'));
    check('landing shows Bengali name', html.includes('পাওনান যুব সংঘ'));
    check('landing has PPL announcement + সবাই আমন্ত্রিত', html.includes('পাওনান প্রিমিয়ার লিগ') && html.includes('সবাই আমন্ত্রিত'));
    check('landing has NO "Est. 2020"', !html.includes('Est. 2020') && !html.includes('EST. 2020'));
    const logo = await fetch(BASE + '/logo.jpg');
    check('logo serves', logo.status === 200);
    const gal = await fetch(BASE + '/gallery-7.jpg');
    check('gallery photo serves', gal.status === 200);

    /* --- gating before login --- */
    let r = await call('GET', '/api/members');
    check('member list blocked without login (401)', r.status === 401);
    r = await call('GET', '/api/notices');
    check('notices blocked without login (401)', r.status === 401);
    r = await call('GET', '/api/fund');
    check('fund blocked without login (401)', r.status === 401);
    r = await call('GET', '/api/admin/activity');
    check('activity blocked without login (401)', r.status === 401);

    /* --- registration: a normal member first --- */
    r = await call('POST', '/api/register', { body: { name: 'করিম উদ্দিন', mobile: '01711111111', password: 'secret1', address: 'পাওনান', roleInClub: 'খেলোয়াড়' } });
    check('member registers', r.status === 200 && !!r.data.token);
    const memberToken = r.data.token;
    check('normal member is NOT admin', r.data.user.isAdmin === false);

    /* --- the admin account (owner mobile) --- */
    r = await call('POST', '/api/register', { body: { name: 'Nasir Hossen', mobile: '01608728827', password: 'secret2', address: 'পাওনান', roleInClub: 'অ্যাডমিন' } });
    check('owner registers', r.status === 200 && !!r.data.token);
    const adminToken = r.data.token;
    check('owner mobile account IS admin', r.data.user.isAdmin === true);

    /* --- duplicate + validation --- */
    r = await call('POST', '/api/register', { body: { name: 'Dup', mobile: '01711111111', password: 'secret9' } });
    check('duplicate mobile rejected (400)', r.status === 400);
    r = await call('POST', '/api/register', { body: { name: 'Bad', mobile: '12345', password: 'secret9' } });
    check('invalid mobile rejected (400)', r.status === 400);
    r = await call('POST', '/api/register', { body: { name: 'Short', mobile: '01722222222', password: 'abc' } });
    check('short password rejected (400)', r.status === 400);

    /* --- login --- */
    r = await call('POST', '/api/login', { body: { mobile: '01711111111', password: 'wrong-pass' } });
    check('wrong password rejected (401)', r.status === 401);
    r = await call('POST', '/api/login', { body: { mobile: '01711111111', password: 'secret1' } });
    check('member logs in', r.status === 200 && !!r.data.token);

    /* --- member list after login --- */
    r = await call('GET', '/api/members', { token: memberToken });
    check('member list visible after login', r.status === 200 && r.data.members.length === 2);
    check('list hides mobile numbers', r.data.members.every((m) => m.mobile === undefined));
    const otherId = r.data.members.find((m) => m.name === 'Nasir Hossen').id;
    r = await call('GET', '/api/members/' + otherId, { token: memberToken });
    check('member profile opens with mobile + join date', r.status === 200 && r.data.member.mobile === '01608728827' && r.data.member.joinedAt > 0);

    /* --- profile photo + edit --- */
    const tinyPhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==';
    r = await call('POST', '/api/profile', { token: memberToken, body: { photoData: tinyPhoto, address: 'বংখুরী' } });
    check('profile photo + address update', r.status === 200 && r.data.user.photoData === tinyPhoto && r.data.user.address === 'বংখুরী');
    r = await call('POST', '/api/profile', { token: memberToken, body: { photoData: 'not-a-photo' } });
    check('invalid photo rejected (400)', r.status === 400);

    /* --- notices: member cannot post, admin can --- */
    r = await call('POST', '/api/notices', { token: memberToken, body: { title: 'X', body: 'Y' } });
    check('member cannot post notice (403)', r.status === 403);
    r = await call('POST', '/api/notices', { token: adminToken, body: { title: 'অনুশীলন ম্যাচ', body: 'শুক্রবার বিকেলে মাঠে আসুন' } });
    check('admin posts notice', r.status === 200 && !!r.data.notice.id);
    const noticeId = r.data.notice.id;
    r = await call('GET', '/api/notices', { token: memberToken });
    check('member reads notices', r.status === 200 && r.data.notices.length === 1);
    r = await call('DELETE', '/api/notices/' + noticeId, { token: memberToken });
    check('member cannot delete notice (403)', r.status === 403);
    r = await call('PUT', '/api/notices/' + noticeId, { token: adminToken, body: { title: 'অনুশীলন ম্যাচ (বদলি)', body: 'শনিবার বিকেলে মাঠে আসুন' } });
    check('admin edits notice', r.status === 200);
    r = await call('DELETE', '/api/notices/' + noticeId, { token: adminToken });
    check('admin deletes notice', r.status === 200);

    /* --- chat --- */
    r = await call('POST', '/api/chat', { token: memberToken, body: { text: 'আসসালামু আলাইকুম সবাইকে!' } });
    check('member posts chat message', r.status === 200);
    const msgId = r.data.messageId;
    r = await call('POST', '/api/chat', { token: adminToken, body: { text: 'ওয়ালাইকুম আসসালাম' } });
    check('admin posts chat message', r.status === 200);
    const adminMsgId = r.data.messageId;
    r = await call('GET', '/api/chat', { token: memberToken });
    check('chat lists both messages', r.status === 200 && r.data.messages.length === 2);
    r = await call('DELETE', '/api/chat/' + adminMsgId, { token: memberToken });
    check('member cannot delete admin message (403)', r.status === 403);
    r = await call('DELETE', '/api/chat/' + msgId, { token: adminToken });
    check('admin can delete any message', r.status === 200);
    r = await call('DELETE', '/api/chat/' + adminMsgId, { token: adminToken });
    check('admin deletes own message', r.status === 200);

    /* --- invites --- */
    r = await call('POST', '/api/invites', { token: memberToken, body: { name: 'রফিক', mobile: '01711111111' } });
    check('invite created', r.status === 200);
    r = await call('GET', '/api/invites', { token: memberToken });
    check('invite shows joined=true for registered mobile', r.status === 200 && r.data.invites[0].joined === true);
    r = await call('POST', '/api/invites', { token: memberToken, body: { name: 'সালাম', mobile: '01733333333' } });
    check('second invite created', r.status === 200);
    r = await call('GET', '/api/invites', { token: adminToken });
    check('unregistered invite shows joined=false', r.data.invites.find((i) => i.name === 'সালাম').joined === false);

    /* --- fund: member view-only, admin manages --- */
    r = await call('POST', '/api/fund', { token: memberToken, body: { memberName: 'করিম উদ্দিন', amountTaka: 500 } });
    check('member cannot add fund entry (403)', r.status === 403);
    r = await call('POST', '/api/fund', { token: adminToken, body: { memberName: 'করিম উদ্দিন', amountTaka: 500, entryDate: Date.now(), note: 'মাসিক চাঁদা' } });
    check('admin adds fund entry', r.status === 200);
    const fundId = r.data.entry.id;
    r = await call('POST', '/api/fund', { token: adminToken, body: { memberName: 'Nasir Hossen', amountTaka: 1000, entryDate: Date.now() } });
    check('admin adds second fund entry', r.status === 200);
    r = await call('GET', '/api/fund', { token: memberToken });
    check('member views fund + total 1500', r.status === 200 && r.data.totalTaka === 1500 && r.data.entries.length === 2);
    r = await call('PUT', '/api/fund/' + fundId, { token: adminToken, body: { amountTaka: 600 } });
    check('admin edits fund entry', r.status === 200);
    r = await call('GET', '/api/fund', { token: adminToken });
    check('fund total updates to 1600', r.data.totalTaka === 1600);
    r = await call('DELETE', '/api/fund/' + fundId, { token: memberToken });
    check('member cannot delete fund entry (403)', r.status === 403);
    r = await call('DELETE', '/api/fund/' + fundId, { token: adminToken });
    check('admin deletes fund entry', r.status === 200);

    /* --- admin activity view --- */
    r = await call('GET', '/api/admin/activity', { token: memberToken });
    check('member blocked from activity view (403)', r.status === 403);
    r = await call('GET', '/api/admin/activity', { token: adminToken });
    check('admin sees activity', r.status === 200 && r.data.members.length === 2 && r.data.events.some((e) => e.type === 'register') && r.data.events.some((e) => e.type === 'login'));
    check('activity shows last login', r.data.members.every((m) => m.lastLoginAt > 0));

    /* --- admin cannot be removed; member removal works --- */
    const adminId = r.data.members.find((m) => m.mobile === '01608728827').id;
    r = await call('DELETE', '/api/admin/members/' + adminId, { token: adminToken });
    check('admin cannot remove himself (400)', r.status === 400);
    r = await call('DELETE', '/api/admin/members/' + adminId, { token: memberToken });
    check('member cannot remove anyone (403)', r.status === 403);

    /* --- logout kills the session --- */
    r = await call('POST', '/api/logout', { token: memberToken });
    check('logout works', r.status === 200);
    r = await call('GET', '/api/members', { token: memberToken });
    check('old token rejected after logout (401)', r.status === 401);

    /* --- security headers --- */
    const hdrs = await fetch(BASE + '/');
    check('security headers present', hdrs.headers.get('x-content-type-options') === 'nosniff' && hdrs.headers.get('x-frame-options') === 'DENY');

    console.log(`\n${passed} passed, ${failed} failed`);
    if (failures.length) console.log('FAILED:', failures.join(' | '));
    process.exitCode = failed ? 1 : 0;
  } finally {
    srv.kill();
    fs.rmSync(DB_FILE, { force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
