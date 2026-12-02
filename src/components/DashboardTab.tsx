import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Package,
  Plus,
  Search,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { formatMonthKey, getShiftDefinition, isHighDemandDay } from '../data/shifts';
import type { AppTab, EmployeeSchedule, Product } from '../types/models';
import { calculateProductMetrics, isSameLocalDay } from '../utils/inventory';

interface DashboardTabProps {
  products: Product[];
  schedules: EmployeeSchedule[];
  lastBackupAt?: string;
  onSelectProduct: (product: Product) => void;
  onOpenNewProduct: () => void;
  onNavigateTab: (tab: AppTab) => void;
}

type QuickFilter = 'all' | 'to_order' | 'stockout' | 'critical';

export function DashboardTab({
  products,
  schedules,
  lastBackupAt,
  onSelectProduct,
  onOpenNewProduct,
  onNavigateTab,
}: DashboardTabProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [selectedEmployeeName, setSelectedEmployeeName] = useState<string>('');

  const today = new Date();
  const currentMonth = formatMonthKey(today);
  const todayDateNum = today.getDate();

  const monthSchedules = useMemo(
    () => schedules.filter((s) => s.month === currentMonth),
    [schedules, currentMonth]
  );

  const primarySchedule = useMemo(
    () => monthSchedules.find((s) => s.isPrimaryUser) ?? monthSchedules[0] ?? null,
    [monthSchedules]
  );

  const activeSchedule = useMemo(() => {
    if (selectedEmployeeName) {
      return (
        monthSchedules.find((s) => s.employeeName === selectedEmployeeName) ?? primarySchedule
      );
    }
    return primarySchedule;
  }, [monthSchedules, selectedEmployeeName, primarySchedule]);

  const todayShiftCode = activeSchedule?.days?.[todayDateNum];
  const todayShiftDef = getShiftDefinition(todayShiftCode);
  const highDemandToday = isHighDemandDay(todayShiftCode, today);

  const todayFormatted = today.toLocaleDateString('es-CL', {
    weekday: 'long',
    day: 'numeric',
  });
  const todayCapitalized = todayFormatted.charAt(0).toUpperCase() + todayFormatted.slice(1);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category))).sort();
    return ['Todos', ...unique];
  }, [products]);

  const enriched = useMemo(
    () =>
      products.map((product) => ({
        product,
        metrics: calculateProductMetrics(product),
        checkedToday: isSameLocalDay(product.updatedAt, today),
      })),
    [products, today]
  );

  const stats = useMemo(() => {
    let checkedToday = 0;
    let critical = 0;
    let totalBoxes = 0;
    let totalUnits = 0;
    let stockouts = 0;

    for (const row of enriched) {
      if (row.checkedToday) checkedToday++;
      if (row.metrics.isCritical) critical++;
      if (row.product.hadStockout) stockouts++;
      totalBoxes += row.metrics.suggestedOrderBoxes;
      totalUnits += row.metrics.suggestedOrderUnits;
    }

    return { checkedToday, critical, totalBoxes, totalUnits, stockouts };
  }, [enriched]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter(({ product, metrics }) => {
        if (selectedCategory !== 'Todos' && product.category !== selectedCategory) {
          return false;
        }
        if (quickFilter === 'to_order' && !metrics.needsOrder) return false;
        if (quickFilter === 'stockout' && !product.hadStockout) return false;
        if (quickFilter === 'critical' && !metrics.isCritical) return false;
        if (q) {
          return (
            product.name.toLowerCase().includes(q) ||
            product.barcode.toLowerCase().includes(q) ||
            product.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (a.metrics.isCritical !== b.metrics.isCritical) {
          return a.metrics.isCritical ? -1 : 1;
        }
        return a.product.name.localeCompare(b.product.name);
      });
  }, [enriched, selectedCategory, quickFilter, search]);

  const needsBackupReminder = useMemo(() => {
    if (!lastBackupAt) return products.length > 0;
    const diffDays = (Date.now() - new Date(lastBackupAt).getTime()) / (1000 * 60 * 60 * 24);
    return diffDays >= 7;
  }, [lastBackupAt, products.length]);

  return (
    <div className="space-y-4">
      {/* Today's Shift Card */}
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-900/60 p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-emerald-400">
            <CalendarClock className="h-4 w-4 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Hoy {todayCapitalized}
            </span>
          </div>

          {monthSchedules.length > 0 && (
            <select
              aria-label="Consultar turno de compañero"
              value={activeSchedule?.employeeName ?? ''}
              onChange={(e) => setSelectedEmployeeName(e.target.value)}
              className="max-w-[175px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              {monthSchedules.map((s) => (
                <option key={s.id} value={s.employeeName}>
                  {s.employeeName}
                  {s.isPrimaryUser ? ' (Tú)' : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {activeSchedule && todayShiftDef ? (
          <div className="mt-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-extrabold ${todayShiftDef.badgeClass}`}
              >
                {todayShiftDef.label}
              </span>
              <span className="text-xs text-slate-400">{todayShiftDef.hoursLabel}</span>
            </div>

            {todayShiftDef.isWorkDay ? (
              <p className="mt-2 text-sm font-medium text-slate-200">
                Ingreso <strong className="text-white">{todayShiftDef.entry}</strong> · Colación{' '}
                <strong className="text-white">{todayShiftDef.breakRange}</strong> · Salida{' '}
                <strong className="text-white">{todayShiftDef.exit}</strong>
              </p>
            ) : (
              <p className="mt-2 text-sm text-slate-300">
                Sin jornada laboral programada hoy ({todayShiftDef.label}).
              </p>
            )}
          </div>
        ) : (
          <div className="mt-2 flex items-center justify-between">
            <p className="text-sm text-slate-400">Sin turno registrado para hoy.</p>
            <button
              type="button"
              onClick={() => onNavigateTab('calendar')}
              className="text-xs font-semibold text-emerald-400 underline"
            >
              Ir a Malla
            </button>
          </div>
        )}

        {highDemandToday && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <TrendingUp className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Turno largo o fin de semana: sugiere revisar stock mínimo de alta rotación al alza.
            </span>
          </div>
        )}
      </section>

      {/* iOS IndexedDB Backup Reminder */}
      {needsBackupReminder && (
        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="flex w-full items-center justify-between rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-left text-xs text-sky-200"
        >
          <span>
            💡 <strong>Tip iOS:</strong> Exporta un respaldo JSON semanal para proteger tu
            inventario local.
          </span>
          <span className="ml-2 shrink-0 font-bold text-sky-300 underline">Respaldar</span>
        </button>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center gap-1.5 text-slate-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-[11px] font-medium">Hoy</span>
          </div>
          <p className="mt-1 text-lg font-extrabold text-white">
            {stats.checkedToday}
            <span className="text-xs font-normal text-slate-500">/{products.length}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setQuickFilter((f) => (f === 'critical' ? 'all' : 'critical'))}
          className={`rounded-2xl border p-3 text-left transition-colors ${
            quickFilter === 'critical'
              ? 'border-rose-500 bg-rose-500/15'
              : 'border-slate-800 bg-slate-900/90'
          }`}
        >
          <div className="flex items-center gap-1.5 text-slate-400">
            <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
            <span className="text-[11px] font-medium">Críticos</span>
          </div>
          <p className="mt-1 text-lg font-extrabold text-rose-400">{stats.critical}</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3 text-left"
        >
          <div className="flex items-center gap-1.5 text-slate-400">
            <Package className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-[11px] font-medium">A Pedir</span>
          </div>
          <p className="mt-1 text-lg font-extrabold text-emerald-400">
            {stats.totalBoxes} <span className="text-xs font-normal text-slate-400">cj</span>
          </p>
        </button>
      </section>

      {/* Search + Add Product */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar producto o código..."
            className="h-11 w-full rounded-xl border border-slate-800 bg-slate-900 pl-9 pr-3 text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={onOpenNewProduct}
          className="flex h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-500 px-3.5 text-sm font-bold text-slate-950 active:scale-95"
        >
          <Plus className="h-4 w-4" />
          Nuevo
        </button>
      </div>

      {/* Category Pills */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedCategory === cat
                ? 'bg-white text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Quick Toggle Filters */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'to_order', label: 'Solo por pedir' },
            { id: 'stockout', label: `Quiebres (${stats.stockouts})` },
            { id: 'critical', label: 'Bajo mínimo' },
          ] as const
        ).map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setQuickFilter(chip.id)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              quickFilter === chip.id
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Product List */}
      <section className="space-y-2.5">
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
            <p className="text-sm font-medium text-slate-400">
              No hay productos que coincidan con el filtro.
            </p>
          </div>
        ) : (
          filteredProducts.map(({ product, metrics, checkedToday }) => (
            <button
              key={product.id}
              type="button"
              onClick={() => onSelectProduct(product)}
              className={`w-full rounded-2xl border p-3.5 text-left transition-transform active:scale-[0.99] ${
                metrics.isCritical
                  ? 'border-rose-500/40 bg-slate-900'
                  : 'border-slate-800 bg-slate-900/80'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                      {product.category}
                    </span>
                    {product.hadStockout && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        Quiebre +20%
                      </span>
                    )}
                    {checkedToday && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                        Contado hoy
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 truncate text-sm font-bold text-white">{product.name}</h3>
                  <p className="font-mono text-[11px] text-slate-500">{product.barcode}</p>
                </div>

                <div className="shrink-0 text-right">
                  <span className="text-[10px] uppercase text-slate-500">Stock</span>
                  <p
                    className={`text-xl font-extrabold leading-tight ${
                      metrics.isCritical ? 'text-rose-400' : 'text-white'
                    }`}
                  >
                    {product.stockCurrent}
                  </p>
                  <span className="text-[10px] text-slate-500">mín {product.stockMin}</span>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2 text-xs">
                <span className="text-slate-400">
                  Venta est.: <strong className="text-slate-200">{metrics.estimatedSales} un</strong>
                </span>
                {metrics.needsOrder ? (
                  <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300">
                    Pedir: {metrics.suggestedOrderBoxes} cj ({metrics.suggestedOrderUnits} un)
                  </span>
                ) : (
                  <span className="text-slate-500">Stock OK</span>
                )}
              </div>
            </button>
          ))
        )}
      </section>
    </div>
  );
}
