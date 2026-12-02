import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  Lock,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  closeOrderCycle,
  exportFullBackup,
  importFullBackup,
} from '../db/database';
import type { OrderHistory, Product } from '../types/models';
import {
  buildOrderItems,
  formatWhatsAppOrder,
  generateOrderCsv,
} from '../utils/inventory';

interface OrdersTabProps {
  products: Product[];
  orderHistory: OrderHistory[];
  lastBackupAt?: string;
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function OrdersTab({ products, orderHistory, lastBackupAt }: OrdersTabProps) {
  const [boxOverrides, setBoxOverrides] = useState<Record<string, number>>({});
  const [cycleNote, setCycleNote] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const orderItems = useMemo(
    () => buildOrderItems(products, boxOverrides),
    [products, boxOverrides]
  );

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, typeof orderItems>();
    for (const item of orderItems) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [orderItems]);

  const totals = useMemo(() => {
    let boxes = 0;
    let units = 0;
    for (const item of orderItems) {
      boxes += item.orderedBoxes;
      units += item.unitsPerBox > 1 ? item.orderedBoxes * item.unitsPerBox : item.suggestedOrderUnits;
    }
    return { boxes, units, products: orderItems.length };
  }, [orderItems]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  function adjustBoxes(productId: string, currentBoxes: number, delta: number) {
    setBoxOverrides((prev) => ({
      ...prev,
      [productId]: Math.max(0, currentBoxes + delta),
    }));
  }

  async function handleCopyWhatsApp() {
    const text = formatWhatsAppOrder(orderItems, { note: cycleNote });
    try {
      await navigator.clipboard.writeText(text);
      showToast('Resumen copiado para WhatsApp');
    } catch {
      // Fallback for restricted WebViews
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('Resumen copiado para WhatsApp');
    }
  }

  function handleExportCsv() {
    const csv = generateOrderCsv(orderItems);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`pedido_${stamp}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast('CSV descargado');
  }

  async function handleCloseCycle() {
    if (!confirmClose) {
      setConfirmClose(true);
      return;
    }
    setClosing(true);
    try {
      await closeOrderCycle(boxOverrides, cycleNote);
      setBoxOverrides({});
      setCycleNote('');
      setConfirmClose(false);
      showToast('Ciclo cerrado: historial guardado y contadores reiniciados');
    } finally {
      setClosing(false);
    }
  }

  async function handleExportBackup() {
    const payload = await exportFullBackup();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `respaldo_stock_turnos_${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    showToast('Respaldo JSON completo descargado');
  }

  function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result !== 'string') return;
        const confirmed = window.confirm(
          '¿Restaurar este respaldo? Reemplazará los productos, turnos e historial actuales de este teléfono.'
        );
        if (!confirmed) return;
        const res = await importFullBackup(reader.result);
        showToast(
          `Restaurado: ${res.productsCount} productos, ${res.schedulesCount} mallas`
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Archivo de respaldo inválido'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-lg">
          <span className="flex items-center gap-1.5">
            <Check className="h-4 w-4" />
            {toast}
          </span>
        </div>
      )}

      {/* Order Summary Header */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Lista de Pedido Sugerido
            </p>
            <p className="mt-1 text-2xl font-extrabold text-white">
              {totals.boxes} <span className="text-sm font-normal text-slate-400">cajas/bultos</span>
            </p>
            <p className="text-xs text-slate-400">
              {totals.products} productos · ~{totals.units} unidades totales
            </p>
          </div>
          {Object.keys(boxOverrides).length > 0 && (
            <button
              type="button"
              onClick={() => setBoxOverrides({})}
              className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>

        {/* Quick Export Actions */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-extrabold text-slate-950 active:scale-[0.98]"
          >
            <MessageCircle className="h-4 w-4" />
            Copiar WhatsApp
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-white active:scale-[0.98]"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            Exportar CSV
          </button>
        </div>
      </section>

      {/* Order List Grouped by Category */}
      {groupedByCategory.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
          <p className="text-sm font-medium text-slate-300">
            No hay productos pendientes por pedir en este ciclo.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Escanea o actualiza el stock en sala para calcular la reposición.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByCategory.map(([category, items]) => (
            <section
              key={category}
              className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90"
            >
              <div className="border-b border-slate-800 bg-slate-950/60 px-3.5 py-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {category} ({items.length})
                </h3>
              </div>

              <div className="divide-y divide-slate-800/80">
                {items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-2 px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-white">{item.name}</p>
                        {item.hadStockout && (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Venta est: <strong className="text-slate-200">{item.estimatedSales}</strong>{' '}
                        · Stock: <strong className="text-slate-200">{item.stockCurrent}</strong> ·
                        Sug: {item.suggestedOrderUnits}u
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          adjustBoxes(item.productId, item.orderedBoxes, -1)
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-200 active:bg-slate-700"
                        aria-label="Restar caja"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <div className="min-w-[54px] text-center">
                        <p className="text-sm font-extrabold text-emerald-300">
                          {item.orderedBoxes} {item.unitsPerBox > 1 ? 'cj' : 'un'}
                        </p>
                        {item.unitsPerBox > 1 && (
                          <p className="text-[10px] text-slate-500">
                            {item.orderedBoxes * item.unitsPerBox} un
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          adjustBoxes(item.productId, item.orderedBoxes, 1)
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-200 active:bg-slate-700"
                        aria-label="Sumar caja"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Cycle Close Card */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-center gap-2 text-white">
          <Lock className="h-4 w-4 text-amber-400" />
          <h3 className="text-sm font-bold">Cierre de Ciclo (Aplicar Pedido)</h3>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Guarda la foto de este pedido en el historial, fija{' '}
          <code className="text-slate-200">Stock Inicial = Stock Actual</code> y reinicia ingresos y
          quiebres para el nuevo período.
        </p>

        <input
          type="text"
          value={cycleNote}
          onChange={(e) => setCycleNote(e.target.value)}
          placeholder="Nota opcional (ej. Pedido miércoles camión jueves)"
          className="mt-3 h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
        />

        <div className="mt-3 flex gap-2">
          {confirmClose && (
            <button
              type="button"
              onClick={() => setConfirmClose(false)}
              className="h-11 rounded-xl border border-slate-700 bg-slate-800 px-4 text-xs font-bold text-slate-300"
            >
              Cancelar
            </button>
          )}
          <button
            type="button"
            disabled={closing || products.length === 0}
            onClick={handleCloseCycle}
            className={`h-11 flex-1 rounded-xl text-xs font-extrabold transition-colors disabled:opacity-40 ${
              confirmClose
                ? 'bg-amber-500 text-slate-950'
                : 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            {closing
              ? 'Cerrando ciclo...'
              : confirmClose
                ? 'Confirmar Cierre y Reiniciar Contadores'
                : 'Cerrar Ciclo / Nuevo Turno'}
          </button>
        </div>
      </section>

      {/* Total Backup JSON */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Respaldo Total del Dispositivo</h3>
          {lastBackupAt && (
            <span className="text-[11px] text-slate-400">
              Último: {new Date(lastBackupAt).toLocaleDateString('es-CL')}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Exporta o restaura productos, turnos e historial en JSON sin usar servidores.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExportBackup}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-white active:scale-[0.98]"
          >
            <Download className="h-4 w-4 text-sky-400" />
            Exportar JSON
          </button>

          <label className="flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-white active:scale-[0.98]">
            <Upload className="h-4 w-4 text-emerald-400" />
            Restaurar JSON
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </label>
        </div>
      </section>

      {/* Past Cycles History */}
      {orderHistory.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-slate-400" />
            <h3 className="text-sm font-bold text-white">
              Historial de Ciclos ({orderHistory.length})
            </h3>
          </div>

          <div className="space-y-2">
            {orderHistory.map((entry) => {
              const isOpen = expandedHistoryId === entry.id;
              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedHistoryId(isOpen ? null : entry.id)}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left"
                  >
                    <div>
                      <p className="text-xs font-bold text-white">
                        {new Date(entry.closedAt).toLocaleString('es-CL', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {entry.totalProducts} prod · {entry.totalBoxesOrdered} cajas
                        {entry.note ? ` · ${entry.note}` : ''}
                      </p>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-800 px-3 py-2 text-xs">
                      <div className="space-y-1">
                        {entry.items.map((item) => (
                          <div
                            key={item.productId}
                            className="flex items-center justify-between text-slate-300"
                          >
                            <span className="truncate pr-2">{item.name}</span>
                            <span className="shrink-0 font-mono font-bold text-emerald-300">
                              {item.orderedBoxes} cj
                            </span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const txt = formatWhatsAppOrder(entry.items, {
                            date: new Date(entry.closedAt),
                            note: entry.note,
                          });
                          await navigator.clipboard.writeText(txt);
                          showToast('Historial copiado');
                        }}
                        className="mt-2.5 flex items-center gap-1 text-[11px] font-bold text-emerald-400"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar este pedido
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
