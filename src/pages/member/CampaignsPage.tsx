import {refreshUsage} from '../../shared/apiClient';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isBusiness, SUPPORT_FALLBACK_EMAIL } from '../../../contracts/index.ts';
import { useAuth } from '../../shared/auth';
import { supabase } from '../../shared/supabase';

type Data = {
  campaigns: { id: string; name: string }[];
  links: {
    id: string;
    code: string;
    title: string;
    campaign: string | null;
    aliases: string[];
    clicks: number;
    scans: number;
  }[];
};
type Model = {
  availability(): Promise<string>;
  create(): Promise<{ prompt(s: string): Promise<string>; destroy(): void }>;
};

function Ideas() {
  const [topic, setTopic] = useState(''),
    [output, setOutput] = useState(''),
    [busy, setBusy] = useState(false);
  async function suggest() {
    setBusy(true);
    try {
      const model = (window as Window & { LanguageModel?: Model }).LanguageModel;
      if (!model || (await model.availability()) !== 'available') throw Error();
      const session = await model.create();
      try {
        setOutput(
          await session.prompt(
            'Suggest three concise campaign names and matching URL aliases of 3 to 48 ASCII letters, numbers or hyphens for this topic: ' +
              topic,
          ),
        );
      } finally {
        session.destroy();
      }
    } catch {
      const slug =
        topic
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 35)
          .replace(/^-|-$/g, '') || 'event';
      setOutput(
        'Local AI unavailable. Template ideas\n' +
          ['Launch', 'Early access', 'Highlights']
            .map((x) => topic + ' ' + x + ' · ' + slug + '-' + x.toLowerCase().replace(' ', '-'))
            .join('\n'),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="border border-[var(--color-divider)] rounded-xl p-4">
      <summary className="cursor-pointer font-semibold">Campaign and alias ideas</summary>
      <p className="my-3 text-sm">
        Uses built-in browser AI when installed, or local templates. Your topic stays on this
        device.
      </p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void suggest();
        }}
      >
        <input
          className="miyo-input flex-1 min-w-0"
          aria-label="Campaign topic"
          placeholder="Summer workshops"
          required
          maxLength={80}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <button className="miyo-btn-secondary" disabled={busy || !topic.trim()}>
          {busy ? 'Thinking…' : 'Suggest ideas'}
        </button>
      </form>
      <p aria-live="polite" className="whitespace-pre-line break-words mt-3">
        {output}
      </p>
    </details>
  );
}

export function CampaignsPage() {
  const { entitlement, refreshMe, user } = useAuth();
  const [data, setData] = useState<Data>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [selected, select] = useState('');
  const allowed = isBusiness(entitlement?.planId);
  const pro = entitlement?.unlimitedLinks;
  async function run(action = 'read', target?: string, val?: string) {
    setBusy(true);
    setError('');
    try {
      const result = await supabase.rpc('miyo_business', { action, target, val });
      if (result.error) {
        const e = result.error;
        setError(
          e.code === '23505'
            ? 'That name or alias is taken.'
            : e.message.includes('QUOTA')
              ? 'Creation limit reached.'
              : e.message === 'INVALID_ALIAS'
                ? 'Choose another alias. This one is reserved or invalid.'
                : 'Could not update campaigns. Refresh and check your plan.',
        );
        return false;
      }
      setData(result.data);
      if (action === 'add' && !pro) await refreshUsage().then(refreshMe).catch(()=>setError('Alias saved. Reload to refresh your allowance.'));
      return true;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (allowed) void run();
  }, [allowed, user?.id]);
  if (!allowed) return <Link to="/plans">Explore Business plans to create campaigns</Link>;
  const link = data?.links.find((l) => l.id === selected) ?? data?.links[0];
  const panel =
    'rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-5 space-y-4';
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">Campaigns</h1>
        {pro && (
          <a
            href={
              'mailto:' +
              SUPPORT_FALLBACK_EMAIL +
              '?subject=Priority%20support%20%C2%B7%20Business%20Pro'
            }
          >
            Priority support
          </a>
        )}
      </div>
      <Ideas />
      <fieldset className={panel} disabled={busy}>
        <h2 className="font-bold text-xl">My campaigns</h2>
        <form
          className="flex gap-3 flex-wrap"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (await run('create', undefined, String(new FormData(form).get('name'))))
              form.reset();
          }}
        >
          <input
            className="miyo-input flex-1 min-w-0"
            name="name"
            aria-label="Campaign name"
            placeholder="Campaign name"
            required
            maxLength={80}
          />
          <button className="miyo-btn-primary">Create campaign</button>
        </form>
        <p className="text-sm">
          Totals include all past clicks and scans for the links currently assigned. Removing a
          campaign keeps its links.
        </p>
        {data?.campaigns.map((c) => {
          const items = data.links.filter((l) => l.campaign === c.id);
          return (
            <div
              key={c.id}
              className="flex justify-between gap-3 items-center border-t border-[var(--color-divider)] pt-3"
            >
              <div className="min-w-0 break-words">
                <strong>{c.name}</strong>
                <p className="text-sm">
                  {items.length} links · {items.reduce((a, l) => a + l.clicks, 0)} clicks ·{' '}
                  {items.reduce((a, l) => a + l.scans, 0)} scans
                </p>
              </div>
              <button
                onClick={() => {
                  if (confirm('Remove ' + c.name + '?')) void run('delete', c.id);
                }}
              >
                Remove
              </button>
            </div>
          );
        })}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <fieldset className={panel} disabled={busy}>
        <h2 className="font-bold text-xl">Links and aliases</h2>
        {!data ? (
          'Loading…'
        ) : !link ? (
          <Link to="/app/links">Create your first link to get started</Link>
        ) : (
          <>
            <label className="block">
              Short link
              <select
                className="miyo-input"
                value={link.id}
                onChange={(e) => select(e.target.value)}
              >
                {data.links.map((l) => (
                  <option key={l.id} value={l.id}>
                    /{l.code} · {l.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Campaign
              <select
                className="miyo-input"
                value={link.campaign ?? ''}
                onChange={(e) => void run('assign', link.id, e.target.value)}
              >
                <option value="">Unassigned</option>
                {data.campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm">
              Extra aliases share the destination and analytics of /{link.code}.{' '}
              {!pro && 'Each costs one creation.'}
            </p>
            <form
              key={link.id}
              className="flex gap-3 flex-wrap"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                if (await run('add', link.id, String(new FormData(form).get('alias'))))
                  form.reset();
              }}
            >
              <input
                className="miyo-input min-w-0 flex-1"
                name="alias"
                aria-label="Extra alias"
                placeholder="summer-sale"
                required
                pattern="[a-zA-Z0-9_\-]{3,48}"
                title="3–48 letters, digits, underscores or hyphens"
              />
              <button className="miyo-btn-secondary">Add alias</button>
            </form>
            {link.aliases.map((code) => (
              <div key={code} className="flex flex-wrap gap-3">
                <a className="break-all mr-auto" href={'/' + code}>
                  {location.host}/{code}
                </a>
                <button onClick={() => navigator.clipboard.writeText(location.origin + '/' + code)}>
                  Copy
                </button>
                <button
                  onClick={() => {
                    if (confirm('Release /' + code + ' for reuse?'))
                      void run('remove', link.id, code);
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
          </>
        )}
      </fieldset>
    </div>
  );
}
