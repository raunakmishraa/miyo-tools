import { useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound } from 'lucide-react';
import { formatLocalResetTime, getNextUtcMidnightIso } from '../../contracts/index.ts';
import { PricingSection } from '../components/PricingSection';
import { useAuth } from '../shared/auth';
import { ApiClientError, workspaceApi } from '../shared/apiClient';

export function PlansPage() {
  const { isAuthenticated, entitlement, refreshMe, promptSignIn } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const location = useLocation();
  useEffect(() => {
    const activate = location.hash === '#activate';
    if (activate) document.getElementById('plan-code')?.focus({ preventScroll: true });
    if (activate) document.getElementById('activate')?.scrollIntoView({ behavior: 'instant' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location]);

  const resetIso = entitlement?.resetsAtUtc ?? getNextUtcMidnightIso();

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!code.trim()) {
      setError('Enter an activation code.');
      return;
    }
    if (!isAuthenticated) {
      promptSignIn('/plans');
      return;
    }
    setSubmitting(true);
    try {
      const res = await workspaceApi.redeemActivationCode(code);
      refreshMe();
      setCode('');
      setSuccess(
        `${res.entitlement.planName} activated until ${
          res.entitlement.expiresAtUtc
            ? new Date(res.entitlement.expiresAtUtc).toLocaleDateString()
            : 'term end'
        }.`
      );
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.payload.message);
      else setError('Could not redeem this code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pb-12">
      <section className="px-4 sm:px-6 lg:px-10 pt-10 text-center">
        <div className="max-w-[680px] mx-auto">
          <h1 className="text-[30px] sm:text-[36px] leading-[38px] sm:leading-[44px] font-semibold tracking-[-0.02em]">
            Plans
          </h1>
          <p className="mt-2 text-[15px] text-[var(--color-text-secondary)]">
            Daily limits reset at <strong>00:00 UTC</strong> ({formatLocalResetTime(resetIso)} local). Monthly limits reset on the first of each month UTC.
          </p>
        </div>
      </section>

      <PricingSection />

      <section id="activate" className="scroll-mt-20 px-4 sm:px-6 lg:px-10 pt-4 pb-8">
        <div className="max-w-[560px] mx-auto miyo-surface rounded-[20px] p-6">
          <div className="flex items-center gap-2.5 mb-4">
            <KeyRound
              className="w-5 h-5 text-[var(--color-action-ink)] shrink-0"
              aria-hidden="true"
            />
            <h2 className="text-[18px] font-semibold">Activate a code</h2>
          </div>

          <form onSubmit={handleRedeem} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="plan-code"
                type="text"
                autoComplete="off"
                spellCheck={false}
                aria-label="Activation code"
                className="miyo-input font-mono uppercase"
                placeholder="MIYO-…"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setError('');
                }}
              />
              <button type="submit" disabled={submitting} className="miyo-btn-primary shrink-0">
                {submitting ? 'Checking...' : 'Activate'}
              </button>
            </div>
            {error && (
              <p role="alert" className="flex items-start gap-2 text-[13px] text-[var(--color-danger)] m-0">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                {error}
              </p>
            )}
            {success && (
              <p role="status" className="flex items-start gap-2 text-[13px] text-[var(--color-action-ink)] m-0">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                {success}
              </p>
            )}
          </form>
        </div>
      </section>
    </div>
  );
}
