import { useState } from 'react';
import {
  Camera,
  Check,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { importMonthSchedules, saveSchedulePhoto } from '../db/database';
import { getDaysInMonth, parseScheduleText } from '../utils/inventory';
import {
  normalizeOcrShiftToken,
  runSchedulePhotoOcr,
  type OcrParsedRow,
} from '../utils/scheduleOcr';

interface SchedulePhotoModalProps {
  month: string;
  monthLabel: string;
  knownNames: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
  onOpenTutorial?: () => void;
}

interface EditableRow {
  id: string;
  employeeName: string;
  codesText: string;
}

function rowToCodesText(days: Record<number, string>): string {
  const maxDay = Math.max(0, ...Object.keys(days).map(Number));
  const out: string[] = [];
  for (let d = 1; d <= maxDay; d++) {
    out.push(days[d] || '-');
  }
  return out.join(' ');
}

function codesTextToDays(text: string, maxDays: number): Record<number, string> {
  const tokens = text.split(/[\s,;]+/).filter(Boolean);
  const days: Record<number, string> = {};
  for (let i = 0; i < Math.min(tokens.length, maxDays); i++) {
    const t = tokens[i];
    if (t === '-' || t === '—') continue;
    const norm = normalizeOcrShiftToken(t);
    if (norm) {
      days[i + 1] = norm;
    }
  }
  return days;
}

export function SchedulePhotoModal({
  month,
  monthLabel,
  knownNames,
  onClose,
  onSaved,
  onOpenTutorial,
}: SchedulePhotoModalProps) {
  const [mode, setMode] = useState<'photo' | 'text'>('photo');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [rawOcrText, setRawOcrText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const maxDays = getDaysInMonth(month);

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setError(null);
    setProcessing(true);
    setProgress(5);
    setStatusLabel('Leyendo archivo...');

    try {
      const res = await runSchedulePhotoOcr(file, month, knownNames, (pct, lbl) => {
        setProgress(pct);
        setStatusLabel(lbl);
      });
      setPhotoPreview(res.referenceDataUrl);
      setRawOcrText(res.rawText);

      const editable: EditableRow[] = res.rows.map((r: OcrParsedRow, idx: number) => ({
        id: `${idx}-${Date.now()}`,
        employeeName: r.employeeName,
        codesText: rowToCodesText(r.days),
      }));

      setRows(editable);
      if (editable.length === 0) {
        setError(
          'No se pudo detectar automáticamente la tabla en la foto (puedes guardar la foto de referencia igual o agregar filas abajo).'
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo procesar la foto seleccionada.'
      );
    } finally {
      setProcessing(false);
    }
  }

  function addBlankRow() {
    setRows((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        employeeName: '',
        codesText: '',
      },
    ]);
  }

  async function handleSavePhotoOnly() {
    if (!photoPreview) return;
    setSaving(true);
    try {
      await saveSchedulePhoto(month, photoPreview);
      onSaved(`Foto de respaldo guardada para ${monthLabel}`);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      if (mode === 'photo') {
        if (photoPreview) {
          await saveSchedulePhoto(month, photoPreview);
        }
        const validRows = rows
          .filter((r) => r.employeeName.trim())
          .map((r) => ({
            employeeName: r.employeeName.trim(),
            days: codesTextToDays(r.codesText, maxDays),
          }))
          .filter((r) => Object.keys(r.days).length > 0);

        if (validRows.length === 0 && !photoPreview) {
          setError('Sube una foto o agrega al menos un trabajador con turnos.');
          setSaving(false);
          return;
        }

        if (validRows.length > 0) {
          const count = await importMonthSchedules(month, validRows);
          onSaved(`Guardado: ${count} trabajador(es) y foto para ${monthLabel}`);
        } else {
          onSaved(`Foto guardada para ${monthLabel}`);
        }
        onClose();
      } else {
        const parsed = parseScheduleText(pasteText, month);
        if (parsed.length === 0) {
          setError('No se reconocieron filas válidas. Revisa el formato.');
          setSaving(false);
          return;
        }
        const count = await importMonthSchedules(month, parsed);
        onSaved(`Se cargaron ${count} trabajador(es) para ${monthLabel}`);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la malla.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl border border-slate-800 bg-slate-900 sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base font-extrabold text-white">
              Subir Horario — {monthLabel}
            </h2>
            <p className="text-xs text-slate-400">
              Sube la foto de la hoja impresa para leer los turnos y guardarla offline
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {onOpenTutorial && (
              <button
                type="button"
                onClick={onOpenTutorial}
                className="flex h-9 items-center gap-1 rounded-full bg-slate-800 px-3 text-xs font-semibold text-emerald-300 hover:bg-slate-700"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Ayuda
              </button>
            )}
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
        <div className="border-b border-slate-800 px-5 py-2.5">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setMode('photo')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                mode === 'photo'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Desde Foto (Recomendado)
            </button>
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                mode === 'text'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Pegar Texto / JSON
            </button>
          </div>
        </div>

        {/* Body */}
        <form onSubmit={handleSaveAll} className="flex-1 space-y-4 overflow-y-auto p-5 safe-sheet-bottom">
          {mode === 'photo' ? (
            <>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-500/50 bg-emerald-500/10 px-4 py-4 text-sm font-bold text-emerald-300 transition-colors hover:bg-emerald-500/15">
                  <ImageIcon className="h-5 w-5" />
                  <span>{photoPreview ? 'Cambiar Foto de la Malla' : 'Elegir Foto / Imagen'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelected}
                    className="hidden"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-950 px-4 py-4 text-sm font-bold text-slate-200 transition-colors hover:border-slate-500">
                  <Camera className="h-5 w-5 text-sky-400" />
                  <span>Tomar Foto con Cámara</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoSelected}
                    className="hidden"
                  />
                </label>
              </div>

              {processing && (
                <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                      {statusLabel || 'Procesando imagen...'}
                    </span>
                    <span>{progress}%</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  {error}
                </div>
              )}

              {photoPreview && (
                <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-950 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300">
                      Vista previa (se guardará offline)
                    </span>
                    <button
                      type="button"
                      onClick={handleSavePhotoOnly}
                      disabled={saving}
                      className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-slate-700"
                    >
                      Guardar solo foto
                    </button>
                  </div>
                  <img
                    src={photoPreview}
                    alt="Malla de turnos subida"
                    className="max-h-56 w-full rounded-xl object-contain bg-black"
                  />
                  {rawOcrText && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowRawText((v) => !v)}
                        className="text-[11px] font-semibold text-slate-400 underline"
                      >
                        {showRawText ? 'Ocultar texto leído por OCR' : 'Ver texto crudo leído por OCR'}
                      </button>
                      {showRawText && (
                        <pre className="mt-2 max-h-32 overflow-auto rounded-lg bg-slate-900 p-2 font-mono text-[10px] text-slate-300">
                          {rawOcrText}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Editable Detected Rows */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Turnos detectados ({rows.length})
                  </h3>
                  <button
                    type="button"
                    onClick={addBlankRow}
                    className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-bold text-emerald-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar fila
                  </button>
                </div>

                {rows.length === 0 && !processing && (
                  <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                    Al subir una foto aparecerán aquí las filas detectadas para revisar antes de
                    guardar.
                  </p>
                )}

                {rows.map((row) => (
                  <div
                    key={row.id}
                    className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={row.employeeName}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id ? { ...r, employeeName: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Nombre del trabajador"
                        className="h-9 flex-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                        className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-rose-400 hover:bg-slate-800"
                        aria-label="Eliminar fila"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={row.codesText}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r) =>
                            r.id === row.id ? { ...r, codesText: e.target.value } : r
                          )
                        )
                      }
                      placeholder="Códigos día 1 al 31 separados por espacio (ej: L A A 2 B1 ...)"
                      className="h-9 w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 font-mono text-xs text-emerald-300 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Si tienes la malla en texto o JSON, pégala aquí (ej.{' '}
                <code className="text-slate-200">Julio Sanchez,2,2,L,B1...</code>).
              </p>
              <textarea
                rows={6}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={'Julio Sanchez,2,2,L,B1,B1,L,A\nCatalina Mardones,L,A,A,A,A,D,2'}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
              />
              {error && (
                <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {error}
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || processing}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 disabled:opacity-45"
          >
            <Check className="h-5 w-5" />
            {saving ? 'Guardando...' : 'Guardar en este dispositivo'}
          </button>
        </form>
      </div>
    </div>
  );
}
