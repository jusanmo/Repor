import { describe, expect, it } from 'vitest';
import {
  SHIFT_DEFINITIONS,
  createRealSchedules,
  getShiftDefinition,
  isHighDemandDay,
} from '../data/shifts';
import type { Product } from '../types/models';
import {
  buildOrderItems,
  calculateProductMetrics,
  formatWarehouseStock,
  formatWhatsAppOrder,
  generateOrderCsv,
  parseScheduleText,
} from './inventory';
import { normalizeOcrShiftToken, parseOcrScheduleText } from './scheduleOcr';

const baseProduct: Product = {
  id: 'p1',
  barcode: '7801610001014',
  name: 'Arroz Grado 1, 1kg',
  unitsPerBox: 12,
  warehouseUnits: 12,
  pulledInCycle: 24,
  hadStockout: false,
  updatedAt: '2026-12-03T10:00:00.000Z',
};

describe('calculateProductMetrics (Bodega + 1 caja seguridad)', () => {
  it('computes suggested order with fixed 1-box safety minimum', () => {
    // pulled = 24, safetyMin = 12 (1 box), warehouse = 12 => suggested = (24 + 12) - 12 = 24 => 2 boxes
    const m = calculateProductMetrics(baseProduct);
    expect(m.safetyMinUnits).toBe(12);
    expect(m.adjustedPulledUnits).toBe(24);
    expect(m.suggestedOrderUnits).toBe(24);
    expect(m.suggestedOrderBoxes).toBe(2);
    expect(m.warehouseBoxesWhole).toBe(1);
    expect(m.warehouseLooseUnits).toBe(0);
    expect(m.isCritical).toBe(true);
  });

  it('applies +20% stockout multiplier when hadStockout is true', () => {
    const p: Product = {
      ...baseProduct,
      warehouseUnits: 0,
      pulledInCycle: 20,
      hadStockout: true,
    };
    // adjusted = ceil(20 * 1.2) = 24, safety = 12, warehouse = 0 => 36 => 3 boxes
    const m = calculateProductMetrics(p);
    expect(m.adjustedPulledUnits).toBe(24);
    expect(m.suggestedOrderUnits).toBe(36);
    expect(m.suggestedOrderBoxes).toBe(3);
  });

  it('orders 0 boxes when warehouse has plenty above 1 safety box + demand', () => {
    const p: Product = {
      ...baseProduct,
      warehouseUnits: 36,
      pulledInCycle: 12,
    };
    // (12 + 12) - 36 = 0
    const m = calculateProductMetrics(p);
    expect(m.suggestedOrderUnits).toBe(0);
    expect(m.suggestedOrderBoxes).toBe(0);
    expect(m.isCritical).toBe(false);
  });

  it('formats warehouse units in boxes and loose units and guards unitsPerBox <= 0', () => {
    expect(formatWarehouseStock(29, 12)).toBe('2 cj + 5 un');
    expect(formatWarehouseStock(24, 12)).toBe('2 cj');
    expect(formatWarehouseStock(5, 12)).toBe('5 un');

    const p: Product = { ...baseProduct, unitsPerBox: 0, warehouseUnits: 0, pulledInCycle: 5 };
    const m = calculateProductMetrics(p);
    expect(m.safetyMinUnits).toBe(1);
    expect(m.suggestedOrderBoxes).toBe(6);
  });
});

describe('orders & exports', () => {
  it('formats WhatsApp summary without aisle/pasillo and supports box overrides', () => {
    const items = buildOrderItems([baseProduct], { p1: 3 });
    expect(items).toHaveLength(1);
    expect(items[0].orderedBoxes).toBe(3);

    const text = formatWhatsAppOrder(items, {
      date: new Date('2026-12-03T12:00:00Z'),
      note: 'Pedido pasillo',
    });
    expect(text).toContain('Arroz Grado 1, 1kg');
    expect(text).toContain('3 cj (36 un)');
    expect(text).toContain('Bodega: 1 cj');
    expect(text).toContain('Pedido pasillo');
  });

  it('generates UTF-8 BOM CSV with escaped commas', () => {
    const items = buildOrderItems([baseProduct]);
    const csv = generateOrderCsv(items);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Arroz Grado 1, 1kg"');
    expect(csv).toContain('7801610001014');
    expect(csv).not.toContain('Pasillo');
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
      'Julio Sanchez,2,2,L,B1',
      'Valentina Paredes,1,C1,B1,2',
    ].join('\n');

    const parsed = parseScheduleText(csv, '2026-12');
    expect(parsed).toHaveLength(2);
    expect(parsed[0].employeeName).toBe('Julio Sanchez');
    expect(parsed[0].days).toEqual({ 1: '2', 2: '2', 3: 'L', 4: 'B1' });

    const noHeader = parseScheduleText('Valentina Paredes,1,C1,B1', '2026-12');
    expect(noHeader).toHaveLength(1);
    expect(noHeader[0].days[1]).toBe('1');
  });

  it('matches the exact Turno A and Turno B1 checksums from the dic-26 sheet', () => {
    const all = createRealSchedules();
    const dec = all.filter((s) => s.month === '2026-12');
    const jan = all.filter((s) => s.month === '2027-01');
    expect(dec).toHaveLength(19);

    const expectedTurnoADec = [
      5, 5, 4, 6, 6, 0, 5, 6, 7, 7, 8, 5, 0, 2, 4, 4, 3, 5, 5, 0, 5, 6, 7, 7, 0, 5, 0, 4, 4, 4, 3,
    ];
    const expectedTurnoB1Dec = [
      3, 0, 1, 4, 5, 0, 0, 0, 0, 0, 6, 6, 0, 4, 3, 0, 1, 5, 5, 0, 0, 0, 0, 0, 0, 6, 0, 4, 3, 0, 1,
    ];

    for (let day = 1; day <= 31; day++) {
      const countA = dec.filter((s) => s.days[day] === 'A').length;
      const countB1 = dec.filter((s) => s.days[day] === 'B1').length;
      expect(countA, `Dec day ${day} Turno A`).toBe(expectedTurnoADec[day - 1]);
      expect(countB1, `Dec day ${day} Turno B1`).toBe(expectedTurnoB1Dec[day - 1]);
    }

    const primary = dec.find((s) => s.isPrimaryUser);
    expect(primary?.employeeName).toBe('Julio Sanchez');
    expect(primary?.days[1]).toBe('2');
    expect(primary?.days[4]).toBe('B1');

    expect(jan.filter((s) => s.days[1] === 'A').length).toBe(0);
    expect(jan.filter((s) => s.days[2] === 'A').length).toBe(5);
    expect(jan.filter((s) => s.days[1] === 'B1').length).toBe(0);
    expect(jan.filter((s) => s.days[2] === 'B1').length).toBe(5);
  });

  it('normalizes OCR shift tokens and extracts rows from OCR schedule text', () => {
    expect(normalizeOcrShiftToken('81')).toBe('B1');
    expect(normalizeOcrShiftToken('F1')).toBe('FI');
    expect(normalizeOcrShiftToken('C8')).toBe('C3');

    const ocrSample = [
      'SEMANA M M J V S D',
      'Julio Sanchez 2 2 L 81 B1 L A',
      'Catalina Mardones L A A A A D 2',
    ].join('\n');

    const rows = parseOcrScheduleText(ocrSample, '2026-12', ['Julio Sanchez', 'Catalina Mardones']);
    expect(rows).toHaveLength(2);
    expect(rows[0].employeeName).toBe('Julio Sanchez');
    expect(rows[0].days[4]).toBe('B1');
    expect(rows[1].employeeName).toBe('Catalina Mardones');
    expect(rows[1].days[6]).toBe('D');
  });
});
