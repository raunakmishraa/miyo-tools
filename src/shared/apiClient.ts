import {
  RESERVED_CODES,
  generateBase62Code,
  validateQrDestination, readableQr,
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
} from '../../contracts/index.ts';
import { buildQrRecipe,generateAndVerifyQr } from './qrEngine';

import { supabase } from './supabase';
import type { User } from '@supabase/supabase-js';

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

interface Workspace {
  sessionUser: UserProfile | null;
  links: StoredLink[];
  qrCodes: StoredQr[];
  entitlement: EntitlementSummary;
  idempotency: Record<string, { payloadHash: string; response: unknown }>;
}
let snapshot: Workspace | null = null;
export function clearWorkspace() {
  snapshot = null;
}
function readDb() {
  if (!snapshot) throwErr(401, 'UNAUTHORIZED', 'Sign in to continue.');
  return structuredClone(snapshot!);
}
function camel(row: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key.replace(/_([a-z])/g, (_, c) => c.toUpperCase()),
      value,
    ]),
  );
}
async function sync(
  user: UserProfile,
  action: string,
  payload: Record<string, unknown>,
  valid: () => boolean,
) {
  const { data, error } = await supabase.rpc('miyo_workspace', { action, payload });
  if (!valid()) throw Error('Your session changed. Please retry.');
  if (error) {
    if (error.code === '23505') throwErr(409, 'ALIAS_TAKEN', 'This alias is already in use.');
    if (error.message === 'MONTHLY_QUOTA') throwErr(429, 'QUOTA_EXCEEDED', 'Monthly limit reached. It resets on the first day of the month UTC.');
    if (error.message === 'UPGRADE_QR') throwErr(403, 'VALIDATION_ERROR', 'Custom backgrounds and dynamic QR codes require a paid plan.');
    if (error.message === 'TEAM_MEMBER') throwErr(409, 'ACTIVE_TERM_EXISTS', 'Your team owner manages this plan. Leave the team to activate a personal code.');
    if (error.message === 'QUOTA') throwErr(429, 'QUOTA_EXCEEDED', 'Daily limit reached.');
    if (error.message === 'INVALID_CODE')
      throwErr(422, 'INVALID_CODE', 'This code is invalid or already used.');
    if (error.message === 'ACTIVE_TERM_EXISTS')
      throwErr(409, 'ACTIVE_TERM_EXISTS', 'You already have an active plan.');
    throwErr(503, 'DEPENDENCY_ERROR', 'Could not sync the workspace. Refresh and try again.');
  }
  if (data.replay) throw Error('Already saved. Refresh your workspace to see the result.');
  if (data.userId !== user.id) throw Error('Account changed. Reload to continue.');
  snapshot = {
    sessionUser: { ...user, workspaceId: data.workspace, isAdmin: data.isAdmin === true },
    links: data.links.map(camel),
    qrCodes: data.qr.map(camel),
    entitlement: data.entitlement,
    idempotency: {},
  };
  return snapshot;
}
export async function loadWorkspace(user: User, valid: () => boolean) {
  await sync(
    {
      id: user.id,
      email: user.email!,
      displayName:
        typeof user.user_metadata.full_name === 'string'
          ? user.user_metadata.full_name
          : user.email!.split('@')[0]!,
      workspaceId: '',
      workspaceName: 'Personal workspace',
      suspended: false,
      createdAt: user.created_at,
      lastAuthAt: user.last_sign_in_at ?? user.created_at,
      authMode: 'supabase',
    },
    'read',
    {},
    valid,
  );
  return workspaceApi.getMe();
}
async function save(db: Workspace, action: string, payload: Record<string, unknown>) {
  const user = db.sessionUser!;
  const state = await sync(
    user,
    action,
    { ...payload, workspace: user.workspaceId },
    () => snapshot?.sessionUser?.id === user.id,
  );
  state.idempotency = db.idempotency;
  return state.entitlement;
}
export async function refreshUsage() {
  await save(readDb(), 'read', {});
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

function resolveEntitlement(db: Workspace) {
  return db.entitlement;
}

function toLinkRecord(db: Workspace, link: StoredLink): ShortLinkRecord {
  const linkedQrCount = db.qrCodes.filter((q) => q.linkedLinkId === link.id).length;
  return {
    id: link.id,
    workspaceId: link.workspaceId,
    code: link.code,
    shortUrl: `${origin()}/${link.code}`,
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

function toQrRecord(db: Workspace, qr: StoredQr): QrCodeRecord {
  const linked = qr.linkedLinkId ? db.links.find((l) => l.status !== 'deleted' && l.id === qr.linkedLinkId) : undefined;
  const payload =
    qr.mode === 'static' ? (qr.staticPayload ?? '') : linked ? `${origin()}/${linked.code}?qr=${qr.id}` : '';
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
  fieldErrors?: Record<string, string>,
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

function allocateUniqueCode(db: Workspace, customAlias?: string): string {
  if (customAlias) {
    const taken = db.links.some((l) => l.status !== 'deleted' && l.code === customAlias);
    if (taken) {
      throwErr(409, 'ALIAS_TAKEN', 'That custom alias is already taken. Try a different alias.', {
        customAlias: 'This alias is already in use. Choose another.',
      });
    }
    return customAlias;
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = generateBase62Code(7);
    if (!RESERVED_CODES.has(candidate.toLowerCase()) && !db.links.some((l) => l.code === candidate)) {
      return candidate;
    }
  }
  throwErr(503, 'DEPENDENCY_ERROR', 'Could not allocate a unique code. Please retry.');
}

export const workspaceApi = {
  getMe(): MeResponse | null {
    if (!snapshot) return null;
    const db = readDb();
    if (!db.sessionUser) return null;
    const activeLinks = db.links.filter((l) => l.status === 'active' && !l.archivedAt).length;
    const savedQrCodes = db.qrCodes.length;
    return {
      user: db.sessionUser,
      entitlement: resolveEntitlement(db),
      counts: { activeLinks, savedQrCodes },
    };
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
          l.destination.toLowerCase().includes(search),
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
      }),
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
      charge: db.entitlement.unlimitedLinks ? 0 : 1,
      entitlement: resolveEntitlement(db),
    };
    db.idempotency[input.idempotencyKey] = { payloadHash, response };
    response.entitlement = await save(db, 'create', {
      link: stored,
      key: input.idempotencyKey,
      hash: payloadHash,
    });
    return response;
  },

  async updateLink(
    id: string,
    patch: {
      title?: string;
      destination?: string;
      status?: 'active' | 'paused';
      archived?: boolean;
      version: number;
    },
  ): Promise<ShortLinkRecord> {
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
    await save(db, 'edit', { link: target });
    return toLinkRecord(db, target);
  },

  async deleteLink(id: string) {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to continue.');
    const target = db.links.find((l) => l.id === id && l.status !== 'deleted');
    if (!target) throwErr(404, 'NOT_FOUND', 'Link not found.');
    const affectedQrCount = db.qrCodes.filter((q) => q.linkedLinkId === target.id).length;
    // Keep the record for history and release its alias
    target.status = 'deleted';
    target.destination = '';
    target.archivedAt = null;
    target.updatedAt = new Date().toISOString();
    target.version += 1;
    await save(db, 'remove_link', { id });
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
          q.hostname.toLowerCase().includes(search),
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
    foregroundColor: string;
    backgroundColor: string;
    logo?: string;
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

    if (!readableQr(input.foregroundColor,input.backgroundColor))
      throwErr(422,'VALIDATION_ERROR','Choose a darker foreground or lighter background.');
    const recipe = buildQrRecipe(input.foregroundColor,input.backgroundColor,input.logo);

    const payloadHash = await sha256Hex(
      JSON.stringify({
        t: 'qr',
        m: input.mode,
        d: input.destination ?? '',
        l: input.selectedLinkId ?? '',
        ti: titleCheck.value,
        a: input.customAlias ?? '',
        recipe,
      }),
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
      const urlCheck = validateQrDestination(input.destination ?? '', managedHosts());
      if (!urlCheck.ok) fieldErrors.destination = urlCheck.error ?? 'Invalid URL.';
      if (Object.keys(fieldErrors).length > 0) {
        throwErr(422, 'VALIDATION_ERROR', 'Fix the highlighted fields.', fieldErrors);
      }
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
      const linked = db.links.find((l) => l.id === input.selectedLinkId && l.status === 'active');
      if (!linked) {
        throwErr(422, 'VALIDATION_ERROR', 'Select an active short link from your workspace.', {
          selectedLinkId: 'Choose an active link.',
        });
      }
      storedQr = {
        id: crypto.randomUUID(),
        workspaceId: db.sessionUser.workspaceId,
        title: titleCheck.value || linked.title,
        mode: 'dynamic',
        staticPayload: null,
        linkedLinkId: linked.id,
        hostname: new URL(`${origin()}/${linked.code}`).hostname,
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
      charge = db.entitlement.unlimitedLinks ? 1 : 2;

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
        hostname: new URL(`${origin()}/${createdLink.code}`).hostname,
        recipe,
        createdAt: now,
        updatedAt: now,
        version: 1,
      };
    }

    if (recipe.logo && !(await generateAndVerifyQr(toQrRecord(db, storedQr).payload, recipe)).verified)
      throwErr(422, 'VALIDATION_ERROR', 'This QR code could not be verified. Shorten the address or remove the logo.');
    db.qrCodes.unshift(storedQr);
    const response = {
      qr: toQrRecord(db, storedQr),
      createdLink: createdLink ? toLinkRecord(db, createdLink) : null,
      charge,
      entitlement: resolveEntitlement(db),
    };
    db.idempotency[input.idempotencyKey] = { payloadHash, response };
    response.entitlement = await save(db, 'create', {
      link: createdLink ?? undefined,
      qr: storedQr,
      key: input.idempotencyKey,
      hash: payloadHash,
    });
    return response;
  },

  async renameQrCode(id: string, title: string, version: number): Promise<QrCodeRecord> {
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
    await save(db, 'rename', { qr: target });
    return toQrRecord(db, target);
  },

  async deleteQrCode(id: string) {
    const db = readDb();
    if (!db.sessionUser) throwErr(401, 'UNAUTHORIZED', 'Sign in to continue.');
    db.qrCodes = db.qrCodes.filter((q) => q.id !== id);
    await save(db, 'remove_qr', { id });
  },

  async redeemActivationCode(rawCode: string) {
    return {
      entitlement: await save(readDb(), 'redeem', {
        digest: await sha256Hex(rawCode.trim().toUpperCase()),
      }),
    };
  },
  async submitReport(code: string, reason: ReportReason, note: string) {
    const { data, error } = await supabase.rpc('miyo_report', { code, reason, note });
    if (error) throw Error('Unable to submit your report.');
    return { reference: String(data) };
  },
};
