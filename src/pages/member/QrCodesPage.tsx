import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QrCode, Search, Trash2 } from 'lucide-react';
import type { QrCodeRecord } from '../../../contracts/index.ts';
import { workspaceApi } from '../../shared/apiClient';
import { useAuth } from '../../shared/auth';
import { Dialog } from '../../components/Dialog';

export function QrCodesPage() {
  const { refreshMe } = useAuth();
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'all' | 'static' | 'dynamic'>('all');
  const [items, setItems] = useState<QrCodeRecord[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<QrCodeRecord | null>(null);

  const load = useCallback(() => {
    try {
      setItems(workspaceApi.listQrCodes({ search, mode, pageSize: 20 }).items);
    } catch {
      setItems([]);
    }
  }, [search, mode]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    try {
      if (!deleteTarget) return;
      await workspaceApi.deleteQrCode(deleteTarget.id);
      setDeleteTarget(null);
      load();
      refreshMe();
    } catch {
      window.alert('Unable to save changes. Refresh the workspace and try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[36px] font-semibold tracking-[-0.02em]">
            My QR codes
          </h1>
          <p className="mt-1 text-[14px] text-[var(--color-text-secondary)]">
            Stored recipes re-render and verify locally at no extra cost.
          </p>
        </div>
        <Link
          to="/tools/qr-generator"
          className="miyo-btn-primary no-underline self-start sm:self-auto"
        >
          <QrCode className="w-4 h-4" aria-hidden="true" />
          Generate QR code
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="relative sm:col-span-8">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search QR codes"
            placeholder="Search title or destination host"
            className="miyo-input miyo-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter by type"
          className="miyo-input sm:col-span-4"
          value={mode}
          onChange={(e) => setMode(e.target.value as typeof mode)}
        >
          <option value="all">Static & dynamic</option>
          <option value="static">Static only</option>
          <option value="dynamic">Dynamic only</option>
        </select>
      </div>

      {items.length === 0 ? (
        <div className="miyo-surface rounded-[16px] p-10 text-center space-y-3">
          <p className="text-[15px] text-[var(--color-text-secondary)]">No saved QR codes yet.</p>
          <Link to="/tools/qr-generator" className="miyo-btn-primary no-underline">
            Generate QR code
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((qr) => (
            <article key={qr.id} className="miyo-surface rounded-[16px] p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    to={`/app/qr/${qr.id}`}
                    className="text-[16px] font-semibold text-[var(--color-text-primary)] no-underline hover:underline block truncate"
                  >
                    {qr.title || qr.hostname}
                  </Link>
                  <p className="text-[13px] text-[var(--color-text-secondary)] truncate mt-0.5">
                    {qr.hostname}
                  </p>
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] px-2 py-0.5 rounded-full border border-[var(--color-divider)] shrink-0">
                  {qr.mode}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[12px] text-[var(--color-text-secondary)]">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-black/15"
                  style={{ backgroundColor: qr.recipe.foregroundColor }}
                  aria-hidden="true"
                />
                <span>{new Date(qr.createdAt).toLocaleDateString()}</span>
                {qr.linkedLinkStatus && <span>· Link {qr.linkedLinkStatus}</span>}
              </div>

              <div className="mt-auto flex items-center gap-2 pt-2">
                <Link
                  to={`/app/qr/${qr.id}`}
                  className="miyo-btn-secondary flex-1 no-underline min-h-[40px] text-[13px]"
                >
                  Open & export
                </Link>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(qr)}
                  aria-label={`Delete QR code ${qr.title || qr.hostname}`}
                  className="miyo-btn-ghost w-10 h-10 p-0 text-[var(--color-danger)]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete QR record?"
        description="Removing this record leaves any linked short URL intact."
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[var(--color-text-secondary)]">
            {deleteTarget?.mode === 'static'
              ? 'Already printed or downloaded static copies cannot be recalled and will continue working.'
              : 'Removing this QR record will not delete its linked short URL in My links.'}
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="miyo-btn-secondary"
            >
              Cancel
            </button>
            <button type="button" onClick={handleDelete} className="miyo-btn-danger">
              Delete record
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
