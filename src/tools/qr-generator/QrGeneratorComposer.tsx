import { DestinationType } from '../../components/DestinationType';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import {
  readableQr,
  QR_EXPORT_SIZES,
  validateQrDestination,
  QR_SAMPLE_PAYLOAD,
  validateCustomAlias,
  validateDestinationUrl,
  validateTitle,
  type QrCodeRecord,
  type QrExportSize,
  type QrMode,
  type ShortLinkRecord,
} from '../../../contracts/index.ts';
import { useAuth } from '../../shared/auth';
import { ApiClientError, workspaceApi } from '../../shared/apiClient';
import { copyToClipboard } from '../../shared/clipboard';
import { clearPendingDraft, readPendingDraft, savePendingDraft } from '../../shared/draftStorage';
import {
  buildQrRecipe,
  downloadVerifiedPng,
  prepareLogo,
  downloadVerifiedSvg,
  generateAndVerifyQr,
  type VerifiedQrOutput,
} from '../../shared/qrEngine';
import { AllowancePill } from '../../components/AllowancePill';

interface QrGeneratorComposerProps {
  returnRoute: string;
}

export function QrGeneratorComposer({ returnRoute }: QrGeneratorComposerProps) {
  const { isAuthenticated, entitlement, refreshMe, promptSignIn } = useAuth();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<QrMode>('static');
  const [destination, setDestination] = useState('');
  const [selectedLinkId, setSelectedLinkId] = useState('');
  const [title, setTitle] = useState('');
  const [customAlias, setCustomAlias] = useState('');
  const [foregroundColor, setForeground] = useState('#000000');
  const [backgroundColor, setBackground] = useState('#FFFFFF');
  const readable = readableQr(foregroundColor, backgroundColor);
  const [exportSize, setExportSize] = useState<QrExportSize>(1024);

  const [ownedLinks, setOwnedLinks] = useState<ShortLinkRecord[]>([]);
  const [samplePreviewUrl, setSamplePreviewUrl] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdQr, setCreatedQr] = useState<QrCodeRecord | null>(null);
  const [createdLink, setCreatedLink] = useState<ShortLinkRecord | null>(null);
  const [verifiedOut, setVerifiedOut] = useState<VerifiedQrOutput | null>(null);
  const [copied, setCopied] = useState(false);
  const [liveMessage, setLiveMessage] = useState('');
  const [restoredNotice, setRestoredNotice] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  const submitBtnRef = useRef<HTMLButtonElement>(null);
  const [logo, setLogo] = useState<string>();
  const business = entitlement?.planId === 'starter' || entitlement?.planId === 'business';
  const activeLogo = business ? logo : undefined;
  const basic = !entitlement?.extended;

  const managedHosts = useMemo(() => {
    const list = ['miyo-tools.workers.dev'];
    if (typeof window !== 'undefined' && window.location.hostname) {
      list.push(window.location.hostname);
    }
    return list;
  }, []);

  // Load owned active links when authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      setOwnedLinks([]);
      return;
    }
    try {
      const list = workspaceApi.listLinks({ status: 'active', pageSize: 100 });
      setOwnedLinks(list.items);
      const paramLinkId = searchParams.get('linkId');
      if (basic && paramLinkId) {
        const link = workspaceApi.getLink(paramLinkId);
        setDestination(link.destination);
        setTitle(link.title);
      } else if (!basic && paramLinkId && list.items.some((l) => l.id === paramLinkId)) {
        setMode('dynamic_existing');
        setSelectedLinkId(paramLinkId);
      } else if (!selectedLinkId && list.items[0]) {
        setSelectedLinkId(list.items[0].id);
      }
    } catch {
      setOwnedLinks([]);
    }
  }, [isAuthenticated, searchParams, basic]);

  // Restore pending QR draft after sign-in without auto-submitting
  useEffect(() => {
    const draft = readPendingDraft('qr-generator');
    if (!searchParams.has('linkId') && draft && 'mode' in draft.fields) {
      setMode(basic ? 'static' : draft.fields.mode);
      setDestination(draft.fields.destination);
      setSelectedLinkId(draft.fields.selectedLinkId);
      setTitle(draft.fields.title);
      setCustomAlias(draft.fields.customAlias);
      setForeground(draft.fields.foregroundColor || '#000000');
      setBackground(basic ? '#FFFFFF' : draft.fields.backgroundColor || '#FFFFFF');
      setIdempotencyKey(draft.requestId);
      setRestoredNotice(true);
      if (isAuthenticated) {
        requestAnimationFrame(() => submitBtnRef.current?.focus());
      }
    }
  }, [isAuthenticated]);

  // Fixed demonstration "Sample preview" until authorization and creation succeed (§3.3)
  useEffect(() => {
    let cancelled = false;
    const recipe = buildQrRecipe(foregroundColor, backgroundColor, activeLogo);
    generateAndVerifyQr(QR_SAMPLE_PAYLOAD, recipe).then((out) => {
      if (!cancelled) {
        setSamplePreviewUrl(out.previewDataUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [foregroundColor, backgroundColor, activeLogo]);

  const remaining = entitlement?.remainingShared ?? null;
  const insufficientForDynamicNew =
    isAuthenticated &&
    mode === 'dynamic_new' &&
    remaining !== null &&
    remaining === 1 &&
    !entitlement?.unlimitedLinks;

  useEffect(() => {
    if (basic) {
      setMode('static');
      setBackground('#FFFFFF');
    }
  }, [basic]);
  const selectedLink = ownedLinks.find((l) => l.id === selectedLinkId) ?? null;

  const encodedHostHint = useMemo(() => {
    if (mode === 'dynamic_existing') {
      return selectedLink ? new URL(selectedLink.shortUrl).hostname : null;
    }
    if (!destination.trim()) return null;
    const check = (mode === 'static' ? validateQrDestination : validateDestinationUrl)(
      destination,
      managedHosts,
    );
    return check.ok ? check.hostname : null;
  }, [mode, selectedLink, destination, managedHosts]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readable) return;
    setGeneralError('');
    setLiveMessage('');

    const nextErrors: Record<string, string> = {};
    const tCheck = validateTitle(title);
    if (!tCheck.ok) nextErrors.title = tCheck.error ?? 'Invalid title.';

    let normalizedDest = destination.trim();
    if (mode === 'static' || mode === 'dynamic_new') {
      const dCheck = (mode === 'static' ? validateQrDestination : validateDestinationUrl)(
        destination,
        managedHosts,
      );
      if (!dCheck.ok) nextErrors.destination = dCheck.error ?? 'Enter a valid URL.';
      else normalizedDest = dCheck.normalized!;
    }
    if (mode === 'dynamic_new') {
      const aCheck = validateCustomAlias(customAlias);
      if (!aCheck.ok) nextErrors.customAlias = aCheck.error ?? 'Invalid alias.';
    }
    if (mode === 'dynamic_existing' && isAuthenticated && !selectedLinkId) {
      nextErrors.selectedLinkId = 'Select an active short link.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});

    if (!isAuthenticated) {
      savePendingDraft({
        tool: 'qr-generator',
        returnRoute,
        fields: {
          mode,
          destination: normalizedDest,
          selectedLinkId,
          title: tCheck.value,
          customAlias: customAlias.trim(),
          foregroundColor,
          backgroundColor,
        },
      });
      promptSignIn(returnRoute);
      return;
    }

    setSubmitting(true);
    try {
      const response = await workspaceApi.createQrCode({
        mode,
        destination: mode === 'dynamic_existing' ? undefined : normalizedDest,
        selectedLinkId: mode === 'dynamic_existing' ? selectedLinkId : undefined,
        title: tCheck.value,
        customAlias: mode === 'dynamic_new' ? customAlias.trim() : undefined,
        foregroundColor,
        backgroundColor,
        logo: activeLogo,
        idempotencyKey,
      });

      const out = await generateAndVerifyQr(response.qr.payload, response.qr.recipe);
      setCreatedQr(response.qr);
      setCreatedLink(response.createdLink);
      setVerifiedOut(out);
      setRestoredNotice(false);
      clearPendingDraft();
      setIdempotencyKey(crypto.randomUUID());
      refreshMe();
      setLiveMessage(
        out.verified
          ? 'QR code created and byte-verified for export.'
          : 'QR code saved, but local verification failed. Export disabled.',
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.payload.fieldErrors) setFieldErrors(err.payload.fieldErrors);
        setGeneralError(err.payload.message);
        setLiveMessage(err.payload.message);
      } else {
        setGeneralError('Unable to create QR code. Your draft is preserved.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPayload = async () => {
    if (!createdQr) return;
    const res = await copyToClipboard(createdQr.payload);
    if (res.ok) {
      setCopied(true);
      setLiveMessage('Destination copied to clipboard.');
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="composer-container">
      <div className="sr-only" aria-live="polite" role="status">
        {liveMessage}
      </div>

      {restoredNotice && isAuthenticated && (
        <div className="mb-5 rounded-[12px] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-4 py-3 text-[14px]">
          Your QR draft is restored. Confirm the mode and select <strong>Generate QR code</strong>{' '}
          to create it.
        </div>
      )}

      <div className="composer-split">
        {/* Form first in DOM order */}
        <form onSubmit={handleSubmit} noValidate className="space-y-5 min-w-0">
          {basic && (
            <p className="text-sm">
              Free includes static QR codes with a custom foreground on white.{' '}
              <a className="underline" href="/plans">
                Unlock dynamic codes and custom backgrounds with a paid plan.
              </a>
            </p>
          )}
          {/* Mode selector */}
          <fieldset className="space-y-2 border-0 p-0 m-0">
            <legend className="text-[14px] font-medium mb-2">QR code type</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'static', label: 'Static', sub: '1 creation · Direct destination' },
                  {
                    id: 'dynamic_existing',
                    label: 'Dynamic',
                    sub: '1 creation · Existing link',
                  },
                  {
                    id: 'dynamic_new',
                    label: 'Dynamic + new link',
                    sub: entitlement?.unlimitedLinks
                      ? '1 QR code · Editable'
                      : '2 creations · Editable',
                  },
                ] as const
              ).map((opt) => {
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    disabled={basic && opt.id !== 'static'}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (opt.id !== 'static' && /^(tel|sms|mailto):/.test(destination))
                        setDestination('');
                      setMode(opt.id);
                      setFieldErrors({});
                      setGeneralError('');
                      setIdempotencyKey(crypto.randomUUID());
                    }}
                    className={`text-left rounded-[12px] border p-3 min-h-[64px] transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--color-action-ink)] bg-[var(--color-success-bg)]'
                        : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-control-border)]'
                    }`}
                  >
                    <span className="block text-[14px] font-semibold text-[var(--color-text-primary)]">
                      {opt.label}
                    </span>
                    <span className="block text-[12px] text-[var(--color-text-secondary)] mt-0.5">
                      {basic && opt.id !== 'static' ? 'Paid plan required' : opt.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {insufficientForDynamicNew && (
            <div
              role="alert"
              className="rounded-[12px] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-4 py-3 text-[13px] text-[var(--color-warning)] space-y-2"
            >
              <p className="m-0">
                Dynamic + new link requires <strong>2 creations</strong> in one transaction, and you
                have <strong>1</strong> remaining.
              </p>
              <button
                type="button"
                onClick={() => setMode('static')}
                className="underline font-semibold cursor-pointer"
              >
                Switch to Static (1 creation)
              </button>
            </div>
          )}

          {/* Payload Input */}
          {mode === 'dynamic_existing' ? (
            <div>
              <label htmlFor="qr-existing-link" className="block text-[14px] font-medium mb-1.5">
                Owned active short link
              </label>
              {!isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => promptSignIn(returnRoute)}
                  className="miyo-btn-secondary w-full justify-start text-[14px]"
                >
                  Select an existing short link
                </button>
              ) : ownedLinks.length === 0 ? (
                <p className="rounded-[10px] border border-[var(--color-divider)] bg-[var(--color-surface-subtle)] p-3 text-[14px] text-[var(--color-text-secondary)]">
                  You have no active short links yet. Switch to{' '}
                  <button
                    type="button"
                    onClick={() => setMode('dynamic_new')}
                    className="underline font-medium text-[var(--color-action-ink)] cursor-pointer"
                  >
                    Dynamic + new link
                  </button>{' '}
                  to create both together.
                </p>
              ) : (
                <select
                  id="qr-existing-link"
                  className="miyo-input"
                  value={selectedLinkId}
                  onChange={(e) => {
                    setSelectedLinkId(e.target.value);
                    setIdempotencyKey(crypto.randomUUID());
                  }}
                >
                  {ownedLinks.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title ? `${l.title} — ` : ''}/{l.code} ({l.hostname})
                    </option>
                  ))}
                </select>
              )}
              {fieldErrors.selectedLinkId && (
                <p role="alert" className="mt-1.5 text-[13px] text-[var(--color-danger)]">
                  {fieldErrors.selectedLinkId}
                </p>
              )}
              <p className="mt-1.5 text-[12px] text-[var(--color-text-secondary)]">
                If this short link is paused or deleted later, printed dynamic copies stop opening.
              </p>
            </div>
          ) : (
            <div>
              <DestinationType
                inputId="qr-destination"
                contacts={mode === 'static'}
                value={destination}
                onSelect={(prefix) => {
                  setDestination(prefix);
                  setFieldErrors({});
                  setGeneralError('');
                  setCreatedQr(null);
                  setIdempotencyKey(crypto.randomUUID());
                }}
              />
              <label htmlFor="qr-destination" className="block text-[14px] font-medium mb-1.5">
                Destination
              </label>
              <input
                id="qr-destination"
                type="text"
                inputMode={
                  destination.startsWith('mailto:')
                    ? 'email'
                    : /^(sms|tel):/.test(destination)
                      ? 'tel'
                      : 'url'
                }
                className="miyo-input"
                placeholder="https://school.example/registration-form"
                value={destination}
                onChange={(e) => {
                  setDestination(e.target.value);
                  if (fieldErrors.destination) {
                    setFieldErrors((p) => ({ ...p, destination: '' }));
                  }
                  setIdempotencyKey(crypto.randomUUID());
                }}
                aria-invalid={Boolean(fieldErrors.destination)}
              />
              {fieldErrors.destination ? (
                <p role="alert" className="mt-1.5 text-[13px] text-[var(--color-danger)]">
                  {fieldErrors.destination}
                </p>
              ) : encodedHostHint ? (
                <p className="mt-1.5 text-[12px] text-[var(--color-text-secondary)]">
                  Destination:{' '}
                  <span className="font-mono text-[var(--color-text-primary)]">
                    {encodedHostHint}
                  </span>
                  {mode === 'static'
                    ? ' · Static images remain usable independently of Miyo.'
                    : ' · Editable later via My links.'}
                </p>
              ) : (
                <p className="mt-1.5 text-[12px] text-[var(--color-text-secondary)]">
                  {mode === 'static'
                    ? 'Static QR stores the destination directly. To change it later, create a new code.'
                    : 'Dynamic QR creates a short link record in My links so you can update the destination anytime.'}
                </p>
              )}
            </div>
          )}

          {/* Title & optional alias */}
          <div
            className={`grid grid-cols-1 ${mode === 'dynamic_new' ? 'sm:grid-cols-2' : ''} gap-4`}
          >
            <div>
              <label htmlFor="qr-title" className="block text-[14px] font-medium mb-1.5">
                Title{' '}
                <span className="font-normal text-[var(--color-text-secondary)]">(optional)</span>
              </label>
              <input
                id="qr-title"
                type="text"
                maxLength={100}
                className="miyo-input"
                placeholder="Registration poster"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setIdempotencyKey(crypto.randomUUID());
                }}
              />
            </div>

            {mode === 'dynamic_new' && (
              <div>
                <label htmlFor="qr-alias" className="block text-[14px] font-medium mb-1.5">
                  Custom alias{' '}
                  <span className="font-normal text-[var(--color-text-secondary)]">(optional)</span>
                </label>
                <input
                  id="qr-alias"
                  type="text"
                  maxLength={48}
                  className="miyo-input"
                  placeholder="poster-fall"
                  value={customAlias}
                  onChange={(e) => {
                    setCustomAlias(e.target.value);
                    if (fieldErrors.customAlias) {
                      setFieldErrors((p) => ({ ...p, customAlias: '' }));
                    }
                    setIdempotencyKey(crypto.randomUUID());
                  }}
                  aria-invalid={Boolean(fieldErrors.customAlias)}
                />
                {fieldErrors.customAlias && (
                  <p role="alert" className="mt-1.5 text-[13px] text-[var(--color-danger)]">
                    {fieldErrors.customAlias}
                  </p>
                )}
              </div>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">QR colors</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['Foreground', 'Background'] as const).map((label) => {
                const bg = label === 'Background';
                const color = bg ? backgroundColor : foregroundColor;
                return (
                  <label
                    key={label}
                    className="flex gap-3 items-center p-3 border border-[var(--color-divider)] rounded-xl"
                  >
                    <input
                      aria-label={label + ' color'}
                      type="color"
                      value={color}
                      disabled={bg && basic}
                      className="w-11 h-11 cursor-pointer disabled:cursor-not-allowed"
                      onChange={(event) => {
                        (bg ? setBackground : setForeground)(event.target.value.toUpperCase());
                        setIdempotencyKey(crypto.randomUUID());
                        setCreatedQr(null);
                      }}
                    />
                    <span className="text-sm">
                      {label}
                      <span className="block font-mono text-xs">{color}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {!readable && (
              <p role="alert" className="text-sm text-[var(--color-danger)]">
                Choose a darker foreground or lighter background for at least 4.5:1 contrast.
              </p>
            )}
          </fieldset>

          {business && (
            <div className="space-y-2">
              <label className="block">
                Center logo (optional)
                <input
                  type="file"
                  className="block w-full text-sm my-2"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={submitting}
                  onChange={async (e) => {
                    const file = e.currentTarget.files?.[0];
                    e.currentTarget.value = '';
                    if (!file) return;
                    try {
                      setLogo(await prepareLogo(file));
                      setGeneralError('');
                    } catch {
                      setGeneralError('Choose a PNG, JPEG or WebP up to 2 MB.');
                    }
                  }}
                />
              </label>
              {logo && (
                <button type="button" className="underline" onClick={() => setLogo(undefined)}>
                  Remove logo
                </button>
              )}
            </div>
          )}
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
            <AllowancePill entitlement={entitlement} />

            <button
              ref={submitBtnRef}
              type="submit"
              disabled={
                !readable ||
                submitting ||
                insufficientForDynamicNew ||
                (mode === 'dynamic_existing' && isAuthenticated && ownedLinks.length === 0)
              }
              className="miyo-btn-primary w-full sm:w-auto px-6"
            >
              <QrCode className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Generating...' : 'Generate QR code'}
            </button>
          </div>
        </form>

        {/* Preview / Verified Output Column */}
        <div className="rounded-[16px] border border-[var(--color-divider)] bg-[var(--color-surface-subtle)] p-5 flex flex-col items-center text-center min-w-0">
          {createdQr && verifiedOut ? (
            <>
              <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold mb-3">
                {verifiedOut.verified ? (
                  <>
                    <ShieldCheck
                      className="w-4 h-4 text-[var(--color-action-ink)]"
                      aria-hidden="true"
                    />
                    <span className="text-[var(--color-action-ink)]">
                      Verified {createdQr.mode === 'static' ? 'Static' : 'Dynamic'} QR
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle
                      className="w-4 h-4 text-[var(--color-danger)]"
                      aria-hidden="true"
                    />
                    <span className="text-[var(--color-danger)]">Verification failed</span>
                  </>
                )}
              </div>

              <div className="bg-white rounded-[12px] p-2 border border-[var(--color-divider)] w-full max-w-[260px]">
                <img
                  src={verifiedOut.previewDataUrl}
                  alt={`QR code encoding ${createdQr.payload}`}
                  className="block w-full h-auto"
                />
              </div>

              <p className="mt-3 text-[12px] text-[var(--color-text-secondary)] break-all max-w-full">
                {createdQr.payload}
              </p>

              {verifiedOut.error ? (
                <p role="alert" className="mt-2 text-[13px] text-[var(--color-danger)]">
                  {verifiedOut.error}
                </p>
              ) : (
                <div className="mt-4 w-full space-y-3">
                  <div className="flex items-center justify-center gap-2">
                    <label
                      htmlFor="qr-export-size"
                      className="text-[12px] text-[var(--color-text-secondary)]"
                    >
                      PNG size:
                    </label>
                    <select
                      id="qr-export-size"
                      value={exportSize}
                      onChange={(e) => setExportSize(Number(e.target.value) as QrExportSize)}
                      className="min-h-[36px] px-2 rounded-[8px] border border-[var(--color-control-border)] bg-[var(--color-surface)] text-[13px] text-[var(--color-text-primary)]"
                    >
                      {QR_EXPORT_SIZES.map((s) => (
                        <option key={s} value={s}>
                          ≥ {s} px
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadVerifiedPng(
                          createdQr.payload,
                          createdQr.recipe,
                          exportSize,
                          createdQr.title || createdQr.hostname,
                        )
                      }
                      className="miyo-btn-primary text-[14px]"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      Download PNG
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadVerifiedSvg(
                          verifiedOut.svgString,
                          createdQr.title || createdQr.hostname,
                        )
                      }
                      className="miyo-btn-secondary text-[14px]"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      Download SVG
                    </button>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyPayload}
                      className="miyo-btn-ghost text-[13px]"
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copied ? 'Copied destination' : 'Copy destination'}
                    </button>
                    {createdQr.linkedLinkId && (
                      <Link
                        to={`/app/links/${createdQr.linkedLinkId}`}
                        className="miyo-btn-ghost text-[13px] no-underline"
                      >
                        <ExternalLink className="w-4 h-4" />
                        Open linked record
                      </Link>
                    )}
                    <Link
                      to={`/app/qr/${createdQr.id}`}
                      className="miyo-btn-ghost text-[13px] no-underline"
                    >
                      View in My QR codes
                    </Link>
                  </div>

                  {createdLink && (
                    <p className="text-[12px] text-[var(--color-action-ink)] flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Created linked short URL /{createdLink.code}
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <span className="inline-flex items-center px-2.5 py-1 mb-3 rounded-full text-[11px] font-semibold uppercase tracking-[0.05em] border border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]">
                Sample preview
              </span>
              <div className="bg-white rounded-[12px] p-2 border border-[var(--color-divider)] w-full max-w-[240px]">
                {samplePreviewUrl ? (
                  <img
                    src={samplePreviewUrl}
                    alt="Sample preview QR code demonstrating selected colors"
                    className="block w-full h-auto"
                  />
                ) : (
                  <div className="aspect-square bg-[#EFF3F1] rounded-[8px]" />
                )}
              </div>
              <p className="mt-3 text-[12px] leading-[18px] text-[var(--color-text-secondary)] max-w-[26ch]">
                Demo preview with your selected colors.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
