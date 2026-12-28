import { validateReturnRoute, type PendingDraft, type ToolId } from '../../contracts/index.ts';

const DRAFT_KEY = 'miyo_pending_draft_v1';
const DRAFT_TTL_MS = 10 * 60 * 1000; // 10 minutes max per framework §3.1

export function savePendingDraft(draft: Omit<PendingDraft, 'createdAt' | 'requestId'>): PendingDraft {
  const safe: PendingDraft = {
    ...draft,
    returnRoute: validateReturnRoute(draft.returnRoute),
    requestId: crypto.randomUUID(),
    createdAt: Date.now(),
  };
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage denial
  }
  return safe;
}

export function readPendingDraft(tool?: ToolId): PendingDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingDraft;
    if (!parsed || typeof parsed.createdAt !== 'number') {
      clearPendingDraft();
      return null;
    }
    if (Date.now() - parsed.createdAt > DRAFT_TTL_MS) {
      clearPendingDraft();
      return null;
    }
    if (tool && parsed.tool !== tool) return null;
    return {
      ...parsed,
      returnRoute: validateReturnRoute(parsed.returnRoute),
    };
  } catch {
    clearPendingDraft();
    return null;
  }
}

export function clearPendingDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore
  }
}
