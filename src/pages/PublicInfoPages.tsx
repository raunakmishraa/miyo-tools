import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Flag } from 'lucide-react';
import { SUPPORT_FALLBACK_EMAIL, type ReportReason } from '../../contracts/index.ts';
import { workspaceApi } from '../shared/apiClient';

export function ReportPage() {
  const [searchParams] = useSearchParams();
  const [code, setCode] = useState(searchParams.get('code') ?? '');
  const [reason, setReason] = useState<ReportReason>('phishing');
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      setError('Enter the short link code or URL you want to report.');
      return;
    }
    setError('');
    const cleanCode = code.trim().replace(/^(?:https?:\/\/[^/]+)?\/?(?:r\/)?/i, '').split(/[/?#]/)[0] ?? '';
    try{const res = await workspaceApi.submitReport(cleanCode, reason, note);
    setReference(res.reference);}catch{setError('Unable to submit your report. Try again.')}
  };

  return (
    <section className="px-4 sm:px-6 lg:px-10 py-10 sm:py-14">
      <div className="max-w-[600px] mx-auto miyo-surface rounded-[20px] p-6 sm:p-8">
        <div className="flex items-start gap-3 mb-6">
          <Flag className="w-5 h-5 text-[var(--color-danger)] shrink-0 mt-1" aria-hidden="true" />
          <div>
            <h1 className="text-[26px] leading-[34px] font-semibold">Report a Miyo link</h1>
            <p className="mt-1 text-[14px] leading-[21px] text-[var(--color-text-secondary)]">
              Help keep Miyo Tools safe. Operators review reports and can disable abusive links
              and suspend offending accounts.
            </p>
          </div>
        </div>

        {reference ? (
          <div role="status" className="rounded-[12px] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-5 space-y-2">
            <p className="font-semibold flex items-center gap-2 text-[var(--color-action-ink)]">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              Report received
            </p>
            <p className="text-[14px] text-[var(--color-text-primary)]">
              Reference number: <span className="font-mono font-semibold">{reference}</span>
            </p>
            <p className="text-[13px] text-[var(--color-text-secondary)]">
              Operators will triage this link shortly. Save the reference if you follow up with
              support.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="report-code" className="block text-[14px] font-medium mb-1.5">
                Miyo short link or code
              </label>
              <input
                id="report-code"
                type="text"
                className="miyo-input"
                placeholder="e.g., apply or https://miyo-tools.workers.dev/apply"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              {error && <p role="alert" className="mt-1 text-[13px] text-[var(--color-danger)]">{error}</p>}
            </div>

            <div>
              <label htmlFor="report-reason" className="block text-[14px] font-medium mb-1.5">
                Reason
              </label>
              <select
                id="report-reason"
                className="miyo-input"
                value={reason}
                onChange={(e) => setReason(e.target.value as ReportReason)}
              >
                <option value="phishing">Phishing or fake sign-in</option>
                <option value="malware">Malware or suspicious download</option>
                <option value="spam">Spam or unsolicited bulk link</option>
                <option value="impersonation">Impersonation</option>
                <option value="illegal_content">Illegal content</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="report-note" className="block text-[14px] font-medium mb-1.5">
                Short note <span className="font-normal text-[var(--color-text-secondary)]">(optional)</span>
              </label>
              <textarea
                id="report-note"
                rows={3}
                maxLength={500}
                className="miyo-input min-h-[88px]"
                placeholder="Where did you encounter this link?"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <button type="submit" className="miyo-btn-primary">
              Submit report
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

export function PrivacyPage() {
  return (
    <article className="px-4 sm:px-6 lg:px-10 py-10 sm:py-14 max-w-[740px] mx-auto space-y-5">
      <h1 className="text-[30px] leading-[38px] font-semibold">Privacy policy</h1>
      <p className="text-[15px] leading-[24px] text-[var(--color-text-secondary)]">
        Miyo Tools stores only the data required to run your workspace, enforce daily allowances,
        and keep public links safe.
      </p>
      <div className="space-y-4 text-[15px] leading-[24px] text-[var(--color-text-secondary)]">
        <section>
          <h2 className="text-[18px] font-semibold text-[var(--color-text-primary)] mb-1">
            What we store
          </h2>
          <p>
            Supabase account ID, display name, email, saved short link destinations and titles,
            Team names and invite addresses, QR code rendering recipes (not image blobs), plan entitlements, and abuse reports.
          </p>
        </section>
        <section>
          <h2 className="text-[18px] font-semibold text-[var(--color-text-primary)] mb-1">
            Link analytics
          </h2>
          <p>
            We store daily counts of link clicks and dynamic QR visits. Analytics do not store individual visitor identities or IP addresses. Daily creation
            limits are tracked separately using a daily network digest.
          </p>
        </section>
        <section>
          <h2 className="text-[18px] font-semibold text-[var(--color-text-primary)] mb-1">
            Deletion & retention
          </h2>
          <p>
            Deleting your account immediately disables active redirects and removes personal data
            and static QR payloads within 30 days. Non-reusable code tombstones are retained solely
            to prevent hijacking of previously distributed links.
          </p>
        </section>
      </div>
    </article>
  );
}

export function TermsPage() {
  return (
    <article className="px-4 sm:px-6 lg:px-10 py-10 sm:py-14 max-w-[740px] mx-auto space-y-5">
      <h1 className="text-[30px] leading-[38px] font-semibold">Terms & acceptable use</h1>
      <div className="space-y-4 text-[15px] leading-[24px] text-[var(--color-text-secondary)]">
        <p>
          You may not use Miyo Tools to distribute phishing pages, malware, spam, impersonation,
          illegal content, or redirect loops.
        </p>
        <p>
          Operators may pause or block unsafe links and suspend offending accounts at any time to
          protect recipients. Abuse controls operate independently of billing status.
        </p>
        <p>
          The zero-cost pilot carries no uptime SLA. Do not rely on free pilot hosting for
          safety-critical or irreversible mass-printed links without an approved continuity plan.
        </p>
      </div>
    </article>
  );
}

export function HelpPage() {
  return (
    <article className="px-4 sm:px-6 lg:px-10 py-10 sm:py-14 max-w-[740px] mx-auto space-y-5">
      <h1 className="text-[30px] leading-[38px] font-semibold">Help & support</h1>
      <p className="text-[15px] leading-[24px] text-[var(--color-text-secondary)]">
        Need help with an activation code, a paused link, or an Enterprise inquiry? Reach the Miyo
        Holding operations team at{' '}
        <a
          href={`mailto:${SUPPORT_FALLBACK_EMAIL}`}
          className="text-[var(--color-action-ink)] underline font-medium"
        >
          {SUPPORT_FALLBACK_EMAIL}
        </a>
        .
      </p>
      <p className="text-[15px] leading-[24px] text-[var(--color-text-secondary)]">
        To report an unsafe short link, use the{' '}
        <Link to="/report" className="text-[var(--color-action-ink)] underline font-medium">
          abuse reporting form
        </Link>
        .
      </p>
    </article>
  );
}

export function NotFoundPage() {
  return (
    <section className="px-4 sm:px-6 py-20 text-center max-w-[520px] mx-auto">
      <h1 className="text-[32px] font-semibold">Page not found</h1>
      <p className="mt-2 text-[15px] text-[var(--color-text-secondary)]">
        The page you requested does not exist on Miyo Tools.
      </p>
      <Link to="/" className="miyo-btn-primary mt-6 no-underline">
        Return home
      </Link>
    </section>
  );
}
