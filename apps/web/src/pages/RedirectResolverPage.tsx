import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { projectUrl, publishableKey } from '../shared/supabase';

export function RedirectResolverPage() {
  const { code = '' } = useParams();
  const [state, setState] = useState<'loading' | 'missing' | 'deleted' | 'unavailable'>('loading');

  useEffect(() => {
    let live = true;
    // Delay until the route commits so React StrictMode does not double count.
    const timer = window.setTimeout(async () => {
      const qr_source = new URLSearchParams(location.search).get('qr');
      const rpc = (name: string, body: object, keepalive = false) =>
        fetch(new URL('/rest/v1/rpc/' + name, projectUrl), {
          method: 'POST', keepalive,
          headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      const data = await rpc('miyo_lookup', { short_code: code, qr_source })
        .then(res => res.ok ? res.json() : null).catch(() => null);
      if (!live) return;
      const row = data?.[0];
      if (!data) setState('unavailable');
      else if (!row) setState('missing');
      else if (
        row.status === 'active' &&
        /^https?:\/\//i.test(row.destination) &&
        new URL(row.destination).hostname !== location.hostname
      ) {
        void rpc('miyo_count_visit', { target_id: row.link_id, qr_source }, true).catch(() => {});
        window.location.replace(row.destination);
      } else setState(row.status === 'deleted' ? 'deleted' : 'unavailable');
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [code]);

  if (state === 'loading') {
    return (
      <div className="min-h-svh grid place-items-center p-6 bg-[var(--color-canvas)]">
        <p className="text-[15px] text-[var(--color-text-secondary)]">Opening link...</p>
      </div>
    );
  }

  const copy =
    state === 'deleted'
      ? {
          title: 'Link removed (410)',
          body: 'This short link was permanently removed by its owner.',
        }
      : state === 'unavailable'
        ? {
            title: 'Link unavailable',
            body: 'This link is currently paused or unavailable. If you believe it is unsafe, please report it.',
          }
        : {
            title: 'Link not found (404)',
            body: 'This Miyo short link does not exist or may have been mistyped.',
          };

  return (
    <div className="min-h-svh grid place-items-center p-6 bg-[var(--color-canvas)]">
      <div className="miyo-surface rounded-[20px] p-8 max-w-[440px] w-full space-y-5">
        <div>
          <h1 className="text-[22px] font-semibold">{copy.title}</h1>
          <p className="mt-2 text-[15px] leading-[22px] text-[var(--color-text-secondary)]">
            {copy.body}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/" className="miyo-btn-primary no-underline">
            Go to Miyo Tools
          </Link>
          <Link
            to={`/report?code=${encodeURIComponent(code)}`}
            className="miyo-btn-secondary no-underline"
          >
            Report link
          </Link>
        </div>
      </div>
    </div>
  );
}
