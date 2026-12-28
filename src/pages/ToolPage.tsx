import type { ToolId } from '../../contracts/index.ts';
import { getToolById } from '../tools/registry';
import { ToolComposer } from '../tools/ToolComposer';

export function ToolPage({ toolId }: { toolId: ToolId }) {
  const tool = getToolById(toolId);

  return (
    <section className="px-4 sm:px-6 lg:px-10 pt-8 sm:pt-12 pb-12">
      <div className="max-w-[960px] mx-auto">
        <div className="mb-7">
          <h1 className="text-[28px] sm:text-[32px] leading-[36px] sm:leading-[40px] font-semibold tracking-[-0.02em]">
            {tool.title}
          </h1>
          <p className="mt-2 text-[16px] leading-[24px] text-[var(--color-text-secondary)] max-w-[64ch]">
            {tool.description}
          </p>
        </div>

        <ToolComposer activeTool={toolId} syncRoute />
      </div>
    </section>
  );
}
