import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Pause, Play, QrCode, Trash2 } from 'lucide-react';
import type { ShortLinkRecord } from '../../../contracts/index.ts';
import { ApiClientError, workspaceApi } from '../../shared/apiClient';
import { useAuth } from '../../shared/auth';
import { copyToClipboard } from '../../shared/clipboard';
import { Dialog } from '../../components/Dialog';

export function LinkDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { refreshMe } = useAuth();
  const [link, setLink] = useState<ShortLinkRecord | null>(null);
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    try {
      const rec = workspaceApi.getLink(id);
      setLink(rec);
      setTitle(rec.title);
      setDestination(rec.destination);
    } catch {
      setLink(null);
    }
  }, [id]);

  if (!link) {
    return (
      <div className="space-y-4">
        <Link to="/app/links" className="miyo-btn-ghost no-underline -ml-3">
          <ArrowLeft className="w-4 h-4" />
          Back to My links
        </Link>
        <p className="text-[15px] text-[var(--color-text-secondary)]">Link not found.</p>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedMsg('');
    try {
      const updated = await workspaceApi.updateLink(link.id, {
        title,
        destination,
        version: link.version,
      });
      setLink(updated);
      setSavedMsg(
        'Changes saved. All dynamic QR codes pointing here now open the updated address.',
      );
      refreshMe();
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.payload.message);
      else setError('Could not save changes.');
    }
  };

  const handleTogglePause = async () => {
    try {
      const updated = await workspaceApi.updateLink(link.id, {
        status: link.status === 'active' ? 'paused' : 'active',
        version: link.version,
      });
      setLink(updated);
      refreshMe();
    } catch {
      window.alert('Unable to save changes. Refresh the workspace and try again.');
    }
  };

  const handleDelete = async () => {
    try {
      await workspaceApi.deleteLink(link.id);
      refreshMe();
      navigate('/app/links');
    } catch {
      window.alert('Unable to save changes. Refresh the workspace and try again.');
    }
  };

  const handleCopy = async () => {
    const res = await copyToClipboard(link.shortUrl);
    if (res.ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="max-w-[720px] space-y-6">
      <Link to="/app/links" className="miyo-btn-ghost no-underline -ml-3">
        <ArrowLeft className="w-4 h-4" />
        Back to My links
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold truncate">{link.title || `/${link.code}`}</h1>
          <p className="text-[14px] font-mono text-[var(--color-action-ink)] break-all">
            {link.shortUrl}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link className="miyo-btn-secondary no-underline" to={`/app/analytics?link=${id}`}>Analytics</Link>
          <button type="button" onClick={handleCopy} className="miyo-btn-primary">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <Link
            to={`/tools/qr-generator?linkId=${link.id}`}
            className="miyo-btn-secondary no-underline"
          >
            <QrCode className="w-4 h-4" />
            QR code
          </Link>
        </div>
      </div>

      <form onSubmit={handleSave} className="miyo-surface rounded-[16px] p-6 space-y-4">
        <div>
          <label htmlFor="edit-title" className="block text-[14px] font-medium mb-1.5">
            Title
          </label>
          <input
            id="edit-title"
            type="text"
            maxLength={100}
            className="miyo-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="edit-dest" className="block text-[14px] font-medium mb-1.5">
            Destination URL
          </label>
          <input
            id="edit-dest"
            type="url"
            className="miyo-input"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
          />
          <p className="mt-1.5 text-[12px] text-[var(--color-text-secondary)]">
            Short code <code>/{link.code}</code> is immutable. Linked dynamic QR codes:{' '}
            <strong>{link.linkedQrCount}</strong>.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-[14px] text-[var(--color-danger)]">
            {error}
          </p>
        )}
        {savedMsg && (
          <p role="status" className="text-[14px] text-[var(--color-action-ink)]">
            {savedMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button type="submit" className="miyo-btn-primary">
            Save changes
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleTogglePause} className="miyo-btn-secondary">
              {link.status === 'active' ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              {link.status === 'active' ? 'Pause link' : 'Resume link'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="miyo-btn-ghost text-[var(--color-danger)]"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        </div>
      </form>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete short link?"
        description="Anyone can claim this alias after deletion. Previously shared URLs could then open their destination."
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[var(--color-text-secondary)]">
            {link.linkedQrCount > 0
              ? `${link.linkedQrCount} dynamic QR code(s) pointing to /${link.code} will stop opening.`
              : `No dynamic QR codes point to /${link.code}.`}
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="miyo-btn-secondary"
            >
              Cancel
            </button>
            <button type="button" onClick={handleDelete} className="miyo-btn-danger">
              Delete permanently
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
