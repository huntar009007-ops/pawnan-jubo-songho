'use strict';
/**
 * পাওনান যুব সংঘ — PAWNAN JUBO SONGHO club member app (standalone website).
 *
 * Mirrors the club app Nasir uses inside Muse, on the same free stack as
 * NASIBA GLOBAL / BharosaKaj: Express + Neon Postgres (SQLite locally).
 *
 * Rules baked in here:
 * - Public landing for everyone; EVERYTHING member-related needs login.
 *   The member list is NEVER public (owner's explicit decision).
 * - SOLE ADMIN: the account whose mobile matches the ADMIN_MOBILE env var
 *   is the only admin, decided server-side on every request. There is no
 *   admin-promotion path.
 * - Passwords are PBKDF2-hashed; login locks per IP after 10 failed tries
 *   for 15 minutes; security headers on every response.
 * - The site starts EMPTY — real members register themselves. No seeded
 *   roster, no seeded admin account (the owner registers himself).
 */
const path = require('path');
const express = require('express');
const db = require('./db');
const sec = require('./security');

/* Sole admin: the member account whose mobile matches ADMIN_MOBILE
   (set as an env var on the host; never hard-coded in this public repo). */
const ADMIN_MOBILE = process.env.ADMIN_MOBILE || '';
const SESSION_TTL = 30 * 24 * 3600 * 1000;
const MAX_PHOTO_CHARS = 900000; // ~512px JPEG data URL, with headroom

const app = express();
app.use(express.json({ limit: '5mb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

/* Brute-force guard for user logins: max 10 failed tries per IP per 15 min. */
const loginFails = new Map();
const now = () => Date.now();
function loginBlocked(req) {
  const rec = loginFails.get(req.ip);
  return rec && rec.until > now();
}
function loginFailed(req) {
  const rec = loginFails.get(req.ip) || { count: 0, until: 0 };
  rec.count += 1;
  if (rec.count >= 10) { rec.until = now() + 15 * 60 * 1000; rec.count = 0; }
  loginFails.set(req.ip, rec);
}
function loginSucceeded(req) { loginFails.delete(req.ip); }

app.use(express.static(path.join(__dirname, '..', 'public')));

const fail = (res, code, en, bn) => res.status(code).json({ ok: false, error: { en, bn } });
const ok = (res, data) => res.json({ ok: true, ...data });
const wrap = (fn) => async (req, res) => { try { await fn(req, res); } catch (e) { console.error(e); fail(res, 500, 'Server error', 'সার্ভার সমস্যা'); } };

const isAdminMember = (m) => !!m && m.mobile === ADMIN_MOBILE;

function publicMember(m, { withMobile = false } = {}) {
  if (!m) return null;
  const out = {
    id: m.id, name: m.name, address: m.address, roleInClub: m.role_in_club,
    photoData: m.photo_data || '', bio: m.bio || '', verified: Number(m.verified) === 1,
    isAdmin: isAdminMember(m), blocked: Number(m.blocked) === 1,
    joinedAt: Number(m.created_at),
  };
  if (withMobile) out.mobile = m.mobile;
  return out;
}

async function logActivity(userId, type) {
  await db.q('INSERT INTO activity_events (id, user_id, type, created_at) VALUES (?, ?, ?, ?)',
    [sec.uid('act_'), userId, type, now()]);
}

async function userFromReq(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const s = await db.one('SELECT * FROM sessions WHERE token = ?', [token]);
  if (!s || Number(s.expires_at) < now()) return null;
  const m = await db.one('SELECT * FROM members WHERE id = ?', [s.user_id]);
  if (!m || Number(m.blocked) === 1) return null;
  return m;
}
async function requireAuth(req, res, next) {
  const u = await userFromReq(req);
  if (!u) return fail(res, 401, 'Please log in first', 'আগে লগইন করুন');
  req.user = u;
  next();
}
function requireAdmin(req, res, next) {
  if (!isAdminMember(req.user)) return fail(res, 403, 'Admin only', 'শুধু অ্যাডমিনের জন্য');
  next();
}
async function newSession(userId) {
  const token = sec.makeToken();
  await db.q('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    [token, userId, now(), now() + SESSION_TTL]);
  return token;
}
function validPhoto(p) {
  return typeof p === 'string' && p.length <= MAX_PHOTO_CHARS && (p === '' || p.startsWith('data:image/'));
}

/* ------------------------------------------------------------------ auth */
app.post('/api/register', wrap(async (req, res) => {
  const { name, mobile, password, address = '', photoData = '', bio = '' } = req.body || {};
  if (!name || !mobile || !password) return fail(res, 400, 'Name, mobile and password are required', 'নাম, মোবাইল ও পাসওয়ার্ড লাগবে');
  if (String(password).length < 6) return fail(res, 400, 'Password must be at least 6 characters', 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে');
  if (!/^01[3-9]\d{8}$/.test(String(mobile))) return fail(res, 400, 'Enter a valid Bangladeshi mobile number', 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন');
  if (!validPhoto(photoData)) return fail(res, 400, 'Invalid photo', 'ছবিটি সঠিক নয়');
  if (String(bio || '').length > 160) return fail(res, 400, 'Bio is too long (max 160 characters)', 'বায়ো অনেক বড় (সর্বোচ্চ ১৬০ অক্ষর)');
  if (await db.one('SELECT id FROM members WHERE mobile = ?', [mobile]))
    return fail(res, 400, 'An account with this mobile already exists — please log in', 'এই মোবাইল দিয়ে আগেই অ্যাকাউন্ট আছে — লগইন করুন');
  const salt = sec.makeSalt();
  const id = sec.uid('mem_');
  await db.q('INSERT INTO members (id, name, mobile, pass_salt, pass_hash, address, role_in_club, photo_data, bio, last_login_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, String(name).trim(), mobile, salt, sec.hashSecret(password, salt), String(address || ''), 'সদস্য', photoData || '', String(bio || ''), now(), now()]);
  await logActivity(id, 'register');
  await logActivity(id, 'login');
  const m = await db.one('SELECT * FROM members WHERE id = ?', [id]);
  ok(res, { token: await newSession(id), user: publicMember(m, { withMobile: true }) });
}));

app.post('/api/login', wrap(async (req, res) => {
  const { mobile, password } = req.body || {};
  if (loginBlocked(req)) return fail(res, 429, 'Too many failed attempts — try again in 15 minutes', 'অনেকবার ভুল চেষ্টা — ১৫ মিনিট পরে আবার চেষ্টা করুন');
  const m = await db.one('SELECT * FROM members WHERE mobile = ?', [String(mobile || '')]);
  if (!m || !sec.verifySecret(password || '', m.pass_salt, m.pass_hash)) {
    loginFailed(req);
    return fail(res, 401, 'Wrong mobile number or password', 'মোবাইল নম্বর বা পাসওয়ার্ড ভুল');
  }
  if (Number(m.blocked) === 1) return fail(res, 403, 'Your account has been blocked by the admin', 'আপনার অ্যাকাউন্ট অ্যাডমিন ব্লক করেছেন — অ্যাডমিনের সাথে যোগাযোগ করুন');
  loginSucceeded(req);
  await db.q('UPDATE members SET last_login_at = ? WHERE id = ?', [now(), m.id]);
  await logActivity(m.id, 'login');
  ok(res, { token: await newSession(m.id), user: publicMember(m, { withMobile: true }) });
}));

app.post('/api/logout', requireAuth, wrap(async (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  await db.q('DELETE FROM sessions WHERE token = ?', [token]);
  await logActivity(req.user.id, 'logout');
  ok(res, {});
}));

app.get('/api/me', requireAuth, wrap(async (req, res) => ok(res, { user: publicMember(req.user, { withMobile: true }) })));

app.post('/api/profile', requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const photo = b.photoData !== undefined ? b.photoData : req.user.photo_data;
  if (!validPhoto(photo || '')) return fail(res, 400, 'Invalid photo', 'ছবিটি সঠিক নয়');
  const bio = b.bio !== undefined ? String(b.bio) : (req.user.bio || '');
  if (bio.length > 160) return fail(res, 400, 'Bio is too long (max 160 characters)', 'বায়ো অনেক বড় (সর্বোচ্চ ১৬০ অক্ষর)');
  await db.q('UPDATE members SET name = ?, address = ?, role_in_club = ?, photo_data = ?, bio = ? WHERE id = ?',
    [String(b.name || req.user.name).trim(), b.address !== undefined ? String(b.address) : req.user.address,
     (isAdminMember(req.user) && b.roleInClub !== undefined) ? String(b.roleInClub) : req.user.role_in_club, photo || '', bio, req.user.id]);
  if (b.newPassword) {
    if (!sec.verifySecret(b.currentPassword || '', req.user.pass_salt, req.user.pass_hash))
      return fail(res, 401, 'Current password is wrong', 'বর্তমান পাসওয়ার্ড ভুল');
    if (String(b.newPassword).length < 6) return fail(res, 400, 'Password must be at least 6 characters', 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে');
    const salt = sec.makeSalt();
    await db.q('UPDATE members SET pass_salt = ?, pass_hash = ? WHERE id = ?', [salt, sec.hashSecret(b.newPassword, salt), req.user.id]);
  }
  ok(res, { user: publicMember(await db.one('SELECT * FROM members WHERE id = ?', [req.user.id]), { withMobile: true }) });
}));

/* Update own profile (name, address, role, photo, bio). */
app.put('/api/me', requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const photo = b.photoData !== undefined ? b.photoData : req.user.photo_data;
  if (!validPhoto(photo || '')) return fail(res, 400, 'Invalid photo', 'ছবিটি সঠিক নয়');
  const bio = b.bio !== undefined ? String(b.bio) : (req.user.bio || '');
  if (bio.length > 160) return fail(res, 400, 'Bio is too long (max 160 characters)', 'বায়ো অনেক বড় (সর্বোচ্চ ১৬০ অক্ষর)');
  await db.q('UPDATE members SET name = ?, address = ?, role_in_club = ?, photo_data = ?, bio = ? WHERE id = ?',
    [String(b.name || req.user.name).trim(), b.address !== undefined ? String(b.address) : req.user.address,
     (isAdminMember(req.user) && b.roleInClub !== undefined) ? String(b.roleInClub) : req.user.role_in_club, photo || '', bio, req.user.id]);
  ok(res, { user: publicMember(await db.one('SELECT * FROM members WHERE id = ?', [req.user.id]), { withMobile: true }) });
}));

/* --------------------------------------------------------------- members */
/* Follow graph in one pass: followersCount per member + the set of members
   the viewer follows. Club-sized data, so plain JS maps are fine. */
async function socialStats(viewerId) {
  const rows = await db.q('SELECT member_id, follower_id FROM follows');
  const counts = new Map();
  const following = new Set();
  for (const r of rows) {
    counts.set(r.member_id, (counts.get(r.member_id) || 0) + 1);
    if (viewerId && r.follower_id === viewerId) following.add(r.member_id);
  }
  return { counts, following };
}
function memberView(m, stats) {
  const out = publicMember(m);
  out.followersCount = stats.counts.get(m.id) || 0;
  out.following = stats.following.has(m.id);
  return out;
}

app.get('/api/members', requireAuth, wrap(async (req, res) => {
  const rows = await db.q('SELECT * FROM members ORDER BY created_at DESC');
  const stats = await socialStats(req.user.id);
  ok(res, { members: rows.map((m) => memberView(m, stats)) });
}));

app.get('/api/members/:id', requireAuth, wrap(async (req, res) => {
  const m = await db.one('SELECT * FROM members WHERE id = ?', [req.params.id]);
  if (!m) return fail(res, 404, 'Member not found', 'সদস্য পাওয়া যায়নি');
  const stats = await socialStats(req.user.id);
  const out = memberView(m, stats);
  out.mobile = m.mobile;
  ok(res, { member: out });
}));

app.post('/api/members/:id/follow', requireAuth, wrap(async (req, res) => {
  const m = await db.one('SELECT * FROM members WHERE id = ?', [req.params.id]);
  if (!m) return fail(res, 404, 'Member not found', 'সদস্য পাওয়া যায়নি');
  if (m.id === req.user.id) return fail(res, 400, 'You cannot follow yourself', 'নিজেকে ফলো করা যাবে না');
  const existing = await db.one('SELECT member_id FROM follows WHERE member_id = ? AND follower_id = ?', [m.id, req.user.id]);
  if (!existing) await db.q('INSERT INTO follows (member_id, follower_id, created_at) VALUES (?, ?, ?)', [m.id, req.user.id, now()]);
  const c = await db.one('SELECT COUNT(*) AS n FROM follows WHERE member_id = ?', [m.id]);
  ok(res, { followersCount: Number(c.n), following: true });
}));

app.post('/api/members/:id/unfollow', requireAuth, wrap(async (req, res) => {
  const m = await db.one('SELECT * FROM members WHERE id = ?', [req.params.id]);
  if (!m) return fail(res, 404, 'Member not found', 'সদস্য পাওয়া যায়নি');
  if (m.id === req.user.id) return fail(res, 400, 'You cannot follow yourself', 'নিজেকে ফলো করা যাবে না');
  await db.q('DELETE FROM follows WHERE member_id = ? AND follower_id = ?', [m.id, req.user.id]);
  const c = await db.one('SELECT COUNT(*) AS n FROM follows WHERE member_id = ?', [m.id]);
  ok(res, { followersCount: Number(c.n), following: false });
}));

/* Admin only: mark/unmark a member as verified (gold badge). */
app.post('/api/members/:id/verified', requireAuth, requireAdmin, wrap(async (req, res) => {
  const m = await db.one('SELECT * FROM members WHERE id = ?', [req.params.id]);
  if (!m) return fail(res, 404, 'Member not found', 'সদস্য পাওয়া যায়নি');
  const v = (req.body || {}).verified ? 1 : 0;
  await db.q('UPDATE members SET verified = ? WHERE id = ?', [v, m.id]);
  ok(res, { verified: v === 1 });
}));

/* --------------------------------------------------------------- notices */
function noticeView(n, authorName) {
  return {
    id: n.id, title: n.title, body: n.body, photoData: n.photo_data || '',
    authorName: authorName || '', createdAt: Number(n.created_at), updatedAt: Number(n.updated_at),
  };
}
app.get('/api/notices', requireAuth, wrap(async (req, res) => {
  const rows = await db.q('SELECT n.*, m.name AS author_name FROM notices n LEFT JOIN members m ON m.id = n.created_by ORDER BY n.created_at DESC LIMIT 100');
  ok(res, { notices: rows.map((n) => noticeView(n, n.author_name)) });
}));
app.post('/api/notices', requireAuth, requireAdmin, wrap(async (req, res) => {
  const { title, body, photoData = '' } = req.body || {};
  if (!title || !body) return fail(res, 400, 'Title and text are required', 'শিরোনাম ও লেখা লাগবে');
  if (!validPhoto(photoData)) return fail(res, 400, 'Invalid photo', 'ছবিটি সঠিক নয়');
  const id = sec.uid('ntc_');
  await db.q('INSERT INTO notices (id, title, body, photo_data, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, String(title), String(body), photoData || '', req.user.id, now(), now()]);
  ok(res, { notice: noticeView(await db.one('SELECT * FROM notices WHERE id = ?', [id]), req.user.name) });
}));
app.put('/api/notices/:id', requireAuth, requireAdmin, wrap(async (req, res) => {
  const n = await db.one('SELECT * FROM notices WHERE id = ?', [req.params.id]);
  if (!n) return fail(res, 404, 'Notice not found', 'নোটিশ পাওয়া যায়নি');
  const b = req.body || {};
  const photo = b.photoData !== undefined ? b.photoData : n.photo_data;
  if (!validPhoto(photo || '')) return fail(res, 400, 'Invalid photo', 'ছবিটি সঠিক নয়');
  await db.q('UPDATE notices SET title = ?, body = ?, photo_data = ?, updated_at = ? WHERE id = ?',
    [String(b.title || n.title), String(b.body || n.body), photo || '', now(), n.id]);
  ok(res, {});
}));
app.delete('/api/notices/:id', requireAuth, requireAdmin, wrap(async (req, res) => {
  await db.q('DELETE FROM notices WHERE id = ?', [req.params.id]);
  ok(res, {});
}));

/* ------------------------------------------------------------------ chat */
app.get('/api/chat', requireAuth, wrap(async (req, res) => {
  const rows = await db.q('SELECT c.*, m.name AS author_name, m.photo_data AS author_photo FROM chat_messages c JOIN members m ON m.id = c.user_id ORDER BY c.created_at DESC LIMIT 200');
  ok(res, {
    messages: rows.reverse().map((c) => ({
      id: c.id, userId: c.user_id, authorName: c.author_name, authorPhoto: c.author_photo || '',
      text: c.text, createdAt: Number(c.created_at), mine: c.user_id === req.user.id,
      canDelete: c.user_id === req.user.id || isAdminMember(req.user),
    })),
  });
}));
app.post('/api/chat', requireAuth, wrap(async (req, res) => {
  const text = String((req.body || {}).text || '').trim();
  if (!text) return fail(res, 400, 'Write a message first', 'আগে মেসেজ লিখুন');
  if (text.length > 2000) return fail(res, 400, 'Message is too long', 'মেসেজ অনেক বড়');
  const id = sec.uid('msg_');
  await db.q('INSERT INTO chat_messages (id, user_id, text, created_at) VALUES (?, ?, ?, ?)', [id, req.user.id, text, now()]);
  ok(res, { messageId: id });
}));
app.delete('/api/chat/:id', requireAuth, wrap(async (req, res) => {
  const c = await db.one('SELECT * FROM chat_messages WHERE id = ?', [req.params.id]);
  if (!c) return fail(res, 404, 'Message not found', 'মেসেজ পাওয়া যায়নি');
  if (c.user_id !== req.user.id && !isAdminMember(req.user)) return fail(res, 403, 'You can delete only your own messages', 'শুধু নিজের মেসেজ মুছতে পারবেন');
  await db.q('DELETE FROM chat_messages WHERE id = ?', [c.id]);
  ok(res, {});
}));

/* --------------------------------------------------------------- invites */
app.get('/api/invites', requireAuth, wrap(async (req, res) => {
  const rows = await db.q('SELECT i.*, m.name AS inviter_name FROM invites i JOIN members m ON m.id = i.inviter_id ORDER BY i.created_at DESC LIMIT 200');
  const out = [];
  for (const i of rows) {
    const joined = await db.one('SELECT id FROM members WHERE mobile = ?', [i.mobile]);
    out.push({ id: i.id, name: i.name, mobile: i.mobile, inviterName: i.inviter_name, joined: !!joined, createdAt: Number(i.created_at) });
  }
  ok(res, { invites: out });
}));
app.post('/api/invites', requireAuth, wrap(async (req, res) => {
  const { name, mobile } = req.body || {};
  if (!name || !mobile) return fail(res, 400, 'Friend name and mobile are required', 'বন্ধুর নাম ও মোবাইল লাগবে');
  if (!/^01[3-9]\d{8}$/.test(String(mobile))) return fail(res, 400, 'Enter a valid Bangladeshi mobile number', 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন');
  const id = sec.uid('inv_');
  await db.q('INSERT INTO invites (id, inviter_id, name, mobile, created_at) VALUES (?, ?, ?, ?, ?)',
    [id, req.user.id, String(name).trim(), mobile, now()]);
  ok(res, { inviteId: id });
}));

/* ------------------------------------------------------------------ fund */
function fundView(f) {
  return {
    id: f.id, memberName: f.member_name, amountTaka: Number(f.amount_taka),
    entryDate: Number(f.entry_date), note: f.note || '', createdAt: Number(f.created_at),
    kind: f.kind === 'out' ? 'out' : 'in',
  };
}
async function fundTotals() {
  const ti = await db.one("SELECT COALESCE(SUM(amount_taka), 0) AS s FROM fund_entries WHERE kind = 'in'");
  const to = await db.one("SELECT COALESCE(SUM(amount_taka), 0) AS s FROM fund_entries WHERE kind = 'out'");
  const totalIn = Number(ti.s), totalOut = Number(to.s);
  return { totalIn, totalOut, balance: totalIn - totalOut };
}
app.get('/api/fund', requireAuth, wrap(async (req, res) => {
  const rows = await db.q('SELECT * FROM fund_entries ORDER BY entry_date DESC, created_at DESC LIMIT 500');
  const t = await fundTotals();
  ok(res, { entries: rows.map(fundView), totalTaka: t.totalIn, totalIn: t.totalIn, totalOut: t.totalOut, balance: t.balance });
}));
app.get('/api/public/fund', wrap(async (req, res) => {
  const rows = await db.q('SELECT * FROM fund_entries ORDER BY entry_date DESC, created_at DESC LIMIT 500');
  const t = await fundTotals();
  ok(res, { entries: rows.map(fundView), totalIn: t.totalIn, totalOut: t.totalOut, balance: t.balance });
}));
app.post('/api/fund', requireAuth, requireAdmin, wrap(async (req, res) => {
  const { memberName, amountTaka, entryDate, note = '', kind = 'in' } = req.body || {};
  const amount = Math.round(Number(amountTaka));
  if (!memberName || !amount || amount <= 0) return fail(res, 400, 'Member name and a valid amount are required', 'সদস্যের নাম ও সঠিক পরিমাণ লাগবে');
  const id = sec.uid('fnd_');
  await db.q('INSERT INTO fund_entries (id, member_name, amount_taka, entry_date, note, created_by, created_at, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, String(memberName).trim(), amount, Number(entryDate) || now(), String(note || ''), req.user.id, now(), kind === 'out' ? 'out' : 'in']);
  ok(res, { entry: fundView(await db.one('SELECT * FROM fund_entries WHERE id = ?', [id])) });
}));
app.put('/api/fund/:id', requireAuth, requireAdmin, wrap(async (req, res) => {
  const f = await db.one('SELECT * FROM fund_entries WHERE id = ?', [req.params.id]);
  if (!f) return fail(res, 404, 'Entry not found', 'এন্ট্রি পাওয়া যায়নি');
  const b = req.body || {};
  const amount = b.amountTaka !== undefined ? Math.round(Number(b.amountTaka)) : Number(f.amount_taka);
  if (!amount || amount <= 0) return fail(res, 400, 'Enter a valid amount', 'সঠিক পরিমাণ দিন');
  await db.q('UPDATE fund_entries SET member_name = ?, amount_taka = ?, entry_date = ?, note = ?, kind = ? WHERE id = ?',
    [String(b.memberName || f.member_name), amount, Number(b.entryDate) || Number(f.entry_date), b.note !== undefined ? String(b.note) : f.note, b.kind === 'out' ? 'out' : (b.kind === 'in' ? 'in' : (f.kind === 'out' ? 'out' : 'in')), f.id]);
  ok(res, {});
}));
app.delete('/api/fund/:id', requireAuth, requireAdmin, wrap(async (req, res) => {
  await db.q('DELETE FROM fund_entries WHERE id = ?', [req.params.id]);
  ok(res, {});
}));

/* ---------------------------------------------------- admin: আসা-যাওয়া */
app.get('/api/admin/activity', requireAuth, requireAdmin, wrap(async (req, res) => {
  const members = await db.q('SELECT * FROM members ORDER BY created_at DESC');
  const events = await db.q('SELECT a.*, m.name AS member_name, m.mobile AS member_mobile FROM activity_events a JOIN members m ON m.id = a.user_id ORDER BY a.created_at DESC LIMIT 200');
  ok(res, {
    members: members.map((m) => ({
      id: m.id, name: m.name, mobile: m.mobile, joinedAt: Number(m.created_at),
      lastLoginAt: Number(m.last_login_at), isAdmin: isAdminMember(m), blocked: Number(m.blocked) === 1,
    })),
    events: events.map((e) => ({
      id: e.id, memberName: e.member_name, memberMobile: e.member_mobile,
      type: e.type, createdAt: Number(e.created_at),
    })),
  });
}));

/* ------------------------------------------------- ad banners (বিজ্ঞাপনের ছবি) */
/* Public: banner photos shown at the very top (landing + app home). */
app.get('/api/banners', wrap(async (req, res) => {
  const rows = await db.q('SELECT * FROM banners ORDER BY created_at ASC');
  ok(res, { banners: rows.map((r) => ({ id: r.id, title: r.title || '', photoData: r.photo_data })) });
}));

/* Admin only: add a banner photo. */
app.post('/api/admin/banners', requireAuth, requireAdmin, wrap(async (req, res) => {
  const { title = '', photoData = '' } = req.body || {};
  if (!photoData || !validPhoto(photoData)) return fail(res, 400, 'A valid photo is required', 'একটা সঠিক ছবি দিন');
  const id = sec.uid('bn_');
  await db.q('INSERT INTO banners (id, title, photo_data, created_by, created_at) VALUES (?, ?, ?, ?, ?)',
    [id, String(title || '').trim(), photoData, req.user.id, now()]);
  ok(res, { id });
}));

/* Admin only: remove a banner photo. */
app.delete('/api/admin/banners/:id', requireAuth, requireAdmin, wrap(async (req, res) => {
  await db.q('DELETE FROM banners WHERE id = ?', [req.params.id]);
  ok(res, {});
}));

/* ------------------------------------------------- member showcase (ছবিসহ সদস্য) */
/* Public: the photo+name cards the admin puts on the landing page. */
app.get('/api/showcase', wrap(async (req, res) => {
  const rows = await db.q('SELECT * FROM showcase_members ORDER BY vip DESC, created_at ASC');
  ok(res, { members: rows.map((r) => ({ id: r.id, name: r.name, roleLabel: r.role_label, photoData: r.photo_data || '', vip: !!Number(r.vip || 0) })) });
}));

/* Admin only: add a showcase member (name + photo, one by one). */
app.post('/api/admin/showcase', requireAuth, requireAdmin, wrap(async (req, res) => {
  const { name, roleLabel = 'সদস্য', photoData = '', vip = false } = req.body || {};
  if (!name || !String(name).trim()) return fail(res, 400, 'A name is required', 'নাম লিখুন');
  if (!validPhoto(photoData)) return fail(res, 400, 'Photo is too large or invalid', 'ছবিটা বড় বা সঠিক নয়');
  const id = sec.uid('sc_');
  await db.q('INSERT INTO showcase_members (id, name, role_label, photo_data, vip, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, String(name).trim(), String(roleLabel || 'সদস্য').trim() || 'সদস্য', photoData, vip ? 1 : 0, req.user.id, now()]);
  ok(res, { id });
}));

/* Admin only: set/unset VIP on a showcase member. */
app.post('/api/admin/showcase/:id/vip', requireAuth, requireAdmin, wrap(async (req, res) => {
  const rows = await db.q('SELECT id FROM showcase_members WHERE id = ?', [req.params.id]);
  if (!rows.length) return fail(res, 404, 'Showcase member not found', 'পাওয়া যায়নি');
  const vip = req.body && req.body.vip ? 1 : 0;
  await db.q('UPDATE showcase_members SET vip = ? WHERE id = ?', [vip, req.params.id]);
  ok(res, { vip: !!vip });
}));

/* Admin only: remove a showcase member. */
app.delete('/api/admin/showcase/:id', requireAuth, requireAdmin, wrap(async (req, res) => {
  await db.q('DELETE FROM showcase_members WHERE id = ?', [req.params.id]);
  ok(res, {});
}));

/* Admin only: set a member's role (ভূমিকা/পদবি) — only the admin assigns roles. */
app.post('/api/admin/members/:id/role', requireAuth, requireAdmin, wrap(async (req, res) => {
  const m = await db.one('SELECT * FROM members WHERE id = ?', [req.params.id]);
  if (!m) return fail(res, 404, 'Member not found', 'সদস্য পাওয়া যায়নি');
  const role = String((req.body || {}).roleInClub || '').trim() || 'সদস্য';
  if (role.length > 60) return fail(res, 400, 'Role is too long', 'পদবি অনেক বড়');
  await db.q('UPDATE members SET role_in_club = ? WHERE id = ?', [role, m.id]);
  ok(res, { roleInClub: role });
}));

/* Admin only: block a member — they can no longer log in or use the app
   (their existing sessions are ended). The admin cannot block himself. */
app.post('/api/admin/members/:id/block', requireAuth, requireAdmin, wrap(async (req, res) => {
  const m = await db.one('SELECT * FROM members WHERE id = ?', [req.params.id]);
  if (!m) return fail(res, 404, 'Member not found', 'সদস্য পাওয়া যায়নি');
  if (isAdminMember(m)) return fail(res, 400, 'The admin cannot block himself', 'অ্যাডমিন নিজেকে ব্লক করতে পারবেন না');
  await db.q('UPDATE members SET blocked = 1 WHERE id = ?', [m.id]);
  await db.q('DELETE FROM sessions WHERE user_id = ?', [m.id]);
  ok(res, {});
}));

/* Admin only: unblock a member. */
app.post('/api/admin/members/:id/unblock', requireAuth, requireAdmin, wrap(async (req, res) => {
  const m = await db.one('SELECT * FROM members WHERE id = ?', [req.params.id]);
  if (!m) return fail(res, 404, 'Member not found', 'সদস্য পাওয়া যায়নি');
  await db.q('UPDATE members SET blocked = 0 WHERE id = ?', [m.id]);
  ok(res, {});
}));

/* Admin only: remove a member (the admin cannot remove himself). */
app.delete('/api/admin/members/:id', requireAuth, requireAdmin, wrap(async (req, res) => {
  const m = await db.one('SELECT * FROM members WHERE id = ?', [req.params.id]);
  if (!m) return fail(res, 404, 'Member not found', 'সদস্য পাওয়া যায়নি');
  if (isAdminMember(m)) return fail(res, 400, 'The admin cannot remove himself', 'অ্যাডমিন নিজেকে সরাতে পারবেন না');
  await db.q('DELETE FROM sessions WHERE user_id = ?', [m.id]);
  await db.q('DELETE FROM members WHERE id = ?', [m.id]);
  ok(res, {});
}));

const PORT = process.env.PORT || 3000;
db.init().then((mode) => {
  app.listen(PORT, () => console.log(`Pawnan Jubo Songho app listening on :${PORT} (db: ${mode})`));
}).catch((e) => { console.error('DB init failed', e); process.exit(1); });
