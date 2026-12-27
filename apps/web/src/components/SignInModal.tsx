import { useState } from 'react';
import { validateReturnRoute } from '@miyo/contracts';
import { useAuth } from '../shared/auth';
import { Dialog } from './Dialog';

interface SignInModalProps {
  open: boolean;
  onClose: () => void;
  returnRoute?: string;
}

export function SignInModal({ open, onClose, returnRoute = '/' }: SignInModalProps) {
  const { signInLocal } = useAuth();
  const [displayName, setDisplayName] = useState('School Admin');
  const [email, setEmail] = useState('admin@school.example');
  const [pendingGoogle, setPendingGoogle] = useState(false);

  const safeReturn = validateReturnRoute(returnRoute);

  const handleGoogle = () => {
    setPendingGoogle(true);
    window.location.href = `/auth/google?returnTo=${encodeURIComponent(safeReturn)}`;
  };

  const handleLocal = (e: React.FormEvent) => {
    e.preventDefault();
    signInLocal(displayName.trim() || 'Miyo Member', email.trim() || 'member@miyo.example');
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Sign in to continue"
      description="Your draft stays right here."
      maxWidthClass="max-w-[420px]"
    >
      <div className="space-y-4">
        <button
          type="button"
          onClick={handleGoogle}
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
          {pendingGoogle ? 'Redirecting...' : 'Continue with Google'}
        </button>

        <div className="border-t border-[var(--color-divider)] pt-4">
          <p className="text-[12px] text-[var(--color-text-secondary)] mb-3">
            Local preview (before Supabase is connected)
          </p>
          <form onSubmit={handleLocal} className="space-y-2.5">
            <input
              type="text"
              aria-label="Display name"
              className="miyo-input min-h-[44px] text-[14px]"
              placeholder="Display name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <input
              type="email"
              aria-label="Email"
              className="miyo-input min-h-[44px] text-[14px]"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button type="submit" className="miyo-btn-primary w-full">
              Continue in preview
            </button>
          </form>
        </div>
      </div>
    </Dialog>
  );
}
