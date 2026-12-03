import type {
  EmployeeSchedule,
  OrderHistoryItem,
  Product,
  ProductMetrics,
} from '../types/models';
import { SHIFT_CODES } from '../data/shifts';

export const STOCKOUT_MULTIPLIER = 1.2;

export function normalizeBarcode(raw: string): string {
  return raw.trim().replace(/\s+/g, '');
}

/**
 * Calculates warehouse-pull replenishment metrics:
 * - Safety minimum is always 1 full box (= unitsPerBox units).
 * - Adjusted consumption = pulledInCycle (or +20% if hadStockout).
 * - Suggested order = max(0, (adjustedPulled + 1 box) - warehouseUnits).
 */
export function calculateProductMetrics(product: Product): ProductMetrics {
  const safeUnitsPerBox = Math.max(1, Math.floor(Number(product.unitsPerBox) || 1));
  const warehouseUnits = Math.max(0, Math.floor(Number(product.warehouseUnits) || 0));
  const pulledInCycle = Math.max(0, Math.floor(Number(product.pulledInCycle) || 0));

  const safetyMinUnits = safeUnitsPerBox; // Always 1 box safety minimum
  const adjustedPulledUnits = product.hadStockout
    ? Math.ceil(pulledInCycle * STOCKOUT_MULTIPLIER)
    : pulledInCycle;

  const suggestedOrderUnits = Math.max(
    0,
    adjustedPulledUnits + safetyMinUnits - warehouseUnits
  );
  const suggestedOrderBoxes =
    suggestedOrderUnits > 0 ? Math.ceil(suggestedOrderUnits / safeUnitsPerBox) : 0;

  const warehouseBoxesWhole = Math.floor(warehouseUnits / safeUnitsPerBox);
  const warehouseLooseUnits = warehouseUnits % safeUnitsPerBox;

  const isCritical = product.hadStockout || warehouseUnits <= safetyMinUnits;

  return {
    safetyMinUnits,
    adjustedPulledUnits,
    suggestedOrderUnits,
    suggestedOrderBoxes,
    warehouseBoxesWhole,
    warehouseLooseUnits,
    isCritical,
    needsOrder: suggestedOrderUnits > 0,
  };
}

/**
 * Formats warehouse units in natural boxes + loose units (e.g. "2 cj + 4 un").
 */
export function formatWarehouseStock(warehouseUnits: number, unitsPerBox: number): string {
  const safePerBox = Math.max(1, Math.floor(unitsPerBox || 1));
  const total = Math.max(0, Math.floor(warehouseUnits || 0));
  if (safePerBox === 1) return `${total} un`;
  const boxes = Math.floor(total / safePerBox);
  const loose = total % safePerBox;
  if (boxes === 0) return `${loose} un`;
  if (loose === 0) return `${boxes} cj`;
  return `${boxes} cj + ${loose} un`;
}

export function isSameLocalDay(isoString: string, reference: Date = new Date()): boolean {
  if (!isoString) return false;
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === reference.getFullYear() &&
    d.getMonth() === reference.getMonth() &&
    d.getDate() === reference.getDate()
  );
}

export function buildOrderItems(
  products: Product[],
  boxOverrides: Record<string, number> = {}
): OrderHistoryItem[] {
  return products
    .map((product) => {
      const m = calculateProductMetrics(product);
      const override = boxOverrides[product.id];
      const orderedBoxes =
        override !== undefined && Number.isFinite(override)
          ? Math.max(0, Math.round(override))
          : m.suggestedOrderBoxes;
      return {
        productId: product.id,
        barcode: product.barcode,
        name: product.name,
        unitsPerBox: Math.max(1, Math.floor(product.unitsPerBox || 1)),
        warehouseUnits: Math.max(0, Math.floor(product.warehouseUnits || 0)),
        pulledInCycle: Math.max(0, Math.floor(product.pulledInCycle || 0)),
        hadStockout: product.hadStockout,
        suggestedOrderUnits: m.suggestedOrderUnits,
        suggestedOrderBoxes: m.suggestedOrderBoxes,
        orderedBoxes,
      };
    })
    .filter((item) => item.suggestedOrderUnits > 0 || item.orderedBoxes > 0);
}

export function formatWhatsAppOrder(
  items: OrderHistoryItem[],
  options?: { date?: Date; note?: string }
): string {
  const date = options?.date ?? new Date();
  const dateStr = date.toLocaleDateString('es-CL', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  if (items.length === 0) {
    return `📦 *PEDIDO SUGERIDO (${dateStr})*\nSin productos pendientes por pedir.`;
  }

  const lines: string[] = [`📦 *PEDIDO DE BODEGA — ${dateStr}*`];
  if (options?.note?.trim()) {
    lines.push(`📝 ${options.note.trim()}`);
  }
  lines.push('');

  let totalBoxes = 0;
  let totalUnits = 0;

  for (const item of [...items].sort((a, b) => a.name.localeCompare(b.name))) {
    const boxUnits = item.orderedBoxes * item.unitsPerBox;
    totalBoxes += item.orderedBoxes;
    totalUnits += item.unitsPerBox > 1 ? boxUnits : item.suggestedOrderUnits;
    const boxPart =
      item.unitsPerBox > 1
        ? `${item.orderedBoxes} cj (${boxUnits} un)`
        : `${item.orderedBoxes} un`;
    const stockoutTag = item.hadStockout ? ' ⚠️QUIEBRE' : '';
    const bodegaStr = formatWarehouseStock(item.warehouseUnits, item.unitsPerBox);
    lines.push(
      `• ${item.name}: *${boxPart}* (Bodega: ${bodegaStr} | Sacado: ${item.pulledInCycle} un)${stockoutTag}`
    );
  }

  lines.push('');
  lines.push(`*Total:* ${items.length} productos | *${totalBoxes} cajas/bultos* (~${totalUnits} un)`);
  return lines.join('\n');
}

function csvEscape(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateOrderCsv(items: OrderHistoryItem[]): string {
  const headers = [
    'Codigo_Barras',
    'Producto',
    'Unidades_x_Caja',
    'Bodega_Actual_Un',
    'Sacado_en_Ciclo_Un',
    'Min_Seguridad_Un',
    'Quiebre',
    'Pedido_Sugerido_Un',
    'Cajas_Sugeridas',
    'Cajas_A_Pedir',
  ];

  const rows = items.map((item) =>
    [
      item.barcode,
      item.name,
      item.unitsPerBox,
      item.warehouseUnits,
      item.pulledInCycle,
      item.unitsPerBox, // always 1 box safety minimum
      item.hadStockout ? 'SI' : 'NO',
      item.suggestedOrderUnits,
      item.suggestedOrderBoxes,
      item.orderedBoxes,
    ]
      .map(csvEscape)
      .join(',')
  );

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

export function parseScheduleText(
  rawText: string,
  month: string
): Array<{ employeeName: string; days: Record<number, string> }> {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as unknown;
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list
      .filter(
        (row): row is Partial<EmployeeSchedule> & { employeeName: string } =>
          Boolean(row && typeof row === 'object' && 'employeeName' in row && typeof row.employeeName === 'string')
      )
      .map((row) => ({
        employeeName: row.employeeName.trim(),
        days: normalizeDaysMap(row.days ?? {}),
      }));
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const delimiter = lines[0].includes('\t')
    ? '\t'
    : lines[0].includes(';')
      ? ';'
      : ',';

  const result: Array<{ employeeName: string; days: Record<number, string> }> = [];
  const validCodesSet = new Set<string>(SHIFT_CODES);
  const daysInMonth = getDaysInMonth(month);

  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 2) continue;

    const firstLower = cols[0].toLowerCase();
    if (
      i === 0 &&
      (firstLower.includes('nombre') ||
        firstLower.includes('trabajador') ||
        firstLower.includes('empleado') ||
        cols.slice(1, 4).join(',') === '1,2,3')
    ) {
      continue;
    }

    const employeeName = cols[0];
    if (!employeeName) continue;

    const days: Record<number, string> = {};
    for (let d = 1; d <= Math.min(daysInMonth, cols.length - 1); d++) {
      const code = cols[d].toUpperCase();
      if (code && validCodesSet.has(code)) {
        days[d] = code;
      }
    }
    result.push({ employeeName, days });
  }

  return result;
}

function normalizeDaysMap(raw: Record<string | number, unknown>): Record<number, string> {
  const out: Record<number, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const day = Number(k);
    if (Number.isInteger(day) && day >= 1 && day <= 31 && typeof v === 'string' && v.trim()) {
      out[day] = v.trim().toUpperCase();
    }
  }
  return out;
}

export function getDaysInMonth(month: string): number {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    return 31;
  }
  return new Date(y, m, 0).getDate();
}
