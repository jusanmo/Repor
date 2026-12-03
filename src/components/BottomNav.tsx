import {
  CalendarDays,
  ClipboardList,
  LayoutGrid,
  Package,
  ScanBarcode,
} from 'lucide-react';
import type { AppTab } from '../types/models';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  orderBadgeCount: number;
  criticalBadgeCount: number;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  orderBadgeCount,
  criticalBadgeCount,
}: BottomNavProps) {
  const navBtnClass = (isActive: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition-colors min-w-[54px] ${
      isActive ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
    }`;

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md safe-bottom"
    >
      <div className="mx-auto flex max-w-4xl items-center justify-around px-1 pt-1.5">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className={navBtnClass(activeTab === 'dashboard')}
        >
          <LayoutGrid className="h-5 w-5" />
          <span className="text-[10px] font-medium">Inicio</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('products')}
          className={navBtnClass(activeTab === 'products')}
        >
          <div className="relative">
            <Package className="h-5 w-5" />
            {criticalBadgeCount > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {criticalBadgeCount > 99 ? '99+' : criticalBadgeCount}
              </span>
            )}
          </div>
          <span className="text-[10px] font-medium">Mis Prod.</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('scanner')}
          className="relative -mt-5 flex flex-col items-center justify-center px-1"
          aria-label="Abrir escáner de código de barras"
        >
          <div
            className={`flex h-13 w-13 items-center justify-center rounded-2xl border-2 shadow-lg transition-transform active:scale-95 ${
              activeTab === 'scanner'
                ? 'border-emerald-300 bg-emerald-500 text-slate-950 shadow-emerald-500/30'
                : 'border-emerald-500/50 bg-emerald-600 text-white shadow-emerald-950/50'
            }`}
          >
            <ScanBarcode className="h-6 w-6" />
          </div>
          <span
            className={`mt-1 text-[10px] font-semibold ${
              activeTab === 'scanner' ? 'text-emerald-400' : 'text-slate-300'
            }`}
          >
            Escáner
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('calendar')}
          className={navBtnClass(activeTab === 'calendar')}
        >
          <CalendarDays className="h-5 w-5" />
          <span className="text-[10px] font-medium">Turnos</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('orders')}
          className={navBtnClass(activeTab === 'orders')}
        >
          <div className="relative">
            <ClipboardList className="h-5 w-5" />
            {orderBadgeCount > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-slate-950">
                {orderBadgeCount > 99 ? '99+' : orderBadgeCount}
              </span>
            )}
          </div>
          <span className="text-[10px] font-medium">Pedido</span>
        </button>
      </div>
    </nav>
  );
}
