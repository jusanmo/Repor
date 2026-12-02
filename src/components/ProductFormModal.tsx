import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { DEFAULT_CATEGORIES } from '../data/shifts';
import { db, upsertProduct } from '../db/database';
import type { Product } from '../types/models';

interface ProductFormModalProps {
  initialProduct?: Product | null;
  prefilledBarcode?: string;
  onClose: () => void;
  onSaved: (product: Product) => void;
  onDeleted?: (productId: string) => void;
}

export function ProductFormModal({
  initialProduct,
  prefilledBarcode = '',
  onClose,
  onSaved,
  onDeleted,
}: ProductFormModalProps) {
  const isEditing = Boolean(initialProduct);

  const [barcode, setBarcode] = useState(initialProduct?.barcode ?? prefilledBarcode);
  const [name, setName] = useState(initialProduct?.name ?? '');
  const [category, setCategory] = useState(initialProduct?.category ?? DEFAULT_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [unitsPerBox, setUnitsPerBox] = useState(String(initialProduct?.unitsPerBox ?? 1));
  const [stockInitial, setStockInitial] = useState(String(initialProduct?.stockInitial ?? 0));
  const [stockIncoming, setStockIncoming] = useState(String(initialProduct?.stockIncoming ?? 0));
  const [stockCurrent, setStockCurrent] = useState(String(initialProduct?.stockCurrent ?? 0));
  const [stockMin, setStockMin] = useState(String(initialProduct?.stockMin ?? 6));
  const [hadStockout, setHadStockout] = useState(initialProduct?.hadStockout ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const categories = Array.from(
    new Set([...DEFAULT_CATEGORIES, ...(initialProduct?.category ? [initialProduct.category] : [])])
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const chosenCategory = category === '__custom__' ? customCategory.trim() : category;
      const saved = await upsertProduct({
        id: initialProduct?.id,
        barcode,
        name,
        category: chosenCategory || 'Abarrotes',
        unitsPerBox: Math.max(1, Number(unitsPerBox) || 1),
        stockInitial: Math.max(0, Number(stockInitial) || 0),
        stockIncoming: Math.max(0, Number(stockIncoming) || 0),
        stockCurrent: Math.max(0, Number(stockCurrent) || 0),
        stockMin: Math.max(0, Number(stockMin) || 0),
        hadStockout,
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el producto.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!initialProduct) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await db.products.delete(initialProduct.id);
    onDeleted?.(initialProduct.id);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center">
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-800 bg-slate-900 p-5 safe-sheet-bottom">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">
              {isEditing ? 'Editar Producto' : 'Nuevo Producto'}
            </h2>
            <p className="text-xs text-slate-400">
              {isEditing ? 'Actualiza ficha técnica y stock base' : 'Alta rápida para sala o bodega'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-sm text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Código de Barras / Interno *
            </label>
            <input
              type="text"
              inputMode="numeric"
              required
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Ej. 7801610001014"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Nombre del Producto *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Arroz Grado 1 1kg"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Pasillo</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white focus:border-emerald-500 focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__custom__">+ Otro pasillo...</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Unidades por Caja
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={unitsPerBox}
                onChange={(e) => setUnitsPerBox(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {category === '__custom__' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Nombre del Pasillo / Familia
              </label>
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Ej. Fiambrería"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Stock Inicial
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={stockInitial}
                onChange={(e) => setStockInitial(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Ingresos (Camión)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={stockIncoming}
                onChange={(e) => setStockIncoming(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Stock Actual (Góndola + Bod.)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={stockCurrent}
                onChange={(e) => setStockCurrent(e.target.value)}
                className="w-full rounded-xl border border-emerald-500/60 bg-slate-950 px-3.5 py-2.5 font-semibold text-emerald-300 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Stock Mínimo Seguridad
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={stockMin}
                onChange={(e) => setStockMin(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setHadStockout((v) => !v)}
            className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
              hadStockout
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-slate-950 text-slate-300'
            }`}
          >
            <div>
              <p className="text-sm font-semibold">Sufrió quiebre de stock</p>
              <p className="text-xs opacity-75">Aplica +20% sugerido sobre venta estimada</p>
            </div>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                hadStockout ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {hadStockout ? 'SÍ' : 'NO'}
            </span>
          </button>

          <div className="flex items-center gap-2 pt-2">
            {isEditing && (
              <button
                type="button"
                onClick={handleDelete}
                className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
                  confirmDelete
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : 'border-slate-700 bg-slate-800 text-rose-400 hover:bg-slate-700'
                }`}
              >
                <Trash2 className="h-4 w-4" />
                {confirmDelete ? 'Confirmar' : ''}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-12 flex-1 rounded-xl bg-emerald-500 text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/20 active:scale-[0.99] disabled:opacity-50"
            >
              {saving ? 'Guardando...' : isEditing ? 'Guardar Cambios' : 'Crear Producto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
