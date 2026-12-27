import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { validateReturnRoute } from '@miyo/contracts';
import { Credentials } from '../components/SignInModal';
import { useAuth } from '../shared/auth';
import { readPendingDraft } from '../shared/draftStorage';

export function SignInPage() {
  const [params] = useSearchParams();
  const { isAuthenticated } = useAuth();
  const callback = location.pathname === '/auth/callback';
  const target = validateReturnRoute(
    readPendingDraft()?.returnRoute ??
      params.get('returnTo') ??
      (callback ? sessionStorage.getItem('miyo-return') : null) ??
      '/app',
  );
  if (isAuthenticated) return <Navigate replace to={target} />;
  return (
    <main className="min-h-svh grid place-items-center p-5">
      <section className="miyo-surface rounded-[20px] p-7 max-w-[440px] w-full space-y-5">
        <Link to="/">← Miyo Tools</Link>
        <h1 className="text-2xl font-semibold">Sign in</h1>
        {callback && (
          <p role="status">
            If you confirmed your email, sign in below. Otherwise the sign-in link may have expired
            or been cancelled.
          </p>
        )}
        <Credentials returnRoute={target} />
      </section>
    </main>
  );
}
