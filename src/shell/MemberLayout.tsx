import { isBusiness } from '../../contracts/index.ts';
import { TeamDot } from '../shared/teamInbox';
import { useState } from 'react';
import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Footer } from './Footer';
import { Header } from './Header';
import { memberNavigation } from './navigation';
import { useAuth } from '../shared/auth';
export function MemberLayout() {
  const { isAuthenticated, user, entitlement } = useAuth();
  const navigation = memberNavigation(user?.isAdmin,isBusiness(entitlement?.planId));
  const [collapsed, setCollapsed] = useState(false);
  if (!isAuthenticated) {
    return (
      <Navigate
        to={
          location.pathname === '/app/teams'
            ? '/sign-in?returnTo=/app/teams'
            : '/sign-in?returnTo=/app'
        }
        replace
      />
    );
  }

  return (
    <div className="min-h-svh flex flex-col bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <a href="#member-main" className="skip-link">
        Skip to content
      </a>

      <Header />
      <div className="flex-1 w-full max-w-[1440px] mx-auto flex min-w-0">
        {/* Desktop/Tablet Sidebar */}
        <aside
          aria-label="Workspace navigation"
          className={`hidden md:flex flex-col shrink-0 border-r border-[var(--color-divider)] bg-[var(--color-surface)] p-3 transition-[width] duration-150 ${
            collapsed ? 'w-[68px]' : 'w-[208px] lg:w-[240px]'
          }`}
        >
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="miyo-btn-ghost justify-center self-end mb-2 w-11"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>
          <nav className="space-y-1 flex-1">
            {navigation.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                title={collapsed ? label : undefined}
                aria-label={collapsed ? label : undefined}
                className={({ isActive }) =>
                  `flex items-center ${
                    collapsed ? 'justify-center' : 'gap-3 px-3'
                  } min-h-[44px] rounded-[10px] text-[14px] font-medium no-underline transition-colors ${
                    isActive
                      ? 'bg-[var(--color-success-bg)] text-[var(--color-action-ink)] border border-[var(--color-success-border)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] border border-transparent'
                  }`
                }
              >
                <span className="relative">
                  <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  {to === '/app/teams' && (
                    <span className="absolute -right-1.5 -top-2 leading-none">
                      <TeamDot />
                    </span>
                  )}
                </span>
                {!collapsed && <span className="truncate">{label}</span>}
              </NavLink>
            ))}
          </nav>
        </aside>

        {/* Main Content */}
        <main id="member-main" className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1200px]">
          <Outlet />
        </main>
      </div>
      <Footer workspace />
    </div>
  );
}
