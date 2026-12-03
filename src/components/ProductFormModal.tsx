import { useEffect, useState } from 'react';
import { Check, Globe, Loader2, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import { db, upsertProduct } from '../db/database';
import type { Product } from '../types/models';
import { lookupBarcodeOnline, type OnlineProductInfo } from '../utils/barcodeLookup';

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
  const [unitsPerBox, setUnitsPerBox] = useState(String(initialProduct?.unitsPerBox ?? 12));

  // For new products, allow entering initial warehouse stock in boxes or units
  const [stockInputUnit, setStockInputUnit] = useState<'boxes' | 'units'>('boxes');
  const [warehouseInput, setWarehouseInput] = useState(
    isEditing ? String(initialProduct?.warehouseUnits ?? 0) : '1'
  );
  const [pulledInCycle, setPulledInCycle] = useState(
    String(initialProduct?.pulledInCycle ?? 0)
  );
  const [hadStockout, setHadStockout] = useState(initialProduct?.hadStockout ?? false);

  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<OnlineProductInfo | null>(null);
  const [lookupStatus, setLookupStatus] = useState<'idle' | 'found' | 'not_found'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const parsedUnitsPerBox = Math.max(1, Math.floor(Number(unitsPerBox) || 1));
  const parsedWarehouseValue = Math.max(0, Math.floor(Number(warehouseInput) || 0));
  const totalWarehouseUnits = isEditing
    ? parsedWarehouseValue
    : stockInputUnit === 'boxes'
      ? parsedWarehouseValue * parsedUnitsPerBox
      : parsedWarehouseValue;

  async function runOnlineLookup(codeToSearch: string) {
    const clean = codeToSearch.trim();
    if (clean.length < 6) return;
    setLookupLoading(true);
    setLookupResult(null);
    setLookupStatus('idle');
    try {
      const info = await lookupBarcodeOnline(clean);
      if (info) {
        setLookupResult(info);
        setLookupStatus('found');
      } else {
        setLookupStatus('not_found');
      }
    } finally {
      setLookupLoading(false);
    }
  }

  // Automatically query internet when opened with a new scanned/typed barcode
  useEffect(() => {
    if (!isEditing && prefilledBarcode.trim().length >= 6) {
      void runOnlineLookup(prefilledBarcode);
    }
  }, [isEditing, prefilledBarcode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const saved = await upsertProduct({
        id: initialProduct?.id,
        barcode,
        name,
        unitsPerBox: parsedUnitsPerBox,
        warehouseUnits: totalWarehouseUnits,
        pulledInCycle: isEditing ? Math.max(0, Math.floor(Number(pulledInCycle) || 0)) : 0,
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-800 bg-slate-900 p-5 sm:rounded-3xl safe-sheet-bottom">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">
              {isEditing ? 'Editar Producto' : 'Nuevo Producto'}
            </h2>
            <p className="text-xs text-slate-400">
              {isEditing
                ? 'Actualiza código, formato de caja o bodega'
                : 'Registra el producto una vez y úsalo offline siempre'}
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
          {/* Barcode + Online Lookup Trigger */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Código de Barras *
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                required
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Ej. 7801620005019"
                className="h-11 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={lookupLoading || barcode.trim().length < 6}
                onClick={() => void runOnlineLookup(barcode)}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-sky-300 hover:bg-slate-700 disabled:opacity-40"
              >
                {lookupLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Buscar
              </button>
            </div>
          </div>

          {/* Online Lookup Preview Card */}
          {lookupLoading && (
            <div className="flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2.5 text-xs text-sky-200">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span>Buscando código en catálogo online...</span>
            </div>
          )}

          {!lookupLoading && lookupStatus === 'found' && lookupResult && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                <Globe className="h-3.5 w-3.5" />
                Encontrado en {lookupResult.source}
              </div>
              <p className="mt-1 text-sm font-bold text-white">{lookupResult.name}</p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setName(lookupResult.name);
                    setLookupStatus('idle');
                  }}
                  className="flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-500 text-xs font-extrabold text-slate-950"
                >
                  <Check className="h-3.5 w-3.5" />
                  Usar esta info
                </button>
                <button
                  type="button"
                  onClick={() => setLookupStatus('idle')}
                  className="h-9 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-300"
                >
                  Escribir manual
                </button>
              </div>
            </div>
          )}

          {!lookupLoading && lookupStatus === 'not_found' && (
            <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-400">
              No apareció en el catálogo online (o estás sin señal). Escribe el nombre abajo y
              quedará guardado offline.
            </div>
          )}

          {/* Product Name */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Nombre del Producto *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Coca-Cola 1.5L / Cloro 1L"
              className="h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Units Per Box */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              ¿Cuántas unidades trae la caja/fardo? *
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={unitsPerBox}
                onChange={(e) => setUnitsPerBox(e.target.value)}
                className="h-11 w-28 rounded-xl border border-slate-700 bg-slate-950 px-3.5 font-bold text-white focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex flex-1 gap-1.5">
                {[1, 6, 12, 24].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setUnitsPerBox(String(preset))}
                    className={`h-11 flex-1 rounded-xl border text-xs font-bold transition-colors ${
                      parsedUnitsPerBox === preset
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                        : 'border-slate-800 bg-slate-950 text-slate-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Warehouse Stock */}
          {!isEditing ? (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">
                  Stock actual en Bodega
                </label>
                <div className="flex rounded-lg bg-slate-950 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setStockInputUnit('boxes')}
                    className={`rounded-md px-2.5 py-1 ${
                      stockInputUnit === 'boxes'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400'
                    }`}
                  >
                    En Cajas
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockInputUnit('units')}
                    className={`rounded-md px-2.5 py-1 ${
                      stockInputUnit === 'units'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400'
                    }`}
                  >
                    En Unidades
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={warehouseInput}
                  onChange={(e) => setWarehouseInput(e.target.value)}
                  className="h-11 w-32 rounded-xl border border-emerald-500/50 bg-slate-950 px-3.5 font-bold text-emerald-300 focus:border-emerald-400 focus:outline-none"
                />
                <span className="text-xs text-slate-400">
                  Total en bodega: <strong className="text-white">{totalWarehouseUnits} un</strong>
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Bodega Actual (unidades)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={warehouseInput}
                  onChange={(e) => setWarehouseInput(e.target.value)}
                  className="h-11 w-full rounded-xl border border-emerald-500/50 bg-slate-950 px-3.5 font-bold text-emerald-300 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Sacado este ciclo (un)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={pulledInCycle}
                  onChange={(e) => setPulledInCycle(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Fixed 1-Box Safety Minimum Info */}
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Mínimo de seguridad fijo: <strong className="text-white">1 caja</strong> (
              {parsedUnitsPerBox} un) siempre en bodega.
            </span>
          </div>

          {isEditing && (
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
                <p className="text-sm font-semibold">Sin stock en bodega (Quiebre)</p>
                <p className="text-xs opacity-75">Aplica +20% sugerido en próximo pedido</p>
              </div>
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  hadStockout ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {hadStockout ? 'SÍ' : 'NO'}
              </span>
            </button>
          )}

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
