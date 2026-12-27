import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Link2, QrCode, Settings, LogOut, CreditCard } from 'lucide-react';
import { useAuth } from '../shared/auth';

export function useCloseMobileMenu(setOpen: (open: boolean) => void) {
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 48rem)');
    const close = () => setOpen(false);
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    desktop.addEventListener('change', close);
    window.addEventListener('keydown', escape);
    return () => {
      desktop.removeEventListener('change', close);
      window.removeEventListener('keydown', escape);
    };
  }, [setOpen]);
}

export function MobileActions({close}: {close: () => void}) {
  const {user, signOut} = useAuth();
  const row = 'flex items-center gap-3 min-h-[44px] px-3 rounded-[10px] text-[15px] font-medium no-underline hover:bg-[var(--color-surface-subtle)]';
  return <>
    <h2 className="text-sm font-semibold px-3 pt-3">Create</h2>
    <Link className={row} to="/tools/url-shortener" onClick={close}><Link2 size={18}/>Short link</Link>
    <Link className={row} to="/tools/qr-generator" onClick={close}><QrCode size={18}/>QR code</Link>
    <div className="border-t border-[var(--color-divider)] px-3 pt-3 mt-2">
      <h2 className="text-sm font-semibold">Profile</h2>
      <div className="text-sm truncate">{user?.displayName}</div>
      <div className="text-xs truncate">{user?.email}</div>
    </div>
    <Link className={row} to="/app/settings" onClick={close}><Settings size={18}/>Settings</Link>
    <Link className={row} to="/plans" onClick={close}><CreditCard size={18}/>Plans &amp; allowance</Link>
    <button type="button" className={row+' w-full text-[var(--color-danger)]'} onClick={()=>{close();void signOut()}}><LogOut size={18}/>Sign out</button>
  </>;
}
