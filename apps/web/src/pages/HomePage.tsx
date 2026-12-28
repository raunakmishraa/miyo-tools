import { Link } from 'react-router-dom';
import { QrCode, ArrowUpRight } from 'lucide-react';
import { UrlShortenerComposer } from '../tools/url-shortener/UrlShortenerComposer';
import { useAuth } from '../shared/auth';
import { Traffic } from './member/AnalyticsPage';

export function HomePage() {
  const { isAuthenticated } = useAuth();
  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-8">
      <section className="intro-miyo">
        <Link to="/tools/qr-generator" className="qr-jump">
          <QrCode size={18} /> Create a QR code <ArrowUpRight size={16} />
        </Link>
        <h1>
          Small Links. <span>Big Impact.</span>
        </h1>
        <p>Shorten a URL, share it anywhere, and track visits to your links and QR codes.</p>
      </section>
      <UrlShortenerComposer returnRoute="/" compact />
      {isAuthenticated ? (
        <div className="mt-14">
          <Traffic summary />
        </div>
      ) : (
        <div className="text-center mt-6 text-sm text-[var(--color-text-secondary)]">
          Sign in to start. 25 free creations per IP each day, up to 250 per month.{' '}
          <Link
            className="font-semibold text-[var(--color-action-ink)] underline"
            to="/help/how-to-use"
          >
            How it works
          </Link>
        </div>
      )}
    </div>
  );
}
