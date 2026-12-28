import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../shared/theme';
import type { ThemePreference } from '../../contracts/index.ts';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { preference, setPreference } = useTheme();

  if (compact) {
    const next: ThemePreference =
      preference === 'light' ? 'dark' : preference === 'dark' ? 'system' : 'light';
    const label =
      preference === 'light'
        ? 'Theme: Light (switch to Dark)'
        : preference === 'dark'
        ? 'Theme: Dark (switch to System)'
        : 'Theme: System (switch to Light)';

    return (
      <button
        type="button"
        onClick={() => setPreference(next)}
        aria-label={label}
        title={label}
        className="miyo-btn-ghost w-11 h-11 p-0"
      >
        {preference === 'dark' ? (
          <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
        ) : preference === 'light' ? (
          <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
        ) : (
          <Monitor className="w-[18px] h-[18px]" aria-hidden="true" />
        )}
      </button>
    );
  }

  const options: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className="inline-flex rounded-[10px] border border-[var(--color-divider)] bg-[var(--color-surface-subtle)] p-1 gap-1"
    >
      {options.map(({ value, label, icon: Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setPreference(value)}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[8px] text-[14px] font-medium transition-colors cursor-pointer ${
              active
                ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-divider)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-transparent'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
