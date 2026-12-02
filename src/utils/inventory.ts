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

export function calculateProductMetrics(product: Product): ProductMetrics {
  const safeUnitsPerBox = Math.max(1, Math.floor(Number(product.unitsPerBox) || 1));
  const stockInitial = Math.max(0, Number(product.stockInitial) || 0);
  const stockIncoming = Math.max(0, Number(product.stockIncoming) || 0);
  const stockCurrent = Math.max(0, Number(product.stockCurrent) || 0);
  const stockMin = Math.max(0, Number(product.stockMin) || 0);

  const rawDiff = stockInitial + stockIncoming - stockCurrent;
  const estimatedSales = Math.max(0, rawDiff);
  const hasCountSurplus = rawDiff < 0;

  const adjustedSales = product.hadStockout
    ? Math.ceil(estimatedSales * STOCKOUT_MULTIPLIER)
    : estimatedSales;

  const suggestedOrderUnits = Math.max(0, adjustedSales + stockMin - stockCurrent);
  const suggestedOrderBoxes =
    suggestedOrderUnits > 0 ? Math.ceil(suggestedOrderUnits / safeUnitsPerBox) : 0;

  const isCritical =
    product.hadStockout ||
    stockCurrent === 0 ||
    (stockMin > 0 && stockCurrent <= stockMin);

  return {
    estimatedSales,
    adjustedSales,
    suggestedOrderUnits,
    suggestedOrderBoxes,
    hasCountSurplus,
    isCritical,
    needsOrder: suggestedOrderUnits > 0,
  };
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
        category: product.category,
        unitsPerBox: Math.max(1, Math.floor(product.unitsPerBox || 1)),
        stockInitial: product.stockInitial,
        stockIncoming: product.stockIncoming,
        stockCurrent: product.stockCurrent,
        stockMin: product.stockMin,
        hadStockout: product.hadStockout,
        estimatedSales: m.estimatedSales,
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

  const grouped = new Map<string, OrderHistoryItem[]>();
  for (const item of items) {
    const cat = item.category || 'Sin Pasillo';
    const list = grouped.get(cat) ?? [];
    list.push(item);
    grouped.set(cat, list);
  }

  const lines: string[] = [`📦 *PEDIDO DE REPOSICIÓN — ${dateStr}*`];
  if (options?.note?.trim()) {
    lines.push(`📝 ${options.note.trim()}`);
  }
  lines.push('');

  let totalBoxes = 0;
  let totalUnits = 0;

  for (const [category, catItems] of Array.from(grouped.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    lines.push(`*▸ ${category.toUpperCase()}*`);
    for (const item of catItems.sort((a, b) => a.name.localeCompare(b.name))) {
      const boxUnits = item.orderedBoxes * item.unitsPerBox;
      totalBoxes += item.orderedBoxes;
      totalUnits += item.unitsPerBox > 1 ? boxUnits : item.suggestedOrderUnits;
      const boxPart =
        item.unitsPerBox > 1
          ? `${item.orderedBoxes} cj (${boxUnits} un)`
          : `${item.orderedBoxes} un`;
      const stockoutTag = item.hadStockout ? ' ⚠️QUIEBRE' : '';
      lines.push(
        `• ${item.name}: *${boxPart}* (Stock: ${item.stockCurrent} | Venta est: ${item.estimatedSales})${stockoutTag}`
      );
    }
    lines.push('');
  }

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
    'Pasillo',
    'Codigo_Barras',
    'Producto',
    'Stock_Inicial',
    'Ingresos',
    'Stock_Actual',
    'Venta_Estimada',
    'Stock_Minimo',
    'Quiebre',
    'Unidades_x_Caja',
    'Pedido_Sugerido_Un',
    'Cajas_Sugeridas',
    'Cajas_A_Pedir',
  ];

  const rows = items.map((item) =>
    [
      item.category,
      item.barcode,
      item.name,
      item.stockInitial,
      item.stockIncoming,
      item.stockCurrent,
      item.estimatedSales,
      item.stockMin,
      item.hadStockout ? 'SI' : 'NO',
      item.unitsPerBox,
      item.suggestedOrderUnits,
      item.suggestedOrderBoxes,
      item.orderedBoxes,
    ]
      .map(csvEscape)
      .join(',')
  );

  // UTF-8 BOM so Excel opens tildes/ñ cleanly without manual import
  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

export function parseScheduleText(
  rawText: string,
  month: string
): Array<{ employeeName: string; days: Record<number, string> }> {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // Try JSON first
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

  // CSV / TSV (e.g. copied from Excel: Nombre;1;2;3... or Nombre,2,2,L,B1...)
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
    // Skip header line like "Nombre,1,2,3..."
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
