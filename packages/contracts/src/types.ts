export type ToolId = 'url-shortener' | 'qr-generator';

export type PlanId = 'free' | 'go' | 'pro' | 'starter' | 'business' | 'enterprise';

export type LinkStatus = 'active' | 'paused' | 'archived' | 'blocked' | 'deleted';

export type QrMode = 'static' | 'dynamic_existing' | 'dynamic_new';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface ToolManifest {
  id: ToolId;
  title: string;
  shortTitle: string;
  description: string;
  route: `/tools/${string}`;
  quotaPolicy: 'shared-1' | 'shared-1-or-2';
  savedRecordType: 'link' | 'qr_code';
  enabled: boolean;
}

export const RELEASE_1_TOOLS: readonly ToolManifest[] = [
  {
    id: 'url-shortener',
    title: 'URL Shortener',
    shortTitle: 'URL Shortener',
    description: 'Turn long web addresses into short, manageable Miyo links.',
    route: '/tools/url-shortener',
    quotaPolicy: 'shared-1',
    savedRecordType: 'link',
    enabled: true,
  },
  {
    id: 'qr-generator',
    title: 'QR Generator',
    shortTitle: 'QR Generator',
    description: 'Create verified static or editable dynamic QR codes for print and screens.',
    route: '/tools/qr-generator',
    quotaPolicy: 'shared-1-or-2',
    savedRecordType: 'qr_code',
    enabled: true,
  },
] as const;

export interface EntitlementSummary {
  remainingMonth: number;
  monthlyLimit: number;
  remainingDay: number;
  extended: boolean;
  teamLimit: number;
  inherited: boolean;
  planId: PlanId;
  planName: string;
  unlimitedLinks: boolean;
  /** Usable creations, limited by both daily and monthly balances */
  remainingShared: number | null;
  sharedLimit: number | null;
  remainingLinks: number | null;
  linkLimit: number | null;
  remainingQr: number | null;
  qrLimit: number | null;
  usedToday: number;
  usedTodayLinks: number;
  usedTodayQr: number;
  scope: 'ip_utc_day' | 'account_term';
  resetsAtUtc: string;
  expiresAtUtc: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  workspaceId: string;
  workspaceName: string;
  suspended: boolean;
  createdAt: string;
  lastAuthAt: string;
  authMode: 'supabase';
  isAdmin?: boolean;
}

export interface MeResponse {
  user: UserProfile;
  entitlement: EntitlementSummary;
  counts: {
    activeLinks: number;
    savedQrCodes: number;
  };
}

export interface ShortLinkRecord {
  id: string;
  workspaceId: string;
  code: string;
  shortUrl: string;
  title: string;
  destination: string;
  hostname: string;
  status: Exclude<LinkStatus, 'deleted'>;
  archivedAt: string | null;
  linkedQrCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export type QrExportSize = 512 | 1024 | 2048;

export interface QrRecipe {
  foregroundColor: string;
  foregroundPresetId: string;
  backgroundColor: string;
  marginModules: 4;
  errorCorrectionLevel: 'M'|'H';
  logo?: string;
  libraryName: 'qrcode';
  libraryVersion: string;
}

export interface QrCodeRecord {
  id: string;
  workspaceId: string;
  title: string;
  mode: 'static' | 'dynamic';
  payload: string;
  hostname: string;
  linkedLinkId: string | null;
  linkedLinkCode: string | null;
  linkedLinkStatus: Exclude<LinkStatus, 'deleted'> | null;
  recipe: QrRecipe;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  requestId: string;
  fieldErrors?: Record<string, string>;
  retryAfterSeconds?: number;
  reason?: string;
}

export interface PendingDraft {
  tool: ToolId;
  returnRoute: string;
  requestId: string;
  createdAt: number;
  fields:
    | {
        destination: string;
        title: string;
        customAlias: string;
      }
    | {
        mode: QrMode;
        destination: string;
        selectedLinkId: string;
        title: string;
        customAlias: string;
        foregroundColor: string;
        backgroundColor: string;
      };
}

export type ReportReason =
  | 'phishing'
  | 'malware'
  | 'spam'
  | 'impersonation'
  | 'illegal_content'
  | 'other';
