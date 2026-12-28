import { TeamInbox } from './shared/teamInbox';
import { CampaignsPage } from './pages/member/CampaignsPage';
import { TeamsPage } from './pages/member/TeamsPage';
import { AdminPage } from './pages/member/AdminPage';
import { AnalyticsPage } from './pages/member/AnalyticsPage';
import { HowToPage } from './pages/HowToPage';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './shared/theme';
import { AuthProvider } from './shared/auth';
import { PublicLayout } from './shell/PublicLayout';
import { MemberLayout } from './shell/MemberLayout';
import { HomePage } from './pages/HomePage';
import { ToolPage } from './pages/ToolPage';
import { PlansPage } from './pages/PlansPage';
import { SignInPage } from './pages/SignInPage';
import { RedirectResolverPage } from './pages/RedirectResolverPage';
import {
  HelpPage,
  NotFoundPage,
  PrivacyPage,
  ReportPage,
  TermsPage,
} from './pages/PublicInfoPages';
import { OverviewPage } from './pages/member/OverviewPage';
import { LinksPage } from './pages/member/LinksPage';
import { LinkDetailPage } from './pages/member/LinkDetailPage';
import { QrCodesPage } from './pages/member/QrCodesPage';
import { QrDetailPage } from './pages/member/QrDetailPage';
import { SettingsPage } from './pages/member/SettingsPage';

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/:code" element={<RedirectResolverPage />} />
          <Route path="/r/:code" element={<RedirectResolverPage />} />
          <Route
            element={
              <AuthProvider>
                <TeamInbox>
                  <Outlet />
                </TeamInbox>
              </AuthProvider>
            }
          >
            {/* Public site */}
            <Route element={<PublicLayout />}>
              {/* Auth routes */}
              <Route path="/sign-in" element={<SignInPage />} />
              <Route path="/auth/callback" element={<SignInPage />} />

              <Route path="/" element={<HomePage />} />
              <Route path="/tools/url-shortener" element={<ToolPage toolId="url-shortener" />} />
              <Route path="/tools/qr-generator" element={<ToolPage toolId="qr-generator" />} />
              <Route path="/plans" element={<PlansPage />} />
              <Route path="/report" element={<ReportPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/help/how-to-use" element={<HowToPage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            {/* Member workspace */}
            <Route path="/app" element={<MemberLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="admin" element={<AdminPage />} />
              <Route path="campaigns" element={<CampaignsPage/>}/>
              <Route path="teams" element={<TeamsPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="links" element={<LinksPage />} />
              <Route path="links/:id" element={<LinkDetailPage />} />
              <Route path="qr" element={<QrCodesPage />} />
              <Route path="qr/:id" element={<QrDetailPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}
