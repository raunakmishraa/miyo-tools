import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, LogOut, Trash2 } from 'lucide-react';
import { formatLocalResetTime } from '@miyo/contracts';
import { useAuth } from '../../shared/auth';
import { ApiClientError, localApi } from '../../shared/apiClient';
import { ThemeToggle } from '../../components/ThemeToggle';
import { AllowancePill } from '../../components/AllowancePill';
import { Dialog } from '../../components/Dialog';

export function SettingsPage() {
  const { user, entitlement, counts, refreshMe, signOut, deleteAccount } = useAuth();
  const navigate = useNavigate();

  const [code, setCode] = useState('');
  const [issuedLocalCode, setIssuedLocalCode] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const res = await localApi.redeemActivationCode(code);
      refreshMe();
      setCode('');
      setSuccess(
        `${res.entitlement.planName} activated. Expires ${
          res.entitlement.expiresAtUtc
            ? new Date(res.entitlement.expiresAtUtc).toLocaleDateString()
            : ''
        }.`
      );
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.payload.message);
      else setError('Could not redeem code.');
    }
  };

  const handleIssueLocalTestCode = async (planId: 'starter' | 'business') => {
    const generated = await localApi.issueLocalTestCode(planId);
    setIssuedLocalCode(generated);
    setCode(generated);
    setError('');
  };

  return (
    <div className="max-w-[720px] space-y-6">
      <div>
        <h1 className="text-[28px] leading-[36px] font-semibold tracking-[-0.02em]">
          Settings
        </h1>
        <p className="mt-1 text-[14px] text-[var(--color-text-secondary)]">
          Manage your profile, theme, plan activation, and account lifecycle.
        </p>
      </div>

      {/* Profile */}
      <section className="miyo-surface rounded-[16px] p-6 space-y-3">
        <h2 className="text-[18px] font-semibold">Profile</h2>
        <div className="text-[14px] space-y-1">
          <p className="m-0">
            <span className="text-[var(--color-text-secondary)]">Name:</span> {user?.displayName}
          </p>
          <p className="m-0">
            <span className="text-[var(--color-text-secondary)]">Email:</span> {user?.email}
          </p>
          <p className="m-0">
            <span className="text-[var(--color-text-secondary)]">Workspace:</span>{' '}
            {user?.workspaceName}
          </p>
        </div>
      </section>

      {/* Theme */}
      <section className="miyo-surface rounded-[16px] p-6 space-y-3">
        <h2 className="text-[18px] font-semibold">Appearance</h2>
        <p className="text-[14px] text-[var(--color-text-secondary)] m-0">
          Choose light, dark, or match your system. Your logo and palette adapt automatically.
        </p>
        <ThemeToggle />
      </section>

      {/* Plan & Activation */}
      <section id="activate" className="miyo-surface rounded-[16px] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[18px] font-semibold">Plan & allowance</h2>
          <AllowancePill entitlement={entitlement} />
        </div>
        {entitlement && (
          <p className="text-[14px] text-[var(--color-text-secondary)] m-0">
            {entitlement.expiresAtUtc
              ? `Active until ${new Date(entitlement.expiresAtUtc).toLocaleDateString()}.`
              : `Resets daily at 00:00 UTC (${formatLocalResetTime(entitlement.resetsAtUtc)}).`}
          </p>
        )}

        <form onSubmit={handleRedeem} className="space-y-3 pt-2 border-t border-[var(--color-divider)]">
          <label htmlFor="settings-code" className="flex items-center gap-2 text-[14px] font-medium">
            <KeyRound className="w-4 h-4 text-[var(--color-action-ink)]" />
            Activate code
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="settings-code"
              type="text"
              className="miyo-input font-mono uppercase"
              placeholder="MIYO-XXXXX-XXXXX-XXXXX-XXXXX"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError('');
              }}
            />
            <button type="submit" className="miyo-btn-primary shrink-0">
              Redeem
            </button>
          </div>
          {error && (
            <p role="alert" className="flex items-start gap-2 text-[13px] text-[var(--color-danger)] m-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="flex items-start gap-2 text-[13px] text-[var(--color-action-ink)] m-0">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              {success}
            </p>
          )}
          {user?.authMode === 'local-preview' && (
            <div className="pt-1 text-[12px] text-[var(--color-text-secondary)] flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Local test code:</span>
              <button
                type="button"
                onClick={() => handleIssueLocalTestCode('starter')}
                className="underline text-[var(--color-action-ink)] font-medium cursor-pointer"
              >
                Issue Starter
              </button>
              <button
                type="button"
                onClick={() => handleIssueLocalTestCode('business')}
                className="underline text-[var(--color-action-ink)] font-medium cursor-pointer"
              >
                Issue Business
              </button>
              {issuedLocalCode && (
                <span className="font-mono">{issuedLocalCode}</span>
              )}
            </div>
          )}
        </form>
      </section>

      {/* Sign out & Delete account */}
      <section className="miyo-surface rounded-[16px] p-6 space-y-4">
        <h2 className="text-[18px] font-semibold">Session & account</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              signOut();
              navigate('/');
            }}
            className="miyo-btn-secondary"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="miyo-btn-ghost text-[var(--color-danger)]"
          >
            <Trash2 className="w-4 h-4" />
            Delete account
          </button>
        </div>
      </section>

      <Dialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Delete your account?"
        description="This action disables active redirects immediately and removes personal data within 30 days."
      >
        <div className="space-y-4">
          <div className="rounded-[12px] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-4 text-[14px] text-[var(--color-danger)]">
            Affected items in your workspace: <strong>{counts.activeLinks}</strong> active links and{' '}
            <strong>{counts.savedQrCodes}</strong> saved QR codes.
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              className="miyo-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                deleteAccount();
                navigate('/');
              }}
              className="miyo-btn-danger"
            >
              Confirm deletion
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
