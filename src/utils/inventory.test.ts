import { describe, expect, it } from 'vitest';
import { SHIFT_DEFINITIONS, getShiftDefinition, isHighDemandDay } from '../data/shifts';
import type { Product } from '../types/models';
import {
  buildOrderItems,
  calculateProductMetrics,
  formatWhatsAppOrder,
  generateOrderCsv,
  parseScheduleText,
} from './inventory';

const baseProduct: Product = {
  id: 'p1',
  barcode: '7801610001014',
  name: 'Arroz Grado 1, 1kg',
  category: 'Abarrotes',
  unitsPerBox: 10,
  stockInitial: 30,
  stockIncoming: 10,
  stockCurrent: 8,
  stockMin: 12,
  hadStockout: false,
  updatedAt: '2026-12-02T10:00:00.000Z',
};

describe('calculateProductMetrics', () => {
  it('computes estimated sales, suggested units and ceiling boxes', () => {
    // available = 40, current = 8 => sales = 32
    // suggested = (32 + 12) - 8 = 36 => ceil(36 / 10) = 4 boxes
    const m = calculateProductMetrics(baseProduct);
    expect(m.estimatedSales).toBe(32);
    expect(m.adjustedSales).toBe(32);
    expect(m.suggestedOrderUnits).toBe(36);
    expect(m.suggestedOrderBoxes).toBe(4);
    expect(m.isCritical).toBe(true);
    expect(m.hasCountSurplus).toBe(false);
  });

  it('applies +20% stockout multiplier when hadStockout is true', () => {
    const p: Product = {
      ...baseProduct,
      stockInitial: 20,
      stockIncoming: 0,
      stockCurrent: 0,
      stockMin: 5,
      hadStockout: true,
    };
    const m = calculateProductMetrics(p);
    // sales = 20, adjusted = ceil(20 * 1.2) = 24, suggested = 24 + 5 - 0 = 29 => 3 boxes
    expect(m.estimatedSales).toBe(20);
    expect(m.adjustedSales).toBe(24);
    expect(m.suggestedOrderUnits).toBe(29);
    expect(m.suggestedOrderBoxes).toBe(3);
  });

  it('clamps negative sales to 0 and flags surplus when count exceeds expected stock', () => {
    const p: Product = {
      ...baseProduct,
      stockInitial: 10,
      stockIncoming: 0,
      stockCurrent: 15,
      stockMin: 5,
    };
    const m = calculateProductMetrics(p);
    expect(m.estimatedSales).toBe(0);
    expect(m.hasCountSurplus).toBe(true);
    expect(m.suggestedOrderUnits).toBe(0);
    expect(m.suggestedOrderBoxes).toBe(0);
    expect(m.isCritical).toBe(false);
  });

  it('guards against invalid unitsPerBox <= 0', () => {
    const p: Product = { ...baseProduct, unitsPerBox: 0 };
    const m = calculateProductMetrics(p);
    expect(m.suggestedOrderBoxes).toBe(36);
  });
});

describe('orders & exports', () => {
  it('formats WhatsApp summary grouped by category with box overrides', () => {
    const items = buildOrderItems([baseProduct], { p1: 5 });
    expect(items).toHaveLength(1);
    expect(items[0].orderedBoxes).toBe(5);

    const text = formatWhatsAppOrder(items, {
      date: new Date('2026-12-02T12:00:00Z'),
      note: 'Camión jueves',
    });
    expect(text).toContain('ABARROTES');
    expect(text).toContain('Arroz Grado 1, 1kg');
    expect(text).toContain('5 cj (50 un)');
    expect(text).toContain('Camión jueves');
  });

  it('generates UTF-8 BOM CSV with escaped commas', () => {
    const items = buildOrderItems([baseProduct]);
    const csv = generateOrderCsv(items);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Arroz Grado 1, 1kg"');
    expect(csv).toContain('7801610001014');
  });
});

describe('schedules & shift definitions', () => {
  it('includes all shift definitions from specification', () => {
    for (const code of ['A', 'B1', 'C1', '1', '2', '3', 'C3', 'D', 'L', 'FI', 'LM'] as const) {
      expect(SHIFT_DEFINITIONS[code]).toBeDefined();
    }
    expect(getShiftDefinition('2')?.entry).toBe('11:00');
    expect(getShiftDefinition('2')?.breakRange).toBe('15:00 - 17:00');
    expect(getShiftDefinition('2')?.exit).toBe('21:00');
  });

  it('detects high demand on B1/C1/C3 or weekend', () => {
    const wednesday = new Date('2026-12-02T12:00:00');
    const saturday = new Date('2026-12-05T12:00:00');
    expect(isHighDemandDay('2', wednesday)).toBe(false);
    expect(isHighDemandDay('B1', wednesday)).toBe(true);
    expect(isHighDemandDay('2', saturday)).toBe(true);
  });

  it('parses CSV schedules without dropping an employee whose day 1 shift is 1', () => {
    const csv = [
      'Nombre,1,2,3,4',
      'Julio Sánchez,2,2,L,B1',
      'Valentina Paredes,1,C1,B1,2',
    ].join('\n');

    const parsed = parseScheduleText(csv, '2026-12');
    expect(parsed).toHaveLength(2);
    expect(parsed[0].employeeName).toBe('Julio Sánchez');
    expect(parsed[0].days).toEqual({ 1: '2', 2: '2', 3: 'L', 4: 'B1' });

    const noHeader = parseScheduleText('Valentina Paredes,1,C1,B1', '2026-12');
    expect(noHeader).toHaveLength(1);
    expect(noHeader[0].days[1]).toBe('1');
  });
});
