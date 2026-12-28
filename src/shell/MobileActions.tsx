import { Link } from 'react-router-dom';
import { Link2, QrCode, Settings, LogOut } from 'lucide-react';
import { useAuth } from '../shared/auth';

export function MobileActions({ close, inWorkspace }: { close: () => void; inWorkspace: boolean }) {
  const { user, signOut } = useAuth();
  const row =
    'flex items-center gap-3 min-h-[44px] px-3 rounded-[10px] text-[15px] font-medium no-underline hover:bg-[var(--color-surface-subtle)]';
  return (
    <>
      <h2 className="text-sm font-semibold px-3 pt-3">{inWorkspace ? 'Create' : 'Tools'}</h2>
      <Link className={row} to="/tools/url-shortener" onClick={close}>
        <Link2 size={18} />
        Short link
      </Link>
      <Link className={row} to="/tools/qr-generator" onClick={close}>
        <QrCode size={18} />
        QR code
      </Link>
      <div className="border-t border-[var(--color-divider)] px-3 pt-3 mt-2">
        <h2 className="text-sm font-semibold">Profile</h2>
        <div className="text-sm truncate">{user?.displayName}</div>
        <div className="text-xs truncate">{user?.email}</div>
      </div>
      <Link className={row} to="/app/settings" onClick={close}>
        <Settings size={18} />
        Settings
      </Link>
      <button
        type="button"
        className={row + ' cursor-pointer w-full text-[var(--color-danger)]'}
        onClick={() => {
          close();
          void signOut();
        }}
      >
        <LogOut size={18} />
        Sign out
      </button>
    </>
  );
}
