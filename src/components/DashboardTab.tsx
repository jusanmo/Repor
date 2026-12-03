import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  Package,
  Plus,
  ScanBarcode,
  Search,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatMonthKey, getShiftDefinition, isHighDemandDay } from '../data/shifts';
import type { AppTab, EmployeeSchedule, Product } from '../types/models';
import {
  calculateProductMetrics,
  formatWarehouseStock,
  isSameLocalDay,
} from '../utils/inventory';
import type { TutorialTopicId } from './TutorialModal';

interface DashboardTabProps {
  products: Product[];
  schedules: EmployeeSchedule[];
  lastBackupAt?: string;
  onSelectProduct: (product: Product) => void;
  onOpenNewProduct: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onInspectPersonSchedule: (employeeName: string) => void;
  onOpenTutorial: (topic: TutorialTopicId) => void;
}

type QuickFilter = 'all' | 'to_order' | 'stockout' | 'critical';

export function DashboardTab({
  products,
  schedules,
  lastBackupAt,
  onSelectProduct,
  onOpenNewProduct,
  onNavigateTab,
  onInspectPersonSchedule,
  onOpenTutorial,
}: DashboardTabProps) {
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [showPeopleFinder, setShowPeopleFinder] = useState(false);
  const [peopleQuery, setPeopleQuery] = useState('');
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

  const matchingPeople = useMemo(() => {
    const q = peopleQuery.trim().toLowerCase();
    const sorted = [...monthSchedules].sort((a, b) => {
      if (a.isPrimaryUser !== b.isPrimaryUser) return a.isPrimaryUser ? -1 : 1;
      return a.employeeName.localeCompare(b.employeeName);
    });
    if (!q) return sorted;
    return sorted.filter((s) => s.employeeName.toLowerCase().includes(q));
  }, [monthSchedules, peopleQuery]);

  const todayShiftCode = activeSchedule?.days?.[todayDateNum];
  const todayShiftDef = getShiftDefinition(todayShiftCode);
  const highDemandToday = isHighDemandDay(todayShiftCode, today);

  const todayFormatted = today.toLocaleDateString('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
  const todayCapitalized = todayFormatted.charAt(0).toUpperCase() + todayFormatted.slice(1);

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
    let stockouts = 0;

    for (const row of enriched) {
      if (row.checkedToday) checkedToday++;
      if (row.metrics.isCritical) critical++;
      if (row.product.hadStockout) stockouts++;
      totalBoxes += row.metrics.suggestedOrderBoxes;
    }

    return { checkedToday, critical, totalBoxes, stockouts };
  }, [enriched]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter(({ product, metrics }) => {
        if (quickFilter === 'to_order' && !metrics.needsOrder) return false;
        if (quickFilter === 'stockout' && !product.hadStockout) return false;
        if (quickFilter === 'critical' && !metrics.isCritical) return false;
        if (q) {
          return (
            product.name.toLowerCase().includes(q) ||
            product.barcode.toLowerCase().includes(q)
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
  }, [enriched, quickFilter, search]);

  const needsBackupReminder = useMemo(() => {
    if (products.length === 0) return false;
    if (!lastBackupAt) return true;
    const diffDays = (Date.now() - new Date(lastBackupAt).getTime()) / (1000 * 60 * 60 * 24);
    return diffDays >= 7;
  }, [lastBackupAt, products.length]);

  return (
    <div className="space-y-4">
      {/* Today's Shift + Quick People Finder */}
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-emerald-400">
            <CalendarClock className="h-4 w-4 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider">
              {todayCapitalized} · {activeSchedule?.employeeName ?? 'Sin usuario'}
              {activeSchedule?.isPrimaryUser ? ' (Tú)' : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {selectedEmployeeName &&
              primarySchedule &&
              selectedEmployeeName !== primarySchedule.employeeName && (
                <button
                  type="button"
                  onClick={() => setSelectedEmployeeName('')}
                  className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
                >
                  Volver a mí
                </button>
              )}

            <button
              type="button"
              onClick={() => setShowPeopleFinder((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                showPeopleFinder
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-slate-600'
              }`}
            >
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              Buscar Compañero
            </button>
          </div>
        </div>

        {/* Active Person's Shift Details */}
        {activeSchedule && todayShiftDef ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div>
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
                  Hoy sin jornada laboral ({todayShiftDef.label}).
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onInspectPersonSchedule(activeSchedule.employeeName)}
              className="flex items-center gap-1 rounded-xl bg-slate-800/80 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-slate-800"
            >
              Ver mes completo
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="mt-2 flex items-center justify-between">
            <p className="text-sm text-slate-400">Sin turno asignado hoy.</p>
            {activeSchedule && (
              <button
                type="button"
                onClick={() => onInspectPersonSchedule(activeSchedule.employeeName)}
                className="text-xs font-semibold text-emerald-400 underline"
              >
                Ver su calendario
              </button>
            )}
          </div>
        )}

        {/* Expandable Searchable People List */}
        {showPeopleFinder && (
          <div className="mt-3 border-t border-slate-800 pt-3">
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={peopleQuery}
                onChange={(e) => setPeopleQuery(e.target.value)}
                placeholder="Escribe el nombre del compañero..."
                className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
              {matchingPeople.map((person) => {
                const code = person.days[todayDateNum];
                const def = getShiftDefinition(code);
                return (
                  <div
                    key={person.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEmployeeName(person.employeeName);
                        setShowPeopleFinder(false);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-bold text-white">
                        {person.employeeName}
                        {person.isPrimaryUser && (
                          <span className="ml-1 text-[10px] text-amber-400">★ Tú</span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {def?.isWorkDay
                          ? `${def.entry} – ${def.exit} (col. ${def.breakRange})`
                          : def?.label ?? 'Sin turno hoy'}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${
                          def
                            ? def.badgeClass
                            : 'border-slate-700 bg-slate-900 text-slate-500'
                        }`}
                      >
                        {code || '—'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onInspectPersonSchedule(person.employeeName)}
                        className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold text-emerald-300"
                      >
                        Mes
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {highDemandToday && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <TrendingUp className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Turno largo o fin de semana: recuerda ir registrando cada caja que saques de bodega.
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
            💡 <strong>Respaldo semanal:</strong> Exporta un JSON para proteger tu bodega local.
          </span>
          <span className="ml-2 shrink-0 font-bold text-sky-300 underline">Respaldar</span>
        </button>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="flex items-center gap-1.5 text-slate-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-[11px] font-medium">Movidos hoy</span>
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
            <span className="text-[11px] font-medium">≤ 1 Caja</span>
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

      {/* Empty Database State vs Product List */}
      {products.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-slate-700 bg-slate-900/50 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <Package className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-white">
            Tu bodega está limpia y lista
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-400">
            No cargamos productos de relleno para no confundirte. Agrega tus productos escaneando el
            código (busca en internet si hay señal) o de forma manual.
          </p>

          <div className="mt-5 flex flex-col justify-center gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onOpenNewProduct}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-sm font-extrabold text-slate-950 active:scale-95"
            >
              <Plus className="h-4 w-4" />
              Agregar Producto
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('scanner')}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 text-sm font-bold text-white active:scale-95"
            >
              <ScanBarcode className="h-4 w-4 text-emerald-400" />
              Abrir Escáner
            </button>

            <button
              type="button"
              onClick={() => onOpenTutorial('products')}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-4 text-xs font-bold text-sky-300 hover:border-sky-500/40"
            >
              <HelpCircle className="h-4 w-4" />
              Ver tutorial
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Search + Add Product + Contextual Tutorial Button */}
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
            <button
              type="button"
              onClick={() => onOpenTutorial('counting')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:text-emerald-300"
              title="Cómo sacar de bodega"
              aria-label="Tutorial de bodega"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>

          {/* Quick Toggle Filters + Manage Bodega Link */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'to_order', label: 'Solo por pedir' },
                  { id: 'stockout', label: `Quiebres (${stats.stockouts})` },
                  { id: 'critical', label: '≤ 1 caja en bodega' },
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

            <button
              type="button"
              onClick={() => onNavigateTab('products')}
              className="text-xs font-bold text-emerald-400 hover:underline"
            >
              Administrar bodega →
            </button>
          </div>

          {/* Product Grid */}
          <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {filteredProducts.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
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
                      : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                          {product.unitsPerBox} un/cj
                        </span>
                        {product.hadStockout && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            <AlertTriangle className="h-3 w-3" />
                            Quiebre +20%
                          </span>
                        )}
                        {checkedToday && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                            Movido hoy
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 truncate text-sm font-bold text-white">{product.name}</h3>
                      <p className="font-mono text-[11px] text-slate-500">{product.barcode}</p>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="text-[10px] uppercase text-slate-500">Bodega</span>
                      <p
                        className={`text-base font-extrabold leading-tight ${
                          metrics.isCritical ? 'text-rose-400' : 'text-white'
                        }`}
                      >
                        {formatWarehouseStock(product.warehouseUnits, product.unitsPerBox)}
                      </p>
                      <span className="text-[10px] text-slate-500">
                        {product.warehouseUnits} un
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2 text-xs">
                    <span className="text-slate-400">
                      Sacado ciclo:{' '}
                      <strong className="text-slate-200">{product.pulledInCycle} un</strong>
                    </span>
                    {metrics.needsOrder ? (
                      <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300">
                        Pedir: {metrics.suggestedOrderBoxes} cj ({metrics.suggestedOrderUnits} un)
                      </span>
                    ) : (
                      <span className="text-slate-500">Bodega OK (&gt;1 cj)</span>
                    )}
                  </div>
                </button>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
