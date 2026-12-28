export function Skeleton({ shell = false, compact = false }) {
  const block = 'rounded-xl bg-[var(--color-divider)] motion-safe:animate-pulse';
  return (
    <div role="status" aria-label="Loading content" aria-busy="true" className={shell ? 'max-w-[1440px] mx-auto p-5' : ''}>
      {shell && <div className={block + ' h-10 mb-8'} />}
      <div className="flex gap-6">
        {shell && location.pathname.startsWith('/app') && (
          <div className={block + ' hidden md:block w-1/5 min-h-[65vh]'} />
        )}
        <div className="flex-1 space-y-5">
          <div className={block + ' h-8 w-2/5'} />
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            {[1,2,3,4].map(i => <div key={i} className={block + ' h-28'} />)}
          </div>
          {!compact && [1,2,3,4].map(i => <div key={i} className={block + ' h-14'} />)}
        </div>
      </div>
    </div>
  );
}
