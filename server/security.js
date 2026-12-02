'use strict';
/** Password hashing (PBKDF2) and token helpers. No plaintext secrets.
 *  Same approach as NASIBA GLOBAL / BharosaKaj. */
const crypto = require('crypto');

const ITERATIONS = 120000;

function uid(prefix = '') {
  return prefix + crypto.randomBytes(12).toString('hex');
}

function makeSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function hashSecret(secret, salt) {
  return crypto
    .pbkdf2Sync(String(secret), salt, ITERATIONS, 32, 'sha256')
    .toString('hex');
}

function verifySecret(secret, salt, expectedHash) {
  const actual = Buffer.from(hashSecret(secret, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function makeToken() {
  const secret = process.env.SESSION_SECRET || 'dev-secret';
  const raw = crypto.randomBytes(24).toString('hex');
  const mac = crypto.createHmac('sha256', secret).update(raw).digest('hex').slice(0, 16);
  return raw + '.' + mac;
}

module.exports = { uid, makeSalt, hashSecret, verifySecret, makeToken };
