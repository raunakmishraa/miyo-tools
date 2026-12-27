import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

/**
 * Accessible modal dialog with focus restoration, Escape close, and backdrop click.
 * Uses full-width sheet feel below 480px per framework §5.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-[520px]',
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const frame = requestAnimationFrame(() => {
      panelRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      openerRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="presentation"
    >
      <div
        className="fixed inset-0 bg-[#101820]/60 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="miyo-dialog-title"
        aria-describedby={description ? 'miyo-dialog-desc' : undefined}
        tabIndex={-1}
        className={`relative z-10 w-full ${maxWidthClass} max-h-[90svh] overflow-y-auto rounded-t-[20px] sm:rounded-[20px] border border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-text-primary)] p-5 sm:p-6 outline-none`}
        style={{ boxShadow: 'var(--shadow-float)' }}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="min-w-0">
            <h2
              id="miyo-dialog-title"
              className="text-[20px] leading-[28px] font-semibold tracking-[-0.01em]"
            >
              {title}
            </h2>
            {description && (
              <p
                id="miyo-dialog-desc"
                className="mt-1 text-[14px] leading-[20px] text-[var(--color-text-secondary)]"
              >
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="miyo-btn-ghost -mr-2 -mt-2 shrink-0 w-11 h-11 p-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
