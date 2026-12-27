import type { EntitlementSummary } from '@miyo/contracts';
import { formatLocalResetTime } from '@miyo/contracts';
import { Link } from 'react-router-dom';

export function formatAllowanceLabel(ent: EntitlementSummary | null): string {
  if (!ent) return 'Free · 5/day';
  if (ent.unlimitedLinks) {
    if (ent.qrLimit !== null && ent.remainingQr !== null) {
      return `${ent.planName} · Unlimited links · ${ent.remainingQr} QR left`;
    }
    return `${ent.planName} · Unlimited links`;
  }
  if (ent.scope === 'account_term' && ent.remainingLinks !== null) {
    if (ent.qrLimit !== null && ent.remainingQr !== null) {
      return `${ent.planName} · ${ent.remainingLinks} links · ${ent.remainingQr} QR left`;
    }
    return `${ent.planName} · ${ent.remainingLinks} links left`;
  }
  return `${ent.planName} · ${ent.remainingShared ?? 0} left`;
}

export function AllowancePill({
  entitlement,
  showReset = false,
}: {
  entitlement: EntitlementSummary | null;
  showReset?: boolean;
}) {
  const isLow =
    entitlement &&
    entitlement.scope === 'ip_utc_day' &&
    (entitlement.remainingShared ?? 0) <= 1;

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <Link
        to="/plans"
        className={`inline-flex items-center gap-2 min-h-[34px] px-3 rounded-full text-[13px] font-medium border no-underline transition-colors ${
          isLow
            ? 'bg-[var(--color-warning-bg)] border-[var(--color-warning-border)] text-[var(--color-warning)]'
            : 'bg-[var(--color-surface)] border-[var(--color-divider)] text-[var(--color-text-primary)] hover:border-[var(--color-control-border)]'
        }`}
      >
        <span
          className="inline-block w-2 h-2 rounded-full shrink-0"
          style={{
            backgroundColor: isLow ? 'var(--color-warning)' : 'var(--color-brand)',
          }}
          aria-hidden="true"
        />
        <span>{formatAllowanceLabel(entitlement)}</span>
      </Link>
      {showReset && entitlement && (
        <span className="text-[13px] text-[var(--color-text-secondary)]">
          Resets 00:00 UTC ({formatLocalResetTime(entitlement.resetsAtUtc)})
        </span>
      )}
    </div>
  );
}
