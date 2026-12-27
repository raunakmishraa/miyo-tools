import {
  FREE_DAILY_LIMIT,
  formatUtcDayKey,
  generateBase62Code,
  getNextUtcMidnightIso,
  getQrPreset,
  validateCustomAlias,
  validateDestinationUrl,
  validateTitle,
  type ApiErrorPayload,
  type EntitlementSummary,
  type MeResponse,
  type PaginatedResult,
  type QrCodeRecord,
  type QrMode,
  type ReportReason,
  type ShortLinkRecord,
  type UserProfile,
} from '@miyo/contracts';
import { buildQrRecipe } from './qrEngine';

/**
 * Local Preview Persistence Store
 * Used ONLY when the Cloudflare Worker + Supabase backend is not yet connected
 * (e.g., running Vite locally). Enforces the exact same Release 1 contracts:
 * - Strict URL & alias validation
 * - Global case-sensitive codes & non-reusable tombstones
 * - Shared 5/day UTC quota (Free) & atomic 2-unit charge for Dynamic (new link)
 * - Idempotency key handling
 * - Account plan term & expiry tracking
 */
const STORE_KEY = 'miyo_tools_local_store_v1';

interface StoredLink extends Omit<ShortLinkRecord, 'linkedQrCount' | 'shortUrl' | 'status'> {
  status: 'active' | 'paused' | 'blocked' | 'deleted';
}

interface StoredQr {
  id: string;
  workspaceId: string;
  title: string;
  mode: 'static' | 'dynamic';
  staticPayload: string | null;
  linkedLinkId: string | null;
  hostname: string;
  recipe: QrCodeRecord['recipe'];
  createdAt: string;
  updatedAt: string;
  version: number;
}

interface StoredSubscription {
  planId: 'starter' | 'business' | 'enterprise';
  planName: string;
  unlimitedLinks: boolean;
  linkLimit: number | null;
  qrLimit: number | null;
  expiresAtUtc: string;
}

interface LocalDb {
  sessionUser: UserProfile | null;
  links: StoredLink[];
  qrCodes: StoredQr[];
  dailyUsage: Record<string, { shared: number; links: number; qr: number }>;
  idempotency: Record<string, { payloadHash: string; response: unknown }>;
  subscription: StoredSubscription | null;
  reports: Array<{ reference: string; code: string; reason: ReportReason; note: string; createdAt: string }>;
  localIssuedCodeDigests: Record<string, { planId: 'starter' | 'business' | 'enterprise'; termDays: number; linkLimit: number | null; qrLimit: number | null; redeemed: boolean }>;
}

function emptyDb(): LocalDb {
  return {
    sessionUser: null,
    links: [],
    qrCodes: [],
    dailyUsage: {},
    idempotency: {},
    subscription: null,
    reports: [],
    localIssuedCodeDigests: {},
  };
}

function readDb(): LocalDb {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return emptyDb();
    return { ...emptyDb(), ...(JSON.parse(raw) as Partial<LocalDb>) };
  } catch {
    return emptyDb();
  }
}

function writeDb(db: LocalDb): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(db));
  } catch {
    // Ignore quota error
  }
}

function origin(): string {
  return typeof window !== 'undefined' ? window.location.origin : 'https://miyo-tools.workers.dev';
}

function managedHosts(): string[] {
  const hosts = ['miyo-tools.workers.dev'];
  if (typeof window !== 'undefined' && window.location.hostname) {
    hosts.push(window.location.hostname);
  }
  return hosts;
}

function currentUsage(db: LocalDb) {
  const day = formatUtcDayKey();
  return db.dailyUsage[day] ?? { shared: 0, links: 0, qr: 0 };
}

function setUsage(db: LocalDb, next: { shared: number; links: number; qr: number }) {
  const day = formatUtcDayKey();
  db.dailyUsage[day] = next;
}

function resolveEntitlement(db: LocalDb): EntitlementSummary {
  const usage = currentUsage(db);
  const resetsAtUtc = getNextUtcMidnightIso();
  const sub = db.subscription;
  if (sub && new Date(sub.expiresAtUtc).getTime() > Date.now()) {
    return {
      planId: sub.planId,
      planName: sub.planName,
      unlimitedLinks: sub.unlimitedLinks,
      remainingShared: null,
      sharedLimit: null,
      remainingLinks: sub.unlimitedLinks
        ? null
        : Math.max(0, (sub.linkLimit ?? 0) - usage.links),
      linkLimit: sub.linkLimit,
      remainingQr:
        sub.qrLimit === null ? null : Math.max(0, sub.qrLimit - usage.qr),
      qrLimit: sub.qrLimit,
      usedToday: usage.links + usage.qr,
      usedTodayLinks: usage.links,
      usedTodayQr: usage.qr,
      scope: 'account_term',
      resetsAtUtc,
      expiresAtUtc: sub.expiresAtUtc,
    };
  }
  return {
    planId: 'free',
    planName: 'Free',
    unlimitedLinks: false,
    remainingShared: Math.max(0, FREE_DAILY_LIMIT - usage.shared),
    sharedLimit: FREE_DAILY_LIMIT,
    remainingLinks: null,
    linkLimit: null,
    remainingQr: null,
    qrLimit: null,
    usedToday: usage.shared,
    usedTodayLinks: 0,
    usedTodayQr: 0,
    scope: 'ip_utc_day',
    resetsAtUtc,
    expiresAtUtc: null,
  };
}

function toLinkRecord(db: LocalDb, link: StoredLink): ShortLinkRecord {
  const linkedQrCount = db.qrCodes.filter((q) => q.linkedLinkId === link.id).length;
  return {
    id: link.id,
    workspaceId: link.workspaceId,
    code: link.code,
    shortUrl: `${origin()}/r/${link.code}`,
    title: link.title,
    destination: link.destination,
    hostname: link.hostname,
    status: link.status === 'deleted' ? 'paused' : link.status,
    archivedAt: link.archivedAt,
    linkedQrCount,
    createdAt: link.createdAt,
    updatedAt: link.updatedAt,
    version: link.version,
  };
}

function toQrRecord(db: LocalDb, qr: StoredQr): QrCodeRecord {
  const linked = qr.linkedLinkId
    ? db.links.find((l) => l.id === qr.linkedLinkId)
    : undefined;
  const payload =
    qr.mode === 'static'
      ? qr.staticPayload ?? ''
      : linked
      ? `${origin()}/r/${linked.code}`
      : '';
  return {
    id: qr.id,
    workspaceId: qr.workspaceId,
    title: qr.title,
    mode: qr.mode,
    payload,
    hostname: qr.hostname,
    linkedLinkId: qr.linkedLinkId,
    linkedLinkCode: linked?.code ?? null,
    linkedLinkStatus:
      linked && linked.status !== 'deleted' ? linked.status : linked ? 'paused' : null,
    recipe: qr.recipe,
    createdAt: qr.createdAt,
    updatedAt: qr.updatedAt,
    version: qr.version,
  };
}

export class ApiClientError extends Error {
  payload: ApiErrorPayload;
  status: number;
  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.status = status;
    this.payload = payload;
  }
}

function throwErr(
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string>
): never {
  throw new ApiClientError(status, {
    code,
    message,
    requestId: crypto.randomUUID(),
    fieldErrors,
  });
}

async function sha256Hex(value: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function allocateUniqueCode(db: LocalDb, customAlias?: string): string {
  if (customAlias) {
    const taken = db.links.some((l) => l.code === customAlias);
    if (taken) {
      throwErr(
        409,
        'ALIAS_TAKEN',
        'That custom alias is already taken. Try a different alias.',
        { customAlias: 'This alias is already in use. Choose another.' }
      );
    }
    return customAlias;
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = generateBase62Code(7);
    if (!db.links.some((l) => l.code === candidate)) {
      return candidate;
    }
  }
  throwErr(503, 'DEPENDENCY_ERROR', 'Could not allocate a unique code. Please retry.');
}

function chargeUnits(db: LocalDb, linkUnits: number, qrUnits: number): void {
  const ent = resolveEntitlement(db);
  const usage = currentUsage(db);
  if (ent.scope === 'ip_utc_day') {
    const total = linkUnits + qrUnits;
    if ((ent.remainingShared ?? 0) < total) {
      throwErr(
        429,
        'QUOTA_EXCEEDED',
        `This action requires ${total} ${total === 1 ? 'creation' : 'creations'}, and ${
          ent.remainingShared ?? 0
        } remain today. Your Free balance resets at 00:00 UTC.`
      );
    }
    setUsage(db, { ...usage, shared: usage.shared + total });
    return;
  }
  if (qrUnits > 0 && ent.qrLimit !== null && (ent.remainingQr ?? 0) < qrUnits) {
    throwErr(
      429,
      'QUOTA_EXCEEDED',
      `Your ${ent.planName} QR allowance has been reached for today.`
    );
  }
  setUsage(db, {
    ...usage,
    links: usage.links + linkUnits,
    qr: usage.qr + qrUnits,
  });
}

export const localApi = {
  getMe(): MeResponse | null {
    const db = readDb();
    if (!db.sessionUser) return null;
    const activeLinks = db.links.filter(
      (l) => l.status === 'active' && !l.archivedAt
    ).length;
    const savedQrCodes = db.qrCodes.length;
    return {
      user: db.sessionUser,
      entitlement: resolveEntitlement(db),
      counts: { activeLinks, savedQrCodes },
      csrfToken: 'local-preview-csrf',
    };
  },

  signInLocal(displayName = 'Alex Gurung', email = 'member@school.example'): MeResponse {
    const db = readDb();
    const now = new Date().toISOString();
    const user: UserProfile = db.sessionUser ?? {
      id: 'local-user-1',
      email,
      displayName,
      workspaceId: 'local-ws-1',
      workspaceName: 'Personal workspace',
      suspended: false,
      createdAt: now,
      lastAuthAt: now,
      authMode: 'local-preview',
    };
    user.lastAuthAt = now;
    db.sessionUser = user;
    writeDb(db);
    return localApi.getMe()!;
  },

  signOut(): void {
    const db = readDb();
    db.sessionUser = null;
    writeDb(db);
  },

  resolveRedirectCode(code: string):
    | { state: 'active'; destination: string }
    | { state: 'missing' }
    | { state: 'deleted' }
    | { state: 'unavailable' } {
    const db = readDb();
    const found = db.links.find((l) => l.code === code);
    if (!found) return { state: 'missing' };
    if (found.status === 'deleted') return { state: 'deleted' };
    if (found.status === 'paused' || found.status === 'blocked') {
      return { state: 'unavailable' };
    }
    return { state: 'active', destination: found.destination };
  },

  listLinks(params?: {
    search?: string;
    status?: 'all' | 'active' | 'paused' | 'archived';
    sort?: 'newest' | 'oldest' | 'title';
    page?: number;
    pageSize?: number;
  }): PaginatedResult<ShortLinkRecord> {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to view your links.');
    const search = (params?.search ?? '').trim().toLowerCase();
    const status = params?.status ?? 'all';
    const sort = params?.sort ?? 'newest';
    const pageSize = params?.pageSize ?? 20;
    const page = Math.max(1, params?.page ?? 1);

    let filtered = db.links.filter((l) => l.status !== 'deleted');
    if (status === 'archived') {
      filtered = filtered.filter((l) => Boolean(l.archivedAt));
    } else if (status === 'all') {
      filtered = filtered.filter((l) => !l.archivedAt);
    } else {
      filtered = filtered.filter((l) => !l.archivedAt && l.status === status);
    }

    if (search) {
      filtered = filtered.filter(
        (l) =>
          l.title.toLowerCase().includes(search) ||
          l.code.toLowerCase().includes(search) ||
          l.destination.toLowerCase().includes(search)
      );
    }

    filtered.sort((a, b) => {
      if (sort === 'title') {
        return (a.title || a.code).localeCompare(b.title || b.code);
      }
      if (sort === 'oldest') {
        return a.createdAt.localeCompare(b.createdAt);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize).map((l) => toLinkRecord(db, l));
    return {
      items,
      total,
      page,
      pageSize,
      hasMore: start + pageSize < total,
      nextCursor: start + pageSize < total ? String(page + 1) : null,
    };
  },

  getLink(id: string): ShortLinkRecord {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to continue.');
    const found = db.links.find((l) => l.id === id && l.status !== 'deleted');
    if (!found) throwErr(404, 'NOT_FOUND', 'Link not found.');
    return toLinkRecord(db, found);
  },

  async createLink(input: {
    destination: string;
    title: string;
    customAlias: string;
    idempotencyKey: string;
  }): Promise<{ link: ShortLinkRecord; charge: number; entitlement: EntitlementSummary }> {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to shorten links.');

    const urlCheck = validateDestinationUrl(input.destination, managedHosts());
    const titleCheck = validateTitle(input.title);
    const aliasCheck = validateCustomAlias(input.customAlias);
    const fieldErrors: Record<string, string> = {};
    if (!urlCheck.ok) fieldErrors.destination = urlCheck.error ?? 'Invalid URL.';
    if (!titleCheck.ok) fieldErrors.title = titleCheck.error ?? 'Invalid title.';
    if (!aliasCheck.ok) fieldErrors.customAlias = aliasCheck.error ?? 'Invalid alias.';
    if (Object.keys(fieldErrors).length > 0) {
      throwErr(422, 'VALIDATION_ERROR', 'Fix the highlighted fields.', fieldErrors);
    }

    const payloadHash = await sha256Hex(
      JSON.stringify({
        t: 'link',
        d: urlCheck.normalized,
        ti: titleCheck.value,
        a: aliasCheck.value,
      })
    );
    const existing = db.idempotency[input.idempotencyKey];
    if (existing) {
      if (existing.payloadHash !== payloadHash) {
        throwErr(409, 'IDEMPOTENCY_CONFLICT', 'Request key reused for different input.');
      }
      return existing.response as {
        link: ShortLinkRecord;
        charge: number;
        entitlement: EntitlementSummary;
      };
    }

    const code = allocateUniqueCode(db, aliasCheck.value || undefined);
    chargeUnits(db, 1, 0);

    const now = new Date().toISOString();
    const stored: StoredLink = {
      id: crypto.randomUUID(),
      workspaceId: db.sessionUser.workspaceId,
      code,
      title: titleCheck.value,
      destination: urlCheck.normalized!,
      hostname: urlCheck.hostname!,
      status: 'active',
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    db.links.unshift(stored);
    const response = {
      link: toLinkRecord(db, stored),
      charge: 1,
      entitlement: resolveEntitlement(db),
    };
    db.idempotency[input.idempotencyKey] = { payloadHash, response };
    writeDb(db);
    return response;
  },

  updateLink(
    id: string,
    patch: {
      title?: string;
      destination?: string;
      status?: 'active' | 'paused';
      archived?: boolean;
      version: number;
    }
  ): ShortLinkRecord {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to continue.');
    const target = db.links.find((l) => l.id === id && l.status !== 'deleted');
    if (!target) throwErr(404, 'NOT_FOUND', 'Link not found.');
    if (target.version !== patch.version) {
      throwErr(409, 'VERSION_CONFLICT', 'This link was updated elsewhere. Refresh and retry.');
    }

    const fieldErrors: Record<string, string> = {};
    if (patch.title !== undefined) {
      const check = validateTitle(patch.title);
      if (!check.ok) fieldErrors.title = check.error ?? 'Invalid title.';
      else target.title = check.value;
    }
    if (patch.destination !== undefined) {
      const check = validateDestinationUrl(patch.destination, managedHosts());
      if (!check.ok) fieldErrors.destination = check.error ?? 'Invalid URL.';
      else {
        target.destination = check.normalized!;
        target.hostname = check.hostname!;
      }
    }
    if (Object.keys(fieldErrors).length > 0) {
      throwErr(422, 'VALIDATION_ERROR', 'Fix the highlighted fields.', fieldErrors);
    }

    if (patch.status !== undefined && target.status !== 'blocked') {
      target.status = patch.status;
    }
    if (patch.archived !== undefined) {
      target.archivedAt = patch.archived ? new Date().toISOString() : null;
    }
    target.version += 1;
    target.updatedAt = new Date().toISOString();
    writeDb(db);
    return toLinkRecord(db, target);
  },

  deleteLink(id: string): { deletedId: string; affectedQrCount: number } {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to continue.');
    const target = db.links.find((l) => l.id === id && l.status !== 'deleted');
    if (!target) throwErr(404, 'NOT_FOUND', 'Link not found.');
    const affectedQrCount = db.qrCodes.filter((q) => q.linkedLinkId === target.id).length;
    // Retain non-reusable code tombstone; clear destination
    target.status = 'deleted';
    target.destination = '';
    target.archivedAt = null;
    target.updatedAt = new Date().toISOString();
    target.version += 1;
    writeDb(db);
    return { deletedId: id, affectedQrCount };
  },

  listQrCodes(params?: {
    search?: string;
    mode?: 'all' | 'static' | 'dynamic';
    sort?: 'newest' | 'oldest' | 'title';
    page?: number;
    pageSize?: number;
  }): PaginatedResult<QrCodeRecord> {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to view your QR codes.');
    const search = (params?.search ?? '').trim().toLowerCase();
    const mode = params?.mode ?? 'all';
    const sort = params?.sort ?? 'newest';
    const pageSize = params?.pageSize ?? 20;
    const page = Math.max(1, params?.page ?? 1);

    let items = db.qrCodes.map((q) => toQrRecord(db, q));
    if (mode !== 'all') {
      items = items.filter((q) => q.mode === mode);
    }
    if (search) {
      items = items.filter(
        (q) =>
          q.title.toLowerCase().includes(search) ||
          q.payload.toLowerCase().includes(search) ||
          q.hostname.toLowerCase().includes(search)
      );
    }
    items.sort((a, b) => {
      if (sort === 'title') return (a.title || a.hostname).localeCompare(b.title || b.hostname);
      if (sort === 'oldest') return a.createdAt.localeCompare(b.createdAt);
      return b.createdAt.localeCompare(a.createdAt);
    });

    const total = items.length;
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      hasMore: start + pageSize < total,
      nextCursor: start + pageSize < total ? String(page + 1) : null,
    };
  },

  getQrCode(id: string): QrCodeRecord {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to continue.');
    const found = db.qrCodes.find((q) => q.id === id);
    if (!found) throwErr(404, 'NOT_FOUND', 'QR code not found.');
    return toQrRecord(db, found);
  },

  async createQrCode(input: {
    mode: QrMode;
    destination?: string;
    selectedLinkId?: string;
    title: string;
    customAlias?: string;
    foregroundPresetId: string;
    idempotencyKey: string;
  }): Promise<{
    qr: QrCodeRecord;
    createdLink: ShortLinkRecord | null;
    charge: number;
    entitlement: EntitlementSummary;
  }> {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to create QR codes.');

    const titleCheck = validateTitle(input.title);
    const fieldErrors: Record<string, string> = {};
    if (!titleCheck.ok) fieldErrors.title = titleCheck.error ?? 'Invalid title.';

    const preset = getQrPreset(input.foregroundPresetId);
    const recipe = buildQrRecipe(preset.id, preset.hex);

    const payloadHash = await sha256Hex(
      JSON.stringify({
        t: 'qr',
        m: input.mode,
        d: input.destination ?? '',
        l: input.selectedLinkId ?? '',
        ti: titleCheck.value,
        a: input.customAlias ?? '',
        p: preset.id,
      })
    );
    const existing = db.idempotency[input.idempotencyKey];
    if (existing) {
      if (existing.payloadHash !== payloadHash) {
        throwErr(409, 'IDEMPOTENCY_CONFLICT', 'Request key reused for different input.');
      }
      return existing.response as {
        qr: QrCodeRecord;
        createdLink: ShortLinkRecord | null;
        charge: number;
        entitlement: EntitlementSummary;
      };
    }

    const now = new Date().toISOString();
    let createdLink: StoredLink | null = null;
    let storedQr: StoredQr;
    let charge = 1;

    if (input.mode === 'static') {
      const urlCheck = validateDestinationUrl(input.destination ?? '', managedHosts());
      if (!urlCheck.ok) fieldErrors.destination = urlCheck.error ?? 'Invalid URL.';
      if (Object.keys(fieldErrors).length > 0) {
        throwErr(422, 'VALIDATION_ERROR', 'Fix the highlighted fields.', fieldErrors);
      }
      chargeUnits(db, 0, 1);
      storedQr = {
        id: crypto.randomUUID(),
        workspaceId: db.sessionUser.workspaceId,
        title: titleCheck.value,
        mode: 'static',
        staticPayload: urlCheck.normalized!,
        linkedLinkId: null,
        hostname: urlCheck.hostname!,
        recipe,
        createdAt: now,
        updatedAt: now,
        version: 1,
      };
    } else if (input.mode === 'dynamic_existing') {
      if (Object.keys(fieldErrors).length > 0) {
        throwErr(422, 'VALIDATION_ERROR', 'Fix the highlighted fields.', fieldErrors);
      }
      const linked = db.links.find(
        (l) => l.id === input.selectedLinkId && l.status === 'active'
      );
      if (!linked) {
        throwErr(422, 'VALIDATION_ERROR', 'Select an active short link from your workspace.', {
          selectedLinkId: 'Choose an active link.',
        });
      }
      chargeUnits(db, 0, 1);
      storedQr = {
        id: crypto.randomUUID(),
        workspaceId: db.sessionUser.workspaceId,
        title: titleCheck.value || linked.title,
        mode: 'dynamic',
        staticPayload: null,
        linkedLinkId: linked.id,
        hostname: new URL(`${origin()}/r/${linked.code}`).hostname,
        recipe,
        createdAt: now,
        updatedAt: now,
        version: 1,
      };
    } else {
      // Dynamic, new link -> atomic 2-unit charge
      const urlCheck = validateDestinationUrl(input.destination ?? '', managedHosts());
      const aliasCheck = validateCustomAlias(input.customAlias ?? '');
      if (!urlCheck.ok) fieldErrors.destination = urlCheck.error ?? 'Invalid URL.';
      if (!aliasCheck.ok) fieldErrors.customAlias = aliasCheck.error ?? 'Invalid alias.';
      if (Object.keys(fieldErrors).length > 0) {
        throwErr(422, 'VALIDATION_ERROR', 'Fix the highlighted fields.', fieldErrors);
      }
      const code = allocateUniqueCode(db, aliasCheck.value || undefined);
      chargeUnits(db, 1, 1);
      charge = 2;

      createdLink = {
        id: crypto.randomUUID(),
        workspaceId: db.sessionUser.workspaceId,
        code,
        title: titleCheck.value,
        destination: urlCheck.normalized!,
        hostname: urlCheck.hostname!,
        status: 'active',
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
        version: 1,
      };
      db.links.unshift(createdLink);

      storedQr = {
        id: crypto.randomUUID(),
        workspaceId: db.sessionUser.workspaceId,
        title: titleCheck.value,
        mode: 'dynamic',
        staticPayload: null,
        linkedLinkId: createdLink.id,
        hostname: new URL(`${origin()}/r/${createdLink.code}`).hostname,
        recipe,
        createdAt: now,
        updatedAt: now,
        version: 1,
      };
    }

    db.qrCodes.unshift(storedQr);
    const response = {
      qr: toQrRecord(db, storedQr),
      createdLink: createdLink ? toLinkRecord(db, createdLink) : null,
      charge,
      entitlement: resolveEntitlement(db),
    };
    db.idempotency[input.idempotencyKey] = { payloadHash, response };
    writeDb(db);
    return response;
  },

  renameQrCode(id: string, title: string, version: number): QrCodeRecord {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to continue.');
    const target = db.qrCodes.find((q) => q.id === id);
    if (!target) throwErr(404, 'NOT_FOUND', 'QR code not found.');
    if (target.version !== version) {
      throwErr(409, 'VERSION_CONFLICT', 'This QR code was updated elsewhere.');
    }
    const check = validateTitle(title);
    if (!check.ok) {
      throwErr(422, 'VALIDATION_ERROR', check.error ?? 'Invalid title.', {
        title: check.error ?? 'Invalid title.',
      });
    }
    target.title = check.value;
    target.updatedAt = new Date().toISOString();
    target.version += 1;
    writeDb(db);
    return toQrRecord(db, target);
  },

  deleteQrCode(id: string): void {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to continue.');
    db.qrCodes = db.qrCodes.filter((q) => q.id !== id);
    writeDb(db);
  },

  /**
   * Generates a one-time code locally for testing redemption ONLY in local preview mode.
   * No plaintext activation code is hardcoded in the repository.
   */
  async issueLocalTestCode(planId: 'starter' | 'business' | 'enterprise' = 'business'): Promise<string> {
    const db = readDb();
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join('');
    const plaintext = `MIYO-${hex.slice(0, 5)}-${hex.slice(5, 10)}-${hex.slice(10, 15)}-${hex.slice(15, 20)}`;
    const digest = await sha256Hex(plaintext);
    db.localIssuedCodeDigests[digest] = {
      planId,
      termDays: planId === 'enterprise' ? 365 : 30,
      linkLimit: planId === 'starter' ? 500 : null,
      qrLimit: planId === 'starter' ? 100 : planId === 'business' ? 200 : null,
      redeemed: false,
    };
    writeDb(db);
    return plaintext;
  },

  async redeemActivationCode(rawCode: string): Promise<{ entitlement: EntitlementSummary }> {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in before activating a code.');
    if (db.subscription && new Date(db.subscription.expiresAtUtc).getTime() > Date.now()) {
      throwErr(
        409,
        'ACTIVE_TERM_EXISTS',
        'You already have an active plan term. Stacking is not allowed; your code was not used.'
      );
    }
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      throwErr(422, 'VALIDATION_ERROR', 'Enter an activation code.', {
        code: 'Activation code is required.',
      });
    }
    const digest = await sha256Hex(normalized);
    const entry = db.localIssuedCodeDigests[digest];
    if (!entry || entry.redeemed) {
      throwErr(422, 'INVALID_CODE', 'This activation code is invalid, expired, or already used.');
    }
    entry.redeemed = true;
    const expiresAtUtc = new Date(Date.now() + entry.termDays * 86400_000).toISOString();
    const planName =
      entry.planId === 'starter'
        ? 'Starter'
        : entry.planId === 'business'
        ? 'Business'
        : 'Enterprise';
    db.subscription = {
      planId: entry.planId,
      planName,
      unlimitedLinks: entry.planId !== 'starter',
      linkLimit: entry.linkLimit,
      qrLimit: entry.qrLimit,
      expiresAtUtc,
    };
    writeDb(db);
    return { entitlement: resolveEntitlement(db) };
  },

  submitReport(code: string, reason: ReportReason, note: string): { reference: string } {
    const db = readDb();
    const reference = `RPT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    db.reports.unshift({
      reference,
      code: code.trim().slice(0, 48),
      reason,
      note: note.trim().slice(0, 500),
      createdAt: new Date().toISOString(),
    });
    writeDb(db);
    return { reference };
  },

  deleteAccount(): void {
    const db = readDb();
    db.sessionUser = null;
    db.links = [];
    db.qrCodes = [];
    db.subscription = null;
    db.idempotency = {};
    writeDb(db);
  },
};
