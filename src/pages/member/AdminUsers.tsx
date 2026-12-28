import { useCallback, useEffect, useState } from 'react';
import { ACTIVE_PLANS, TERMS } from '../../../contracts/index.ts';
import { Dialog } from '../../components/Dialog';
import { Skeleton } from '../../components/Skeleton';
import { supabase } from '../../shared/supabase';

type Account = {
  id: string;
  email: string;
  name: string | null;
  status: string;
  registered: string;
  plan: string;
  subscription: string | null;
  expires: string | null;
  today: number;
  month: number;
  qr: number;
  poolToday: number;
  poolMonth: number;
  monthlyLimit: number;
  dailyLimit: number;
  seats: number;
  team: string | null;
  ownerId: string;
  ownerEmail: string;
  members: { email: string; status: string }[];
};
type Directory = { total: number; users: Account[] };
const muted = 'text-sm text-[var(--color-text-secondary)]';
const date = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const errors: Record<string, string> = {
  STALE_PLAN: 'This subscription changed. Close this window and refresh before trying again.',
  TEAM_MEMBER: 'This user now belongs to a team. Manage the team owner instead.',
  INACTIVE_ACCOUNT: 'Only active, verified accounts can receive subscriptions.',
  ACCOUNT_MISSING: 'The account no longer exists.',
};

export function AdminUsers({ revision }: { revision: number }) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Directory>();
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [selected, select] = useState<Account>();
  const [notice, setNotice] = useState('');
  const close = useCallback(() => select(undefined), []);
  function filter(text: string) {
    setQuery(text);
    setSearch(text.trim());
    setPage(1);
    setNotice('');
    close();
  }
  useEffect(() => {
    let live = true;
    setResult(undefined);
    setFailed(false);
    supabase
      .rpc('miyo_admin_users', { search_text: search, page_no: page })
      .then(({ data, error }) => {
        if (!live) return;
        if (error || !data) setFailed(true);
        else if (!data.users.length && page > 1) setPage(1);
        else setResult(data);
      });
    return () => {
      live = false;
    };
  }, [search, page, revision, reload]);
  return (
    <section className="space-y-4">
      <form
        className="flex gap-2 flex-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          filter(query);
        }}
      >
        <input
          type="search"
          className="miyo-input flex-1 min-w-0 basis-56"
          placeholder="Search name, email or user ID"
          aria-label="Search users"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value) filter('');
          }}
        />
        <button className="miyo-btn-secondary">Search</button>
        {search && (
          <button type="button" className="miyo-btn-ghost" onClick={() => filter('')}>
            Clear
          </button>
        )}
      </form>
      {notice && (
        <p role="status" className="font-semibold text-[var(--color-action-ink)] break-all">
          {notice}
        </p>
      )}
      {failed ? (
        <p role="alert">Unable to load users. Check admin access and refresh.</p>
      ) : !result ? (
        <Skeleton compact />
      ) : (
        <>
          <p className={muted}>
            {result.total} {result.total === 1 ? 'user' : 'users'} · Individual creations today and
            this month (UTC)
          </p>
          <div className="miyo-surface rounded-2xl divide-y divide-[var(--color-divider)]">
            {!result.total && <p className="p-5">No matching accounts.</p>}
            {result.users.map((user) => (
              <article
                key={user.id}
                className="grid gap-3 p-4 xl:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] xl:items-center"
              >
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <h2 className="font-semibold">{user.name || user.email || user.id}</h2>
                  <p className={muted}>
                    {user.name && user.email + ' · '}
                    {user.status}
                  </p>
                </div>
                <div>
                  <strong>{user.plan}</strong>
                  <p className={muted + ' break-words'}>
                    {user.team
                      ? user.ownerId === user.id
                        ? 'Team owner'
                        : 'Team member'
                      : 'Individual'}
                  </p>
                </div>
                <div className="tabular-nums">
                  <strong>{user.today}</strong> today
                  <p className={muted}>{user.month} this month</p>
                </div>
                <button className="miyo-btn-secondary" onClick={() => select(user)}>
                  Manage
                </button>
              </article>
            ))}
          </div>
          {result.total > 20 && (
            <div className="flex gap-3 flex-wrap items-center justify-between">
              <button
                disabled={page === 1}
                className="miyo-btn-secondary"
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span>
                {page} / {Math.ceil(result.total / 20)}
              </span>
              <button
                disabled={page * 20 >= result.total}
                className="miyo-btn-secondary"
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
      {selected && (
        <AccountDialog
          user={selected}
          close={close}
          owner={() => filter(selected.ownerId)}
          saved={(message) => {
            close();
            setNotice(message);
            setReload((v) => v + 1);
          }}
        />
      )}
    </section>
  );
}

function AccountDialog({
  user,
  close,
  owner,
  saved,
}: {
  user: Account;
  close: () => void;
  owner: () => void;
  saved: (message: string) => void;
}) {
  const [plan, setPlan] = useState(
    String(ACTIVE_PLANS.find((p) => p.name === user.plan && p.id !== 'free')?.id ?? 'go'),
  );
  const [months, setMonths] = useState(1);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dismiss = useCallback(() => {
    if (!busy) close();
  }, [busy, close]);
  const member = user.ownerId !== user.id;
  const next = ACTIVE_PLANS.find((p) => p.id === plan)!;
  const revoke = plan === 'free';
  const extend = next.name === user.plan;
  const action = revoke ? 'Revoke subscription' : (extend ? 'Extend ' : 'Assign ') + next.name;
  const affected = user.members.filter((m) => m.status !== 'Pending').length;
  async function submit() {
    setBusy(true);
    setError('');
    const { error: err } = await supabase.rpc('miyo_admin_plan', {
      target_user: user.id,
      expected_subscription: user.subscription,
      new_plan: plan,
      months: revoke ? 0 : months,
    });
    setBusy(false);
    if (err) {
      setError(
        errors[err.message] ??
          'Could not confirm the change. Refresh the directory before retrying.',
      );
      return;
    }
    saved(
      user.email +
        ' · ' +
        (revoke
          ? 'Subscription revoked. Free is now active.'
          : next.name + (extend ? ' extended.' : ' activated.')),
    );
  }
  return (
    <Dialog open title={review ? 'Confirm plan change' : 'Manage user'} onClose={dismiss}>
      <div className="space-y-5 [overflow-wrap:anywhere]">
        <div>
          <strong>{user.email}</strong>
          <p className={muted}>
            {user.status} · Joined {date(user.registered)}
          </p>
        </div>
        <p>
          <strong>{user.plan}</strong>
          {user.expires ? ' · Expires ' + date(user.expires) : ''}
        </p>
        {review ? (
          <div className="space-y-3">
            <p>
              {revoke
                ? 'Revoke paid access immediately and return to Free.'
                : (extend
                    ? 'Extend ' + next.name + ' from its current expiry'
                    : 'Start ' + next.name + ' immediately') +
                  ' for ' +
                  months +
                  (months === 1 ? ' month.' : ' months.')}
            </p>
            {!extend && !revoke && user.subscription && (
              <p>This replaces the current term. Unused time will be lost.</p>
            )}
            <p>
              Usage stays recorded.{' '}
              {next.id === 'business' ? 'Links are unlimited. QR limits are' : 'The new limits are'}{' '}
              {next.daily} daily{revoke ? ' per IP' : ''} and {next.monthly} monthly.
            </p>
            {user.team && (
              <p>
                This applies to {user.team} and up to {next.seats} members.{' '}
                {affected > next.seats
                  ? 'Only the earliest ' + next.seats + ' accepted members will retain team access.'
                  : ''}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="rounded-xl bg-[var(--color-surface-subtle)] p-4 space-y-2">
              <h3 className="font-semibold">Creations · UTC</h3>
              <p>
                {user.today} today · {user.month} this month
              </p>
              <p className={muted}>
                This month · {user.month - user.qr} short links and {user.qr} QR codes
              </p>
              <p className="font-semibold">{user.team ? 'Shared plan' : 'Plan'} usage</p>
              <p>
                {user.plan === 'Free'
                  ? '25 per IP daily'
                  : (user.plan === 'Business Pro' ? 'QR codes · ' : '') +
                    user.poolToday +
                    ' / ' +
                    user.dailyLimit +
                    ' today'}{' '}
                · {user.poolMonth} / {user.monthlyLimit} monthly
              </p>
            </div>
            {user.team ? (
              <section className="space-y-2">
                <h3 className="font-semibold">
                  {user.team} · {affected} members
                </h3>
                <p>{user.ownerEmail} · Owner</p>
                {user.members.map((m) => (
                  <p key={m.email} className="flex justify-between gap-2">
                    <span>{m.email}</span>
                    <span className={muted + ' shrink-0'}>{m.status}</span>
                  </p>
                ))}
              </section>
            ) : (
              <p className={muted}>No team</p>
            )}
            {member ? (
              <button className="miyo-btn-secondary" onClick={owner}>
                Find team owner
              </button>
            ) : user.status !== 'Verified' && !user.subscription ? (
              <p>Plan assignment requires an active, verified account.</p>
            ) : (
              <div className="flex flex-wrap gap-3">
                <label className="flex-1">
                  Plan
                  <select
                    className="miyo-input"
                    value={plan}
                    onChange={(e) => setPlan(e.target.value)}
                  >
                    {ACTIVE_PLANS.filter((p) => p.id !== 'free').map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                    {user.subscription && <option value="free">Free (revoke)</option>}
                  </select>
                </label>
                {!revoke && (
                  <label className="flex-1">
                    Term
                    <select
                      className="miyo-input"
                      value={months}
                      onChange={(e) => setMonths(Number(e.target.value))}
                    >
                      {TERMS.map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'month' : 'months'}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button className="miyo-btn-secondary" disabled={busy} onClick={dismiss}>
            Cancel
          </button>
          {!member && (user.status === 'Verified' || revoke) && (
            <button
              disabled={busy || !!error}
              className={revoke ? 'miyo-btn-danger' : 'miyo-btn-primary'}
              onClick={() => (review ? submit() : setReview(true))}
            >
              {busy ? 'Saving…' : review ? 'Confirm' : action}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
