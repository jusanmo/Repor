import Dexie, { type Table } from 'dexie';
import type {
  AppMeta,
  EmployeeSchedule,
  FullBackupPayload,
  OrderHistory,
  Product,
} from '../types/models';
import { createSampleProducts, createSampleSchedules, formatMonthKey } from '../data/shifts';
import { buildOrderItems, normalizeBarcode } from '../utils/inventory';

class StockTurnosDB extends Dexie {
  products!: Table<Product, string>;
  orderHistory!: Table<OrderHistory, string>;
  schedules!: Table<EmployeeSchedule, string>;
  meta!: Table<AppMeta, string>;

  constructor() {
    super('StockTurnosDB');
    this.version(1).stores({
      products: 'id, &barcode, category, name, updatedAt',
      orderHistory: 'id, closedAt',
      schedules: 'id, month, employeeName, [employeeName+month]',
      meta: 'key',
    });
  }
}

export const db = new StockTurnosDB();

let seedPromise: Promise<void> | null = null;

export function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const seeded = await db.meta.get('seeded_v1');
      if (seeded) return;

      const existingCount = await db.products.count();
      const existingSchedules = await db.schedules.count();
      const currentMonth = formatMonthKey();

      await db.transaction('rw', db.products, db.schedules, db.meta, async () => {
        if (existingCount === 0) {
          await db.products.bulkPut(createSampleProducts());
        }
        if (existingSchedules === 0) {
          await db.schedules.bulkPut(createSampleSchedules(currentMonth));
        }
        await db.meta.put({ key: 'seeded_v1', value: new Date().toISOString() });
      });
    })();
  }
  return seedPromise;
}

export async function upsertProduct(
  input: Omit<Product, 'id' | 'updatedAt'> & { id?: string }
): Promise<Product> {
  const cleanBarcode = normalizeBarcode(input.barcode);
  if (!cleanBarcode) {
    throw new Error('El código de barras es obligatorio.');
  }
  const cleanName = input.name.trim();
  if (!cleanName) {
    throw new Error('El nombre del producto es obligatorio.');
  }

  const existingByBarcode = await db.products.where('barcode').equals(cleanBarcode).first();
  if (existingByBarcode && existingByBarcode.id !== input.id) {
    throw new Error(`Ya existe un producto con el código ${cleanBarcode}: "${existingByBarcode.name}".`);
  }

  const product: Product = {
    id: input.id ?? crypto.randomUUID(),
    barcode: cleanBarcode,
    name: cleanName,
    category: input.category.trim() || 'Abarrotes',
    unitsPerBox: Math.max(1, Math.floor(Number(input.unitsPerBox) || 1)),
    stockInitial: Math.max(0, Number(input.stockInitial) || 0),
    stockIncoming: Math.max(0, Number(input.stockIncoming) || 0),
    stockCurrent: Math.max(0, Number(input.stockCurrent) || 0),
    stockMin: Math.max(0, Number(input.stockMin) || 0),
    hadStockout: Boolean(input.hadStockout),
    updatedAt: new Date().toISOString(),
  };

  await db.products.put(product);
  return product;
}

export async function updateProductStock(
  productId: string,
  patch: {
    stockCurrent?: number;
    addIncoming?: number;
    hadStockout?: boolean;
    stockMin?: number;
  }
): Promise<void> {
  await db.transaction('rw', db.products, async () => {
    const prod = await db.products.get(productId);
    if (!prod) throw new Error('Producto no encontrado');

    const nextIncoming =
      patch.addIncoming !== undefined
        ? Math.max(0, prod.stockIncoming + patch.addIncoming)
        : prod.stockIncoming;

    await db.products.update(productId, {
      stockCurrent:
        patch.stockCurrent !== undefined ? Math.max(0, patch.stockCurrent) : prod.stockCurrent,
      stockIncoming: nextIncoming,
      hadStockout: patch.hadStockout !== undefined ? patch.hadStockout : prod.hadStockout,
      stockMin: patch.stockMin !== undefined ? Math.max(0, patch.stockMin) : prod.stockMin,
      updatedAt: new Date().toISOString(),
    });
  });
}

export async function closeOrderCycle(
  boxOverrides: Record<string, number> = {},
  note?: string
): Promise<OrderHistory> {
  const nowIso = new Date().toISOString();

  return db.transaction('rw', db.products, db.orderHistory, async () => {
    const products = await db.products.toArray();
    const items = buildOrderItems(products, boxOverrides);

    const historyEntry: OrderHistory = {
      id: crypto.randomUUID(),
      closedAt: nowIso,
      note: note?.trim() || undefined,
      totalProducts: items.length,
      totalUnitsSuggested: items.reduce((acc, i) => acc + i.suggestedOrderUnits, 0),
      totalBoxesOrdered: items.reduce((acc, i) => acc + i.orderedBoxes, 0),
      stockoutsCount: items.filter((i) => i.hadStockout).length,
      items,
    };

    await db.orderHistory.put(historyEntry);

    const updatedProducts = products.map((p) => ({
      ...p,
      stockInitial: p.stockCurrent,
      stockIncoming: 0,
      hadStockout: false,
      updatedAt: nowIso,
    }));

    if (updatedProducts.length > 0) {
      await db.products.bulkPut(updatedProducts);
    }

    return historyEntry;
  });
}

export async function setPrimaryScheduleUser(employeeName: string): Promise<void> {
  await db.transaction('rw', db.schedules, async () => {
    const all = await db.schedules.toArray();
    const updated = all.map((s) => ({
      ...s,
      isPrimaryUser: s.employeeName === employeeName,
    }));
    await db.schedules.bulkPut(updated);
  });
}

export async function updateShiftCell(
  scheduleId: string,
  day: number,
  shiftCode: string
): Promise<void> {
  await db.transaction('rw', db.schedules, async () => {
    const sched = await db.schedules.get(scheduleId);
    if (!sched) return;
    const nextDays = { ...sched.days };
    if (!shiftCode.trim()) {
      delete nextDays[day];
    } else {
      nextDays[day] = shiftCode.trim().toUpperCase();
    }
    await db.schedules.update(scheduleId, { days: nextDays });
  });
}

export async function importMonthSchedules(
  month: string,
  rows: Array<{ employeeName: string; days: Record<number, string> }>
): Promise<number> {
  if (rows.length === 0) return 0;

  return db.transaction('rw', db.schedules, async () => {
    const existing = await db.schedules.where('month').equals(month).toArray();
    const hasPrimaryAlready = existing.some((s) => s.isPrimaryUser);
    const byName = new Map(existing.map((s) => [s.employeeName.toLowerCase(), s]));

    const toPut: EmployeeSchedule[] = rows.map((row, idx) => {
      const match = byName.get(row.employeeName.toLowerCase());
      return {
        id: match?.id ?? `sched-${month}-${crypto.randomUUID().slice(0, 8)}`,
        employeeName: row.employeeName,
        isPrimaryUser: match?.isPrimaryUser ?? (!hasPrimaryAlready && idx === 0),
        month,
        days: row.days,
      };
    });

    await db.schedules.bulkPut(toPut);
    return toPut.length;
  });
}

export async function exportFullBackup(): Promise<FullBackupPayload> {
  const nowIso = new Date().toISOString();
  const [products, orderHistory, schedules, meta] = await Promise.all([
    db.products.toArray(),
    db.orderHistory.toArray(),
    db.schedules.toArray(),
    db.meta.toArray(),
  ]);

  await db.meta.put({ key: 'lastBackupAt', value: nowIso });

  return {
    version: 1,
    exportedAt: nowIso,
    products,
    orderHistory,
    schedules,
    meta,
  };
}

export async function importFullBackup(rawJson: string): Promise<{
  productsCount: number;
  schedulesCount: number;
  historyCount: number;
}> {
  const parsed = JSON.parse(rawJson) as Partial<FullBackupPayload>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray(parsed.products) ||
    !Array.isArray(parsed.schedules)
  ) {
    throw new Error('El archivo JSON no tiene el formato de respaldo válido.');
  }

  const orderHistory = Array.isArray(parsed.orderHistory) ? parsed.orderHistory : [];

  await db.transaction('rw', db.products, db.orderHistory, db.schedules, db.meta, async () => {
    await db.products.clear();
    await db.orderHistory.clear();
    await db.schedules.clear();

    if (parsed.products && parsed.products.length > 0) {
      await db.products.bulkPut(parsed.products);
    }
    if (orderHistory.length > 0) {
      await db.orderHistory.bulkPut(orderHistory);
    }
    if (parsed.schedules && parsed.schedules.length > 0) {
      await db.schedules.bulkPut(parsed.schedules);
    }
    await db.meta.put({ key: 'seeded_v1', value: new Date().toISOString() });
    await db.meta.put({ key: 'lastBackupAt', value: new Date().toISOString() });
  });

  return {
    productsCount: parsed.products.length,
    schedulesCount: parsed.schedules.length,
    historyCount: orderHistory.length,
  };
}
