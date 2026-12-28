import type { EntitlementSummary } from '../../contracts/index.ts';
import { formatLocalResetTime } from '../../contracts/index.ts';
import { Link } from 'react-router-dom';

export function formatAllowanceLabel(ent: EntitlementSummary | null): string {
  if (!ent) return 'Free · 25/day';
  return `${ent.planName} · ${ent.remainingShared ?? 0} ${ent.unlimitedLinks?'QR codes ':''}left`;
}

export function AllowancePill({
  entitlement,
  showReset = false,
}: {
  entitlement: EntitlementSummary | null;
  showReset?: boolean;
}) {
  const isLow = entitlement && (entitlement.remainingShared ?? 0) <= 1;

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
          {entitlement.remainingMonth} left this month · Daily reset 00:00 UTC (
          {formatLocalResetTime(entitlement.resetsAtUtc)})
        </span>
      )}
    </div>
  );
}
