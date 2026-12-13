// QR rendering via the vendored qrcode-generator (injected as `factory`).
// Colors are constants (QR_COLORS); the renderer recolors the generated SVG:
// match QRs green, event setup QRs black, transfer QRs red. Oversized payloads
// degrade gracefully to link-only (renderOrNull → null).

import { QR_ERROR_CORRECTION_LEVEL } from '../constants.js';

export function createQrRenderer({
  factory,
  errorCorrectionLevel = QR_ERROR_CORRECTION_LEVEL,
  cellSize = 4,
  margin = 8,
}) {
  function render(text, color) {
    const qr = factory(0, errorCorrectionLevel); // 0 = auto type number
    qr.addData(String(text));
    qr.make();
    const svg = qr.createSvgTag({ cellSize, margin, scalable: true, alt: { text: 'QR code' } });
    return svg.replace(/fill="black"/g, `fill="${color}"`);
  }

  function renderOrNull(text, color) {
    try {
      return render(text, color);
    } catch {
      return null; // e.g. code length overflow → caller falls back to link-only
    }
  }

  return { render, renderOrNull };
}