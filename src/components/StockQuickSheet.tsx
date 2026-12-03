import { useMemo, useState } from 'react';
import { AlertTriangle, Box, Check, Delete, Edit3, PackageOpen, X } from 'lucide-react';
import { recordWarehousePull } from '../db/database';
import type { Product } from '../types/models';
import { calculateProductMetrics, formatWarehouseStock } from '../utils/inventory';

interface StockQuickSheetProps {
  product: Product;
  onClose: () => void;
  onSaved: () => void;
  onEditFull: (product: Product) => void;
}

type SheetTab = 'pull' | 'adjust';
type PullMethod = 'full_box' | 'used' | 'leftover';

export function StockQuickSheet({
  product,
  onClose,
  onSaved,
  onEditFull,
}: StockQuickSheetProps) {
  const safePerBox = Math.max(1, product.unitsPerBox || 1);

  const [sheetTab, setSheetTab] = useState<SheetTab>('pull');
  const [pullMethod, setPullMethod] = useState<PullMethod>('full_box');
  const [boxesCount, setBoxesCount] = useState<number>(1);
  const [digits, setDigits] = useState<string>(
    sheetTab === 'adjust' ? String(product.warehouseUnits) : '0'
  );
  const [hadStockout, setHadStockout] = useState<boolean>(product.hadStockout);
  const [saving, setSaving] = useState(false);

  const numericInput = Math.max(0, Number.parseInt(digits || '0', 10) || 0);

  // Units actually used / placed on shelf from this pull
  const computedUsedUnits = useMemo(() => {
    if (sheetTab !== 'pull') return 0;
    if (pullMethod === 'full_box') {
      return boxesCount * safePerBox;
    }
    if (pullMethod === 'used') {
      return numericInput;
    }
    // leftover from 1 box (if user enters > safePerBox, clamp used to >= 0)
    return Math.max(0, safePerBox - numericInput);
  }, [sheetTab, pullMethod, boxesCount, safePerBox, numericInput]);

  const previewProduct: Product = useMemo(() => {
    if (sheetTab === 'pull') {
      return {
        ...product,
        warehouseUnits: Math.max(0, product.warehouseUnits - computedUsedUnits),
        pulledInCycle: product.pulledInCycle + computedUsedUnits,
        hadStockout,
      };
    }
    return {
      ...product,
      warehouseUnits: numericInput,
      hadStockout,
    };
  }, [product, sheetTab, computedUsedUnits, numericInput, hadStockout]);

  const previewMetrics = useMemo(
    () => calculateProductMetrics(previewProduct),
    [previewProduct]
  );

  function switchSheetTab(next: SheetTab) {
    setSheetTab(next);
    if (next === 'adjust') {
      setDigits(String(product.warehouseUnits));
    } else {
      setDigits('0');
    }
  }

  function switchPullMethod(next: PullMethod) {
    setPullMethod(next);
    setDigits('0');
  }

  function appendDigit(d: string) {
    setDigits((prev) => {
      if (prev === '0') return d;
      if (prev.length >= 4) return prev;
      return prev + d;
    });
  }

  function backspace() {
    setDigits((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  }

  async function handleSave() {
    setSaving(true);
    try {
      if (sheetTab === 'pull') {
        await recordWarehousePull(product.id, {
          usedUnits: computedUsedUnits,
          hadStockout,
        });
      } else {
        await recordWarehousePull(product.id, {
          setWarehouseUnits: numericInput,
          hadStockout,
        });
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  const showKeypad = sheetTab === 'adjust' || pullMethod !== 'full_box';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-800 bg-slate-900 p-4 sm:rounded-3xl safe-sheet-bottom">
        {/* Header */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                {safePerBox} un/caja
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
              aria-label="Editar producto"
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

        {/* Main Action Switch: Pull from Warehouse vs Adjust Warehouse */}
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => switchSheetTab('pull')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
              sheetTab === 'pull'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PackageOpen className="h-3.5 w-3.5" />
            Sacar de Bodega
          </button>
          <button
            type="button"
            onClick={() => switchSheetTab('adjust')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
              sheetTab === 'adjust'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            Ajustar Bodega
          </button>
        </div>

        {/* Pull Method Selector */}
        {sheetTab === 'pull' && (
          <div className="mb-3 space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => switchPullMethod('full_box')}
                className={`rounded-xl border px-2 py-2.5 text-center text-xs font-bold transition-colors ${
                  pullMethod === 'full_box'
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                Caja Entera
              </button>
              <button
                type="button"
                onClick={() => switchPullMethod('used')}
                className={`rounded-xl border px-2 py-2.5 text-center text-xs font-bold transition-colors ${
                  pullMethod === 'used'
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                Usé (unid.)
              </button>
              <button
                type="button"
                onClick={() => switchPullMethod('leftover')}
                className={`rounded-xl border px-2 py-2.5 text-center text-xs font-bold transition-colors ${
                  pullMethod === 'leftover'
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                Me Sobró
              </button>
            </div>

            {pullMethod === 'full_box' && (
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setBoxesCount(n)}
                    className={`rounded-xl border py-3 text-center transition-all active:scale-95 ${
                      boxesCount === n
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : 'border-slate-800 bg-slate-950 text-white'
                    }`}
                  >
                    <p className="text-base font-extrabold">{n} cj</p>
                    <p className="text-[10px] opacity-80">{n * safePerBox} un</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live Calculation Summary Box */}
        <div className="mb-3 rounded-2xl border border-slate-800 bg-slate-950 p-3">
          {sheetTab === 'pull' ? (
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-400">
                  {pullMethod === 'full_box'
                    ? `Sacas ${boxesCount} caja(s) entera(s)`
                    : pullMethod === 'used'
                      ? `Usaste ${numericInput} un (sobran ${Math.max(0, safePerBox - numericInput)} de la caja)`
                      : `De 1 caja (${safePerBox} un) te sobraron ${numericInput}`}
                </span>
                <p className="text-xs font-semibold text-emerald-400">
                  Se descuentan {computedUsedUnits} un de bodega
                </p>
              </div>
              <span className="font-mono text-2xl font-extrabold text-white">
                -{computedUsedUnits} <span className="text-xs font-normal text-slate-400">un</span>
              </span>
            </div>
          ) : (
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-slate-400">
                Nuevo total en bodega (antes: {product.warehouseUnits} un)
              </span>
              <span className="font-mono text-3xl font-extrabold text-white">
                {numericInput} <span className="text-sm font-normal text-slate-400">un</span>
              </span>
            </div>
          )}

          <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2 text-center">
            <div>
              <p className="text-[10px] uppercase text-slate-500">Queda Bodega</p>
              <p
                className={`text-sm font-bold ${
                  previewMetrics.isCritical ? 'text-rose-400' : 'text-white'
                }`}
              >
                {formatWarehouseStock(previewProduct.warehouseUnits, safePerBox)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-slate-500">Sacado Ciclo</p>
              <p className="text-sm font-bold text-slate-200">{previewProduct.pulledInCycle} un</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-slate-500">Pedido Sug.</p>
              <p className="text-sm font-bold text-emerald-300">
                {previewMetrics.suggestedOrderBoxes} cj
              </p>
            </div>
          </div>

          {sheetTab === 'pull' && computedUsedUnits > product.warehouseUnits && (
            <p className="mt-2 text-center text-[11px] text-amber-300">
              Nota: bodega tenía {product.warehouseUnits} un; quedará en 0 (marca quiebre si se
              agotó).
            </p>
          )}
        </div>

        {/* Stockout Toggle */}
        <button
          type="button"
          onClick={() => setHadStockout((v) => !v)}
          className={`mb-3 flex w-full items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-colors ${
            hadStockout
              ? 'border-amber-500/70 bg-amber-500/20 text-amber-300'
              : 'border-slate-800 bg-slate-950 text-slate-400'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          {hadStockout ? 'Quiebre en Bodega (+20%)' : 'Marcar Quiebre en Bodega (+20%)'}
        </button>

        {/* Numeric Keypad when entering used/leftover/adjust */}
        {showKeypad && (
          <div className="mb-3 grid grid-cols-3 gap-2">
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
        )}

        {/* Save Button */}
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-base font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 active:scale-[0.99] disabled:opacity-50"
        >
          <Check className="h-5 w-5" />
          {saving
            ? 'Guardando...'
            : sheetTab === 'pull'
              ? 'Confirmar Salida de Bodega'
              : 'Guardar Stock en Bodega'}
        </button>
      </div>
    </div>
  );
}
