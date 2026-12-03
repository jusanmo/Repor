import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Edit3,
  HelpCircle,
  Package,
  PackageOpen,
  Plus,
  ScanBarcode,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { db } from '../db/database';
import type { AppTab, Product } from '../types/models';
import { calculateProductMetrics, formatWarehouseStock } from '../utils/inventory';
import type { TutorialTopicId } from './TutorialModal';

interface MyProductsTabProps {
  products: Product[];
  onSelectPull: (product: Product) => void;
  onEditProduct: (product: Product) => void;
  onOpenNewProduct: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenTutorial: (topic: TutorialTopicId) => void;
}

export function MyProductsTab({
  products,
  onSelectPull,
  onEditProduct,
  onOpenNewProduct,
  onNavigateTab,
  onOpenTutorial,
}: MyProductsTabProps) {
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...products]
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, search]);

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleDeleteSingle(product: Product) {
    if (confirmDeleteId !== product.id) {
      setConfirmDeleteId(product.id);
      return;
    }
    await db.products.delete(product.id);
    setConfirmDeleteId(null);
    showToast(`"${product.name}" eliminado de bodega`);
  }

  async function handleDeleteSelected() {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    if (
      !window.confirm(
        `¿Quitar ${count} producto(s) de tu lista de bodega?`
      )
    ) {
      return;
    }
    await db.products.bulkDelete(Array.from(selectedIds));
    setSelectedIds(new Set());
    setSelectionMode(false);
    showToast(`${count} producto(s) eliminados`);
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-lg">
          {toast}
        </div>
      )}

      {/* Summary & Action Header */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Bodega
            </p>
            <h2 className="text-lg font-extrabold text-white">
              Mis Productos ({products.length})
            </h2>
            <p className="text-xs text-slate-400">
              Agrega, edita o quita productos que ya no se pidan
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {products.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectionMode((v) => !v);
                  setSelectedIds(new Set());
                  setConfirmDeleteId(null);
                }}
                className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                  selectionMode
                    ? 'border-rose-500 bg-rose-500/15 text-rose-300'
                    : 'border-slate-700 bg-slate-800 text-slate-200'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {selectionMode ? 'Cancelar' : 'Quitar varios'}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenNewProduct}
              className="flex h-10 items-center gap-1 rounded-xl bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950 active:scale-95"
            >
              <Plus className="h-4 w-4" />
              Nuevo
            </button>

            <button
              type="button"
              onClick={() => onOpenTutorial('products')}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-slate-300 hover:text-emerald-300"
              aria-label="Tutorial de productos"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Multi-delete bar */}
        {selectionMode && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5">
            <span className="text-xs font-semibold text-rose-200">
              {selectedIds.size} seleccionado(s)
            </span>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleDeleteSelected}
              className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-40"
            >
              Eliminar seleccionados
            </button>
          </div>
        )}
      </section>

      {products.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-slate-700 bg-slate-900/50 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <Package className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-base font-extrabold text-white">
            Aún no tienes productos en bodega
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-400">
            Escanea el código de barras o agrégalo manualmente para empezar a llevar el control.
          </p>
          <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onOpenNewProduct}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-sm font-extrabold text-slate-950"
            >
              <Plus className="h-4 w-4" />
              Agregar Producto
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('scanner')}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 text-sm font-bold text-white"
            >
              <ScanBarcode className="h-4 w-4 text-emerald-400" />
              Ir al Escáner
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar en mis productos..."
              className="h-11 w-full rounded-xl border border-slate-800 bg-slate-900 pl-9 pr-3 text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* List of Products in Bodega */}
          <div className="space-y-2.5">
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                No se encontraron productos con "{search}".
              </p>
            ) : (
              filtered.map((product) => {
                const metrics = calculateProductMetrics(product);
                const isSelected = selectedIds.has(product.id);
                const isConfirming = confirmDeleteId === product.id;

                return (
                  <div
                    key={product.id}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-rose-500 bg-rose-500/10'
                        : 'border-slate-800 bg-slate-900/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      {selectionMode && (
                        <button
                          type="button"
                          onClick={() => toggleSelected(product.id)}
                          className="mt-0.5 shrink-0 text-slate-300"
                          aria-label="Seleccionar producto"
                        >
                          {isSelected ? (
                            <CheckSquare className="h-5 w-5 text-rose-400" />
                          ) : (
                            <Square className="h-5 w-5 text-slate-500" />
                          )}
                        </button>
                      )}

                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-bold text-white">{product.name}</h3>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {product.barcode} · {product.unitsPerBox} un/caja
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`font-bold ${
                              metrics.isCritical ? 'text-rose-400' : 'text-emerald-300'
                            }`}
                          >
                            Bodega:{' '}
                            {formatWarehouseStock(product.warehouseUnits, product.unitsPerBox)} (
                            {product.warehouseUnits} un)
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-400">
                            Sacado: {product.pulledInCycle} un
                          </span>
                        </div>
                      </div>
                    </div>

                    {!selectionMode && (
                      <div className="mt-3 flex items-center gap-2 border-t border-slate-800/80 pt-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectPull(product)}
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
                        >
                          <PackageOpen className="h-3.5 w-3.5" />
                          Sacar / Ajustar
                        </button>

                        <button
                          type="button"
                          onClick={() => onEditProduct(product)}
                          className="flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDeleteSingle(product)}
                          className={`flex h-9 items-center justify-center gap-1 rounded-xl border px-3 text-xs font-bold transition-colors ${
                            isConfirming
                              ? 'border-rose-500 bg-rose-600 text-white'
                              : 'border-slate-700 bg-slate-800 text-rose-400 hover:border-rose-500/50'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {isConfirming ? 'Confirmar' : 'Borrar'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
