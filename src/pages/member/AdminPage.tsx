import { AdminUsers } from './AdminUsers';
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import { supabase } from '../../shared/supabase';
import { Skeleton } from '../../components/Skeleton';

export function AdminPage() {
  const { user } = useAuth();
  if (!user?.isAdmin) return <Navigate to="/app" replace />;
  return <Dashboard key={user.id} />;
}

function Dashboard() {
  const [directory, showUsers] = useState(false);
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    setStats(null);
    setFailed(false);
    supabase.rpc('miyo_admin_stats').then(({ data, error }) => {
      if (!live) return;
      if (error || !data) setFailed(true);
      else setStats(data);
    });
    return () => {
      live = false;
    };
  }, [revision]);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h1 className="text-3xl font-bold">Admin dashboard</h1>
        <button className="miyo-btn-secondary" onClick={() => refresh((v) => v + 1)}>
          Refresh
        </button>
      </div>
      <div role="group" aria-label="Admin views" className="flex gap-2 flex-wrap">
        {['Overview', 'User management'].map((label, i) => (
          <button
            key={label}
            className={directory === !!i ? 'miyo-btn-primary' : 'miyo-btn-secondary'}
            aria-pressed={directory === !!i}
            onClick={() => showUsers(!!i)}
          >
            {label}
          </button>
        ))}
      </div>
      {directory ? (
        <AdminUsers revision={revision} />
      ) : (
        <>
          <p>All workspaces · Traffic includes historical visits to deleted links.</p>
          {failed ? (
            <p role="alert">Unable to load statistics. Check admin access and refresh.</p>
          ) : !stats ? (
            <Skeleton />
          ) : (
            [
              ['Accounts', 'Users', 'New users · 7 days'],
              [
                'Traffic',
                'Total clicks',
                'Total scans',
                'Clicks · 7 UTC dates',
                'Scans · 7 UTC dates',
              ],
              ['Links', 'Active links', 'Paused links', 'Blocked links', 'Deleted links'],
              ['Saved QR codes', 'Static QR codes', 'Dynamic QR codes'],
            ].map(([heading, ...labels]) => (
              <section key={heading}>
                <h2 className="font-semibold text-lg mb-3">{heading}</h2>
                <dl className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                  {labels.map((label) => (
                    <div
                      key={label}
                      className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-4"
                    >
                      <dt className="text-sm text-[var(--color-text-secondary)]">{label}</dt>
                      <dd className="text-2xl font-bold mt-2 break-all">
                        {stats[label]?.toLocaleString() ?? '—'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))
          )}
        </>
      )}
    </section>
  );
}
