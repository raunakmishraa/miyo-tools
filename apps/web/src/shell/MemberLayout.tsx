import { useToolsMenu } from './useToolsMenu';
import {Footer} from './Footer';
import {ChartLine, CircleHelp, Users} from 'lucide-react';
import { MobileActions, useCloseMobileMenu } from './MobileActions';
import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  LayoutDashboard,
  Link2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  QrCode,
  Settings,
  X,
} from 'lucide-react';
import { RELEASE_1_TOOLS } from '@miyo/contracts';
import { BrandLogo } from '../components/BrandLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { AllowancePill } from '../components/AllowancePill';
import { useAuth } from '../shared/auth';

const MEMBER_NAV = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/links', label: 'My links', icon: Link2, end: false },
  { to: '/app/qr', label: 'My QR codes', icon: QrCode, end: false },
  { to: '/app/analytics', label:'Analytics',icon:ChartLine,end:false },
  { to: '/app/teams', label: 'Teams', icon: Users, end: false },
  { to: '/help/how-to-use', label:'How to use',icon:CircleHelp,end:false },
  { to: '/app/settings', label: 'Settings', icon: Settings, end: false },
];

export function MemberLayout() {
  const { isAuthenticated, user, entitlement, signOut } = useAuth();
  const navigation = user?.isAdmin
    ? [...MEMBER_NAV, { to: '/app/admin', label: 'Admin', icon: LayoutDashboard, end: true }]
    : MEMBER_NAV;
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  useCloseMobileMenu(setMobileOpen);
  const { toolsOpen, setToolsOpen, toolsRef } = useToolsMenu();
  const [profileOpen, setProfileOpen] = useState(false);

  if (!isAuthenticated) {
    return <Navigate to={location.pathname === "/app/teams" ? "/sign-in?returnTo=/app/teams" : "/sign-in?returnTo=/app"} replace />;
  }

  return (
    <div className="min-h-svh flex flex-col bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <a href="#member-main" className="skip-link">
        Skip to content
      </a>

      {/* Header */}
      <header className="sticky top-0 z-30 h-[64px] border-b border-[var(--color-divider)] bg-[var(--color-surface)] miyo-sticky">
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <div className="md:hidden"><button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open workspace navigation" aria-expanded={mobileOpen}
              className="miyo-btn-ghost w-11 h-11 p-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button></div>

            <Link to="/" aria-label="Miyo Tools home" className="no-underline shrink-0 inline-flex items-center min-h-[44px]">
              <BrandLogo height={24} />
            </Link>

            {/* Tool Switcher */}
            <div ref={toolsRef} className="relative hidden md:block">
              <button
                type="button"
                onClick={() => {
                  setToolsOpen((v) => !v);
                  setCreateOpen(false);
                  setProfileOpen(false);
                }}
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
                    role="menu"
                    className="absolute left-0 mt-1 w-[240px] rounded-[14px] border border-[var(--color-divider)] bg-[var(--color-surface)] p-2 z-20"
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
                          className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-[10px] text-[14px] font-medium text-left hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                        >
                          <Icon className="w-4 h-4 text-[var(--color-action-ink)]" aria-hidden="true" />
                          <span>{tool.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden lg:block">
              <AllowancePill entitlement={entitlement} />
            </div>

            <ThemeToggle compact />

            {/* Create dropdown (exactly 2 choices) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen((v) => !v);
                  setToolsOpen(false);
                  setProfileOpen(false);
                }}
                aria-expanded={createOpen}
                aria-haspopup="menu"
                className="miyo-btn-primary px-3 sm:px-4"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Create</span>
                <ChevronDown className="w-4 h-4 hidden sm:inline" aria-hidden="true" />
              </button>
              {createOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setCreateOpen(false)} />
                  <div
                    role="menu"
                    className="absolute right-0 mt-1 w-[210px] rounded-[14px] border border-[var(--color-divider)] bg-[var(--color-surface)] p-2 z-20"
                    style={{ boxShadow: 'var(--shadow-float)' }}
                  >
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setCreateOpen(false);
                        navigate('/tools/url-shortener');
                      }}
                      className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-[10px] text-[14px] font-medium hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                    >
                      <Link2 className="w-4 h-4 text-[var(--color-action-ink)]" aria-hidden="true" />
                      <span>Short link</span>
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setCreateOpen(false);
                        navigate('/tools/qr-generator');
                      }}
                      className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-[10px] text-[14px] font-medium hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                    >
                      <QrCode className="w-4 h-4 text-[var(--color-action-ink)]" aria-hidden="true" />
                      <span>QR code</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Profile menu */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setCreateOpen(false);
                  setToolsOpen(false);
                }}
                aria-label="Account menu"
                aria-expanded={profileOpen}
                className="inline-flex items-center justify-center w-11 h-11 rounded-full border border-[var(--color-divider)] bg-[var(--color-surface-subtle)] text-[14px] font-semibold text-[var(--color-text-primary)] cursor-pointer hover:border-[var(--color-control-border)]"
              >
                {(user?.displayName ?? 'M').slice(0, 1).toUpperCase()}
              </button>
              {profileOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setProfileOpen(false)} />
                  <div
                    role="menu"
                    className="absolute right-0 mt-1 w-[230px] rounded-[14px] border border-[var(--color-divider)] bg-[var(--color-surface)] p-2 z-20"
                    style={{ boxShadow: 'var(--shadow-float)' }}
                  >
                    <div className="px-3 py-2 border-b border-[var(--color-divider)] mb-1">
                      <p className="text-[14px] font-semibold truncate">{user?.displayName}</p>
                      <p className="text-[12px] text-[var(--color-text-secondary)] truncate">
                        {user?.email}
                      </p>
                    </div>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/app/settings');
                      }}
                      className="w-full flex items-center px-3 min-h-[44px] rounded-[10px] text-[14px] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                    >
                      Settings
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/plans');
                      }}
                      className="w-full flex items-center px-3 min-h-[44px] rounded-[10px] text-[14px] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                    >
                      Plans & allowance
                    </button>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        signOut();
                      }}
                      className="w-full flex items-center px-3 min-h-[44px] rounded-[10px] text-[14px] text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] cursor-pointer"
                    >
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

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
                <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{label}</span>}
              </NavLink>
            ))}
          </nav>

        </aside>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true" aria-label="Workspace menu">
            <div
              className="fixed inset-0 bg-[#101820]/60"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 overflow-y-auto overscroll-contain w-[300px] max-w-[85vw] bg-[var(--color-surface)] border-r border-[var(--color-divider)] p-4 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <Link to="/" aria-label="Miyo Tools home"><BrandLogo height={24} /></Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close workspace navigation"
                  className="miyo-btn-ghost w-11 h-11 p-0"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <div className="mb-4">
                <AllowancePill entitlement={entitlement} />
              </div>
              <nav className="space-y-1 flex-1">
                {navigation.filter(({to}) => to !== "/app/settings").map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 min-h-[44px] rounded-[10px] text-[15px] font-medium no-underline ${
                        isActive
                          ? 'bg-[var(--color-success-bg)] text-[var(--color-action-ink)]'
                          : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]'
                      }`
                    }
                  >
                    <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                ))}
              <MobileActions close={() => setMobileOpen(false)} />
              </nav>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main id="member-main" className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1200px]">
          <div className="lg:hidden mb-4">
            <AllowancePill entitlement={entitlement} />
          </div>
          <Outlet />
        </main>
      </div>
      <Footer workspace />
    </div>
  );
}
