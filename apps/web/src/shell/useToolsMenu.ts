import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

export function useToolsMenu() {
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => setToolsOpen(false), [location]);
  useEffect(() => {
    if (!toolsOpen) return;
    function outside(event: Event) {
      if (!toolsRef.current?.contains(event.target as Node)) setToolsOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setToolsOpen(false);
        toolsRef.current?.querySelector('button')?.focus();
      }
    }
    document.addEventListener('click', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('click', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [toolsOpen]);
  return { toolsRef, toolsOpen, setToolsOpen };
}
