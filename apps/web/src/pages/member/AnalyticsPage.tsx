import { Skeleton } from '../../components/Skeleton';
import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { supabase } from '../../shared/supabase';
import { useAuth } from '../../shared/auth';

type Row = {
  id: string;
  title: string;
  code: string;
  clicks: number;
  scans: number;
  current: number;
  previous: number;
};
function growth(current: number, previous: number) {
  if (!previous) return current ? 'New' : '—';
  const delta = (100 * (current - previous)) / previous;
  return (delta > 0 ? '+' : '') + delta.toFixed(1) + '%';
}
export function Traffic({ summary = false }: { summary?: boolean }) {
  const { user, counts, entitlement } = useAuth();
  const canViewGrowth = entitlement?.extended;
  const [params, change] = useSearchParams();
  const selected = summary ? null : params.get('link');
  const [state, set] = useState<{ owner: string; rows: Row[] } | null>(null);
  const [failed, error] = useState(false),
    [revision, reload] = useState(0);
  useEffect(() => {
    if (!user) return;
    let live = true;
    error(false);
    set(null);
    supabase.rpc('miyo_analytics').then(({ data, error: err }) => {
      if (!live) return;
      if (err || !Array.isArray(data)) error(true);
      else set({ owner: user.id, rows: data });
    });
    return () => {
      live = false;
    };
  }, [user?.id, canViewGrowth, revision, counts.activeLinks, counts.savedQrCodes]);
  const refresh = () => reload((v) => v + 1);
  if (failed)
    return (
      <p role="alert">
        Could not load analytics.{' '}
        <button className="miyo-btn-secondary" onClick={refresh}>
          Retry
        </button>
      </p>
    );
  if (!state || state.owner !== user?.id) return <Skeleton compact={summary} />;
  const extended = canViewGrowth && state.rows.every((row) => row.current != null);
  const rows = selected ? state.rows.filter((r) => r.id === selected) : state.rows;
  const total = (key: 'clicks' | 'scans' | 'current' | 'previous') =>
    rows.reduce((s, r) => s + r[key], 0);
  const metrics = [
    ['Total links', rows.length.toLocaleString()],
    ['Total clicks', total('clicks').toLocaleString()],
    ['QR scans', total('scans').toLocaleString()],
    ...(extended ? [['Click growth', growth(total('current'), total('previous'))]] : []),
  ];
  return (
    <section aria-label="Link analytics" className="space-y-5">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        {summary ? (
          <>
            <h2 className="text-xl font-bold">Your activity</h2>
            <Link className="text-[var(--color-action-ink)] font-semibold" to="/app/analytics">
              View analytics →
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-3xl font-bold">Analytics</h1>
            <div className="flex gap-2 max-w-full">
              <select
                className="miyo-input min-w-0 max-w-64"
                aria-label="Filter by link"
                value={selected ?? ''}
                onChange={(e) => change(e.target.value ? { link: e.target.value } : {})}
              >
                <option value="">All links</option>
                {state.rows.map((r) => (
                  <option key={r.id} value={r.id}>
                    /{r.code}
                  </option>
                ))}
              </select>
              <button
                className="miyo-btn-secondary"
                aria-label="Refresh analytics"
                onClick={refresh}
              >
                <RefreshCw size={17} />
              </button>
            </div>
          </>
        )}
      </div>
      <dl
        className={
          'grid gap-3 sm:gap-5 ' + (extended ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3')
        }
      >
        {metrics.map(([label, value]) => (
          <div className="miyo-surface rounded-[18px] p-4 sm:p-6" key={label}>
            <dt className="font-medium text-sm text-[var(--color-text-secondary)]">{label}</dt>
            <dd
              className={
                'mt-2 font-bold text-2xl sm:text-4xl tracking-tight tabular-nums break-words ' +
                (value?.startsWith('+') ? 'text-[var(--color-action-ink)]' : '')
              }
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {extended ? (
        <p className="text-sm text-[var(--color-text-secondary)]">
          Click growth compares the last 7 UTC days including today ({total('current')}) with the
          previous 7 ({total('previous')}).
        </p>
      ) : (
        <Link className="block text-sm underline" to="/plans">
          Compare weekly click growth with a paid plan
        </Link>
      )}
      {!summary && (
        <>
          <section className="miyo-surface rounded-[18px] overflow-hidden">
            <h2 className="p-5 text-xl font-bold">My links</h2>
            {!rows.length ? (
              <p className="p-5">
                {selected ? (
                  <Link to="/app/analytics">Link unavailable. Show all links</Link>
                ) : (
                  <Link to="/tools/url-shortener">
                    Create your first link to start tracking visits →
                  </Link>
                )}
              </p>
            ) : (
              <table className="w-full text-right table-fixed text-xs sm:text-sm tabular-nums">
                <thead className="bg-[var(--color-surface-subtle)]">
                  <tr>
                    <th className="w-[40%] text-left">Link</th>
                    <th>Clicks</th>
                    <th>QR scans</th>
                    {extended && <th>Growth</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-t border-[var(--color-divider)]">
                      <th className="text-left break-all">
                        <Link to={'/app/links/' + r.id}>
                          {r.title || '/' + r.code}
                          <span className="block text-[var(--color-action-ink)] font-normal">
                            {r.title ? '/' + r.code : ''}
                          </span>
                        </Link>
                      </th>
                      <td>{r.clicks.toLocaleString()}</td>
                      <td>{r.scans.toLocaleString()}</td>
                      {extended && <td>{growth(r.current, r.previous)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Totals begin when tracking starts. Clicks exclude marked dynamic QR visits. Static codes
            cannot be tracked. Older unmarked codes count as clicks. Repeat visits and automated
            traffic can count. “New” means the prior week had no clicks.
          </p>
        </>
      )}
    </section>
  );
}
export function AnalyticsPage() {
  return <Traffic />;
}
