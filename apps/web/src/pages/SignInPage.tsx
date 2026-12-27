import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Info, ShieldCheck } from 'lucide-react';
import { validateReturnRoute } from '@miyo/contracts';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../shared/auth';
import { readPendingDraft } from '../shared/draftStorage';

export function SignInPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { signInLocal } = useAuth();
  const [displayName, setDisplayName] = useState('School Admin');
  const [email, setEmail] = useState('admin@school.example');
  const [pendingGoogle, setPendingGoogle] = useState(false);

  const returnTo = validateReturnRoute(searchParams.get('returnTo'));
  const pendingDraft = readPendingDraft();

  const handleLocalPreviewSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    signInLocal(displayName.trim() || 'Miyo Member', email.trim() || 'member@miyo.example');
    navigate(pendingDraft?.returnRoute ?? (returnTo === '/' ? '/app' : returnTo), {
      replace: true,
    });
  };

  const handleGoogleRedirect = () => {
    setPendingGoogle(true);
    window.location.href = `/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
  };

  return (
    <div className="min-h-svh flex flex-col items-center justify-center px-4 py-12 bg-[var(--color-canvas)]">
      <div className="w-full max-w-[440px]">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center no-underline">
            <BrandLogo height={30} />
          </Link>
        </div>

        <div className="miyo-surface rounded-[20px] p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.015em]">
              Sign in to Miyo Tools
            </h1>
            <p className="mt-2 text-[14px] leading-[21px] text-[var(--color-text-secondary)]">
              Sign in with Google to save your links and QR codes in a personal workspace.
              {pendingDraft
                ? ' Your pending draft is kept in this tab for up to 10 minutes and will not be created automatically.'
                : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleRedirect}
            disabled={pendingGoogle}
            className="miyo-btn-secondary w-full min-h-[48px] text-[15px] font-semibold"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {pendingGoogle ? 'Redirecting to Google...' : 'Continue with Google'}
          </button>

          <p className="text-[12px] leading-[18px] text-[var(--color-text-secondary)] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-action-ink)]" aria-hidden="true" />
            <span>
              No local password is stored. Trouble signing in? Recover access through your Google
              account settings.
            </span>
          </p>

          {/* Transparent local preview adapter for trying Miyo Tools before Supabase/Worker deployment */}
          <div className="border-t border-[var(--color-divider)] pt-5 space-y-3">
            <div className="flex items-start gap-2 rounded-[10px] border border-[var(--color-divider)] bg-[var(--color-surface-subtle)] p-3 text-[12px] leading-[18px] text-[var(--color-text-secondary)]">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-action-ink)]" aria-hidden="true" />
              <span>
                <strong>Local preview mode:</strong> Cloud OAuth requires your Supabase & Cloudflare
                Worker secrets. Start a local browser workspace below to test creating short links,
                verified QR codes, quotas, and management flows now.
              </span>
            </div>

            <form onSubmit={handleLocalPreviewSignIn} className="space-y-3">
              <div>
                <label htmlFor="local-name" className="block text-[13px] font-medium mb-1">
                  Display name
                </label>
                <input
                  id="local-name"
                  type="text"
                  className="miyo-input min-h-[44px] text-[14px]"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="local-email" className="block text-[13px] font-medium mb-1">
                  Email (local preview only)
                </label>
                <input
                  id="local-email"
                  type="email"
                  className="miyo-input min-h-[44px] text-[14px]"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <button type="submit" className="miyo-btn-primary w-full">
                Enter local preview workspace
              </button>
            </form>
          </div>
        </div>

        <div className="text-center mt-5">
          <Link
            to={returnTo}
            className="inline-flex items-center gap-1.5 text-[14px] text-[var(--color-text-secondary)] hover:text-[var(--color-action-ink)] no-underline min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Cancel and go back
          </Link>
        </div>
      </div>
    </div>
  );
}
