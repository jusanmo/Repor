import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Image as ImageIcon,
  Search,
  Star,
  Trash2,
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
  db,
  deleteSchedulePhoto,
  importMonthSchedules,
  setPrimaryScheduleUser,
  updateShiftCell,
} from '../db/database';
import type { EmployeeSchedule } from '../types/models';
import { getDaysInMonth } from '../utils/inventory';
import { SchedulePhotoModal } from './SchedulePhotoModal';

interface CalendarTabProps {
  schedules: EmployeeSchedule[];
  selectedEmployeeName: string;
  onSelectEmployeeName: (name: string) => void;
  onOpenTutorial: (topic: 'overview' | 'photo') => void;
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

export function CalendarTab({
  schedules,
  selectedEmployeeName,
  onSelectEmployeeName,
  onOpenTutorial,
}: CalendarTabProps) {
  const today = new Date();
  const [month, setMonth] = useState<string>(() => formatMonthKey(today));
  const savedPhotoMeta = useLiveQuery(
    () => db.meta.get(`schedule_photo_${month}`),
    [month]
  );
  const savedPhotoUrl = savedPhotoMeta?.value;
  const [selectedDay, setSelectedDay] = useState<number>(() => today.getDate());
  const [peopleSearch, setPeopleSearch] = useState('');
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [showSavedPhotoViewer, setShowSavedPhotoViewer] = useState(false);
  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [newEmployeeName, setNewEmployeeName] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const monthSchedules = useMemo(
    () => schedules.filter((s) => s.month === month),
    [schedules, month]
  );

  const filteredPeople = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    const sorted = [...monthSchedules].sort((a, b) => {
      if (a.isPrimaryUser !== b.isPrimaryUser) return a.isPrimaryUser ? -1 : 1;
      return a.employeeName.localeCompare(b.employeeName);
    });
    if (!q) return sorted;
    return sorted.filter((s) => s.employeeName.toLowerCase().includes(q));
  }, [monthSchedules, peopleSearch]);

  const activeEmployee = useMemo(() => {
    if (selectedEmployeeName) {
      const found = monthSchedules.find(
        (s) => s.employeeName.toLowerCase() === selectedEmployeeName.toLowerCase()
      );
      if (found) return found;
    }
    return monthSchedules.find((s) => s.isPrimaryUser) ?? monthSchedules[0] ?? null;
  }, [monthSchedules, selectedEmployeeName]);

  const daysInMonth = getDaysInMonth(month);
  const clampedSelectedDay = Math.min(selectedDay, daysInMonth);

  const leadingEmptyDays = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const firstDayJs = new Date(y, m - 1, 1).getDay();
    return (firstDayJs + 6) % 7;
  }, [month]);

  const selectedDayShiftCode = activeEmployee?.days?.[clampedSelectedDay];
  const selectedDayShiftDef = getShiftDefinition(selectedDayShiftCode);
  const isCurrentMonth = month === formatMonthKey(today);

  const monthSummary = useMemo(() => {
    if (!activeEmployee) return [];
    const counts = new Map<string, number>();
    for (let d = 1; d <= daysInMonth; d++) {
      const code = activeEmployee.days[d];
      if (!code) continue;
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [activeEmployee, daysInMonth]);

  const knownNames = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.employeeName))),
    [schedules]
  );

  function showMsg(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  async function handleAddEmployee(e: React.FormEvent) {
    e.preventDefault();
    const clean = newEmployeeName.trim();
    if (!clean) return;
    await importMonthSchedules(month, [{ employeeName: clean, days: {} }]);
    onSelectEmployeeName(clean);
    setNewEmployeeName('');
    setShowAddEmployee(false);
    showMsg(`Agregado ${clean}`);
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-lg">
          {toast}
        </div>
      )}

      {/* Top Month & Photo Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[138px] text-center text-sm font-bold text-white">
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
          {savedPhotoUrl && (
            <button
              type="button"
              onClick={() => setShowSavedPhotoViewer(true)}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 text-xs font-bold text-sky-300"
            >
              <ImageIcon className="h-4 w-4" />
              Ver Foto
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPhotoModal(true)}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-extrabold text-slate-950 active:scale-95"
          >
            <Camera className="h-4 w-4" />
            Subir Foto
          </button>

          <button
            type="button"
            onClick={() => setShowAddEmployee((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-emerald-400"
            title="Agregar trabajador"
            aria-label="Agregar trabajador"
          >
            <UserPlus className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onOpenTutorial('photo')}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:text-emerald-300"
            title="Cómo subir horario"
            aria-label="Ayuda sobre horarios"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Add Employee Form */}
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
            className="h-10 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950"
          >
            Agregar
          </button>
        </form>
      )}

      {/* Responsive Split: Left = Searchable Employee Directory, Right = Calendar & Detail */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[290px_1fr]">
        {/* Searchable Employee Directory */}
        <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/90 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Personal ({monthSchedules.length})
            </span>
            {peopleSearch && (
              <button
                type="button"
                onClick={() => setPeopleSearch('')}
                className="text-[11px] text-emerald-400"
              >
                Limpiar
              </button>
            )}
          </div>

          <div className="relative mb-2.5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={peopleSearch}
              onChange={(e) => setPeopleSearch(e.target.value)}
              placeholder="Buscar por nombre..."
              className="h-10 w-full rounded-xl border border-slate-800 bg-slate-950 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {filteredPeople.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No hay coincidencias para "{peopleSearch}".
            </p>
          ) : (
            <div className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5 lg:max-h-[480px]">
              {filteredPeople.map((person) => {
                const isSelected = activeEmployee?.id === person.id;
                const refDayCode = person.days[clampedSelectedDay];
                const refDef = getShiftDefinition(refDayCode);
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => onSelectEmployeeName(person.employeeName)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/15'
                        : 'border-slate-800/80 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        {person.employeeName}
                        {person.isPrimaryUser && (
                          <span className="ml-1 text-[10px] text-amber-400">★ Tú</span>
                        )}
                      </p>
                      <p className="truncate text-[10px] text-slate-400">
                        Día {clampedSelectedDay}:{' '}
                        {refDef?.isWorkDay
                          ? `${refDef.entry}–${refDef.exit}`
                          : refDef?.label ?? 'Sin turno'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${
                        refDef
                          ? refDef.badgeClass
                          : 'border-slate-800 bg-slate-900 text-slate-500'
                      }`}
                    >
                      {refDayCode || '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Selected Employee Calendar + Details */}
        <div className="space-y-4">
          {activeEmployee ? (
            <>
              {/* Active Person Banner + Summary */}
              <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      Horario seleccionado
                    </p>
                    <h2 className="text-lg font-extrabold text-white">
                      {activeEmployee.employeeName}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void setPrimaryScheduleUser(activeEmployee.employeeName);
                      showMsg(`${activeEmployee.employeeName} marcado como tu turno principal`);
                    }}
                    className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                      activeEmployee.isPrimaryUser
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        activeEmployee.isPrimaryUser ? 'fill-amber-400 text-amber-400' : ''
                      }`}
                    />
                    {activeEmployee.isPrimaryUser ? 'Mi Turno Principal' : 'Marcar como mío'}
                  </button>
                </div>

                {/* Month shift count chips */}
                {monthSummary.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {monthSummary.map(([code, count]) => {
                      const def = getShiftDefinition(code);
                      return (
                        <span
                          key={code}
                          className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                            def ? def.badgeClass : 'border-slate-700 bg-slate-800 text-slate-300'
                          }`}
                        >
                          {code}: {count}d
                        </span>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Calendar Grid */}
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
                          def
                            ? def.badgeClass
                            : 'border-slate-800 bg-slate-950/60 text-slate-500'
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

              {/* Day Detail + Quick Edit */}
              <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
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
                      <p className="mt-0.5 text-sm text-slate-200">
                        Ingreso <strong>{selectedDayShiftDef.entry}</strong> · Colación{' '}
                        <strong>{selectedDayShiftDef.breakRange}</strong> · Salida{' '}
                        <strong>{selectedDayShiftDef.exit}</strong>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-sm text-emerald-300">Día sin turno laboral</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-slate-400">Sin turno asignado</p>
                )}

                <div className="mt-3 border-t border-slate-800 pt-3">
                  <p className="mb-2 text-[11px] font-medium text-slate-400">
                    Cambiar código del día {clampedSelectedDay}:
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
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
              <p className="text-sm text-slate-400">
                No hay malla cargada para {formatMonthTitle(month)}.
              </p>
              <button
                type="button"
                onClick={() => setShowPhotoModal(true)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950"
              >
                <Camera className="h-4 w-4" />
                Subir Foto del Horario
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Who Works on Selected Day */}
      {monthSchedules.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">
                Equipo del día {clampedSelectedDay}
              </h3>
            </div>
            <span className="text-xs text-slate-400">
              Trabajando:{' '}
              <strong className="text-emerald-400">
                {
                  monthSchedules.filter((s) =>
                    getShiftDefinition(s.days[clampedSelectedDay])?.isWorkDay
                  ).length
                }
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {monthSchedules.map((sched) => {
              const code = sched.days?.[clampedSelectedDay];
              const def = getShiftDefinition(code);
              return (
                <button
                  key={sched.id}
                  type="button"
                  onClick={() => onSelectEmployeeName(sched.employeeName)}
                  className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-left hover:border-slate-700"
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
                        : def?.label ?? 'Sin turno'}
                    </p>
                  </div>
                  <span
                    className={`ml-2 shrink-0 rounded-lg border px-2.5 py-1 text-xs font-extrabold ${
                      def ? def.badgeClass : 'border-slate-700 bg-slate-800 text-slate-400'
                    }`}
                  >
                    {code || '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Photo OCR Modal */}
      {showPhotoModal && (
        <SchedulePhotoModal
          month={month}
          monthLabel={formatMonthTitle(month)}
          knownNames={knownNames}
          onClose={() => setShowPhotoModal(false)}
          onSaved={(msg) => showMsg(msg)}
          onOpenTutorial={() => {
            setShowPhotoModal(false);
            onOpenTutorial('photo');
          }}
        />
      )}

      {/* Saved Reference Photo Lightbox */}
      {showSavedPhotoViewer && savedPhotoUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          <div className="w-full max-w-3xl space-y-3 rounded-3xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Foto original — {formatMonthTitle(month)}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await deleteSchedulePhoto(month);
                    setShowSavedPhotoViewer(false);
                    showMsg('Foto eliminada');
                  }}
                  className="flex h-9 items-center gap-1 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Borrar
                </button>
                <button
                  type="button"
                  onClick={() => setShowSavedPhotoViewer(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-200"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="max-h-[75dvh] overflow-auto rounded-2xl bg-black">
              <img
                src={savedPhotoUrl}
                alt={`Foto malla ${month}`}
                className="w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
