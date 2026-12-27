export interface QrColorPreset {
  id: string;
  label: string;
  hex: string;
  contrastOnWhite: number;
}

/**
 * Tested high-contrast foreground presets on pure white (#FFFFFF).
 * Per framework §3.3: UI emerald accent (#10B981) fails contrast for QR modules
 * on white (~2.5:1) and must never be offered. All presets exceed 4.5:1 (actually >7:1).
 */
export const QR_FOREGROUND_PRESETS: readonly QrColorPreset[] = [
  { id: 'charcoal', label: 'Charcoal', hex: '#101820', contrastOnWhite: 18.0 },
  { id: 'deep-emerald', label: 'Deep forest', hex: '#064E3B', contrastOnWhite: 9.7 },
  { id: 'slate', label: 'Slate', hex: '#1E293B', contrastOnWhite: 14.6 },
  { id: 'ink-emerald', label: 'Dark emerald', hex: '#065F46', contrastOnWhite: 7.7 },
  { id: 'navy', label: 'Deep navy', hex: '#0F2942', contrastOnWhite: 14.8 },
] as const;

export const DEFAULT_QR_PRESET_ID = 'charcoal';
export const QR_EXPORT_SIZES = [512, 1024, 2048] as const;
export const QR_LIBRARY_VERSION = '1.5.4';
export const QR_SAMPLE_PAYLOAD = 'https://miyo-tools.example/sample-preview';
export const QR_MAX_PAYLOAD_BYTES = 1800;

export function getQrPreset(id: string): QrColorPreset {
  return (
    QR_FOREGROUND_PRESETS.find((preset) => preset.id === id) ??
    QR_FOREGROUND_PRESETS[0]!
  );
}
