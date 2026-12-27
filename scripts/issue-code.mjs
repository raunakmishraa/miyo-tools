#!/usr/bin/env node
/**
 * Audited operator command to issue a one-time Miyo Tools activation code.
 * Generates >= 128 bits of cryptographic entropy, outputs plaintext ONCE, and prints
 * the SQL INSERT containing ONLY the SHA-256 digest (never store plaintext in DB or git).
 *
 * Usage:
 *   node scripts/issue-code.mjs --plan starter|business|enterprise --days 30 --qr-limit 200 --issuer ops-name
 */
import crypto from 'node:crypto';

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

const plan = getArg('plan', 'business');
const days = Number(getArg('days', '30'));
const qrLimitRaw = getArg('qr-limit', plan === 'starter' ? '100' : plan === 'business' ? '200' : '');
const issuer = getArg('issuer', 'operator');

if (!['starter', 'business', 'enterprise'].includes(plan)) {
  console.error('Error: --plan must be starter, business, or enterprise.');
  process.exit(1);
}
if (!Number.isInteger(days) || days < 1 || days > 3660) {
  console.error('Error: --days must be an integer between 1 and 3660.');
  process.exit(1);
}

// 160 bits of entropy encoded in URL-safe uppercase/digit groups
const raw = crypto.randomBytes(20).toString('hex').toUpperCase();
const code = `MIYO-${raw.slice(0, 5)}-${raw.slice(5, 10)}-${raw.slice(10, 15)}-${raw.slice(15, 20)}`;
const digest = crypto.createHash('sha256').update(code).digest('hex');
const qrSql = qrLimitRaw ? Number(qrLimitRaw) : 'NULL';
const safeIssuer = issuer.replaceAll("'", "''");

console.log('=== Miyo Tools One-Time Activation Code (shown ONCE) ===');
console.log(`Plan:       ${plan}`);
console.log(`Term days:  ${days}`);
console.log(`QR limit:   ${qrSql}`);
console.log(`Plaintext:  ${code}`);
console.log('');
console.log('-- Run this SQL as operator (stores digest ONLY):');
console.log(
  `INSERT INTO private.activation_codes (code_digest, plan_id, term_days, qr_limit_override, issued_by)\n` +
    `VALUES ('${digest}', '${plan}', ${days}, ${qrSql}, '${safeIssuer}');`
);
console.log(
  `INSERT INTO private.audit_logs (actor, action, target, details)\n` +
    `VALUES ('${safeIssuer}', 'activation_code.issue', '${digest.slice(0, 12)}', jsonb_build_object('plan_id', '${plan}', 'term_days', ${days}));`
);
