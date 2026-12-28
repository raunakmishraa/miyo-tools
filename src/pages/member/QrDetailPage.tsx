import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Download, ExternalLink, ShieldCheck, Trash2 } from 'lucide-react';
import { QR_EXPORT_SIZES, type QrCodeRecord, type QrExportSize } from '../../../contracts/index.ts';
import { workspaceApi } from '../../shared/apiClient';
import { useAuth } from '../../shared/auth';
import { copyToClipboard } from '../../shared/clipboard';
import {
  downloadVerifiedPng,
  downloadVerifiedSvg,
  generateAndVerifyQr,
  type VerifiedQrOutput,
} from '../../shared/qrEngine';

export function QrDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { refreshMe } = useAuth();
  const [qr, setQr] = useState<QrCodeRecord | null>(null);
  const [output, setOutput] = useState<VerifiedQrOutput | null>(null);
  const [title, setTitle] = useState('');
  const [exportSize, setExportSize] = useState<QrExportSize>(1024);
  const [copied, setCopied] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    try {
      const rec = workspaceApi.getQrCode(id);
      setQr(rec);
      setTitle(rec.title);
      if (rec.payload) {
        generateAndVerifyQr(rec.payload, rec.recipe).then(setOutput);
      }
    } catch {
      setQr(null);
    }
  }, [id]);

  if (!qr) {
    return (
      <div className="space-y-4">
        <Link to="/app/qr" className="miyo-btn-ghost no-underline -ml-3">
          <ArrowLeft className="w-4 h-4" />
          Back to My QR codes
        </Link>
        <p className="text-[15px] text-[var(--color-text-secondary)]">QR code not found.</p>
      </div>
    );
  }

  const handleRename = async (e: React.FormEvent) => {
    try {
      e.preventDefault();
      const updated = await workspaceApi.renameQrCode(qr.id, title, qr.version);
      setQr(updated);
      setSavedMsg('Title updated.');
    } catch {
      window.alert('Unable to save changes. Refresh the workspace and try again.');
    }
  };

  const handleCopy = async () => {
    const res = await copyToClipboard(qr.payload);
    if (res.ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDelete = async () => {
    try {
      await workspaceApi.deleteQrCode(qr.id);
      refreshMe();
      navigate('/app/qr');
    } catch {
      window.alert('Unable to save changes. Refresh the workspace and try again.');
    }
  };

  return (
    <div className="max-w-[880px] space-y-6">
      <Link to="/app/qr" className="miyo-btn-ghost no-underline -ml-3">
        <ArrowLeft className="w-4 h-4" />
        Back to My QR codes
      </Link>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-5 miyo-surface rounded-[16px] p-6 flex flex-col items-center text-center gap-4">
          {output?.verified && (
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--color-action-ink)]">
              <ShieldCheck className="w-4 h-4" />
              Byte-verified {qr.mode} QR
            </span>
          )}
          {output?.previewDataUrl && (
            <div className="bg-white rounded-[12px] p-2 border border-[var(--color-divider)] w-full max-w-[260px]">
              <img
                src={output.previewDataUrl}
                alt={`QR code for ${qr.payload}`}
                className="block w-full h-auto"
              />
            </div>
          )}
          <div className="w-full space-y-2">
            <select
              aria-label="PNG export size"
              className="miyo-input min-h-[40px] text-[14px]"
              value={exportSize}
              onChange={(e) => setExportSize(Number(e.target.value) as QrExportSize)}
            >
              {QR_EXPORT_SIZES.map((s) => (
                <option key={s} value={s}>
                  PNG ≥ {s} px
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!output?.verified}
              onClick={() =>
                downloadVerifiedPng(qr.payload, qr.recipe, exportSize, qr.title || qr.hostname)
              }
              className="miyo-btn-primary w-full"
            >
              <Download className="w-4 h-4" />
              Download PNG
            </button>
            <button
              type="button"
              disabled={!output?.verified}
              onClick={() =>
                output && downloadVerifiedSvg(output.svgString, qr.title || qr.hostname)
              }
              className="miyo-btn-secondary w-full"
            >
              <Download className="w-4 h-4" />
              Download SVG
            </button>
          </div>
        </div>

        <div className="md:col-span-7 space-y-4">
          <form onSubmit={handleRename} className="miyo-surface rounded-[16px] p-6 space-y-4">
            <h1 className="text-[22px] font-semibold">QR details</h1>
            <div>
              <label htmlFor="qr-rename" className="block text-[14px] font-medium mb-1.5">
                Title
              </label>
              <input
                id="qr-rename"
                type="text"
                maxLength={100}
                className="miyo-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <p className="text-[13px] font-medium text-[var(--color-text-secondary)]">
                Encoded URL
              </p>
              <p className="mt-1 text-[14px] break-all font-mono">{qr.payload || 'Link removed'}</p>
            </div>
            {savedMsg && (
              <p role="status" className="text-[13px] text-[var(--color-action-ink)]">
                {savedMsg}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="miyo-btn-primary">
                Save title
              </button>
              <button type="button" disabled={!qr.payload} onClick={handleCopy} className="miyo-btn-secondary">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy URL'}
              </button>
              {qr.payload && qr.linkedLinkId && (
                <Link
                  to={`/app/links/${qr.linkedLinkId}`}
                  className="miyo-btn-secondary no-underline"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open linked record
                </Link>
              )}
            </div>
          </form>

          <div className="miyo-surface rounded-[16px] p-5 flex items-center justify-between gap-4">
            <p className="text-[13px] text-[var(--color-text-secondary)] m-0">
              Deleting this QR record keeps any linked short URL active.
            </p>
            <button
              type="button"
              onClick={handleDelete}
              className="miyo-btn-ghost text-[var(--color-danger)] shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
