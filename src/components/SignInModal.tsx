import { useState } from 'react';
import { validateReturnRoute } from '../../contracts/index.ts';
import { useAuth } from '../shared/auth';
import { supabase, callback } from '../shared/supabase';
import { Dialog } from './Dialog';

export function Credentials({ returnRoute }: { returnRoute: string }) {
  const { authError } = useAuth();
  const [signup, toggle] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [note, notify] = useState('');
  async function submit(form?: HTMLFormElement) {
    wait(true);
    warn('');
    notify('');
    try {
      sessionStorage.setItem('miyo-return', validateReturnRoute(returnRoute));
      if (!form) {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: callback },
        });
        if (error) throw error;
        return;
      }
      const fields = new FormData(form);
      const credentials = {
        email: String(fields.get('email')).trim(),
        password: String(fields.get('password')),
      };
      const { data, error } = signup
        ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: callback } })
        : await supabase.auth.signInWithPassword(credentials);
      if (error) throw error;
      if (!data.session) {
        notify('Check your email to confirm your account, then sign in.');
        toggle(false);
        form.reset();
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Unable to sign in. Please retry.');
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-4">
      <button
        type="button"
        className="miyo-btn-secondary w-full"
        disabled={busy}
        onClick={() => submit()}
      >
        Continue with Google
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
        className="space-y-4"
      >
        <label className="block">
          Email
          <input
            className="miyo-input mt-1 w-full"
            type="email"
            required
            name="email"
            autoComplete="email"
          />
        </label>
        <label className="block">
          Password
          <input
            className="miyo-input mt-1 w-full"
            type="password"
            name="password"
            required
            autoComplete={signup ? 'new-password' : 'current-password'}
          />
        </label>
        {(error || authError) && (
          <p role="alert" className="text-[var(--color-danger)]">
            {error || authError}
          </p>
        )}
        {note && <p role="status">{note}</p>}
        <button className="miyo-btn-primary w-full" disabled={busy}>
          {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in with email'}
        </button>
      </form>
      <button
        type="button"
        className="miyo-btn-ghost w-full"
        disabled={busy}
        onClick={() => {
          toggle(!signup);
          warn('');
          notify('');
        }}
      >
        {signup ? 'Already registered? Sign in' : 'Create an account'}
      </button>
    </div>
  );
}
export function SignInModal({
  open,
  onClose,
  returnRoute = '/',
}: {
  open: boolean;
  onClose: () => void;
  returnRoute?: string;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Sign in to continue"
      description="Your draft stays right here."
      maxWidthClass="max-w-[420px]"
    >
      {open && <Credentials returnRoute={returnRoute} />}
    </Dialog>
  );
}
