import { CertifiableUnitId } from '../utils/certificationProgress';

export type ControlsContextId = 'lab' | CertifiableUnitId;
export type ControlsInputMode = 'desktop' | 'mobile';

export interface ControlBindingItem {
  input: string;
  action: string;
  note?: string;
}

export interface ControlsContextSpec {
  id: ControlsContextId;
  shortLabel: string;
  title: string;
  subtitle: string;
  accentText: string;
  accentBorder: string;
  accentBg: string;
  desktop: ControlBindingItem[];
  mobile: ControlBindingItem[];
}

export const CONTROLS_CONTEXT_ORDER: ControlsContextId[] = [
  'lab',
  'watering-bot',
  'minotaur',
  'trash-man',
  'ball-bot',
];

export const CONTROLS_CATALOG: Record<ControlsContextId, ControlsContextSpec> = {
  lab: {
    id: 'lab',
    shortLabel: 'Laboratorio',
    title: 'Controles del Laboratorio',
    subtitle: 'Explora la instalación, abre la puerta y selecciona un experimento en la mesa.',
    accentText: 'text-cyan-300',
    accentBorder: 'border-cyan-400/40',
    accentBg: 'bg-cyan-500/15',
    desktop: [
      { input: 'WASD', action: 'Caminar', note: 'Shift para correr · Space saltar' },
      { input: 'Mouse', action: 'Mirar alrededor', note: 'Clic en pantalla para fijar mira' },
      { input: 'Clic / E', action: 'Interactuar', note: 'Puerta, mesa de control y pedestal' },
      { input: 'F / J / L', action: 'Mesa y riel', note: 'Cambiar modelo y calibrar' },
      { input: 'V', action: 'Cambiar cámara', note: 'Alterna entre Walk y Orbit' },
      { input: 'P', action: 'Volver al Lab', note: 'Regresa al punto de inicio' },
    ],
    mobile: [
      { input: 'Joystick', action: 'Mover y correr', note: 'Empuja al borde para correr' },
      { input: 'Arrastrar', action: 'Girar cámara', note: 'Desliza en la zona libre' },
      { input: 'Usar', action: 'Interactuar', note: 'Activa lo que apunta la mira' },
      { input: 'Saltar', action: 'Saltar', note: 'Botón secundario derecho' },
      { input: 'Mesa', action: 'Ir a la mesa', note: 'Enfoca el panel de selección' },
      { input: 'Volver al Lab', action: 'Reiniciar posición', note: 'Encima del joystick izquierdo' },
    ],
  },
  'watering-bot': {
    id: 'watering-bot',
    shortLabel: 'Watering Bot',
    title: 'Controles · Watering Bot',
    subtitle: 'Vuela en el campo de tiro y derriba los 3 muñecos con chorro o globos de agua.',
    accentText: 'text-cyan-300',
    accentBorder: 'border-cyan-400/40',
    accentBg: 'bg-cyan-500/15',
    desktop: [
      { input: 'WASD', action: 'Volar', note: 'Desplazamiento en 360°' },
      { input: 'Space / Shift', action: 'Subir y bajar', note: 'Control de altitud' },
      { input: 'Clic / G', action: 'Chorro de agua', note: 'Mantén pulsado para disparar' },
      { input: 'Clic Der. / F', action: 'Globo de agua', note: 'Lanza globos de impacto' },
      { input: '1 / 2 / Tab', action: 'Cambiar modo', note: 'Alterna chorro y globo' },
      { input: 'R / Backspace', action: 'Reiniciar / Salir', note: 'Reinicia blancos o vuelve al lab' },
    ],
    mobile: [
      { input: 'Joystick', action: 'Volar', note: 'Mueve el dron por la sala' },
      { input: 'Subir / Bajar', action: 'Altitud', note: 'Botones a la derecha del disparo' },
      { input: 'Chorro / Globo', action: 'Disparar', note: 'Mantén pulsado el botón principal' },
      { input: 'Modo', action: 'Cambiar disparo', note: 'Alterna entre Chorro y Globo' },
      { input: 'Volver al Lab', action: 'Salir del bot', note: 'Encima del joystick izquierdo' },
    ],
  },
  minotaur: {
    id: 'minotaur',
    shortLabel: 'Minotaur',
    title: 'Controles · Minotaur',
    subtitle: 'Enfrenta al Guardian Spire y destroza los bloques de la arena de combate.',
    accentText: 'text-amber-300',
    accentBorder: 'border-amber-400/40',
    accentBg: 'bg-amber-500/15',
    desktop: [
      { input: 'WASD', action: 'Moverse', note: 'Shift para correr' },
      { input: 'Clic / G', action: 'Puño pesado', note: 'Golpe cuerpo a cuerpo' },
      { input: 'Clic Der. / F', action: 'Ímpetu', note: 'Embestida de carga frontal' },
      { input: 'E', action: 'Reparar / Redo', note: 'Cerca del botón o muro' },
      { input: 'R / Backspace', action: 'Reiniciar / Salir', note: 'Reinicia combate o vuelve al lab' },
    ],
    mobile: [
      { input: 'Joystick', action: 'Mover y correr', note: 'Empuja al borde para sprint' },
      { input: 'Puño', action: 'Golpe pesado', note: 'Botón principal derecho' },
      { input: 'Ímpetu', action: 'Embestida', note: 'Botón secundario derecho' },
      { input: 'Reparar / Redo', action: 'Acción de sala', note: 'Aparece al acercarte o reiniciar' },
      { input: 'Volver al Lab', action: 'Salir del bot', note: 'Encima del joystick izquierdo' },
    ],
  },
  'trash-man': {
    id: 'trash-man',
    shortLabel: 'Trash-Man',
    title: 'Controles · Trash-Man',
    subtitle: 'Come residuos de la sala y escúpelos hacia el scrap hole negro del fondo.',
    accentText: 'text-emerald-300',
    accentBorder: 'border-emerald-400/40',
    accentBg: 'bg-emerald-500/15',
    desktop: [
      { input: 'WASD', action: 'Moverse', note: 'Shift para desplazarte más rápido' },
      { input: 'Clic / G', action: 'Comer basura', note: 'Absorbe la chatarra cercana' },
      { input: 'Clic Der. / F', action: 'Escupir', note: 'Lanza al scrap hole negro' },
      { input: 'R / Backspace', action: 'Reiniciar / Salir', note: 'Reinicia sala o vuelve al lab' },
    ],
    mobile: [
      { input: 'Joystick', action: 'Moverse', note: 'Acércate a la basura del suelo' },
      { input: 'Comer', action: 'Absorber basura', note: 'Guarda cargas de chatarra' },
      { input: 'Escupir', action: 'Lanzar chatarra', note: 'Apunta al scrap hole negro' },
      { input: 'Volver al Lab', action: 'Salir del bot', note: 'Encima del joystick izquierdo' },
    ],
  },
  'ball-bot': {
    id: 'ball-bot',
    shortLabel: 'Ball Bot',
    title: 'Controles · Ball Bot',
    subtitle: 'Usa el teleporter para entrar al circuito y completa una vuelta aprovechando los turbos.',
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-400/40',
    accentBg: 'bg-sky-500/15',
    desktop: [
      { input: 'WASD', action: 'Conducir', note: 'La cámara sigue la pista automáticamente' },
      { input: 'Clic / Shift', action: 'Turbo', note: 'Mantén pulsado para acelerar' },
      { input: 'Space', action: 'Saltar', note: 'Salta obstáculos y rampas' },
      { input: 'Clic Der. / T', action: 'Teleporter', note: 'Alterna entre bahía y circuito' },
      { input: 'R / Backspace', action: 'Reiniciar / Salir', note: 'Reinicia carrera o vuelve al lab' },
    ],
    mobile: [
      { input: 'Joystick', action: 'Conducir', note: 'La cámara sigue las curvas sola' },
      { input: 'Turbo', action: 'Acelerar', note: 'Mantén pulsado el botón principal' },
      { input: 'Saltar', action: 'Saltar', note: 'Botón secundario derecho' },
      { input: 'Circuito / Bahía', action: 'Teleporter', note: 'Entra o sale de la pista' },
      { input: 'Volver al Lab', action: 'Salir del bot', note: 'Encima del joystick izquierdo' },
    ],
  },
};

export const LAB_QUICK_STEPS = [
  { num: '1', label: 'Abre la puerta y entra al laboratorio' },
  { num: '2', label: 'Elige un experimento en la mesa central' },
  { num: '3', label: 'Usa el pedestal junto a la ventana para pilotar' },
] as const;

export interface ControlsOnboardingState {
  labIntroSeen: boolean;
  seenBots: Record<CertifiableUnitId, boolean>;
}

const STORAGE_KEY = 'spark_lab_controls_guide_v1';

export function createDefaultOnboardingState(): ControlsOnboardingState {
  return {
    labIntroSeen: false,
    seenBots: {
      'watering-bot': false,
      minotaur: false,
      'trash-man': false,
      'ball-bot': false,
    },
  };
}

export function loadOnboardingState(): ControlsOnboardingState {
  const fallback = createDefaultOnboardingState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ControlsOnboardingState>;
    return {
      labIntroSeen: Boolean(parsed.labIntroSeen),
      seenBots: {
        'watering-bot': Boolean(parsed.seenBots?.['watering-bot']),
        minotaur: Boolean(parsed.seenBots?.minotaur),
        'trash-man': Boolean(parsed.seenBots?.['trash-man']),
        'ball-bot': Boolean(parsed.seenBots?.['ball-bot']),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveOnboardingState(state: ControlsOnboardingState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function resetOnboardingState(): ControlsOnboardingState {
  const fresh = createDefaultOnboardingState();
  saveOnboardingState(fresh);
  return fresh;
}
