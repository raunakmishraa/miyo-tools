export const QR_EXPORT_SIZES = [512, 1024, 2048] as const;
export const QR_LIBRARY_VERSION = '1.5.4';
export const QR_SAMPLE_PAYLOAD = 'https://miyo-tools.example/sample-preview';
export const QR_MAX_PAYLOAD_BYTES = 1800;

export function readableQr(foreground: string, background: string) {
  if (![foreground, background].every((color) => /^#[0-9a-f]{6}$/i.test(color))) return false;
  function luminance(hex: string) {
    return [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
      const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
      return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
  }
  return (luminance(background) + 0.05) / (luminance(foreground) + 0.05) >= 4.5;
}
