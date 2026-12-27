import { useState } from 'react';
import { Check, Copy, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  FREE_ALLOWANCE_LINE,
  PRICING_PLANS,
  SUPPORT_FALLBACK_EMAIL,
  type PlanCard,
} from '@miyo/contracts';
import { Dialog } from './Dialog';
import { useAuth } from '../shared/auth';
import { copyToClipboard } from '../shared/clipboard';

export function PricingSection({ heading = 'Simple plans for everyday links' }: { heading?: string }) {
  const { isAuthenticated, promptSignIn } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState<PlanCard | null>(null);
  const [enterpriseForm, setEnterpriseForm] = useState({
    organization: '',
    contact: '',
    volume: '',
    requirements: '',
  });
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleEnterpriseEmail = () => {
    const subject = encodeURIComponent(
      `Miyo Tools Enterprise inquiry — ${enterpriseForm.organization || 'Organization'}`
    );
    const body = encodeURIComponent(
      [
        `Organization: ${enterpriseForm.organization}`,
        `Contact: ${enterpriseForm.contact}`,
        `Expected monthly volume: ${enterpriseForm.volume}`,
        `Required capabilities: ${enterpriseForm.requirements}`,
      ].join('\n')
    );
    window.location.href = `mailto:${SUPPORT_FALLBACK_EMAIL}?subject=${subject}&body=${body}`;
  };

  const handleCopySummary = async () => {
    const text = [
      `To: ${SUPPORT_FALLBACK_EMAIL}`,
      `Subject: Miyo Tools Enterprise inquiry`,
      `Organization: ${enterpriseForm.organization}`,
      `Contact: ${enterpriseForm.contact}`,
      `Expected volume: ${enterpriseForm.volume}`,
      `Required capabilities: ${enterpriseForm.requirements}`,
    ].join('\n');
    const res = await copyToClipboard(text);
    if (res.ok) {
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2500);
    }
  };

  return (
    <section id="plans" aria-labelledby="plans-heading" className="py-12 md:py-16">
      <div className="max-w-[1024px] mx-auto px-4 sm:px-6 text-center mb-8">
        {heading && (
          <h2
            id="plans-heading"
            className="text-[28px] sm:text-[32px] leading-[36px] sm:leading-[40px] font-semibold tracking-[-0.02em] text-[var(--color-text-primary)]"
          >
            {heading}
          </h2>
        )}
        <p className={`${heading ? 'mt-3' : ''} text-[15px] leading-[22px] text-[var(--color-text-secondary)] max-w-[60ch] mx-auto`}>
          {FREE_ALLOWANCE_LINE}
        </p>
      </div>

      {/* 4-tier pricing grid: 2x2 on desktop (>=960px), stacked cleanly on mobile */}
      <div className="px-4 sm:px-6">
        <div className="pricing-grid">
          {PRICING_PLANS.map((plan) => {
            const isBusiness = plan.featured;
            return (
              <article
                key={plan.id}
                className={`pricing-card ${
                  isBusiness ? 'pricing-card-business' : 'pricing-card-standard'
                }`}
              >
                {plan.badge && (
                  <span className="self-start inline-flex items-center px-3 py-1 mb-4 rounded-full text-[11px] font-semibold uppercase tracking-[0.06em] bg-[#10B981] text-[#101820]">
                    {plan.badge}
                  </span>
                )}

                <h3 className="text-[28px] leading-[34px] font-semibold tracking-[-0.015em]">
                  {plan.name}
                </h3>
                <p
                  className={`mt-2 pricing-label ${
                    isBusiness
                      ? 'text-[#B6C6C1]'
                      : 'text-[var(--color-text-secondary)]'
                  }`}
                >
                  {plan.audience}
                </p>

                <div className="mt-7 mb-7 flex items-baseline flex-wrap gap-x-1">
                  <span className="pricing-price whitespace-nowrap">
                    {plan.currency ? `${plan.currency}\u00A0` : ''}
                    {plan.priceAmount}
                  </span>
                  {plan.priceSuffix && (
                    <span
                      className={`text-[18px] font-normal ${
                        isBusiness
                          ? 'text-[#B6C6C1]'
                          : 'text-[var(--color-text-secondary)]'
                      }`}
                    >
                      {plan.priceSuffix}
                    </span>
                  )}
                </div>

                <ul className="space-y-3 mb-8 flex-1 list-none p-0 m-0">
                  {plan.benefits.map((benefit) => (
                    <li
                      key={benefit.label}
                      className="flex items-center gap-3 pricing-label"
                    >
                      <Check
                        className="w-[18px] h-[18px] text-[#10B981] shrink-0"
                        strokeWidth={2.5}
                        aria-hidden="true"
                      />
                      <span className="flex items-center flex-wrap gap-2">
                        <span>{benefit.label}</span>
                        {benefit.status === 'planned' && (
                          <span
                            className={`text-[11px] font-semibold uppercase tracking-[0.04em] px-2 py-0.5 rounded-full border ${
                              isBusiness
                                ? 'border-[#35454D] text-[#B6C6C1]'
                                : 'border-[var(--color-divider)] text-[var(--color-text-secondary)]'
                            }`}
                          >
                            Planned
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => setSelectedPlan(plan)}
                  className={
                    isBusiness
                      ? 'mt-auto w-full h-[56px] rounded-[16px] text-[16px] font-semibold bg-[#10B981] text-[#101820] hover:bg-[#34D399] transition-colors cursor-pointer'
                      : 'mt-auto w-full h-[56px] rounded-[16px] text-[16px] font-semibold bg-transparent border border-[var(--color-control-border)] text-[var(--color-text-primary)] hover:border-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] transition-colors cursor-pointer'
                  }
                >
                  {plan.actionLabel}
                </button>
              </article>
            );
          })}
        </div>

        <p className="mt-5 text-center text-[13px] text-[var(--color-text-secondary)]">
          Items marked <strong className="font-medium text-[var(--color-text-primary)]">Planned</strong> are coming soon.
        </p>
      </div>

      {/* Free / Starter / Business summary dialog */}
      <Dialog
        open={Boolean(selectedPlan && selectedPlan.id !== 'enterprise')}
        onClose={() => setSelectedPlan(null)}
        title={selectedPlan ? `${selectedPlan.name} plan summary` : 'Plan summary'}
        description={
          selectedPlan?.id === 'free'
            ? 'NPR 0/mo · Start immediately with a Google account.'
            : selectedPlan
            ? `${selectedPlan.currency ?? ''} ${selectedPlan.priceAmount}${selectedPlan.priceSuffix ?? ''} · Monthly term via administrator-issued activation code.`
            : undefined
        }
      >
        <div className="space-y-4">
          <div className="rounded-[12px] border border-[var(--color-divider)] bg-[var(--color-surface-subtle)] p-4">
            <h3 className="text-[14px] font-semibold mb-2">Included in Release 1</h3>
            <ul className="space-y-2 text-[14px] text-[var(--color-text-secondary)] list-none p-0 m-0">
              {selectedPlan?.currentInclusions.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[13px] leading-[20px] text-[var(--color-text-secondary)]">
            {selectedPlan?.note}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            {selectedPlan?.id === 'free' ? (
              isAuthenticated ? (
                <Link
                  to="/app"
                  onClick={() => setSelectedPlan(null)}
                  className="miyo-btn-primary flex-1 no-underline"
                >
                  Open workspace
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlan(null);
                    promptSignIn('/tools/url-shortener');
                  }}
                  className="miyo-btn-primary flex-1"
                >
                  Get started free
                </button>
              )
            ) : (
              <>
                {isAuthenticated ? (
                  <Link
                    to="/app/settings#activate"
                    onClick={() => setSelectedPlan(null)}
                    className="miyo-btn-primary flex-1 no-underline"
                  >
                    Activate a code
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlan(null);
                      promptSignIn('/plans');
                    }}
                    className="miyo-btn-primary flex-1"
                  >
                    Activate a code
                  </button>
                )}
                <a
                  href={`mailto:${SUPPORT_FALLBACK_EMAIL}?subject=${encodeURIComponent(
                    `Miyo Tools ${selectedPlan?.name ?? ''} plan inquiry`
                  )}`}
                  className="miyo-btn-secondary flex-1 no-underline"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  Contact support
                </a>
              </>
            )}
          </div>
        </div>
      </Dialog>

      {/* Enterprise quote dialog */}
      <Dialog
        open={selectedPlan?.id === 'enterprise'}
        onClose={() => setSelectedPlan(null)}
        title="Request an Enterprise quote"
        description="Send your scope via email. No submission is recorded until you send the message."
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="ent-org" className="block text-[14px] font-medium mb-1.5">
              Organization
            </label>
            <input
              id="ent-org"
              type="text"
              className="miyo-input"
              value={enterpriseForm.organization}
              onChange={(e) =>
                setEnterpriseForm((s) => ({ ...s, organization: e.target.value }))
              }
              placeholder="e.g., Kathmandu Valley School"
            />
          </div>
          <div>
            <label htmlFor="ent-contact" className="block text-[14px] font-medium mb-1.5">
              Contact name and email
            </label>
            <input
              id="ent-contact"
              type="text"
              className="miyo-input"
              value={enterpriseForm.contact}
              onChange={(e) =>
                setEnterpriseForm((s) => ({ ...s, contact: e.target.value }))
              }
              placeholder="name@organization.edu"
            />
          </div>
          <div>
            <label htmlFor="ent-volume" className="block text-[14px] font-medium mb-1.5">
              Expected volume
            </label>
            <input
              id="ent-volume"
              type="text"
              className="miyo-input"
              value={enterpriseForm.volume}
              onChange={(e) =>
                setEnterpriseForm((s) => ({ ...s, volume: e.target.value }))
              }
              placeholder="e.g., 500 short links and 100 QR codes per month"
            />
          </div>
          <div>
            <label htmlFor="ent-req" className="block text-[14px] font-medium mb-1.5">
              Required capabilities
            </label>
            <textarea
              id="ent-req"
              rows={3}
              className="miyo-input min-h-[88px]"
              value={enterpriseForm.requirements}
              onChange={(e) =>
                setEnterpriseForm((s) => ({ ...s, requirements: e.target.value }))
              }
              placeholder="Quotas, timeline, or future features needed"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={handleEnterpriseEmail}
              className="miyo-btn-primary flex-1"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              Open email draft
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              className="miyo-btn-secondary flex-1"
            >
              {copiedEmail ? (
                <Check className="w-4 h-4 text-[var(--color-action-ink)]" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              {copiedEmail ? 'Copied inquiry' : 'Copy inquiry text'}
            </button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}
