import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, Link2, QrCode } from 'lucide-react';
import type { QrCodeRecord, ShortLinkRecord } from '@miyo/contracts';
import { useAuth } from '../../shared/auth';
import { workspaceApi } from '../../shared/apiClient';
import { copyToClipboard } from '../../shared/clipboard';
import { AllowancePill } from '../../components/AllowancePill';

export function OverviewPage() {
  const { user, entitlement, counts } = useAuth();
  const [recentLinks, setRecentLinks] = useState<ShortLinkRecord[]>([]);
  const [recentQr, setRecentQr] = useState<QrCodeRecord[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      setRecentLinks(workspaceApi.listLinks({ pageSize: 5 }).items);
      setRecentQr(workspaceApi.listQrCodes({ pageSize: 5 }).items);
    } catch {
      // Ignore if signed out
    }
  }, [counts.activeLinks, counts.savedQrCodes]);

  const handleCopy = async (id: string, text: string) => {
    const res = await copyToClipboard(text);
    if (res.ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const recentCombined = [
    ...recentLinks.map((l) => ({ kind: 'link' as const, createdAt: l.createdAt, data: l })),
    ...recentQr.map((q) => ({ kind: 'qr' as const, createdAt: q.createdAt, data: q })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[36px] font-semibold tracking-[-0.02em]">
            Overview
          </h1>
          <p className="mt-1 text-[14px] text-[var(--color-text-secondary)]">
            {user?.workspaceName} · Manage your short links and QR codes.
          </p>
        </div>
        <AllowancePill entitlement={entitlement} showReset />
      </div>

      {/* Two tool shortcuts (Framework §2) */}
      <section aria-label="Tools" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          to="/tools/url-shortener"
          className="miyo-surface rounded-[16px] p-5 no-underline hover:border-[var(--color-control-border)] transition-colors flex items-start justify-between gap-4"
        >
          <div>
            <Link2 className="w-5 h-5 text-[var(--color-action-ink)] mb-3" aria-hidden="true" />
            <h2 className="text-[18px] font-semibold text-[var(--color-text-primary)]">
              URL Shortener
            </h2>
            <p className="mt-1 text-[14px] text-[var(--color-text-secondary)]">
              Create a short Miyo link with an optional custom alias.
            </p>
          </div>
          <ArrowRight className="w-5 h-5 text-[var(--color-text-secondary)] shrink-0" aria-hidden="true" />
        </Link>

        <Link
          to="/tools/qr-generator"
          className="miyo-surface rounded-[16px] p-5 no-underline hover:border-[var(--color-control-border)] transition-colors flex items-start justify-between gap-4"
        >
          <div>
            <QrCode className="w-5 h-5 text-[var(--color-action-ink)] mb-3" aria-hidden="true" />
            <h2 className="text-[18px] font-semibold text-[var(--color-text-primary)]">
              QR Generator
            </h2>
            <p className="mt-1 text-[14px] text-[var(--color-text-secondary)]">
              Generate static or editable dynamic QR codes for print.
            </p>
          </div>
          <ArrowRight className="w-5 h-5 text-[var(--color-text-secondary)] shrink-0" aria-hidden="true" />
        </Link>
      </section>

      {/* Real counts only (no invented metrics!) */}
      <section aria-label="Workspace counts" className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="miyo-surface rounded-[16px] p-5">
          <p className="text-[13px] text-[var(--color-text-secondary)]">Active links</p>
          <p className="mt-1 text-[28px] font-semibold tabular-nums">{counts.activeLinks}</p>
        </div>
        <div className="miyo-surface rounded-[16px] p-5">
          <p className="text-[13px] text-[var(--color-text-secondary)]">Saved QR codes</p>
          <p className="mt-1 text-[28px] font-semibold tabular-nums">{counts.savedQrCodes}</p>
        </div>
        <div className="miyo-surface rounded-[16px] p-5 col-span-2 sm:col-span-1">
          <p className="text-[13px] text-[var(--color-text-secondary)]">Remaining allowance</p>
          <p className="mt-1 text-[22px] font-semibold">
            {entitlement?.unlimitedLinks
              ? 'Unlimited links'
              : `${entitlement?.remainingShared ?? 0} of ${entitlement?.sharedLimit ?? 5}`}
          </p>
        </div>
      </section>

      {/* 5 Recent items */}
      <section aria-labelledby="recent-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="recent-heading" className="text-[20px] leading-[28px] font-semibold">
            Recent items
          </h2>
          <div className="flex items-center gap-3 text-[14px]">
            <Link to="/app/links" className="text-[var(--color-action-ink)] no-underline hover:underline">
              My links
            </Link>
            <Link to="/app/qr" className="text-[var(--color-action-ink)] no-underline hover:underline">
              My QR codes
            </Link>
          </div>
        </div>

        {recentCombined.length === 0 ? (
          <div className="miyo-surface rounded-[16px] p-8 text-center space-y-3">
            <p className="text-[15px] text-[var(--color-text-secondary)]">
              Nothing saved yet. Create your first short link or QR code to get started.
            </p>
            <Link to="/tools/url-shortener" className="miyo-btn-primary no-underline">
              Shorten a link
            </Link>
          </div>
        ) : (
          <div className="miyo-surface rounded-[16px] divide-y divide-[var(--color-divider)]">
            {recentCombined.map((entry) =>
              entry.kind === 'link' ? (
                <div
                  key={`link-${entry.data.id}`}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link2 className="w-4 h-4 text-[var(--color-action-ink)] shrink-0" aria-hidden="true" />
                      <Link
                        to={`/app/links/${entry.data.id}`}
                        className="text-[15px] font-semibold text-[var(--color-text-primary)] no-underline hover:underline truncate"
                      >
                        {entry.data.title || `/r/${entry.data.code}`}
                      </Link>
                      <span className="text-[12px] px-2 py-0.5 rounded-full border border-[var(--color-divider)] text-[var(--color-text-secondary)] capitalize">
                        {entry.data.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-[var(--color-text-secondary)] truncate">
                      /r/{entry.data.code} → {entry.data.hostname}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(entry.data.id, entry.data.shortUrl)}
                      className="miyo-btn-secondary min-h-[40px] px-3 text-[13px]"
                    >
                      {copiedId === entry.data.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === entry.data.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  key={`qr-${entry.data.id}`}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <QrCode className="w-4 h-4 text-[var(--color-action-ink)] shrink-0" aria-hidden="true" />
                      <Link
                        to={`/app/qr/${entry.data.id}`}
                        className="text-[15px] font-semibold text-[var(--color-text-primary)] no-underline hover:underline truncate"
                      >
                        {entry.data.title || entry.data.hostname}
                      </Link>
                      <span className="text-[12px] px-2 py-0.5 rounded-full border border-[var(--color-divider)] text-[var(--color-text-secondary)] capitalize">
                        {entry.data.mode} QR
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-[var(--color-text-secondary)] truncate">
                      {entry.data.hostname}
                    </p>
                  </div>
                  <Link
                    to={`/app/qr/${entry.data.id}`}
                    className="miyo-btn-secondary min-h-[40px] px-3 text-[13px] no-underline shrink-0"
                  >
                    Open
                  </Link>
                </div>
              )
            )}
          </div>
        )}
      </section>
    </div>
  );
}
