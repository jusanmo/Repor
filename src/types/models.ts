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
  /** Tailwind classes for calendar cell & badge */
  badgeClass: string;
  dotClass: string;
}

export interface Product {
  id: string;
  barcode: string;
  name: string;
  category: string;
  unitsPerBox: number;
  stockInitial: number;
  stockIncoming: number;
  stockCurrent: number;
  stockMin: number;
  hadStockout: boolean;
  updatedAt: string; // ISOString
}

export interface ProductMetrics {
  estimatedSales: number;
  adjustedSales: number;
  suggestedOrderUnits: number;
  suggestedOrderBoxes: number;
  hasCountSurplus: boolean;
  isCritical: boolean;
  needsOrder: boolean;
}

export interface OrderHistoryItem {
  productId: string;
  barcode: string;
  name: string;
  category: string;
  unitsPerBox: number;
  stockInitial: number;
  stockIncoming: number;
  stockCurrent: number;
  stockMin: number;
  hadStockout: boolean;
  estimatedSales: number;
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
  version: 1;
  exportedAt: string;
  products: Product[];
  orderHistory: OrderHistory[];
  schedules: EmployeeSchedule[];
  meta?: AppMeta[];
}

export type AppTab = 'dashboard' | 'scanner' | 'calendar' | 'orders';
