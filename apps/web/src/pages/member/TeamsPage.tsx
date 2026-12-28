import { useInbox } from '../../shared/teamInbox';
import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../shared/auth';
import { supabase } from '../../shared/supabase';
import { Skeleton } from '../../components/Skeleton';

type Team = {
  name: string | null;
  joined: { name: string; id: string; active: boolean } | null;
  seats: { id: string; email: string; status: string }[];
  replies: {
    id: string;
    email: string;
    outcome: 'accepted' | 'declined';
    sent: string;
    unread: boolean;
  }[];
  invites: {
    unread: boolean;
    id: string;
    name: string;
    owner: string;
    plan: string;
    expires: string;
  }[];
};
const messages: Record<string, string> = {
  NOT_REGISTERED:
    'No verified Miyo Tools account was found. Ask them to join Miyo Tools and verify this email first, then invite them again.',
  RATE_LIMIT: 'Too many invite attempts. Try again in an hour.',
  ALREADY_INVITED: 'This person already has a seat or pending invitation.',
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
  const { check } = useInbox();
  const revision = useRef(0);
  const pending = useRef(false);
  async function run(action = 'read', seat?: string, quiet = false) {
    if (pending.current) return;
    const id = ++revision.current;
    if (!quiet) {
      pending.current = true;
      working(true);
      notify('');
    }
    const { data, error } = await supabase.rpc('miyo_team', {
      action,
      value: action === 'create' || action === 'invite' ? value : '',
      seat: seat ?? null,
    });
    if (id !== revision.current) return;
    if (!quiet) {
      pending.current = false;
      working(false);
    }
    if (error || data?.error) {
      if (!quiet)
        notify(
          error?.code === '23505'
            ? 'This team or invitation already exists.'
            : (messages[error?.message ?? data.error] ??
                'Unable to update the team. Refresh and try again.'),
        );
      return;
    }
    if (action === 'accept' || (seat === team?.joined?.id && !!seat)) {
      location.reload();
      return;
    }
    set(data);
    if (action === 'invite' || action === 'create') input('');
    if (action === 'invite') notify('Invitation sent to their Miyo Tools account.');
    if (action === 'decline') notify('Invitation declined. The team owner has been notified.');
  }
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void run('read', undefined, true);
    };
    void run();
    const timer = setInterval(refresh, 45000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  useEffect(() => {
    if (team)
      check(
        [...team.invites, ...(team.replies ?? [])]
          .filter((item) => item.unread)
          .map((item) => item.id),
      );
  }, [team, check]);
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
                  <button className="miyo-btn-secondary" onClick={() => run('decline', i.id)}>
                    Decline
                  </button>
                  <button className="miyo-btn-primary" onClick={() => run('accept', i.id)}>
                    Accept
                  </button>
                </div>
              </div>
            ))}
          </section>
          {team.replies?.length > 0 && (
            <section className={card}>
              <h2 className="font-bold text-xl">Invitation responses</h2>
              <p className="text-sm">Responses from the last seven days</p>
              {team.replies.map((reply) => (
                <div key={reply.id} className={row}>
                  <p>
                    <strong>{reply.email}</strong> {reply.outcome} your invitation.
                  </p>
                  <time className="text-sm" dateTime={reply.sent}>
                    {new Date(reply.sent).toLocaleString()}
                  </time>
                </div>
              ))}
            </section>
          )}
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
                  Invite a registered member using their verified email. Invitations appear in Teams
                  and expire in seven days. No email is sent.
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
        </fieldset>
      )}
    </div>
  );
}
