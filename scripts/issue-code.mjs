#!/usr/bin/env node
import crypto from 'node:crypto';
import { parseArgs } from 'node:util';
const {
  values: { plan, months, issuer },
} = parseArgs({
  options: {
    plan: { type: 'string' },
    months: { type: 'string', default: '1' },
    issuer: { type: 'string', default: 'operator' },
  },
});
if (!['go', 'pro','starter','business'].includes(plan) || !['1', '3', '6', '12'].includes(months)) {
  throw Error('Usage: npm run issue-code -- --plan go|pro|starter|business --months 1|3|6|12 --issuer name');
}
const code =
  'MIYO-' + crypto.randomBytes(20).toString('hex').toUpperCase().match(/.{5}/g).join('-');
const digest = crypto.createHash('sha256').update(code).digest('hex');
const actor = issuer.replaceAll("'", "''");
console.log('One-time code (keep private)', code);
console.log(`-- Run in the Supabase SQL editor. Only the digest is stored.
begin;
insert into private.activation_codes(code_digest,plan_id,term_months,term_days,issued_by)
values ('${digest}','${plan}',${months},${30 * Number(months)},'${actor}');
insert into private.audit_logs(actor,action,target,details)
values ('${actor}','activation_code.issue','${digest.slice(0, 12)}',jsonb_build_object('plan_id','${plan}','term_months',${months}));
commit;`);
