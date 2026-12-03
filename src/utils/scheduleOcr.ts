import { SHIFT_CODES } from '../data/shifts';
import { getDaysInMonth } from './inventory';

const VALID_SHIFT_SET = new Set<string>(SHIFT_CODES);

/**
 * Normalizes common OCR misreads in printed supermarket schedule sheets
 * (e.g. "81" -> "B1", "F1" -> "FI", "C8" -> "C3", "LN" -> "LM").
 */
export function normalizeOcrShiftToken(raw: string): string | null {
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (!clean) return null;
  if (VALID_SHIFT_SET.has(clean)) return clean;

  const aliases: Record<string, string> = {
    '81': 'B1',
    BI: 'B1',
    BL: 'B1',
    CI: 'C1',
    CL: 'C1',
    C8: 'C3',
    CS: 'C3',
    F1: 'FI',
    FL: 'FI',
    LN: 'LM',
    IM: 'LM',
    '1M': 'LM',
    '0': 'D',
    I: '1',
  };

  if (aliases[clean] && VALID_SHIFT_SET.has(aliases[clean])) {
    return aliases[clean];
  }
  return null;
}

function similarityScore(a: string, b: string): number {
  const na = a.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  const nb = b.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.85;

  const wordsA = na.split(/\s+/);
  const wordsB = nb.split(/\s+/);
  let hits = 0;
  for (const w of wordsA) {
    if (w.length >= 3 && wordsB.some((wb) => wb.includes(w) || w.includes(wb))) {
      hits++;
    }
  }
  return hits / Math.max(wordsA.length, wordsB.length);
}

export interface OcrParsedRow {
  employeeName: string;
  days: Record<number, string>;
  rawLine: string;
}

/**
 * Extracts employee shift rows from raw OCR text of a printed schedule table.
 */
export function parseOcrScheduleText(
  ocrText: string,
  month: string,
  knownNames: string[] = []
): OcrParsedRow[] {
  const maxDays = getDaysInMonth(month);
  const lines = ocrText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 4);

  const ignorePrefixes = ['semana', 'dia', 'día', 'turno a', 'turno b1', 'ingreso', 'colacion', 'salida'];
  const parsed: OcrParsedRow[] = [];

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (ignorePrefixes.some((prefix) => lower.startsWith(prefix))) continue;

    // Split text into name prefix and trailing shift tokens
    const tokens = line.split(/[\s|;,]+/).filter(Boolean);
    if (tokens.length < 4) continue;

    // Find where the shift sequence begins (at least 3 consecutive recognizable codes or blanks)
    let firstShiftIdx = -1;
    for (let i = 1; i < tokens.length; i++) {
      const code = normalizeOcrShiftToken(tokens[i]);
      const nextCode = i + 1 < tokens.length ? normalizeOcrShiftToken(tokens[i + 1]) : null;
      const thirdCode = i + 2 < tokens.length ? normalizeOcrShiftToken(tokens[i + 2]) : null;
      if (code && nextCode && thirdCode) {
        firstShiftIdx = i;
        break;
      }
    }

    if (firstShiftIdx === -1) continue;

    const rawName = tokens
      .slice(0, firstShiftIdx)
      .join(' ')
      .replace(/^[^a-zA-ZÁÉÍÓÚÑáéíóúñ]+/, '')
      .trim();

    if (rawName.length < 2) continue;

    // Match against known employee names if close enough
    let bestName = rawName;
    let bestScore = 0;
    for (const known of knownNames) {
      const score = similarityScore(rawName, known);
      if (score > bestScore) {
        bestScore = score;
        bestName = known;
      }
    }
    if (bestScore < 0.55) {
      bestName = rawName;
    }

    const days: Record<number, string> = {};
    let dayNum = 1;
    for (let i = firstShiftIdx; i < tokens.length && dayNum <= maxDays; i++) {
      const code = normalizeOcrShiftToken(tokens[i]);
      if (code) {
        days[dayNum] = code;
        dayNum++;
      }
    }

    if (Object.keys(days).length >= 3) {
      parsed.push({
        employeeName: bestName,
        days,
        rawLine: line,
      });
    }
  }

  return parsed;
}

/**
 * Compresses an uploaded photo for offline IndexedDB storage and creates
 * a high-contrast grayscale canvas dataURL to help Tesseract OCR.
 */
export async function prepareScheduleImage(file: File): Promise<{
  referenceDataUrl: string;
  ocrCanvas: HTMLCanvasElement;
}> {
  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = imageUrl;
    });

    // 1. Compressed reference photo (max 1600px wide)
    const refScale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const refCanvas = document.createElement('canvas');
    refCanvas.width = Math.round(img.width * refScale);
    refCanvas.height = Math.round(img.height * refScale);
    const refCtx = refCanvas.getContext('2d');
    if (!refCtx) throw new Error('Error de canvas al procesar imagen.');
    refCtx.drawImage(img, 0, 0, refCanvas.width, refCanvas.height);
    const referenceDataUrl = refCanvas.toDataURL('image/jpeg', 0.82);

    // 2. High-contrast grayscale canvas for OCR (upscale small photos up to 2200px)
    const ocrScale = Math.min(2, 2200 / img.width);
    const ocrCanvas = document.createElement('canvas');
    ocrCanvas.width = Math.round(img.width * ocrScale);
    ocrCanvas.height = Math.round(img.height * ocrScale);
    const ocrCtx = ocrCanvas.getContext('2d');
    if (!ocrCtx) throw new Error('Error de canvas OCR.');

    ocrCtx.filter = 'grayscale(100%) contrast(155%) brightness(105%)';
    ocrCtx.drawImage(img, 0, 0, ocrCanvas.width, ocrCanvas.height);

    return { referenceDataUrl, ocrCanvas };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export async function runSchedulePhotoOcr(
  file: File,
  month: string,
  knownNames: string[],
  onProgress?: (percent: number, statusLabel: string) => void
): Promise<{
  referenceDataUrl: string;
  rawText: string;
  rows: OcrParsedRow[];
}> {
  onProgress?.(10, 'Optimizando contraste de la foto...');
  const { referenceDataUrl, ocrCanvas } = await prepareScheduleImage(file);

  onProgress?.(22, 'Cargando lector OCR offline...');
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (msg) => {
      if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
        onProgress?.(30 + Math.round(msg.progress * 65), 'Leyendo nombres y turnos...');
      }
    },
  });

  try {
    const result = await worker.recognize(ocrCanvas);
    onProgress?.(98, 'Ordenando tabla detectada...');
    const rawText = result.data.text || '';
    const rows = parseOcrScheduleText(rawText, month, knownNames);
    onProgress?.(100, 'Listo');
    return { referenceDataUrl, rawText, rows };
  } finally {
    await worker.terminate();
  }
}
