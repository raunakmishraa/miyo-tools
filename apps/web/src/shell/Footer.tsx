import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
export function Footer({ workspace = false } = {}) {
  return (
    <footer className={`border-t border-[var(--color-divider)] bg-[var(--color-surface)] ${workspace ? "" : "mt-12"}`}>
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <Link
              to="/"
              aria-label="Miyo Tools home"
              className="inline-flex items-center min-h-[44px]"
            >
              <BrandLogo height={22} />
            </Link>
            <p className="mt-2 text-[13px] text-[var(--color-text-secondary)]">
              Miyo Holding · Building Possibilities.
            </p>
          </div>
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap gap-x-6 gap-y-2 text-[14px]"
          >
            <Link to="/help/how-to-use" className="inline-flex items-center min-h-[44px]">
              How to use
            </Link>
            <Link
              to="/report"
              className="min-h-[44px] inline-flex items-center text-[var(--color-text-secondary)] hover:text-[var(--color-action-ink)] no-underline"
            >
              Report abuse
            </Link>
            <Link
              to="/privacy"
              className="min-h-[44px] inline-flex items-center text-[var(--color-text-secondary)] hover:text-[var(--color-action-ink)] no-underline"
            >
              Privacy
            </Link>
            <Link
              to="/terms"
              className="min-h-[44px] inline-flex items-center text-[var(--color-text-secondary)] hover:text-[var(--color-action-ink)] no-underline"
            >
              Terms
            </Link>
            <Link
              to="/help"
              className="min-h-[44px] inline-flex items-center text-[var(--color-text-secondary)] hover:text-[var(--color-action-ink)] no-underline"
            >
              Help
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
