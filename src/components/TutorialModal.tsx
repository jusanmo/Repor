import { useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  HelpCircle,
  PackagePlus,
  ScanBarcode,
  Users,
  X,
} from 'lucide-react';
import type { AppTab } from '../types/models';

export type TutorialTopicId = 'overview' | 'products' | 'counting' | 'orders' | 'photo';

interface TutorialModalProps {
  initialTopic?: TutorialTopicId;
  onClose: () => void;
  onNavigate?: (tab: AppTab) => void;
}

const TUTORIAL_STEPS: Array<{
  id: TutorialTopicId;
  title: string;
  subtitle: string;
  icon: typeof HelpCircle;
  bullets: string[];
  tip: string;
  actionLabel?: string;
  actionTab?: AppTab;
}> = [
  {
    id: 'overview',
    title: '1. Tu Turno y Buscar Compañeros',
    subtitle: 'Consulta tu malla de diciembre y la de todo el equipo',
    icon: Users,
    bullets: [
      'En Inicio ves automáticamente tu turno de hoy (Julio Sanchez) con ingreso, colación y salida.',
      'Usa "Buscar Compañero" en Inicio o la lista de Turnos para tocar cualquier nombre y ver su horario completo.',
      'Al tocar un día del calendario ves qué compañeros trabajan ese día y puedes ajustar un código tocándolo.',
    ],
    tip: 'Si tienes turno largo (B1, C1, C3) o fin de semana, la app te avisa para vigilar tus cajas en bodega.',
    actionLabel: 'Ir a Turnos',
    actionTab: 'calendar',
  },
  {
    id: 'products',
    title: '2. Agregar Productos (Online o Manual)',
    subtitle: 'Tu bodega parte vacía para cargar solo lo de tu pasillo',
    icon: PackagePlus,
    bullets: [
      'Escanea el código de barras (o escríbelo manual). Si tienes internet, la app lo busca gratis en catálogos abiertos y te muestra el resultado para que elijas si usarlo.',
      'Si el producto no aparece en internet, simplemente escribes el nombre una vez y queda guardado offline.',
      'Indicas cuántas unidades trae la caja y cuántas cajas o unidades tienes en bodega. El mínimo de seguridad queda fijo en 1 caja.',
    ],
    tip: 'No hace falta elegir pasillo porque cada trabajador lleva su propio pasillo.',
    actionLabel: 'Ir a Escáner',
    actionTab: 'scanner',
  },
  {
    id: 'counting',
    title: '3. Sacar Mercadería de Bodega',
    subtitle: 'Sin contar góndola: registra solo lo que sacas de bodega',
    icon: ScanBarcode,
    bullets: [
      'Cuando saques mercadería para reponer, toca o escanea el producto y elige una de 3 opciones:',
      '• "Caja Entera": si utilizaste 1 o más cajas completas.',
      '• "Usé (unid.)": pones cuántas unidades colocaste en góndola (el resto queda en bodega).',
      '• "Me Sobró": pones cuántas unidades devolviste de la caja y la app calcula solo cuántas se usaron.',
    ],
    tip: 'Si se te acabó el producto en bodega, toca "Marcar Quiebre (+20%)" o usa "Ajustar Bodega" cuando llegue reposición.',
  },
  {
    id: 'orders',
    title: '4. Pedido Sugerido, WhatsApp y Cierre',
    subtitle: 'Calcula cajas a pedir cuidando siempre 1 caja de seguridad',
    icon: ClipboardList,
    bullets: [
      'La pestaña Pedido calcula: (Lo sacado en el ciclo + 1 caja de seguridad) - Stock actual en bodega.',
      'Puedes ajustar las cajas con - / + antes de copiar el mensaje para WhatsApp o exportar a CSV.',
      'Cuando cierres el período, toca "Cerrar Ciclo" para guardar el historial y reiniciar las salidas a 0.',
    ],
    tip: 'Usa "Exportar JSON" una vez a la semana para tener respaldo completo de tu teléfono.',
    actionLabel: 'Ir a Pedido',
    actionTab: 'orders',
  },
  {
    id: 'photo',
    title: '5. Subir Horario desde Foto',
    subtitle: 'Carga la hoja impresa del mes próximo sacándole una foto',
    icon: Camera,
    bullets: [
      'En Turnos toca "Subir Foto" para tomar una foto a la hoja impresa o elegirla de la galería.',
      'La app guarda la foto comprimida offline (botón "Ver Foto" para hacerle zoom cuando quieras).',
      'Además lee automáticamente la tabla (OCR) y te deja revisar o corregir los códigos antes de guardar.',
    ],
    tip: 'Saca la foto de frente, con buena luz y sin sombras para que el lector detecte mejor los códigos.',
    actionLabel: 'Ir a Turnos',
    actionTab: 'calendar',
  },
];

export function TutorialModal({
  initialTopic = 'overview',
  onClose,
  onNavigate,
}: TutorialModalProps) {
  const initialIndex = Math.max(
    0,
    TUTORIAL_STEPS.findIndex((s) => s.id === initialTopic)
  );
  const [stepIdx, setStepIdx] = useState(initialIndex);
  const step = TUTORIAL_STEPS[stepIdx];
  const Icon = step.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="w-full max-w-lg rounded-t-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl sm:rounded-3xl safe-sheet-bottom">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                Guía Rápida ({stepIdx + 1}/{TUTORIAL_STEPS.length})
              </span>
              <h2 className="text-base font-extrabold text-white">{step.title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700"
            aria-label="Cerrar tutorial"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex gap-1.5">
          {TUTORIAL_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIdx(idx)}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx === stepIdx ? 'bg-emerald-400' : 'bg-slate-800 hover:bg-slate-700'
              }`}
              aria-label={`Paso ${idx + 1}`}
            />
          ))}
        </div>

        <p className="mt-4 text-xs font-medium text-slate-400">{step.subtitle}</p>

        <ul className="mt-3 space-y-2.5">
          {step.bullets.map((line, i) => (
            <li
              key={i}
              className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2.5 text-xs leading-relaxed text-slate-200"
            >
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                {i + 1}
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ul>

        <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
          <strong>Tip:</strong> {step.tip}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="flex h-11 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3.5 text-xs font-bold text-slate-200 disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
            Anterior
          </button>

          {step.actionLabel && step.actionTab && onNavigate && (
            <button
              type="button"
              onClick={() => {
                onNavigate(step.actionTab!);
                onClose();
              }}
              className="h-11 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-300"
            >
              {step.actionLabel}
            </button>
          )}

          {stepIdx < TUTORIAL_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1))}
              className="flex h-11 items-center gap-1 rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-slate-950"
            >
              Siguiente
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-xl bg-emerald-500 px-5 text-xs font-extrabold text-slate-950"
            >
              Entendido
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
