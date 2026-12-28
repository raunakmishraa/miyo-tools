import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

type Menu = 'tools' | 'create' | 'profile' | 'mobile';
export function useHeaderMenu() {
  const [menu, setMenu] = useState<Menu | null>(null);
  const active = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const close = () => setMenu(null);
  useEffect(close, [location]);
  useEffect(() => {
    if (!menu) return;
    const desktop = matchMedia('(min-width: 64rem)');
    function outside(event: Event) {
      if (!active.current?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        active.current?.querySelector('button')?.focus();
        close();
      }
    }
    desktop.addEventListener('change', close);
    document.addEventListener('click', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      desktop.removeEventListener('change', close);
      document.removeEventListener('click', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  function toggle(name: Menu) {
    return { 'aria-expanded': menu === name, onClick: () => setMenu(menu === name ? null : name) };
  }
  return { menu, close, toggle, active };
}
