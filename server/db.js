'use strict';
/**
 * Thin data layer for পাওনান যুব সংঘ (PAWNAN JUBO SONGHO) club app.
 * Same pattern as NASIBA GLOBAL:
 * - Production: Neon Postgres via the `pg` driver, using DATABASE_URL.
 * - Local/dev:   built-in `node:sqlite` file DB when DATABASE_URL is absent.
 * All SQL uses `?` placeholders so the same statements run on both backends.
 * Timestamps are epoch milliseconds. On Postgres every INTEGER column is
 * created as BIGINT (epoch-ms overflows int4). Primary keys are app TEXT ids.
 */
const fs = require('fs');
const path = require('path');

let mode = null; // 'pg' | 'sqlite'
let pool = null;
let sqliteDb = null;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    mobile TEXT NOT NULL UNIQUE,
    pass_salt TEXT NOT NULL,
    pass_hash TEXT NOT NULL,
    address TEXT DEFAULT '',
    role_in_club TEXT DEFAULT 'সদস্য',
    photo_data TEXT DEFAULT '',
    bio TEXT DEFAULT '',
    verified INTEGER NOT NULL DEFAULT 0,
    blocked INTEGER NOT NULL DEFAULT 0,
    last_login_at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notices (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    photo_data TEXT DEFAULT '',
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY,
    inviter_id TEXT NOT NULL,
    name TEXT NOT NULL,
    mobile TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS fund_entries (
    id TEXT PRIMARY KEY,
    member_name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'in',
    amount_taka INTEGER NOT NULL,
    entry_date INTEGER NOT NULL,
    note TEXT DEFAULT '',
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS banners (
    id TEXT PRIMARY KEY,
    title TEXT DEFAULT '',
    photo_data TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS showcase_members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role_label TEXT DEFAULT 'সদস্য',
    photo_data TEXT DEFAULT '',
    vip INTEGER NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS follows (
    member_id TEXT NOT NULL,
    follower_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (member_id, follower_id)
  )`,
  `CREATE TABLE IF NOT EXISTS activity_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
];

function toPgSql(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => '$' + ++i);
}

async function init() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    });
    mode = 'pg';
    for (const stmt of SCHEMA) await pool.query(stmt.replace(/ INTEGER/g, ' BIGINT'));
    await pool.query('ALTER TABLE members ADD COLUMN IF NOT EXISTS blocked BIGINT NOT NULL DEFAULT 0');
    await pool.query('ALTER TABLE members ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT \'\'');
    await pool.query('ALTER TABLE members ADD COLUMN IF NOT EXISTS verified BIGINT NOT NULL DEFAULT 0');
    await pool.query('ALTER TABLE showcase_members ADD COLUMN IF NOT EXISTS vip BIGINT NOT NULL DEFAULT 0');
    await pool.query("ALTER TABLE fund_entries ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'in'");
  } else {
    const { DatabaseSync } = require('node:sqlite');
    const dir = path.join(__dirname, '..', 'data');
    fs.mkdirSync(dir, { recursive: true });
    sqliteDb = new DatabaseSync(path.join(dir, 'pawnan.db'));
    mode = 'sqlite';
    for (const stmt of SCHEMA) sqliteDb.prepare(stmt).run();
    try { sqliteDb.prepare('ALTER TABLE members ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0').run(); } catch (e) { /* column already exists */ }
    try { sqliteDb.prepare('ALTER TABLE members ADD COLUMN bio TEXT DEFAULT \'\'').run(); } catch (e) { /* column already exists */ }
    try { sqliteDb.prepare('ALTER TABLE members ADD COLUMN verified INTEGER NOT NULL DEFAULT 0').run(); } catch (e) { /* column already exists */ }
    try { sqliteDb.prepare('ALTER TABLE showcase_members ADD COLUMN vip INTEGER NOT NULL DEFAULT 0').run(); } catch (e) { /* column already exists */ }
    try { sqliteDb.prepare("ALTER TABLE fund_entries ADD COLUMN kind TEXT NOT NULL DEFAULT 'in'").run(); } catch (e) { /* column already exists */ }
  }
  return mode;
}

/** Run a query and return all rows as plain objects. */
async function q(sql, params = []) {
  if (mode === 'pg') {
    const res = await pool.query(toPgSql(sql), params);
    return res.rows;
  }
  const stmt = sqliteDb.prepare(sql);
  if (/^\s*(insert|update|delete|create|replace)/i.test(sql)) {
    stmt.run(...params);
    return [];
  }
  return stmt.all(...params);
}

/** First row or null. */
async function one(sql, params = []) {
  const rows = await q(sql, params);
  return rows.length ? rows[0] : null;
}

module.exports = { init, q, one, getMode: () => mode };
