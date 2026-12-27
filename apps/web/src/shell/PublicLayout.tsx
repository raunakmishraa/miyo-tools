import { MobileActions, useCloseMobileMenu } from './MobileActions';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ChevronDown, Menu, QrCode, Link2, X } from 'lucide-react';
import { RELEASE_1_TOOLS } from '@miyo/contracts';
import { BrandLogo } from '../components/BrandLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../shared/auth';

export function PublicLayout() {
  const { isAuthenticated, promptSignIn } = useAuth();
  const navigate = useNavigate();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useCloseMobileMenu(setMobileMenuOpen);

  return (
    <div className="min-h-svh flex flex-col bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-[var(--color-divider)] bg-[var(--color-surface)]/95 backdrop-blur-sm miyo-sticky">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 h-[68px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/" className="no-underline shrink-0 inline-flex items-center min-h-[44px]">
              <BrandLogo height={26} />
            </Link>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setToolsOpen((o) => !o)}
                  aria-expanded={toolsOpen}
                  aria-haspopup="menu"
                  className="miyo-btn-ghost"
                >
                  <span>Tools</span>
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                </button>
                {toolsOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setToolsOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute left-0 mt-1 w-[260px] rounded-[14px] border border-[var(--color-divider)] bg-[var(--color-surface)] p-2 z-20"
                      style={{ boxShadow: 'var(--shadow-float)' }}
                    >
                      {RELEASE_1_TOOLS.map((tool) => {
                        const Icon = tool.id === 'url-shortener' ? Link2 : QrCode;
                        return (
                          <button
                            key={tool.id}
                            role="menuitem"
                            type="button"
                            onClick={() => {
                              setToolsOpen(false);
                              navigate(tool.route);
                            }}
                            className="w-full flex items-start gap-3 p-3 rounded-[10px] text-left hover:bg-[var(--color-surface-subtle)] transition-colors cursor-pointer"
                          >
                            <Icon
                              className="w-5 h-5 text-[var(--color-action-ink)] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>
                              <span className="block text-[14px] font-semibold text-[var(--color-text-primary)]">
                                {tool.title}
                              </span>
                              <span className="block text-[12px] leading-[17px] text-[var(--color-text-secondary)] mt-0.5">
                                {tool.description}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <NavLink
                to="/plans"
                className={({ isActive }) =>
                  `miyo-btn-ghost no-underline ${
                    isActive ? 'text-[var(--color-action-ink)]' : ''
                  }`
                }
              >
                Plans
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle compact />
            <div className="hidden md:flex items-center gap-2">
              {isAuthenticated ? (
                <Link to="/app" className="miyo-btn-primary no-underline">
                  Workspace
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => promptSignIn('/app')}
                  className="miyo-btn-primary"
                >
                  Sign in
                </button>
              )}
            </div>
            <div className="md:hidden"><button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="miyo-btn-ghost w-11 h-11 p-0"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button></div>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden max-h-[calc(100dvh-72px)] overflow-y-auto border-t border-[var(--color-divider)] bg-[var(--color-surface)] px-4 py-3 space-y-1"
          >
            {isAuthenticated ? <MobileActions close={()=>setMobileMenuOpen(false)} /> : <>{RELEASE_1_TOOLS.map((tool) => (
              <Link
                key={tool.id}
                to={tool.route}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center min-h-[44px] px-3 rounded-[10px] text-[15px] font-medium text-[var(--color-text-primary)] no-underline hover:bg-[var(--color-surface-subtle)]"
              >
                {tool.title}
              </Link>
            ))}
            <Link
              to="/plans"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center min-h-[44px] px-3 rounded-[10px] text-[15px] font-medium text-[var(--color-text-primary)] no-underline hover:bg-[var(--color-surface-subtle)]"
            >
              Plans
            </Link>
            </>}
            <div className="pt-2">
              {isAuthenticated ? (
                <Link
                  to="/app"
                  onClick={() => setMobileMenuOpen(false)}
                  className="miyo-btn-primary w-full no-underline"
                >
                  Workspace
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    promptSignIn('/app');
                  }}
                  className="miyo-btn-primary w-full"
                >
                  Sign in
                </button>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--color-divider)] bg-[var(--color-surface)] mt-12">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <Link to="/" aria-label="Miyo Tools home" className="inline-flex items-center min-h-[44px]"><BrandLogo height={22} /></Link>
              <p className="mt-2 text-[13px] text-[var(--color-text-secondary)]">
                Miyo Holding · Building Possibilities.
              </p>
            </div>
            <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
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
    </div>
  );
}
