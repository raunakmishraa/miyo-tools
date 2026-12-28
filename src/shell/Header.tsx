import { isBusiness } from '../../contracts/index.ts';
import { TeamDot } from '../shared/teamInbox';
import { useLayoutEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Menu, Plus, X, Link2, QrCode } from 'lucide-react';
import { RELEASE_1_TOOLS } from '../../contracts/index.ts';
import { BrandLogo } from '../components/BrandLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { AllowancePill } from '../components/AllowancePill';
import { useAuth } from '../shared/auth';
import { MobileActions } from './MobileActions';
import { memberNavigation } from './navigation';
import { useHeaderMenu } from './useHeaderMenu';

const links = [
  ['/help/how-to-use', 'How to use'],
  ['/plans', 'Plans'],
] as const;
const row =
  'flex gap-3 items-center min-h-11 px-3 rounded-xl no-underline hover:bg-[var(--color-surface-subtle)] text-sm font-medium';
const panel =
  'absolute top-full mt-2 w-60 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-2 shadow-lg';

export function Header() {
  const { isAuthenticated, user, entitlement, promptSignIn, signOut } = useAuth();
  const { menu, active, toggle, close } = useHeaderMenu();
  const { pathname, hash } = useLocation();
  const inWorkspace = pathname === '/app' || pathname.startsWith('/app/');
  const workspaceLink = isAuthenticated && !inWorkspace && (
    <Link className="miyo-btn-primary no-underline" to="/app" onClick={close}>
      Workspace <TeamDot />
    </Link>
  );
  useLayoutEffect(() => {
    if (!hash) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash]);
  const tools = RELEASE_1_TOOLS.map((tool) => {
    const Icon = tool.id === 'url-shortener' ? Link2 : QrCode;
    return (
      <Link key={tool.id} to={tool.route} className={row} onClick={close}>
        <Icon size={18} />
        {tool.title}
      </Link>
    );
  });
  const common = links.map(([to, label]) => (
    <Link
      className={row + ' aria-[current=page]:underline underline-offset-4'}
      key={to}
      to={to}
      aria-current={pathname + hash === to ? 'page' : undefined}
      onClick={close}
    >
      {label}
    </Link>
  ));
  const signIn = (
    <button
      className="miyo-btn-primary"
      onClick={() => {
        close();
        promptSignIn('/app');
      }}
    >
      Sign in
    </button>
  );
  return (
    <header className="site-nav sticky top-0 z-30 border-b border-[var(--color-divider)] bg-[var(--color-surface)] miyo-sticky">
      <div className="relative max-w-[1440px] mx-auto px-3 sm:px-6 h-[68px] flex items-center gap-2 xl:gap-5">
        <Link
          to="/"
          aria-label="Miyo Tools home"
          className="inline-flex items-center min-h-11 shrink-0 no-underline"
        >
          <BrandLogo height={26} />
        </Link>
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center whitespace-nowrap"
        >
          <div className="relative" ref={menu === 'tools' ? active : null}>
            <button className="miyo-btn-ghost" {...toggle('tools')}>
              Tools <ChevronDown size={16} />
            </button>
            {menu === 'tools' && <div className={panel + ' left-0'}>{tools}</div>}
          </div>
          {common}
        </nav>
        <div className="ml-auto flex gap-1 xl:gap-3 items-center">
          {isAuthenticated && (
            <div className="hidden sm:block">
              <AllowancePill entitlement={entitlement} />
            </div>
          )}
          <ThemeToggle compact />
          <div className="hidden lg:flex items-center gap-2">
            {isAuthenticated ? (
              <>
                {inWorkspace ? (
                  <div className="relative" ref={menu === 'create' ? active : null}>
                    <button className="miyo-btn-primary" {...toggle('create')}>
                      <Plus size={16} />
                      Create
                    </button>
                    {menu === 'create' && <div className={panel + ' right-0'}>{tools}</div>}
                  </div>
                ) : (
                  workspaceLink
                )}
                <div className="relative" ref={menu === 'profile' ? active : null}>
                  <button
                    className="cursor-pointer size-11 rounded-full border border-[var(--color-divider)] bg-[var(--color-surface-subtle)] font-semibold"
                    aria-label="Account menu"
                    {...toggle('profile')}
                  >
                    {user?.displayName?.[0]?.toUpperCase() || 'M'}
                  </button>
                  {menu === 'profile' && (
                    <div className={panel + ' right-0'}>
                      <div className="px-3 py-2 border-b border-[var(--color-divider)]">
                        <p className="truncate font-medium">{user?.displayName}</p>
                        <p className="text-xs truncate">{user?.email}</p>
                      </div>
                      <Link className={row} onClick={close} to="/app/settings">
                        Settings
                      </Link>
                      <Link className={row} onClick={close} to="/plans">
                        Plans &amp; allowance
                      </Link>
                      <button
                        className={row + ' cursor-pointer w-full text-[var(--color-danger)]'}
                        onClick={() => {
                          close();
                          void signOut();
                        }}
                      >
                        Sign out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              signIn
            )}
          </div>
          <div className="lg:hidden" ref={menu === 'mobile' ? active : null}>
            <button
              className="relative miyo-btn-ghost w-11"
              {...toggle('mobile')}
              aria-label={menu === 'mobile' ? 'Close navigation menu' : 'Open navigation menu'}
            >
              <span className="absolute right-0 top-0 leading-none">
                <TeamDot />
              </span>
              {menu === 'mobile' ? <X size={20} /> : <Menu size={20} />}
            </button>
            {menu === 'mobile' && (
              <nav
                aria-label="Mobile navigation"
                className="absolute inset-x-0 top-full max-h-[calc(100dvh-70px)] overflow-y-auto bg-[var(--color-surface)] shadow-lg border-t border-[var(--color-divider)] p-3"
              >
                {common}
                {isAuthenticated ? (
                  <>
                    <div className="flex items-center justify-between border-t border-[var(--color-divider)] mt-2 pt-2">
                      {workspaceLink}
                      {inWorkspace && pathname !== '/app' && (
                        <Link className={row} to="/app" onClick={close}>
                          Overview
                        </Link>
                      )}
                      <div className="sm:hidden">
                        <AllowancePill entitlement={entitlement} />
                      </div>
                    </div>
                    {memberNavigation(user?.isAdmin,isBusiness(entitlement?.planId))
                      .filter(
                        (item) =>
                          !['/app', '/app/analytics', '/app/settings', '/help/how-to-use'].includes(
                            item.to,
                          ),
                      )
                      .map(({ to, label, icon: Icon }) => (
                        <Link key={to} className={row} to={to} onClick={close}>
                          <Icon size={18} />
                          {label}
                          {to === '/app/teams' && <TeamDot />}
                        </Link>
                      ))}
                    <MobileActions close={close} inWorkspace={inWorkspace} />
                  </>
                ) : (
                  <>
                    {tools}
                    <div className="mt-2">{signIn}</div>
                  </>
                )}
              </nav>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
