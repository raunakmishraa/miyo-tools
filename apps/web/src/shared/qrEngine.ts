import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  QR_LIBRARY_VERSION,
  QR_MAX_PAYLOAD_BYTES,
  type QrExportSize,
  type QrRecipe,
} from '@miyo/contracts';

export interface VerifiedQrOutput {
  verified: boolean;
  decodedText: string | null;
  moduleCount: number;
  svgString: string;
  previewDataUrl: string;
  error?: string;
}

export function buildQrRecipe(foregroundColor: string, backgroundColor: string): QrRecipe {
  return {
    foregroundColor,
    foregroundPresetId: 'custom',
    backgroundColor,
    marginModules: 4,
    errorCorrectionLevel: 'M',
    libraryName: 'qrcode',
    libraryVersion: QR_LIBRARY_VERSION,
  };
}

/**
 * Renders the QR matrix to an integer-scaled canvas PNG with a strict 4-module quiet zone.
 */
function renderMatrixToCanvas(
  matrix: ReturnType<typeof QRCode.create>,
  minPixels: number,
  fgHex: string, bgHex: string
): HTMLCanvasElement {
  const modules = matrix.modules.size;
  const quiet = 4;
  const totalModules = modules + quiet * 2;
  const scale = Math.max(1, Math.ceil(minPixels / totalModules));
  const size = totalModules * scale;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = fgHex;
  const data = matrix.modules.data;
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (data[row * modules + col]) {
        ctx.fillRect((col + quiet) * scale, (row + quiet) * scale, scale, scale);
      }
    }
  }
  return canvas;
}

/**
 * Generates clean, static, script-free SVG with fixed integer geometry and 4-module quiet zone.
 */
function renderMatrixToSvg(
  matrix: ReturnType<typeof QRCode.create>,
  fgHex: string, bgHex: string
): string {
  const modules = matrix.modules.size;
  const quiet = 4;
  const total = modules + quiet * 2;
  const data = matrix.modules.data;
  const paths: string[] = [];

  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (data[row * modules + col]) {
        paths.push(`M${col + quiet},${row + quiet}h1v1h-1z`);
      }
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="512" height="512" shape-rendering="crispEdges" role="img" aria-label="QR code">`,
    `<rect width="${total}" height="${total}" fill="${bgHex}"/>`,
    `<path d="${paths.join('')}" fill="${fgHex}"/>`,
    `</svg>`,
  ].join('');
}

/**
 * Independently decodes the rendered QR canvas with jsQR and compares decoded bytes
 * to the exact authorized payload per framework §3.3.
 */
export async function generateAndVerifyQr(
  payload: string,
  recipe: QrRecipe
): Promise<VerifiedQrOutput> {
  if (![recipe.foregroundColor,recipe.backgroundColor].every(color=>/^#[0-9a-f]{6}$/i.test(color))) {
    return {verified:false,decodedText:null,moduleCount:0,svgString:'',previewDataUrl:'',error:'Invalid QR color.'};
  }
  const byteLength = new TextEncoder().encode(payload).byteLength;
  if (byteLength > QR_MAX_PAYLOAD_BYTES) {
    return {
      verified: false,
      decodedText: null,
      moduleCount: 0,
      svgString: '',
      previewDataUrl: '',
      error: `Payload is too long (${byteLength} bytes). Use a shorter URL or a dynamic short link.`,
    };
  }

  let matrix: ReturnType<typeof QRCode.create>;
  try {
    matrix = QRCode.create(payload, {
      errorCorrectionLevel: recipe.errorCorrectionLevel,
    });
  } catch {
    return {
      verified: false,
      decodedText: null,
      moduleCount: 0,
      svgString: '',
      previewDataUrl: '',
      error: 'Could not encode this payload as a QR code. Try a shorter web address.',
    };
  }

  const canvas = renderMatrixToCanvas(matrix, 512, recipe.foregroundColor, recipe.backgroundColor);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      verified: false,
      decodedText: null,
      moduleCount: matrix.modules.size,
      svgString: '',
      previewDataUrl: '',
      error: 'Browser canvas verification is unavailable.',
    };
  }

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: 'dontInvert',
  });

  const enc = new TextEncoder();
  const matches =
    decoded !== null &&
    decoded.data === payload &&
    bytesEqual(enc.encode(decoded.data), enc.encode(payload));

  const svgString = renderMatrixToSvg(matrix, recipe.foregroundColor, recipe.backgroundColor);
  const previewDataUrl = canvas.toDataURL('image/png');

  if (!matches) {
    return {
      verified: false,
      decodedText: decoded?.data ?? null,
      moduleCount: matrix.modules.size,
      svgString: '',
      previewDataUrl,
      error:
        'Verification check failed: the decoded bytes did not match the intended address. Export is disabled.',
    };
  }

  return {
    verified: true,
    decodedText: decoded.data,
    moduleCount: matrix.modules.size,
    svgString,
    previewDataUrl,
  };
}

export function downloadVerifiedPng(
  payload: string,
  recipe: QrRecipe,
  size: QrExportSize,
  filenameBase: string
): boolean {
  const matrix = QRCode.create(payload, {
    errorCorrectionLevel: recipe.errorCorrectionLevel,
  });
  const canvas = renderMatrixToCanvas(matrix, size, recipe.foregroundColor, recipe.backgroundColor);
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: 'dontInvert',
  });
  if (!decoded || decoded.data !== payload) return false;

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFilename(filenameBase)}-${size}px.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}

export function downloadVerifiedSvg(svgString: string, filenameBase: string): void {
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFilename(filenameBase)}.svg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'miyo-qr';
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}
