import {
  ChartLine,
  Megaphone,
  CircleHelp,
  Users,
  LayoutDashboard,
  Link2,
  QrCode,
  Settings,
} from 'lucide-react';
const MEMBER_NAV = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/links', label: 'My links', icon: Link2, end: false },
  { to: '/app/qr', label: 'My QR codes', icon: QrCode, end: false },
  { to: '/app/analytics', label: 'Analytics', icon: ChartLine, end: false },
  { to: '/app/teams', label: 'Teams', icon: Users, end: false },
  { to: '/help/how-to-use', label: 'How to use', icon: CircleHelp, end: false },
  { to: '/app/settings', label: 'Settings', icon: Settings, end: false },
];

export function memberNavigation(admin = false, business = false) {
  const items = business
    ? [...MEMBER_NAV, { to: '/app/campaigns', label: 'Campaigns', icon: Megaphone, end: false }]
    : MEMBER_NAV;
  return admin
    ? [...items, { to: '/app/admin', label: 'Admin', icon: LayoutDashboard, end: true }]
    : items;
}
