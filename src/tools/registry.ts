import { RELEASE_1_TOOLS, type ToolId, type ToolManifest } from '../../contracts/index.ts';

/**
 * Tool registry for Miyo Tools Release 1.
 * Navigation, switcher, and routes derive exclusively from enabled manifests.
 */
export function getEnabledTools(): readonly ToolManifest[] {
  return RELEASE_1_TOOLS.filter((tool) => tool.enabled);
}

export function getToolById(id: ToolId): ToolManifest {
  const found = RELEASE_1_TOOLS.find((tool) => tool.id === id && tool.enabled);
  if (!found) {
    return RELEASE_1_TOOLS[0]!;
  }
  return found;
}
