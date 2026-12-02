import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Delete, Edit3, PackagePlus, X } from 'lucide-react';
import { updateProductStock } from '../db/database';
import type { Product } from '../types/models';
import { calculateProductMetrics } from '../utils/inventory';

interface StockQuickSheetProps {
  product: Product;
  onClose: () => void;
  onSaved: () => void;
  onEditFull: (product: Product) => void;
}

type InputMode = 'count' | 'incoming';

export function StockQuickSheet({
  product,
  onClose,
  onSaved,
  onEditFull,
}: StockQuickSheetProps) {
  const [mode, setMode] = useState<InputMode>('count');
  const [digits, setDigits] = useState<string>(String(product.stockCurrent));
  const [hadStockout, setHadStockout] = useState<boolean>(product.hadStockout);
  const [saving, setSaving] = useState(false);

  const numericValue = Math.max(0, Number.parseInt(digits || '0', 10) || 0);

  const previewMetrics = useMemo(() => {
    const simulated: Product =
      mode === 'count'
        ? { ...product, stockCurrent: numericValue, hadStockout }
        : {
            ...product,
            stockIncoming: product.stockIncoming + numericValue,
            hadStockout,
          };
    return calculateProductMetrics(simulated);
  }, [product, mode, numericValue, hadStockout]);

  function handleModeChange(next: InputMode) {
    setMode(next);
    setDigits(next === 'count' ? String(product.stockCurrent) : '0');
  }

  function appendDigit(d: string) {
    setDigits((prev) => {
      if (prev === '0') return d;
      if (prev.length >= 5) return prev;
      return prev + d;
    });
  }

  function addQuick(amount: number) {
    setDigits(String(Math.max(0, numericValue + amount)));
  }

  function backspace() {
    setDigits((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  }

  async function handleSave() {
    setSaving(true);
    try {
      if (mode === 'count') {
        await updateProductStock(product.id, {
          stockCurrent: numericValue,
          hadStockout,
        });
      } else {
        await updateProductStock(product.id, {
          addIncoming: numericValue,
          hadStockout,
        });
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-t-3xl border-t border-slate-800 bg-slate-900 p-4 safe-sheet-bottom">
        {/* Header */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                {product.category}
              </span>
              <span className="font-mono text-[11px] text-slate-400">{product.barcode}</span>
            </div>
            <h2 className="mt-1 truncate text-base font-bold text-white">{product.name}</h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEditFull(product)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700"
              aria-label="Editar ficha completa"
            >
              <Edit3 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700"
              aria-label="Cerrar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => handleModeChange('count')}
            className={`rounded-lg py-2 text-xs font-bold transition-colors ${
              mode === 'count'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Conteo Stock Actual
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('incoming')}
            className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-bold transition-colors ${
              mode === 'incoming'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PackagePlus className="h-3.5 w-3.5" />
            Sumar Ingreso
          </button>
        </div>

        {/* Display + Live Formula Preview */}
        <div className="mb-3 rounded-2xl border border-slate-800 bg-slate-950 p-3">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-slate-400">
              {mode === 'count'
                ? `Nuevo stock (antes: ${product.stockCurrent})`
                : `Sumar a ingresos (actual: ${product.stockIncoming})`}
            </span>
            <span className="font-mono text-3xl font-extrabold tracking-tight text-white">
              {mode === 'incoming' ? `+${numericValue}` : numericValue}
              <span className="ml-1 text-sm font-normal text-slate-400">un</span>
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2 text-center">
            <div>
              <p className="text-[10px] uppercase text-slate-500">Venta Est.</p>
              <p className="text-sm font-bold text-slate-200">{previewMetrics.estimatedSales} un</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-slate-500">Pedir Unid.</p>
              <p className="text-sm font-bold text-emerald-400">
                {previewMetrics.suggestedOrderUnits} un
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-slate-500">
                Cajas ({product.unitsPerBox}u)
              </p>
              <p className="text-sm font-bold text-emerald-300">
                {previewMetrics.suggestedOrderBoxes} cj
              </p>
            </div>
          </div>

          {previewMetrics.hasCountSurplus && (
            <p className="mt-2 text-center text-[11px] text-amber-300">
              Aviso: el conteo supera Inicial + Ingresos ({product.stockInitial + product.stockIncoming}).
            </p>
          )}
        </div>

        {/* Stockout Toggle + Quick Box Multipliers */}
        <div className="mb-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setHadStockout((v) => !v)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-colors ${
              hadStockout
                ? 'border-amber-500/70 bg-amber-500/20 text-amber-300'
                : 'border-slate-800 bg-slate-950 text-slate-400'
            }`}
          >
            <AlertTriangle className="h-4 w-4" />
            {hadStockout ? 'Quiebre (+20%)' : 'Marcar Quiebre'}
          </button>

          {product.unitsPerBox > 1 && (
            <button
              type="button"
              onClick={() => addQuick(product.unitsPerBox)}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-200 active:scale-95"
            >
              +{product.unitsPerBox} (1 cj)
            </button>
          )}

          <button
            type="button"
            onClick={() => addQuick(1)}
            className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-200 active:scale-95"
          >
            +1
          </button>
        </div>

        {/* Custom Large Numeric Keypad (no iOS keyboard zoom/coverage) */}
        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => appendDigit(digit)}
              className="h-12 rounded-xl bg-slate-800 text-xl font-bold text-white active:bg-slate-700"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setDigits('0')}
            className="h-12 rounded-xl bg-slate-800/70 text-sm font-bold text-slate-300 active:bg-slate-700"
          >
            Cero
          </button>
          <button
            type="button"
            onClick={() => appendDigit('0')}
            className="h-12 rounded-xl bg-slate-800 text-xl font-bold text-white active:bg-slate-700"
          >
            0
          </button>
          <button
            type="button"
            onClick={backspace}
            aria-label="Borrar dígito"
            className="flex h-12 items-center justify-center rounded-xl bg-slate-800/70 text-slate-200 active:bg-slate-700"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        {/* Save Button */}
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="mt-3 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-base font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 active:scale-[0.99] disabled:opacity-50"
        >
          <Check className="h-5 w-5" />
          {saving ? 'Guardando...' : 'Guardar en < 1 seg'}
        </button>
      </div>
    </div>
  );
}
