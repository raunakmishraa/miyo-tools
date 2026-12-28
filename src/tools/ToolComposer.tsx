import { lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link2, QrCode } from 'lucide-react';
import type { ToolId } from '../../contracts/index.ts';
import { getEnabledTools } from './registry';
import { UrlShortenerComposer } from './url-shortener/UrlShortenerComposer';

const QrGeneratorComposer = lazy(() =>
  import('./qr-generator/QrGeneratorComposer').then((m) => ({
    default: m.QrGeneratorComposer,
  }))
);

interface ToolComposerProps {
  activeTool: ToolId;
  /** Route to return to after auth; also updates URL on tab switch to honor Back button. */
  syncRoute?: boolean;
}

export function ToolComposer({ activeTool, syncRoute = true }: ToolComposerProps) {
  const navigate = useNavigate();
  const tools = getEnabledTools();

  const selectTool = (nextId: ToolId) => {
    const target = tools.find((t) => t.id === nextId);
    if (!target) return;
    if (syncRoute) {
      navigate(nextId === 'url-shortener' ? '/tools/url-shortener' : '/tools/qr-generator');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : tools.length - 1)) % tools.length;
      const nextTool = tools[nextIdx];
      if (nextTool) selectTool(nextTool.id);
    }
  };

  const returnRoute =
    activeTool === 'url-shortener' ? '/tools/url-shortener' : '/tools/qr-generator';

  return (
    <div className="miyo-surface rounded-[20px] p-5 sm:p-7">
      {/* Two text tabs (Framework §2) */}
      <div
        role="tablist"
        aria-label="Choose a Miyo tool"
        className="flex items-center gap-2 sm:gap-6 border-b border-[var(--color-divider)] mb-6"
      >
        {tools.map((tool, idx) => {
          const isActive = tool.id === activeTool;
          const Icon = tool.id === 'url-shortener' ? Link2 : QrCode;
          return (
            <button
              key={tool.id}
              id={`tab-${tool.id}`}
              role="tab"
              type="button"
              aria-selected={isActive}
              aria-controls={`panel-${tool.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => selectTool(tool.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`inline-flex flex-col sm:flex-row justify-center items-center gap-1 sm:gap-2 min-h-[48px] px-1 -mb-px text-[13px] sm:text-[15px] font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'border-[var(--color-action-ink)] text-[var(--color-action-ink)]'
                  : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>{tool.title}</span>
            </button>
          );
        })}
      </div>

      <div
        id={`panel-${activeTool}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTool}`}
      >
        {activeTool === 'url-shortener' ? (
          <UrlShortenerComposer returnRoute={returnRoute} />
        ) : (
          <Suspense
            fallback={
              <div className="py-12 text-center text-[14px] text-[var(--color-text-secondary)]">
                Loading QR Generator...
              </div>
            }
          >
            <QrGeneratorComposer returnRoute={returnRoute} />
          </Suspense>
        )}
      </div>
    </div>
  );
}
