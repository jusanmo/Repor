export type ShiftCode =
  | 'A'
  | 'B1'
  | 'C1'
  | '1'
  | '2'
  | '3'
  | 'C3'
  | 'D'
  | 'L'
  | 'FI'
  | 'LM';

export interface ShiftDefinition {
  code: ShiftCode;
  label: string;
  entry?: string;
  breakRange?: string;
  exit?: string;
  hoursLabel: string;
  isWorkDay: boolean;
  isHighDemand: boolean;
  badgeClass: string;
  dotClass: string;
}

export interface Product {
  id: string;
  barcode: string;
  name: string;
  unitsPerBox: number;
  /** Total units currently remaining in warehouse (bodega) */
  warehouseUnits: number;
  /** Units pulled/consumed from warehouse to shelf during the active cycle */
  pulledInCycle: number;
  /** True if warehouse ran out before next order */
  hadStockout: boolean;
  updatedAt: string; // ISOString
}

export interface ProductMetrics {
  /** Safety minimum is always 1 box (= unitsPerBox units) */
  safetyMinUnits: number;
  adjustedPulledUnits: number;
  suggestedOrderUnits: number;
  suggestedOrderBoxes: number;
  warehouseBoxesWhole: number;
  warehouseLooseUnits: number;
  /** True when warehouse has <= 1 safety box remaining or had stockout */
  isCritical: boolean;
  needsOrder: boolean;
}

export interface OrderHistoryItem {
  productId: string;
  barcode: string;
  name: string;
  unitsPerBox: number;
  warehouseUnits: number;
  pulledInCycle: number;
  hadStockout: boolean;
  suggestedOrderUnits: number;
  suggestedOrderBoxes: number;
  orderedBoxes: number;
}

export interface OrderHistory {
  id: string;
  closedAt: string;
  note?: string;
  totalProducts: number;
  totalUnitsSuggested: number;
  totalBoxesOrdered: number;
  stockoutsCount: number;
  items: OrderHistoryItem[];
}

export interface EmployeeSchedule {
  id: string;
  employeeName: string;
  isPrimaryUser: boolean;
  month: string; // YYYY-MM
  days: Record<number, string>;
}

export interface AppMeta {
  key: string;
  value: string;
}

export interface FullBackupPayload {
  version: 2;
  exportedAt: string;
  products: Product[];
  orderHistory: OrderHistory[];
  schedules: EmployeeSchedule[];
  meta?: AppMeta[];
}

export type AppTab = 'dashboard' | 'products' | 'scanner' | 'calendar' | 'orders';
