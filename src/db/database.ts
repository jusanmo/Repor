import Dexie, { type Table } from 'dexie';
import type {
  AppMeta,
  EmployeeSchedule,
  FullBackupPayload,
  OrderHistory,
  Product,
} from '../types/models';
import { createRealSchedules } from '../data/shifts';
import { buildOrderItems, normalizeBarcode } from '../utils/inventory';

const OLD_SAMPLE_PRODUCT_IDS = [
  'prod-arroz-1kg',
  'prod-aceite-900',
  'prod-fideos-400',
  'prod-cocacola-15l',
  'prod-agua-16l',
  'prod-leche-1l',
  'prod-yogurt-batido',
  'prod-cloro-1l',
  'prod-detergente-3l',
];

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
    this.version(2)
      .stores({
        products: 'id, &barcode, name, updatedAt',
        orderHistory: 'id, closedAt',
        schedules: 'id, month, employeeName, [employeeName+month]',
        meta: 'key',
      })
      .upgrade((tx) =>
        tx
          .table('products')
          .toCollection()
          .modify((p: Record<string, unknown>) => {
            if (typeof p.warehouseUnits !== 'number') {
              p.warehouseUnits = Math.max(0, Number(p.stockCurrent) || 0);
            }
            if (typeof p.pulledInCycle !== 'number') {
              p.pulledInCycle = 0;
            }
            delete p.category;
            delete p.stockInitial;
            delete p.stockIncoming;
            delete p.stockCurrent;
            delete p.stockMin;
          })
      );
  }
}

export const db = new StockTurnosDB();

let seedPromise: Promise<void> | null = null;

export function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const seededV4 = await db.meta.get('seeded_v4_clean_bodega');
      if (seededV4) return;

      const realSchedules = createRealSchedules();

      await db.transaction('rw', db.products, db.schedules, db.meta, async () => {
        // Remove any demo products left over in IndexedDB from v1 deploys
        await db.products.bulkDelete(OLD_SAMPLE_PRODUCT_IDS);

        await db.schedules.clear();
        await db.schedules.bulkPut(realSchedules);
        await db.meta.put({ key: 'seeded_v4_clean_bodega', value: new Date().toISOString() });
      });
    })();
  }
  return seedPromise;
}

export async function clearAllProducts(): Promise<void> {
  await db.products.clear();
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
    throw new Error(
      `Ya existe un producto con el código ${cleanBarcode}: "${existingByBarcode.name}".`
    );
  }

  const product: Product = {
    id: input.id ?? crypto.randomUUID(),
    barcode: cleanBarcode,
    name: cleanName,
    unitsPerBox: Math.max(1, Math.floor(Number(input.unitsPerBox) || 1)),
    warehouseUnits: Math.max(0, Math.floor(Number(input.warehouseUnits) || 0)),
    pulledInCycle: Math.max(0, Math.floor(Number(input.pulledInCycle) || 0)),
    hadStockout: Boolean(input.hadStockout),
    updatedAt: new Date().toISOString(),
  };

  await db.products.put(product);
  return product;
}

/**
 * Records a warehouse pull (sacar mercadería de bodega hacia sala) or
 * adjusts warehouse stock directly.
 */
export async function recordWarehousePull(
  productId: string,
  options: {
    /** Units actually consumed/placed on shelf (deducted from warehouseUnits and added to pulledInCycle) */
    usedUnits?: number;
    /** Direct override for warehouseUnits when auditing/receiving boxes */
    setWarehouseUnits?: number;
    hadStockout?: boolean;
  }
): Promise<void> {
  await db.transaction('rw', db.products, async () => {
    const prod = await db.products.get(productId);
    if (!prod) throw new Error('Producto no encontrado');

    const used = Math.max(0, Math.floor(options.usedUnits ?? 0));
    const nextWarehouse =
      options.setWarehouseUnits !== undefined
        ? Math.max(0, Math.floor(options.setWarehouseUnits))
        : Math.max(0, prod.warehouseUnits - used);

    const nextPulled = prod.pulledInCycle + used;

    await db.products.update(productId, {
      warehouseUnits: nextWarehouse,
      pulledInCycle: nextPulled,
      hadStockout:
        options.hadStockout !== undefined ? options.hadStockout : prod.hadStockout,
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
      pulledInCycle: 0,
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

export async function saveSchedulePhoto(month: string, dataUrl: string): Promise<void> {
  await db.meta.put({ key: `schedule_photo_${month}`, value: dataUrl });
}

export async function deleteSchedulePhoto(month: string): Promise<void> {
  await db.meta.delete(`schedule_photo_${month}`);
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
    version: 2,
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

  const normalizedProducts: Product[] = parsed.products.map((raw) => {
    const r = raw as Product & { stockCurrent?: number };
    return {
      id: r.id,
      barcode: normalizeBarcode(r.barcode),
      name: r.name,
      unitsPerBox: Math.max(1, Math.floor(Number(r.unitsPerBox) || 1)),
      warehouseUnits: Math.max(
        0,
        Math.floor(Number(r.warehouseUnits ?? r.stockCurrent) || 0)
      ),
      pulledInCycle: Math.max(0, Math.floor(Number(r.pulledInCycle) || 0)),
      hadStockout: Boolean(r.hadStockout),
      updatedAt: r.updatedAt || new Date().toISOString(),
    };
  });

  await db.transaction('rw', db.products, db.orderHistory, db.schedules, db.meta, async () => {
    await db.products.clear();
    await db.orderHistory.clear();
    await db.schedules.clear();

    if (normalizedProducts.length > 0) {
      await db.products.bulkPut(normalizedProducts);
    }
    if (orderHistory.length > 0) {
      await db.orderHistory.bulkPut(orderHistory);
    }
    if (parsed.schedules && parsed.schedules.length > 0) {
      await db.schedules.bulkPut(parsed.schedules);
    }
    await db.meta.put({ key: 'seeded_v4_clean_bodega', value: new Date().toISOString() });
    await db.meta.put({ key: 'lastBackupAt', value: new Date().toISOString() });
  });

  return {
    productsCount: normalizedProducts.length,
    schedulesCount: parsed.schedules.length,
    historyCount: orderHistory.length,
  };
}
