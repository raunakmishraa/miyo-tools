import { useTheme } from '../shared/theme';

interface BrandLogoProps {
  /** 'lockup' switches between light/dark wordmark lockups; 'icon' uses the squircle app icon. */
  variant?: 'lockup' | 'icon';
  /** Force dark-surface lockup regardless of global theme (e.g., on dark card/banner). */
  surface?: 'auto' | 'light' | 'dark';
  showToolsLabel?: boolean;
  height?: number;
  className?: string;
}

export function BrandLogo({
  variant = 'lockup',
  surface = 'auto',
  showToolsLabel = true,
  height = 28,
  className = '',
}: BrandLogoProps) {
  const { resolvedTheme } = useTheme();

  if (variant === 'icon') {
    return (
      <span className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
        <img
          src="/brand/miyo-icon.png"
          alt="Miyo Tools"
          width={height}
          height={height}
          style={{ width: height, height }}
          className="block rounded-[8px] object-contain"
        />
        {showToolsLabel && (
          <span className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--color-text-primary)] whitespace-nowrap">
            Miyo Tools
          </span>
        )}
      </span>
    );
  }

  const effectiveDark =
    surface === 'dark' || (surface === 'auto' && resolvedTheme === 'dark');

  const src = effectiveDark
    ? '/brand/miyo-logo-dark.png'
    : '/brand/miyo-logo-light.png';

  return (
    <span className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
      <img
        src={src}
        alt="Miyo"
        style={{ height }}
        className="block w-auto object-contain select-none"
      />
      {showToolsLabel && (
        <span
          className={`text-[15px] font-medium tracking-[-0.01em] border-l pl-2 leading-none whitespace-nowrap ${
            effectiveDark
              ? 'border-[#35454D] text-[#B6C6C1]'
              : 'border-[#DFE6E3] text-[#52615C]'
          }`}
        >
          Tools
        </span>
      )}
    </span>
  );
}
