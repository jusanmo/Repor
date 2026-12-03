import type { EmployeeSchedule, ShiftCode, ShiftDefinition } from '../types/models';

export const SHIFT_DEFINITIONS: Record<ShiftCode, ShiftDefinition> = {
  A: {
    code: 'A',
    label: 'Turno A',
    entry: '09:00',
    breakRange: '13:00 - 15:00',
    exit: '18:00',
    hoursLabel: '7:00 hrs',
    isWorkDay: true,
    isHighDemand: false,
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    dotClass: 'bg-sky-400',
  },
  B1: {
    code: 'B1',
    label: 'Turno B1 (Largo)',
    entry: '10:00',
    breakRange: '15:00 - 17:00',
    exit: '21:00',
    hoursLabel: '9:00 hrs',
    isWorkDay: true,
    isHighDemand: true,
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    dotClass: 'bg-amber-400',
  },
  C1: {
    code: 'C1',
    label: 'Turno C1 (Largo)',
    entry: '09:00',
    breakRange: '13:00 - 15:00',
    exit: '20:00',
    hoursLabel: '9:00 hrs',
    isWorkDay: true,
    isHighDemand: true,
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    dotClass: 'bg-orange-400',
  },
  '1': {
    code: '1',
    label: 'Turno 1',
    entry: '10:00',
    breakRange: '13:00 - 15:00',
    exit: '19:00',
    hoursLabel: '7:00 hrs',
    isWorkDay: true,
    isHighDemand: false,
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    dotClass: 'bg-cyan-400',
  },
  '2': {
    code: '2',
    label: 'Turno 2',
    entry: '11:00',
    breakRange: '15:00 - 17:00',
    exit: '21:00',
    hoursLabel: '8:00 hrs',
    isWorkDay: true,
    isHighDemand: false,
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    dotClass: 'bg-indigo-400',
  },
  '3': {
    code: '3',
    label: 'Turno 3',
    entry: '09:00',
    breakRange: '15:00 - 17:00',
    exit: '19:00',
    hoursLabel: '8:00 hrs',
    isWorkDay: true,
    isHighDemand: false,
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    dotClass: 'bg-teal-400',
  },
  C3: {
    code: 'C3',
    label: 'Turno C3 (Extendido)',
    entry: '09:00',
    breakRange: '15:00 - 17:00',
    exit: '21:00',
    hoursLabel: '10:00 hrs',
    isWorkDay: true,
    isHighDemand: true,
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    dotClass: 'bg-rose-400',
  },
  D: {
    code: 'D',
    label: 'Turno D',
    entry: '11:30',
    breakRange: '15:00 - 17:00',
    exit: '20:30',
    hoursLabel: '7:00 hrs',
    isWorkDay: true,
    isHighDemand: false,
    badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
    dotClass: 'bg-violet-400',
  },
  L: {
    code: 'L',
    label: 'Día Libre',
    hoursLabel: 'Descanso',
    isWorkDay: false,
    isHighDemand: false,
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    dotClass: 'bg-emerald-400',
  },
  FI: {
    code: 'FI',
    label: 'Feriado Irrenunciable',
    hoursLabel: 'Feriado',
    isWorkDay: false,
    isHighDemand: false,
    badgeClass: 'bg-slate-600/40 text-slate-300 border-slate-500/50',
    dotClass: 'bg-slate-400',
  },
  LM: {
    code: 'LM',
    label: 'Licencia Médica',
    hoursLabel: 'Licencia',
    isWorkDay: false,
    isHighDemand: false,
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    dotClass: 'bg-purple-400',
  },
};

export const SHIFT_CODES = Object.keys(SHIFT_DEFINITIONS) as ShiftCode[];

export function getShiftDefinition(code?: string): ShiftDefinition | null {
  if (!code) return null;
  const normalized = code.trim().toUpperCase() as ShiftCode;
  return SHIFT_DEFINITIONS[normalized] ?? null;
}

export function isHighDemandDay(shiftCode?: string, date: Date = new Date()): boolean {
  const def = getShiftDefinition(shiftCode);
  const dayOfWeek = date.getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  return Boolean(def?.isHighDemand || isWeekend);
}

export function formatMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function rowToDays(tokens: string[]): Record<number, string> {
  const out: Record<number, string> = {};
  tokens.forEach((code, idx) => {
    const clean = code.trim().toUpperCase();
    if (clean) out[idx + 1] = clean;
  });
  return out;
}

interface RawScheduleRow {
  slug: string;
  employeeName: string;
  isPrimaryUser?: boolean;
  dec: string[];
  jan: string[];
}

/**
 * Malla real transcrita exactamente desde la planilla impresa "dic-26"
 * (incluye los días 1..31 de diciembre 2026 y 1..2 de enero 2027).
 */
const DECEMBER_2026_ROWS: RawScheduleRow[] = [
  {
    slug: 'catalina-mardones',
    employeeName: 'Catalina Mardones',
    dec: ['L','A','A','A','A','D','2','L','2','2','B1','B1','L','A','L','A','A','A','A','D','2','L','2','2','FI','B1','L','A','L','A','A'],
    jan: ['FI','A'],
  },
  {
    slug: 'angelica-r',
    employeeName: 'ANGELICA R.',
    dec: Array(31).fill('LM'),
    jan: ['LM','LM'],
  },
  {
    slug: 'esteban-zapata',
    employeeName: 'Esteban Zapata',
    dec: ['A','A','A','A','A','D','L','2','2','2','B1','B1','L','L','3','3','3','C1','C1','L','L','2','2','2','FI','B1','L','L','3','3','3'],
    jan: ['FI','C1'],
  },
  {
    slug: 'julio-ramirez-maldonado',
    employeeName: 'Julio Ramirez Maldonado',
    dec: ['A','A','L','A','A','D','2','2','2','L','B1','B1','L','A','A','A','L','A','A','D','2','2','2','L','FI','B1','L','A','A','A','L'],
    jan: ['FI','A'],
  },
  {
    slug: 'alvaro-campos',
    employeeName: 'Alvaro Campos',
    dec: [
      'LM','LM','LM','LM','LM','LM','LM','LM','LM','LM','LM','LM','LM','LM','LM','LM',
      'LM','LM','LM','LM','LM','LM','LM','LM','FI','LM','LM','LM','LM','LM','LM',
    ],
    jan: ['FI','LM'],
  },
  {
    slug: 'guillermo-navarrete',
    employeeName: 'Guillermo navarrete',
    dec: ['A','A','L','A','A','D','2','2','2','L','B1','B1','L','2','A','A','L','A','A','D','2','2','2','L','FI','B1','L','A','A','A','L'],
    jan: ['FI','A'],
  },
  {
    slug: 'javier-villalobos',
    employeeName: 'Javier Villalobos',
    dec: ['A','L','A','A','A','D','2','2','L','2','B1','B1','L','L','A','L','A','A','A','D','2','2','L','2','FI','B1','L','A','A','L','A'],
    jan: ['FI','A'],
  },
  {
    slug: 'catalina-retamal',
    employeeName: 'Catalina Retamal',
    dec: ['A','A','A','A','A','D','L','2','2','2','B1','B1','L','L','A','A','A','A','A','D','L','2','2','2','FI','B1','L','L','A','A','A'],
    jan: ['FI','A'],
  },
  {
    slug: 'ruby-n',
    employeeName: 'RUBY N.',
    dec: ['B1','2','2','2','L','L','L','A','A','A','A','L','D','B1','B1','2','2','2','L','L','L','A','A','A','FI','L','D','B1','B1','2','2'],
    jan: ['FI','L'],
  },
  {
    slug: 'rogger-rojas',
    employeeName: 'Rogger Rojas',
    dec: ['B1','2','2','2','L','L','A','A','A','A','A','L','D','B1','B1','2','2','2','L','L','A','A','A','A','FI','L','D','B1','B1','2','2'],
    jan: ['FI','L'],
  },
  {
    slug: 'andrea-hernandez',
    employeeName: 'ANDREA HERNANDEZ',
    dec: ['LM','LM','LM','LM','B1','L','L','A','A','A','A','A','D','L','2','2','2','B1','B1','L','L','A','A','A','FI','A','D','L','2','2','2'],
    jan: ['FI','B1'],
  },
  {
    slug: 'araceli-salgado',
    employeeName: 'ARACELI SALGADO',
    dec: ['L','2','2','B1','B1','L','A','L','A','A','A','A','D','2','L','2','2','B1','B1','L','A','L','A','A','FI','A','D','2','L','2','2'],
    jan: ['FI','B1'],
  },
  {
    slug: 'bristela-albornoz',
    employeeName: 'Bristela Albornoz',
    dec: ['2','L','B1','B1','2','L','A','A','L','A','A','A','D','2','2','L','B1','B1','2','L','A','A','L','A','FI','A','D','2','2','L','B1'],
    jan: ['FI','2'],
  },
  {
    slug: 'marco-burgos',
    employeeName: 'Marco Burgos',
    dec: ['L','2','2','B1','B1','L','A','L','A','A','A','A','D','2','L','2','2','B1','B1','L','A','L','A','A','FI','A','D','2','L','2','2'],
    jan: ['FI','B1'],
  },
  {
    slug: 'jose-lara',
    employeeName: 'Jose Lara',
    dec: ['2','2','2','L','B1','L','3','3','3','C1','L','C1','L','B1','2','2','2','L','B1','L','3','3','3','C1','FI','C1','L','B1','2','2','2'],
    jan: ['FI','B1'],
  },
  {
    slug: 'patricia-yevenes',
    employeeName: 'Patricia Yevenes',
    dec: ['B1','2','2','2','L','L','L','A','A','A','A','L','D','B1','B1','2','2','2','L','L','L','A','A','A','FI','L','D','B1','B1','2','2'],
    jan: ['FI','L'],
  },
  {
    slug: 'julio-sanchez',
    employeeName: 'Julio Sanchez',
    isPrimaryUser: true,
    dec: ['2','2','L','B1','B1','L','A','A','A','L','A','A','D','2','2','2','L','B1','B1','L','A','A','A','L','FI','A','D','2','2','2','L'],
    jan: ['FI','B1'],
  },
  {
    slug: 'isidora-gallardo',
    employeeName: 'Isidora Gallardo',
    dec: ['','','','','C3','C3','','','','','','C3','C3','','','','','','C3','C3','','','','','','C3','C3','','','',''],
    jan: ['','C3'],
  },
  {
    slug: 'neftali-albornoz',
    employeeName: 'Neftali Albornoz',
    dec: ['','','','','C3','C3','','','','','','C3','C3','','','','','','C3','C3','','','','','','C3','C3','','','',''],
    jan: ['','C3'],
  },
];

export function createRealSchedules(): EmployeeSchedule[] {
  const decSchedules: EmployeeSchedule[] = DECEMBER_2026_ROWS.map((row) => ({
    id: `sched-${row.slug}-2026-12`,
    employeeName: row.employeeName,
    isPrimaryUser: Boolean(row.isPrimaryUser),
    month: '2026-12',
    days: rowToDays(row.dec),
  }));

  const janSchedules: EmployeeSchedule[] = DECEMBER_2026_ROWS.map((row) => ({
    id: `sched-${row.slug}-2027-01`,
    employeeName: row.employeeName,
    isPrimaryUser: Boolean(row.isPrimaryUser),
    month: '2027-01',
    days: rowToDays(row.jan),
  }));

  return [...decSchedules, ...janSchedules];
}
