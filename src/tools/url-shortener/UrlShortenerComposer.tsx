import {DestinationType} from '../../components/DestinationType';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Link2,
  QrCode,
  Share2,
} from 'lucide-react';
import {
  validateCustomAlias,
  validateDestinationUrl,
  validateTitle,
  type ShortLinkRecord,
} from '../../../contracts/index.ts';
import { useAuth } from '../../shared/auth';
import { ApiClientError, workspaceApi } from '../../shared/apiClient';
import { copyToClipboard } from '../../shared/clipboard';
import { clearPendingDraft, readPendingDraft, savePendingDraft } from '../../shared/draftStorage';
import { AllowancePill } from '../../components/AllowancePill';

interface UrlShortenerComposerProps {
  compact?: boolean;
  returnRoute: string;
}

export function UrlShortenerComposer({ returnRoute, compact }: UrlShortenerComposerProps) {
  const { isAuthenticated, entitlement, refreshMe, promptSignIn } = useAuth();
  const navigate = useNavigate();

  const [destination, setDestination] = useState('');
  const [title, setTitle] = useState('');
  const [customAlias, setCustomAlias] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ShortLinkRecord | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyDenied, setCopyDenied] = useState(false);
  const [liveMessage, setLiveMessage] = useState('');
  const [restoredNotice, setRestoredNotice] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  const destinationRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const aliasRef = useRef<HTMLInputElement>(null);
  const submitBtnRef = useRef<HTMLButtonElement>(null);

  const managedHosts = useMemo(() => {
    const list = ['miyo-tools.workers.dev'];
    if (typeof window !== 'undefined' && window.location.hostname) {
      list.push(window.location.hostname);
    }
    return list;
  }, []);

  // Restore pending draft after sign-in without auto-submitting (Framework §3.1)
  useEffect(() => {
    const draft = readPendingDraft('url-shortener');
    if (draft && 'customAlias' in draft.fields && !('mode' in draft.fields)) {
      setDestination(draft.fields.destination);
      setTitle(draft.fields.title);
      setCustomAlias(draft.fields.customAlias);
      setIdempotencyKey(draft.requestId);
      setRestoredNotice(true);
      if (isAuthenticated) {
        requestAnimationFrame(() => submitBtnRef.current?.focus());
      }
    }
  }, [isAuthenticated]);

  const urlCheck = useMemo(() => {
    if (!destination.trim()) return null;
    return validateDestinationUrl(destination, managedHosts);
  }, [destination, managedHosts]);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setDestination(text.trim());
        setFieldErrors((e) => ({ ...e, destination: '' }));
        setGeneralError('');
        setIdempotencyKey(crypto.randomUUID());
      }
    } catch {
      destinationRef.current?.focus();
    }
  };

  const handleAcceptHttps = (suggested: string) => {
    setDestination(suggested);
    setFieldErrors((e) => ({ ...e, destination: '' }));
    setIdempotencyKey(crypto.randomUUID());
  };

  const focusFirstInvalid = (errors: Record<string, string>) => {
    if (errors.destination) destinationRef.current?.focus();
    else if (errors.title) titleRef.current?.focus();
    else if (errors.customAlias) aliasRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError('');
    setLiveMessage('');

    const dCheck = validateDestinationUrl(destination, managedHosts);
    const tCheck = validateTitle(title);
    const aCheck = validateCustomAlias(customAlias);

    const nextErrors: Record<string, string> = {};
    if (!dCheck.ok) nextErrors.destination = dCheck.error ?? 'Enter a valid URL.';
    if (!tCheck.ok) nextErrors.title = tCheck.error ?? 'Invalid title.';
    if (!aCheck.ok) nextErrors.customAlias = aCheck.error ?? 'Invalid custom alias.';

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      focusFirstInvalid(nextErrors);
      return;
    }

    setFieldErrors({});

    if (!isAuthenticated) {
      savePendingDraft({
        tool: 'url-shortener',
        returnRoute,
        fields: {
          destination: dCheck.normalized!,
          title: tCheck.value,
          customAlias: aCheck.value,
        },
      });
      promptSignIn(returnRoute);
      return;
    }

    setSubmitting(true);
    try {
      const response = await workspaceApi.createLink({
        destination: dCheck.normalized!,
        title: tCheck.value,
        customAlias: aCheck.value,
        idempotencyKey,
      });
      setResult(response.link);
      setCopied(false);
      setCopyDenied(false);
      setRestoredNotice(false);
      clearPendingDraft();
      setIdempotencyKey(crypto.randomUUID());
      refreshMe();
      setLiveMessage(`Short link created: ${response.link.shortUrl}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.payload.fieldErrors) {
          setFieldErrors(err.payload.fieldErrors);
          focusFirstInvalid(err.payload.fieldErrors);
        }
        setGeneralError(err.payload.message);
        setLiveMessage(err.payload.message);
      } else {
        const msg = 'Unable to create short link. Your draft is saved — please retry.';
        setGeneralError(msg);
        setLiveMessage(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async (text: string) => {
    const res = await copyToClipboard(text);
    if (res.ok) {
      setCopied(true);
      setCopyDenied(false);
      setLiveMessage('Short link copied to clipboard.');
      setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(false);
      setCopyDenied(true);
      setLiveMessage('Clipboard blocked. Select and copy the link manually.');
    }
  };

  const handleShare = async (link: ShortLinkRecord) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: link.title || 'Short link',
          url: link.shortUrl,
        });
        return;
      } catch {
        // Fallback to copy on cancel/error
      }
    }
    await handleCopy(link.shortUrl);
  };

  const handleOpenQrDraft = (link: ShortLinkRecord) => {
    navigate(`/tools/qr-generator?linkId=${encodeURIComponent(link.id)}`);
  };

  const resetForAnother = () => {
    setResult(null);
    setDestination('');
    setTitle('');
    setCustomAlias('');
    setFieldErrors({});
    setGeneralError('');
    setCopied(false);
    setCopyDenied(false);
    setIdempotencyKey(crypto.randomUUID());
    requestAnimationFrame(() => destinationRef.current?.focus());
  };

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite" role="status">
        {liveMessage}
      </div>

      {restoredNotice && isAuthenticated && (
        <div className="rounded-[12px] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-4 py-3 text-[14px] text-[var(--color-text-primary)]">
          Your draft is restored. Review the details and select <strong>Shorten link</strong> to
          create it.
        </div>
      )}

      {compact ? (
        <form onSubmit={handleSubmit} noValidate>
          <div className="quick-link">
            <input
              aria-label="Long URL"
              inputMode="url"
              autoComplete="url"
              placeholder="Paste your long URL here (https://…)"
              ref={destinationRef}
              value={destination}
              onChange={(e) => {
                setDestination(e.target.value);
                setFieldErrors({});
                setGeneralError('');
                setResult(null);
                setIdempotencyKey(crypto.randomUUID());
              }}
            />
            <input
              aria-label="Custom alias (optional)"
              maxLength={48}
              placeholder="Alias (optional)"
              ref={aliasRef}
              value={customAlias}
              onChange={(e) => {
                setCustomAlias(e.target.value);
                setFieldErrors({});
                setGeneralError('');
                setResult(null);
                setIdempotencyKey(crypto.randomUUID());
              }}
            />
            <button type="submit" ref={submitBtnRef} disabled={submitting}>
              {submitting ? 'Shortening…' : 'Shorten Link'}
            </button>
          </div>
          {(generalError || Object.values(fieldErrors).some(Boolean)) && (
            <p role="alert" className="text-[var(--color-danger)] mt-3">
              {generalError || Object.values(fieldErrors).join(' ')}
            </p>
          )}
          {urlCheck?.suggestedHttps && (
            <button
              type="button"
              className="miyo-btn-ghost break-all"
              onClick={() => handleAcceptHttps(urlCheck.suggestedHttps!)}
            >
              Use {urlCheck.suggestedHttps}
            </button>
          )}
        </form>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <DestinationType inputId="short-destination" value={destination} onSelect={prefix=>{
              setDestination(prefix);
              setFieldErrors({});
              setGeneralError('');
              setIdempotencyKey(crypto.randomUUID());
            }}/>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="short-destination" className="text-[14px] font-medium">
                Destination URL
              </label>
              <button
                type="button"
                onClick={handlePaste}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--color-action-ink)] hover:underline cursor-pointer min-h-[32px] px-1"
              >
                <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                Paste
              </button>
            </div>
            <input
              ref={destinationRef}
              id="short-destination"
              type="url"
              inputMode="url"
              autoComplete="url"
              className="miyo-input"
              placeholder="https://school.example/admissions"
              value={destination}
              onChange={(e) => {
                setDestination(e.target.value);
                if (fieldErrors.destination) {
                  setFieldErrors((prev) => ({ ...prev, destination: '' }));
                }
                setGeneralError('');
                setIdempotencyKey(crypto.randomUUID());
              }}
              aria-invalid={Boolean(fieldErrors.destination)}
              aria-describedby={
                fieldErrors.destination ? 'short-destination-error' : 'short-destination-hint'
              }
            />
            {fieldErrors.destination ? (
              <div
                id="short-destination-error"
                role="alert"
                className="mt-1.5 flex items-start gap-2 text-[13px] text-[var(--color-danger)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {fieldErrors.destination}{' '}
                  {urlCheck?.suggestedHttps && (
                    <button
                      type="button"
                      onClick={() => handleAcceptHttps(urlCheck.suggestedHttps!)}
                      className="underline font-medium text-[var(--color-action-ink)] cursor-pointer"
                    >
                      Use https://
                    </button>
                  )}
                </span>
              </div>
            ) : urlCheck?.suggestedHttps ? (
              <p
                id="short-destination-hint"
                className="mt-1.5 text-[13px] text-[var(--color-text-secondary)]"
              >
                Missing protocol.{' '}
                <button
                  type="button"
                  onClick={() => handleAcceptHttps(urlCheck.suggestedHttps!)}
                  className="underline font-medium text-[var(--color-action-ink)] cursor-pointer"
                >
                  Use {urlCheck.suggestedHttps}
                </button>
              </p>
            ) : urlCheck?.ok && urlCheck.hostname ? (
              <p
                id="short-destination-hint"
                className="mt-1.5 text-[13px] text-[var(--color-text-secondary)]"
              >
                Hostname:{' '}
                <span className="font-mono text-[12px] text-[var(--color-text-primary)]">
                  {urlCheck.hostname}
                </span>
                {' · '}No tracking parameters added.
              </p>
            ) : (
              <p
                id="short-destination-hint"
                className="mt-1.5 text-[12px] text-[var(--color-text-secondary)]"
              >
                HTTP or HTTPS URL.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="short-title" className="block text-[14px] font-medium mb-1.5">
                Title{' '}
                <span className="font-normal text-[var(--color-text-secondary)]">(optional)</span>
              </label>
              <input
                ref={titleRef}
                id="short-title"
                type="text"
                maxLength={100}
                className="miyo-input"
                placeholder="Admissions registration"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: '' }));
                  setIdempotencyKey(crypto.randomUUID());
                }}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? 'short-title-error' : undefined}
              />
              {fieldErrors.title && (
                <p
                  id="short-title-error"
                  role="alert"
                  className="mt-1.5 text-[13px] text-[var(--color-danger)]"
                >
                  {fieldErrors.title}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="short-alias" className="block text-[14px] font-medium mb-1.5">
                Custom alias{' '}
                <span className="font-normal text-[var(--color-text-secondary)]">(optional)</span>
              </label>
              <input
                ref={aliasRef}
                id="short-alias"
                type="text"
                maxLength={48}
                className="miyo-input"
                placeholder="apply-2026"
                value={customAlias}
                onChange={(e) => {
                  setCustomAlias(e.target.value);
                  if (fieldErrors.customAlias) {
                    setFieldErrors((p) => ({ ...p, customAlias: '' }));
                  }
                  setIdempotencyKey(crypto.randomUUID());
                }}
                aria-invalid={Boolean(fieldErrors.customAlias)}
                aria-describedby={
                  fieldErrors.customAlias ? 'short-alias-error' : 'short-alias-hint'
                }
              />
              {fieldErrors.customAlias ? (
                <p
                  id="short-alias-error"
                  role="alert"
                  className="mt-1.5 text-[13px] text-[var(--color-danger)]"
                >
                  {fieldErrors.customAlias}
                </p>
              ) : (
                <p
                  id="short-alias-hint"
                  className="mt-1.5 text-[12px] text-[var(--color-text-secondary)]"
                >
                  3–48 letters, digits, hyphens, or underscores. Case-sensitive.
                </p>
              )}
            </div>
          </div>

          {generalError && (
            <div
              role="alert"
              className="rounded-[12px] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-3 flex items-start gap-2.5 text-[14px] text-[var(--color-danger)]"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="m-0">{generalError}</p>
                {generalError.includes('resets at 00:00 UTC') && (
                  <Link
                    to="/plans"
                    className="font-medium underline text-[var(--color-action-ink)]"
                  >
                    View plans
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <AllowancePill entitlement={entitlement} />
            </div>

            <button
              ref={submitBtnRef}
              type="submit"
              disabled={submitting}
              className="miyo-btn-primary w-full sm:w-auto px-6"
            >
              <Link2 className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Shortening...' : 'Shorten link'}
            </button>
          </div>
        </form>
      )}

      {/* Reserved result region */}
      {result && (
        <div
          className="rounded-[16px] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-5 space-y-4"
          aria-label="Created short link"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--color-action-ink)]">
                Short link ready
              </p>
              {result.title && (
                <h3 className="text-[18px] font-semibold mt-0.5 truncate">{result.title}</h3>
              )}
              <a
                href={result.shortUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1.5 text-[16px] font-semibold text-[var(--color-action-ink)] break-all hover:underline"
              >
                <span>{result.shortUrl}</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>
              <p className="mt-1 text-[13px] text-[var(--color-text-secondary)] break-all">
                Destination: {result.destination}
              </p>
            </div>
            <button
              type="button"
              onClick={resetForAnother}
              className="miyo-btn-ghost shrink-0 text-[13px]"
            >
              New link
            </button>
          </div>

          {copyDenied && (
            <input
              type="text"
              readOnly
              value={result.shortUrl}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Select and copy short URL"
              className="miyo-input bg-[var(--color-surface)] text-[14px]"
            />
          )}

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => handleCopy(result.shortUrl)}
              className="miyo-btn-primary"
            >
              {copied ? (
                <Check className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => handleShare(result)}
              className="miyo-btn-secondary"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              Share
            </button>
            <button
              type="button"
              onClick={() => handleOpenQrDraft(result)}
              className="miyo-btn-secondary"
            >
              <QrCode className="w-4 h-4" aria-hidden="true" />
              Generate QR code (1 creation)
            </button>
            <Link to={`/app/links/${result.id}`} className="miyo-btn-ghost no-underline">
              Manage link
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
