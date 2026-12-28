const BASE62_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export const MAX_URL_UTF8_BYTES = 2048;
export const MAX_TITLE_LENGTH = 100;
export const CUSTOM_ALIAS_MIN = 3;
export const CUSTOM_ALIAS_MAX = 48;

/**
 * Reserved system words checked case-insensitively across the public namespace.
 */
export const RESERVED_CODES: ReadonlySet<string> = new Set([
  'api',
  'app',
  'auth',
  'tools',
  'assets',
  'admin',
  'r',
  'report',
  'plans',
  'settings',
  'privacy',
  'terms',
  'help',
  'sign-in',
  'signin',
  'logout',
  'callback',
  'static',
  'public',
  'brand',
  'favicon',
  'robots',
  'sitemap',
  'well-known',
  'health',
  'status',
  'support',
  'security',
  'miyo',
  'links',
  'qr',
]);

export function rootAlias(path: string): string | null {
  const match = /^\/([a-zA-Z0-9_-]{3,48})\/?$/.exec(path);
  const code = match?.[1];
  return code && !RESERVED_CODES.has(code.toLowerCase()) ? code : null;
}

const RESERVED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'local',
  'invalid',
  'test',
  'internal',
  'home.arpa',
]);

const IPV4_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;
const DECIMAL_OR_HEX_IP_REGEX = /^(0x[0-9a-f]+|\d+)$/i;
const ALIAS_REGEX = /^[A-Za-z0-9_-]{3,48}$/;
// Control chars: C0 (0x00-0x1F) and DEL (0x7F)
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

export interface UrlValidationResult {
  ok: boolean;
  normalized?: string;
  hostname?: string;
  suggestedHttps?: string;
  error?: string;
  byteLength?: number;
}

function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function looksLikeBareDomain(input: string): boolean {
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input)) return false;
  if (input.startsWith('/') || input.startsWith('//')) return false;
  if (/\s/.test(input)) return false;
  const hostPart = input.split(/[/?#]/, 1)[0] ?? '';
  return hostPart.includes('.') && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(hostPart);
}

function isIpLiteral(hostname: string): boolean {
  const bare = hostname.replace(/^\[|\]$/g, '');
  if (bare.includes(':')) return true; // IPv6 literal
  if (IPV4_REGEX.test(bare)) return true;
  if (DECIMAL_OR_HEX_IP_REGEX.test(bare)) return true;
  return false;
}

function isReservedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  if (RESERVED_HOSTNAMES.has(lower)) return true;
  if (
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.invalid')
  ) {
    return true;
  }
  // Must have at least one dot and non-empty labels
  const labels = lower.split('.');
  if (labels.length < 2) return true;
  if (labels.some((l) => l.length === 0)) return true;
  return false;
}

/**
 * Validates and normalizes destination URLs according to Miyo Tools §3.2.
 * Preserves query order, encoded characters, and fragments. Never adds tracking params.
 */
export function validateDestinationUrl(
  rawInput: string,
  managedHosts: readonly string[] = []
): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a destination web address.' };
  }
  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    return { ok: false, error: 'URL contains unsupported control characters.' };
  }
  if (trimmed.includes('\\')) {
    return { ok: false, error: 'URL cannot contain backslashes.' };
  }
  if (destinationTypes.some(([,prefix])=>prefix && prefix===trimmed)) {
    return {ok:false,error:'Complete the address after the prefix.'};
  }
  if (trimmed.startsWith('https://wa.me/') && !/^https:\/\/wa\.me\/\d{3,15}(?:\?.*)?$/.test(trimmed)) {
    return {ok:false,error:'Enter the WhatsApp number with country code, using digits only.'};
  }
  if (looksLikeBareDomain(trimmed)) {
    return {
      ok: false,
      suggestedHttps: `https://${trimmed}`,
      error: 'Include https:// or http:// at the start of the address.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid http:// or https:// web address.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// web addresses are supported.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs cannot contain embedded usernames or passwords.' };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || isIpLiteral(hostname)) {
    return { ok: false, error: 'IP address destinations are not allowed. Use a domain name.' };
  }
  if (isReservedHost(hostname)) {
    return { ok: false, error: 'Local or reserved hostnames cannot be shortened.' };
  }

  const normalizedManaged = managedHosts.map((h) => h.toLowerCase().replace(/^www\./, ''));
  const normalizedTargetHost = hostname.replace(/^www\./, '');
  if (
    normalizedManaged.length > 0 &&
    normalizedManaged.some(
      (managed) =>
        normalizedTargetHost === managed || normalizedTargetHost.endsWith(`.${managed}`)
    ) &&
    (parsed.pathname.startsWith('/r/') || rootAlias(parsed.pathname) !== null)
  ) {
    return {
      ok: false,
      error: 'Redirect loops through a Miyo Tools short link are not allowed.',
    };
  }

  // Preserve original query order, percent-encoding, and hash verbatim
  const normalized = parsed.href;
  const byteLength = getUtf8ByteLength(normalized);
  if (byteLength > MAX_URL_UTF8_BYTES) {
    return {
      ok: false,
      byteLength,
      error: `URL exceeds the ${MAX_URL_UTF8_BYTES}-byte limit (${byteLength} bytes).`,
    };
  }

  return {
    ok: true,
    normalized,
    hostname,
    byteLength,
  };
}

export function validateTitle(rawTitle: string): {
  ok: boolean;
  value: string;
  error?: string;
} {
  const value = rawTitle.trim();
  if (value.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      value,
      error: `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`,
    };
  }
  if (CONTROL_CHAR_REGEX.test(value)) {
    return { ok: false, value, error: 'Title contains unsupported control characters.' };
  }
  return { ok: true, value };
}

export function validateCustomAlias(rawAlias: string): {
  ok: boolean;
  value: string;
  error?: string;
} {
  const value = rawAlias.trim();
  if (!value) return { ok: true, value: '' };
  if (value.length < CUSTOM_ALIAS_MIN || value.length > CUSTOM_ALIAS_MAX) {
    return {
      ok: false,
      value,
      error: `Custom alias must be ${CUSTOM_ALIAS_MIN}–${CUSTOM_ALIAS_MAX} characters.`,
    };
  }
  if (!ALIAS_REGEX.test(value)) {
    return {
      ok: false,
      value,
      error: 'Use only ASCII letters, numbers, hyphens, and underscores.',
    };
  }
  if (RESERVED_CODES.has(value.toLowerCase())) {
    return {
      ok: false,
      value,
      error: 'That alias is reserved by the system. Choose a different one.',
    };
  }
  return { ok: true, value };
}

export function validateReturnRoute(rawRoute: string | null | undefined): string {
  if (!rawRoute) return '/';
  const trimmed = rawRoute.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/';
  }
  if (CONTROL_CHAR_REGEX.test(trimmed)) return '/';
  const allowedPrefixes = [
    '/',
    '/tools/url-shortener',
    '/tools/qr-generator',
    '/plans',
    '/app',
    '/app/links',
    '/app/qr',
    '/app/settings',
    '/app/teams',
  ];
  const pathOnly = trimmed.split('?')[0]?.split('#')[0] ?? '/';
  if (
    allowedPrefixes.includes(pathOnly) ||
    pathOnly.startsWith('/app/links/') ||
    pathOnly.startsWith('/app/qr/')
  ) {
    return pathOnly;
  }
  return '/';
}

export function generateBase62Code(length = 7): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += BASE62_ALPHABET[bytes[i]! % 62];
  }
  return out;
}

export function getNextUtcMidnightIso(now: Date = new Date()): string {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  ).toISOString();
}

export function formatUtcDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function formatLocalResetTime(isoUtc: string): string {
  try {
    const date = new Date(isoUtc);
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return '00:00 UTC';
  }
}

export const destinationTypes = [
  ['Website', ''],
  ['Facebook', 'https://www.facebook.com/'],
  ['Instagram', 'https://www.instagram.com/'],
  ['WhatsApp', 'https://wa.me/'],
  ['YouTube', 'https://www.youtube.com/@'],
  ['TikTok', 'https://www.tiktok.com/@'],
  ['LinkedIn', 'https://www.linkedin.com/in/'],
  ['Telegram', 'https://t.me/'],
  ['X', 'https://x.com/'],
  ['Telephone', 'tel:'],
  ['Email', 'mailto:'],
  ['SMS', 'sms:'],
] as const;

export function validateQrDestination(raw: string, hosts: readonly string[] = []): UrlValidationResult {
  const text = raw.trim();
  if (/^(tel|sms):/.test(text)) {
    const normalized = text.replace(/[ ()-]/g, '');
    return /^(tel|sms):\+?\d{3,15}$/.test(normalized)
      ? {ok:true,normalized,hostname:text.startsWith('tel:')?'Telephone':'SMS'}
      : {ok:false,error:'Enter a phone number with 3 to 15 digits and an optional leading +.'};
  }
  if (text.startsWith('mailto:')) {
    return /^mailto:[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(text) && text.length<=261
      ? {ok:true,normalized:text,hostname:'Email'}
      : {ok:false,error:'Enter an email address after mailto:.'};
  }
  if (new TextEncoder().encode(text).length>1800) return {ok:false,error:'Use a shorter address for a static QR code.'};
  return validateDestinationUrl(text,hosts);
}
