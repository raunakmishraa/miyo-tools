import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Archive, Check, Copy, Link2, Pause, Play, QrCode, Search, Trash2 } from 'lucide-react';
import type { ShortLinkRecord } from '../../../contracts/index.ts';
import { workspaceApi } from '../../shared/apiClient';
import { useAuth } from '../../shared/auth';
import { copyToClipboard } from '../../shared/clipboard';
import { Dialog } from '../../components/Dialog';

export function LinksPage() {
  const { refreshMe } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'paused' | 'archived'>('all');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ShortLinkRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ShortLinkRecord | null>(null);

  const load = useCallback(() => {
    try {
      const res = workspaceApi.listLinks({ search, status, sort, page, pageSize: 20 });
      setItems(res.items);
      setTotal(res.total);
      setHasMore(res.hasMore);
    } catch {
      setItems([]);
    }
  }, [search, status, sort, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCopy = async (item: ShortLinkRecord) => {
    const res = await copyToClipboard(item.shortUrl);
    if (res.ok) {
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleTogglePause = async (item: ShortLinkRecord) => {
    try {
      await workspaceApi.updateLink(item.id, {
        status: item.status === 'active' ? 'paused' : 'active',
        version: item.version,
      });
      load();
      refreshMe();
    } catch {
      window.alert('Unable to save changes. Refresh the workspace and try again.');
    }
  };

  const handleToggleArchive = async (item: ShortLinkRecord) => {
    try {
      await workspaceApi.updateLink(item.id, {
        archived: !item.archivedAt,
        version: item.version,
      });
      load();
      refreshMe();
    } catch {
      window.alert('Unable to save changes. Refresh the workspace and try again.');
    }
  };

  const handleConfirmDelete = async () => {
    try {
      if (!deleteTarget) return;
      await workspaceApi.deleteLink(deleteTarget.id);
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
          <h1 className="text-[28px] leading-[36px] font-semibold tracking-[-0.02em]">My links</h1>
          <p className="mt-1 text-[14px] text-[var(--color-text-secondary)]">
            {total} {total === 1 ? 'link' : 'links'} shown. Short codes are permanent.
          </p>
        </div>
        <Link
          to="/tools/url-shortener"
          className="miyo-btn-primary no-underline self-start sm:self-auto"
        >
          <Link2 className="w-4 h-4" aria-hidden="true" />
          Shorten link
        </Link>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="relative sm:col-span-6">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search links"
            placeholder="Search title, code, or destination"
            className="miyo-input miyo-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          aria-label="Filter by status"
          className="miyo-input sm:col-span-3"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as typeof status);
            setPage(1);
          }}
        >
          <option value="all">Active & paused</option>
          <option value="active">Active only</option>
          <option value="paused">Paused only</option>
          <option value="archived">Archived</option>
        </select>
        <select
          aria-label="Sort links"
          className="miyo-input sm:col-span-3"
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="title">Title A–Z</option>
        </select>
      </div>

      {items.length === 0 ? (
        <div className="miyo-surface rounded-[16px] p-10 text-center space-y-3">
          <p className="text-[15px] text-[var(--color-text-secondary)]">
            No links match your view.
          </p>
          <Link to="/tools/url-shortener" className="miyo-btn-primary no-underline">
            Shorten a link
          </Link>
        </div>
      ) : (
        <div className="list-container">
          {/* Table view >= 720px container width */}
          <div className="list-table-view miyo-surface rounded-[16px] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-divider)] text-[13px] font-medium text-[var(--color-text-secondary)]">
                  <th className="py-3 px-4">Title & link</th>
                  <th className="py-3 px-4">Destination</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-divider)] text-[14px]">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--color-surface-subtle)]/50">
                    <td className="py-3 px-4 max-w-[240px]">
                      <Link
                        to={`/app/links/${item.id}`}
                        className="font-semibold text-[var(--color-text-primary)] no-underline hover:underline block truncate"
                      >
                        {item.title || item.code}
                      </Link>
                      <span className="text-[12px] text-[var(--color-action-ink)] font-mono">
                        /{item.code}
                      </span>
                    </td>
                    <td className="py-3 px-4 max-w-[260px]">
                      <span
                        className="block truncate text-[var(--color-text-secondary)]"
                        title={item.destination}
                      >
                        {item.hostname}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium border capitalize ${
                          item.archivedAt
                            ? 'border-[var(--color-divider)] text-[var(--color-text-secondary)]'
                            : item.status === 'active'
                              ? 'bg-[var(--color-success-bg)] border-[var(--color-success-border)] text-[var(--color-action-ink)]'
                              : 'bg-[var(--color-warning-bg)] border-[var(--color-warning-border)] text-[var(--color-warning)]'
                        }`}
                      >
                        {item.archivedAt ? 'Archived' : item.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[13px] text-[var(--color-text-secondary)] whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          className="miyo-btn-ghost min-h-[36px] px-2.5 text-[13px]"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          {copiedId === item.id ? 'Copied' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/tools/qr-generator?linkId=${item.id}`)}
                          title="Generate QR code"
                          aria-label={`Generate QR code for ${item.title || item.code}`}
                          className="miyo-btn-ghost w-10 h-10 p-0"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePause(item)}
                          title={item.status === 'active' ? 'Pause link' : 'Resume link'}
                          aria-label={item.status === 'active' ? 'Pause link' : 'Resume link'}
                          className="miyo-btn-ghost w-10 h-10 p-0"
                        >
                          {item.status === 'active' ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchive(item)}
                          title={item.archivedAt ? 'Restore' : 'Archive'}
                          aria-label={item.archivedAt ? 'Restore link' : 'Archive link'}
                          className="miyo-btn-ghost w-10 h-10 p-0"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          title="Delete link"
                          aria-label={`Delete ${item.title || item.code}`}
                          className="miyo-btn-ghost w-10 h-10 p-0 text-[var(--color-danger)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Semantic list view < 720px container width (Framework §5) */}
          <div className="list-card-view">
            {items.map((item) => (
              <div key={item.id} className="miyo-surface rounded-[14px] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      to={`/app/links/${item.id}`}
                      className="text-[15px] font-semibold text-[var(--color-text-primary)] no-underline hover:underline block truncate"
                    >
                      {item.title || item.code}
                    </Link>
                    <p className="text-[13px] font-mono text-[var(--color-action-ink)] mt-0.5">
                      /{item.code}
                    </p>
                  </div>
                  <span className="text-[12px] px-2 py-0.5 rounded-full border border-[var(--color-divider)] capitalize shrink-0">
                    {item.archivedAt ? 'Archived' : item.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className="miyo-btn-secondary min-h-[40px] px-3 text-[13px]"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    {copiedId === item.id ? 'Copied' : 'Copy'}
                  </button>
                  <Link
                    to={`/app/links/${item.id}`}
                    className="miyo-btn-ghost min-h-[40px] px-3 text-[13px] no-underline"
                  >
                    Details
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="miyo-btn-ghost min-h-[40px] px-3 text-[13px] text-[var(--color-danger)] ml-auto"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(page > 1 || hasMore) && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="miyo-btn-secondary"
          >
            Previous
          </button>
          <span className="text-[13px] text-[var(--color-text-secondary)]">Page {page}</span>
          <button
            type="button"
            disabled={!hasMore}
            onClick={() => setPage((p) => p + 1)}
            className="miyo-btn-secondary"
          >
            Next
          </button>
        </div>
      )}

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete short link?"
        description="Anyone can claim this alias after deletion. Previously shared URLs could then open their destination."
      >
        <div className="space-y-4">
          {deleteTarget && (
            <div className="rounded-[12px] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-4 text-[14px] text-[var(--color-danger)]">
              <p className="m-0 font-semibold">/{deleteTarget.code}</p>
              <p className="mt-1 m-0">
                {deleteTarget.linkedQrCount > 0
                  ? `${deleteTarget.linkedQrCount} dynamic QR ${
                      deleteTarget.linkedQrCount === 1 ? 'code points' : 'codes point'
                    } to this link and will stop opening.`
                  : 'No dynamic QR codes point to this link.'}
              </p>
            </div>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="miyo-btn-secondary"
            >
              Cancel
            </button>
            <button type="button" onClick={handleConfirmDelete} className="miyo-btn-danger">
              Delete permanently
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
