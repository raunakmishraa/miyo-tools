import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { BUSINESS, INDIVIDUAL, TERMS, SUPPORT_FALLBACK_EMAIL } from '../../contracts/index.ts';
import { useAuth } from '../shared/auth';

function Benefits({ items }: { items: readonly string[] }) {
  return (
    <ul className="my-7 space-y-3 flex-1">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2">
          <Check aria-hidden size={18} className="text-emerald-500 mt-0.5 shrink-0" />
          {item}
        </li>
      ))}
    </ul>
  );
}

export function PricingSection() {
  const { entitlement, isAuthenticated } = useAuth();
  const [business, change] = useState(false);
  const [index, term] = useState(0);
  const months = TERMS[index]!;
  const duration = months === 1 ? 'month' : months + ' months';
  return (
    <section aria-label="Plans" className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex justify-center">
        <div className="inline-flex p-1 rounded-full border border-[var(--color-divider)] bg-[var(--color-surface)]">
          {['Individual', 'Business'].map((label, i) => (
            <button
              key={label}
              aria-pressed={business === !!i}
              onClick={() => change(!!i)}
              className="rounded-full px-5 min-h-11 font-semibold aria-pressed:bg-[var(--color-brand)] aria-pressed:text-[#101820]"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div
        role="group"
        aria-label="Subscription term"
        className="my-6 flex justify-center flex-wrap gap-2"
      >
        {TERMS.map((n, i) => (
          <button
            key={n}
            aria-pressed={i === index}
            onClick={() => term(i)}
            className="border border-[var(--color-divider)] rounded-xl min-h-11 px-3 text-sm aria-pressed:border-[var(--color-action-ink)] aria-pressed:text-[var(--color-action-ink)] aria-pressed:font-bold"
          >
            {n} {n === 1 ? 'month' : 'months'}
          </button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3 max-lg:max-w-lg mx-auto">
        {(business ? BUSINESS : INDIVIDUAL).map((p) => {
          const free = p.id === 'free',
            current = entitlement?.planId === p.id;
          const price = p.prices[index]!;
          const saving = p.prices[0] * months - price;
          const subject = encodeURIComponent(
            'Miyo Tools ' + p.name + ' · ' + duration + ' · NPR ' + price,
          );
          return (
            <article
              key={p.id}
              className={
                'pricing-card ' +
                (p.id === 'go' || p.id === 'business'
                  ? 'pricing-card-business'
                  : 'pricing-card-standard')
              }
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-2xl font-bold">{p.name}</h2>
                {current && (
                  <span className="text-xs font-bold rounded-full bg-emerald-100 text-emerald-950 px-3 py-1">
                    Current plan
                  </span>
                )}
              </div>
              <p className="mt-6 text-3xl font-bold tabular-nums" aria-live="polite">
                NPR {price.toLocaleString('en-US')}
              </p>
              <p className="text-sm mt-1 opacity-85">
                {free
                  ? 'No activation required'
                  : 'Per ' +
                    duration +
                    (saving ? ' · Save NPR ' + saving.toLocaleString('en-US') : '')}
              </p>
              <Benefits
                items={
                  business
                    ? [
                        ...(p.id === 'business'
                          ? [
                              'Unlimited links',
                              '1,500 QR codes / day · 10,000 / month',
                              'Priority support',
                            ]
                          : ['1,500 creations / day', '10,000 creations / month']),
                        'Multiple custom aliases per link',
                        'Extended analytics',
                        'Dynamic QR codes with colors and logos',
                        'Campaigns and AI support',
                        'Invite up to ' + p.seats + ' team members',
                      ]
                    : [
                        p.daily + ' creations / day' + (free ? ' per IP' : ''),
                        p.monthly.toLocaleString('en-US') + ' creations / month',
                        'Custom aliases',
                        free ? 'Basic analytics' : 'Extended analytics',
                        free
                          ? 'Static QR · custom foreground'
                          : 'Static & dynamic QR · custom colors',
                        'Invite up to ' + p.seats + ' team members',
                      ]
                }
              />
              {free || current ? (
                <Link
                  to={isAuthenticated ? '/app' : '/sign-in?returnTo=/app'}
                  className="miyo-btn-secondary no-underline"
                >
                  {isAuthenticated ? 'Open workspace' : 'Start free'}
                </Link>
              ) : (
                <a
                  href={'mailto:' + SUPPORT_FALLBACK_EMAIL + '?subject=' + subject}
                  className="miyo-btn-primary no-underline"
                >
                  Request {p.name} code
                </a>
              )}
            </article>
          );
        })}
        {business && (
          <article className="pricing-card pricing-card-standard">
            <h2 className="text-2xl font-bold">Custom</h2>
            <p className="mt-6 text-3xl font-bold">By discussion</p>
            <p className="text-sm mt-1">Pricing tailored to your requirements</p>
            <Benefits
              items={[
                'Detailed SLA',
                'Full REST API',
                'Advanced RBAC',
                'Priority support',
                'Custom team size',
              ]}
            />
            <div className="border rounded-xl py-3 text-center font-semibold">Coming soon</div>
          </article>
        )}
      </div>
      <p className="max-w-3xl mx-auto mt-6 text-center text-sm leading-6 text-[var(--color-text-secondary)]">
        {business
          ? 'Starter counts each link, extra alias and QR code separately. Business Pro counts only QR codes.'
          : 'Each link or QR code uses one creation. A dynamic QR with a new link uses two.'}{' '}
        Team members share monthly and paid daily limits. Paid terms use an activation code issued
        by Miyo.
      </p>
    </section>
  );
}
