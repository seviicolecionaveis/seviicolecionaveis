import { parseScannerOcr } from "./card-scanner";

/** Bottom corners of the card, where the number is printed (left on modern cards, right on older ones). */
export type ScannerAreas = { left: HTMLCanvasElement; right: HTMLCanvasElement };
export function cropScannerAreas(source: CanvasImageSource, x: number, y: number, width: number, height: number): ScannerAreas {
  const area = (from: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * .5)); canvas.height = Math.max(1, Math.round(height * .085));
    canvas.getContext("2d")?.drawImage(source, x + width * from, y + height * .9, width * .5, height * .085, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  return { left: area(.02), right: area(.48) };
}
function prepare(area: HTMLCanvasElement, width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = Math.max(1, Math.round(area.height * width / area.width));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.imageSmoothingQuality = "high"; ctx.drawImage(area, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height), px = image.data, histogram = new Array<number>(256).fill(0);
  for (let i = 0; i < px.length; i += 4) { const g = Math.round(((px[i] ?? 0) * 299 + (px[i + 1] ?? 0) * 587 + (px[i + 2] ?? 0) * 114) / 1000); px[i] = g; histogram[g] = (histogram[g] ?? 0) + 1; }
  // Grayscale with stretched contrast: small print on textured or foil backgrounds.
  const cut = px.length / 4 * .01; let low = 0, high = 255, seen = 0;
  for (let g = 0; g < 256; g++) { seen += histogram[g] ?? 0; if (seen > cut) { low = g; break; } }
  seen = 0; for (let g = 255; g >= 0; g--) { seen += histogram[g] ?? 0; if (seen > cut) { high = g; break; } }
  const range = Math.max(1, high - low);
  for (let i = 0; i < px.length; i += 4) { const g = Math.max(0, Math.min(255, ((px[i] ?? 0) - low) * 255 / range)); px[i] = g; px[i + 1] = g; px[i + 2] = g; px[i + 3] = 255; }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
type OcrWorker = import("tesseract.js").Worker;
let worker: Promise<OcrWorker> | null = null;
/** Loaded on first use only: the OCR engine never reaches the server or the first page load. */
function ocrWorker() {
  worker ??= (async () => {
    const { createWorker, PSM } = await import("tesseract.js");
    const created = await createWorker("eng");
    await created.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/ " });
    return created;
  })();
  worker.catch(() => { worker = null; });
  return worker;
}
/** Local reading of the printed number (0 AI credits). Two passes at different scales must agree, so one misread digit is not accepted. */
export async function readScannerNumber(areas: ScannerAreas): Promise<{ number: string; setCode: string; confidence: number } | null> {
  const engine = await ocrWorker();
  for (const area of [areas.left, areas.right]) {
    if (area.width < 40) continue;
    const seen: { number: string; setCode: string; confidence: number }[] = [];
    for (const width of [1000, 600, 2000]) {
      const { data } = await engine.recognize(prepare(area, width)), read = parseScannerOcr(data.text);
      if (!read) { if (!seen.length) break; continue; }
      const same = seen.find((s) => s.number === read.number);
      if (same) return { number: read.number, setCode: same.setCode || read.setCode, confidence: Math.min(same.confidence, data.confidence / 100) };
      seen.push({ ...read, confidence: data.confidence / 100 });
    }
  }
  return null;
}
