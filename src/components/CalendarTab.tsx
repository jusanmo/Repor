import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Star,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  SHIFT_CODES,
  SHIFT_DEFINITIONS,
  formatMonthKey,
  getShiftDefinition,
} from '../data/shifts';
import {
  importMonthSchedules,
  setPrimaryScheduleUser,
  updateShiftCell,
} from '../db/database';
import type { EmployeeSchedule } from '../types/models';
import { getDaysInMonth, parseScheduleText } from '../utils/inventory';

interface CalendarTabProps {
  schedules: EmployeeSchedule[];
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return formatMonthKey(d);
}

function formatMonthTitle(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  const formatted = d.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function CalendarTab({ schedules }: CalendarTabProps) {
  const today = new Date();
  const [month, setMonth] = useState<string>(() => formatMonthKey(today));
  const [selectedDay, setSelectedDay] = useState<number>(() => today.getDate());
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [newEmployeeName, setNewEmployeeName] = useState('');
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const monthSchedules = useMemo(
    () => schedules.filter((s) => s.month === month),
    [schedules, month]
  );

  const activeEmployee = useMemo(() => {
    if (selectedEmployeeId) {
      const found = monthSchedules.find((s) => s.id === selectedEmployeeId);
      if (found) return found;
    }
    return monthSchedules.find((s) => s.isPrimaryUser) ?? monthSchedules[0] ?? null;
  }, [monthSchedules, selectedEmployeeId]);

  const daysInMonth = getDaysInMonth(month);
  const clampedSelectedDay = Math.min(selectedDay, daysInMonth);

  const leadingEmptyDays = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const firstDayJs = new Date(y, m - 1, 1).getDay(); // 0=Sun..6=Sat
    return (firstDayJs + 6) % 7; // Convert to Monday-first (0=Mon..6=Sun)
  }, [month]);

  const selectedDayShiftCode = activeEmployee?.days?.[clampedSelectedDay];
  const selectedDayShiftDef = getShiftDefinition(selectedDayShiftCode);

  const isCurrentMonth = month === formatMonthKey(today);

  async function handleAddEmployee(e: React.FormEvent) {
    e.preventDefault();
    const clean = newEmployeeName.trim();
    if (!clean) return;
    await importMonthSchedules(month, [{ employeeName: clean, days: {} }]);
    setNewEmployeeName('');
    setShowAddEmployee(false);
  }

  async function handleImportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setImportFeedback(null);
    try {
      const parsed = parseScheduleText(importText, month);
      if (parsed.length === 0) {
        setImportFeedback('No se reconocieron filas válidas. Revisa el formato.');
        return;
      }
      const count = await importMonthSchedules(month, parsed);
      setImportFeedback(`Se cargaron ${count} trabajador(es) para ${formatMonthTitle(month)}.`);
      setImportText('');
      setTimeout(() => {
        setShowImportModal(false);
        setImportFeedback(null);
      }, 900);
    } catch (err) {
      setImportFeedback(
        err instanceof Error ? err.message : 'Error al procesar el archivo o texto.'
      );
    }
  }

  function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-4">
      {/* Month Header + Actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[130px] text-center text-sm font-bold text-white">
            {formatMonthTitle(month)}
          </span>
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
            aria-label="Mes siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowAddEmployee((v) => !v)}
            className="flex h-10 items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200"
            title="Agregar trabajador"
          >
            <UserPlus className="h-4 w-4 text-emerald-400" />
          </button>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-slate-800 px-3 text-xs font-bold text-white hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5 text-emerald-400" />
            Importar
          </button>
        </div>
      </div>

      {/* Add Employee Inline Form */}
      {showAddEmployee && (
        <form
          onSubmit={handleAddEmployee}
          className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 p-3"
        >
          <input
            type="text"
            required
            value={newEmployeeName}
            onChange={(e) => setNewEmployeeName(e.target.value)}
            placeholder="Nombre del trabajador..."
            className="h-10 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            className="h-10 rounded-xl bg-emerald-500 px-3.5 text-xs font-bold text-slate-950"
          >
            Agregar
          </button>
        </form>
      )}

      {/* Employee Selector */}
      {monthSchedules.length > 0 ? (
        <div className="flex items-center gap-2">
          <select
            aria-label="Seleccionar trabajador"
            value={activeEmployee?.id ?? ''}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            className="h-11 flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 font-semibold text-white focus:border-emerald-500 focus:outline-none"
          >
            {monthSchedules.map((s) => (
              <option key={s.id} value={s.id}>
                {s.employeeName} {s.isPrimaryUser ? '★ (Principal)' : ''}
              </option>
            ))}
          </select>

          {activeEmployee && (
            <button
              type="button"
              onClick={() => setPrimaryScheduleUser(activeEmployee.employeeName)}
              className={`flex h-11 items-center gap-1 rounded-xl border px-3 text-xs font-bold transition-colors ${
                activeEmployee.isPrimaryUser
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-slate-800 bg-slate-900 text-slate-400'
              }`}
              title="Marcar como mi turno principal"
            >
              <Star
                className={`h-4 w-4 ${activeEmployee.isPrimaryUser ? 'fill-amber-400' : ''}`}
              />
              <span className="hidden sm:inline">Principal</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-6 text-center">
          <p className="text-sm text-slate-400">
            No hay malla cargada para {formatMonthTitle(month)}.
          </p>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="mt-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
          >
            Importar CSV / JSON
          </button>
        </div>
      )}

      {/* Monthly Calendar Grid */}
      {activeEmployee && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
            {WEEKDAYS.map((wd) => (
              <div key={wd}>{wd}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: leadingEmptyDays }).map((_, i) => (
              <div key={`empty-${i}`} className="h-12 rounded-xl bg-slate-950/30" />
            ))}

            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((dayNum) => {
              const code = activeEmployee.days?.[dayNum];
              const def = getShiftDefinition(code);
              const isToday = isCurrentMonth && dayNum === today.getDate();
              const isSelected = dayNum === clampedSelectedDay;

              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => setSelectedDay(dayNum)}
                  className={`flex h-12 flex-col items-center justify-center rounded-xl border text-center transition-all active:scale-95 ${
                    def ? def.badgeClass : 'border-slate-800 bg-slate-950/60 text-slate-500'
                  } ${isSelected ? 'ring-2 ring-white' : ''} ${
                    isToday && !isSelected ? 'ring-2 ring-emerald-400/70' : ''
                  }`}
                >
                  <span className="text-[10px] leading-none opacity-80">{dayNum}</span>
                  <span className="mt-0.5 text-xs font-extrabold leading-none">
                    {code || '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Selected Day Detail + Quick Tap Edit */}
      {activeEmployee && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Día {clampedSelectedDay} · {activeEmployee.employeeName}
              </p>
              {selectedDayShiftDef ? (
                <div className="mt-1">
                  <p className="text-base font-bold text-white">
                    {selectedDayShiftDef.label}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      ({selectedDayShiftDef.hoursLabel})
                    </span>
                  </p>
                  {selectedDayShiftDef.isWorkDay ? (
                    <p className="mt-0.5 text-xs text-slate-300">
                      Ingreso {selectedDayShiftDef.entry} · Colación{' '}
                      {selectedDayShiftDef.breakRange} · Salida {selectedDayShiftDef.exit}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-emerald-300">Día sin turno laboral</p>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-sm text-slate-400">Sin turno asignado</p>
              )}
            </div>
          </div>

          <div className="mt-3 border-t border-slate-800 pt-3">
            <p className="mb-2 text-[11px] font-medium text-slate-400">
              Toca un código para cambiar este día:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SHIFT_CODES.map((code) => {
                const def = SHIFT_DEFINITIONS[code];
                const isActive = selectedDayShiftCode === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => updateShiftCell(activeEmployee.id, clampedSelectedDay, code)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-transform active:scale-95 ${
                      def.badgeClass
                    } ${isActive ? 'ring-2 ring-white' : 'opacity-80 hover:opacity-100'}`}
                  >
                    {code}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => updateShiftCell(activeEmployee.id, clampedSelectedDay, '')}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-300"
              >
                Limpiar
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Who Works on Selected Day */}
      {monthSchedules.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="mb-2.5 flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">
              Quién trabaja el día {clampedSelectedDay}
            </h3>
          </div>
          <div className="space-y-2">
            {monthSchedules.map((sched) => {
              const code = sched.days?.[clampedSelectedDay];
              const def = getShiftDefinition(code);
              return (
                <div
                  key={sched.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-200">
                      {sched.employeeName}
                      {sched.isPrimaryUser && (
                        <span className="ml-1.5 text-[10px] text-amber-400">★ Tú</span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {def?.isWorkDay
                        ? `${def.entry} – ${def.exit} (col. ${def.breakRange})`
                        : def?.label ?? 'Sin asignar'}
                    </p>
                  </div>
                  <span
                    className={`ml-2 shrink-0 rounded-lg border px-2.5 py-1 text-xs font-extrabold ${
                      def ? def.badgeClass : 'border-slate-700 bg-slate-800 text-slate-400'
                    }`}
                  >
                    {code || '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Import Schedule Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-slate-800 bg-slate-900 p-5 safe-sheet-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                Importar Malla ({formatMonthTitle(month)})
              </h2>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-3 text-xs text-slate-400">
              Pega filas desde Excel/CSV (<code className="text-slate-200">Nombre,2,2,L,B1...</code>
              ) o JSON, o selecciona un archivo.
            </p>

            <form onSubmit={handleImportSubmit} className="space-y-3">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950 py-2.5 text-xs font-semibold text-emerald-400 hover:border-emerald-500">
                <Upload className="h-4 w-4" />
                Elegir archivo .csv o .json
                <input
                  type="file"
                  accept=".csv,.txt,.json"
                  onChange={handleFileImport}
                  className="hidden"
                />
              </label>

              <textarea
                rows={5}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={'Ejemplo:\nJulio Sánchez,2,2,L,B1,C1,2,L\nCatalina Mardones,A,B1,C1,L,2,C3,A'}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
              />

              {importFeedback && (
                <p className="rounded-lg bg-slate-800 px-3 py-2 text-xs text-emerald-300">
                  {importFeedback}
                </p>
              )}

              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-emerald-500 text-sm font-bold text-slate-950"
              >
                Cargar Malla en el Dispositivo
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
