export interface CopyResult {
  ok: boolean;
  denied: boolean;
}

/**
 * Only reports success after verified clipboard write per framework §3.2 & §4.
 */
export async function copyToClipboard(text: string): Promise<CopyResult> {
  if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
    return { ok: false, denied: true };
  }
  try {
    await navigator.clipboard.writeText(text);
    return { ok: true, denied: false };
  } catch {
    return { ok: false, denied: true };
  }
}
