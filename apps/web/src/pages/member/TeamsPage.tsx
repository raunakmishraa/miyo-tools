import { useState, useEffect } from 'react';
import { useAuth } from '../../shared/auth';
import { supabase } from '../../shared/supabase';
import { Skeleton } from '../../components/Skeleton';

type Team = {
  name: string | null;
  joined: { name: string; id: string; active: boolean } | null;
  seats: { id: string; email: string; status: string }[];
  invites: { id: string; name: string; owner: string; plan: string; expires: string }[];
};
const messages: Record<string, string> = {
  TEAM_FULL: 'All seats are reserved. Remove a member or cancel an invitation first.',
  HAS_PLAN:
    'Leave or close your existing team and wait for any personal subscription to end before joining.',
  INVALID_EMAIL: 'Enter another person’s email address.',
  INVITE_MISSING: 'This invitation or membership has expired or been removed.',
  TEAM_NOT_EMPTY: 'Remove all members and invitations before closing your team.',
};
export function TeamsPage() {
  const { user } = useAuth();
  return <TeamPanel key={user?.id} />;
}
function TeamPanel() {
  const { entitlement } = useAuth();
  const [team, set] = useState<Team>();
  const [value, input] = useState('');
  const [message, notify] = useState('');
  const [busy, working] = useState(false);
  async function run(action = 'read', seat?: string) {
    working(true);
    notify('');
    const { data, error } = await supabase.rpc('miyo_team', { action, value, seat: seat ?? null });
    working(false);
    if (error) {
      notify(
        error.code === '23505'
          ? 'This team or invitation already exists.'
          : (messages[error.message] ?? 'Unable to update the team. Refresh and try again.'),
      );
      return;
    }
    if (action === 'accept' || (seat === team?.joined?.id && !!seat)) {
      location.reload();
      return;
    }
    set(data);
    input('');
    if (action === 'invite')
      notify('Invitation ready. Ask the recipient to sign in and open Teams. No email is sent.');
  }
  useEffect(() => {
    void run();
  }, []);
  const card = 'miyo-surface rounded-2xl p-5 space-y-4';
  const row =
    'flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-divider)] pt-4';
  const limit = entitlement?.teamLimit ?? 2;
  const full = !!team && team.seats.length >= limit;
  return (
    <div className="space-y-5 max-w-3xl [overflow-wrap:anywhere]">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Teams</h1>
        <button className="miyo-btn-secondary" disabled={busy} onClick={() => run()}>
          Refresh
        </button>
      </div>
      <p>
        Share your plan and creation allowance. Links, QR codes and analytics stay private to each
        member.
      </p>
      {message && (
        <p role="status" className={card}>
          {message}
        </p>
      )}
      {!team && !message && <Skeleton compact />}
      {team && (
        <fieldset disabled={busy} className="min-w-0 border-0 p-0 space-y-5">
          {team.joined ? (
            <section className={card}>
              <h2 className="font-bold text-xl">{team.joined.name}</h2>
              <p>
                {team.joined.active
                  ? entitlement?.planName + ' team plan'
                  : 'This team is over its seat limit. Your Free plan applies.'}
              </p>
              <button
                className="miyo-btn-secondary"
                onClick={() => {
                  if (confirm('Leave this team and return to your personal plan?'))
                    run('remove', team.joined!.id);
                }}
              >
                Leave team
              </button>
            </section>
          ) : (
            <section className={card}>
              <h2 className="font-bold text-xl">{team.name ?? 'Create a team'}</h2>
              <p>
                {team.name
                  ? team.seats.length + ' of ' + limit + ' seats reserved'
                  : 'Invite up to ' + limit + ' members in addition to yourself.'}
              </p>
              {team.name && (
                <p className="text-sm">
                  Invitations appear here for the invited email address and expire in seven days.
                  Share the Teams page address directly.
                </p>
              )}
              {!full && (
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(team.name ? 'invite' : 'create');
                  }}
                >
                  <input
                    required
                    className="miyo-input flex-1 min-w-0 basis-52"
                    type={team.name ? 'email' : 'text'}
                    maxLength={team.name ? 254 : 60}
                    aria-label={team.name ? 'Member email' : 'Team name'}
                    placeholder={team.name ? 'name@example.com' : 'Team name'}
                    value={value}
                    onChange={(e) => input(e.target.value)}
                  />
                  <button className="miyo-btn-primary" disabled={!value.trim()}>
                    {team.name ? 'Invite member' : 'Create team'}
                  </button>
                </form>
              )}
              {team.name && (
                <button
                  type="button"
                  className="underline text-sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(location.origin + '/app/teams');
                      notify('Teams page address copied.');
                    } catch {
                      notify(location.origin + '/app/teams');
                    }
                  }}
                >
                  Copy Teams page address
                </button>
              )}
              {team.seats.map((s) => (
                <div className={row} key={s.id}>
                  <div>
                    {s.email}
                    <p className="text-sm">{s.status}</p>
                  </div>
                  <button
                    className="miyo-btn-secondary"
                    onClick={() => {
                      if (confirm('Remove access for ' + s.email + '?')) run('remove', s.id);
                    }}
                  >
                    {s.status === 'Pending' ? 'Revoke' : 'Remove'}
                  </button>
                </div>
              ))}
              {team.name && !team.seats.length && (
                <div className={row}>
                  <button
                    className="underline"
                    onClick={() => {
                      if (confirm('Close this empty team?')) run('close');
                    }}
                  >
                    Close team
                  </button>
                </div>
              )}
            </section>
          )}
          <section className={card}>
            <h2 className="font-bold text-xl">Invitations</h2>
            {!team.invites.length && <p>No pending invitations.</p>}
            {team.invites.map((i) => (
              <div className={row} key={i.id}>
                <div>
                  <strong>{i.name}</strong> · {i.plan}
                  <p>
                    {i.owner} · Expires {new Date(i.expires).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button className="miyo-btn-secondary" onClick={() => run('remove', i.id)}>
                    Decline
                  </button>
                  <button className="miyo-btn-primary" onClick={() => run('accept', i.id)}>
                    Join team
                  </button>
                </div>
              </div>
            ))}
          </section>
        </fieldset>
      )}
    </div>
  );
}
