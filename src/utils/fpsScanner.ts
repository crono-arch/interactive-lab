export type FpsScanRoomId =
  | null
  | 'water-bot-range'
  | 'training-room'
  | 'trash-collection'
  | 'racing-room';

export interface FpsScanZoneSpec {
  id: string;
  label: string;
  subtitle: string;
  roomId: FpsScanRoomId;
  cameraPos: [number, number, number];
  lookAt: [number, number, number];
  /** Simulates pilot-mode room isolation while measuring testing rooms */
  simulatePilotMode: boolean;
}

export interface FpsScanZoneResult {
  id: string;
  label: string;
  subtitle: string;
  avgFps: number;
  minFps: number;
  maxFps: number;
  avgTriangles: number;
  avgDrawCalls: number;
  sampleFrames: number;
}

export interface FpsScanProgress {
  active: boolean;
  currentIndex: number;
  totalZones: number;
  currentZoneLabel: string;
  loadingRoom: boolean;
}

export const FPS_SCAN_WARMUP_MS = 450;
export const FPS_SCAN_SAMPLE_MS = 1500;

export const FPS_SCAN_ZONES: FpsScanZoneSpec[] = [
  {
    id: 'entry-corridor',
    label: 'Pasillo de Entrada',
    subtitle: 'Compuerta principal y Aviso de Acceso',
    roomId: null,
    cameraPos: [0.86, 2.4, 29.0],
    lookAt: [0.5, 2.5, 16.0],
    simulatePilotMode: false,
  },
  {
    id: 'central-lab',
    label: 'Laboratorio Central',
    subtitle: 'Mesa de control, pedestal y almacenamiento',
    roomId: null,
    cameraPos: [4.5, 3.2, 6.0],
    lookAt: [14.5, 2.2, -5.5],
    simulatePilotMode: false,
  },
  {
    id: 'rails-wing',
    label: 'Ala de Rieles y Tubos',
    subtitle: 'Rieles superiores, poleas y estaciones',
    roomId: null,
    cameraPos: [22.0, 3.2, 7.5],
    lookAt: [33.0, 3.5, -3.5],
    simulatePilotMode: false,
  },
  {
    id: 'water-bot-range',
    label: 'Water-Bot Range',
    subtitle: 'Campo de tiro · Watering Bot',
    roomId: 'water-bot-range',
    cameraPos: [10.0, 4.4, -22.5],
    lookAt: [10.0, 2.4, -38.0],
    simulatePilotMode: true,
  },
  {
    id: 'training-room',
    label: 'Training Room',
    subtitle: 'Arena de combate · Minotaur y Spire',
    roomId: 'training-room',
    cameraPos: [10.0, 4.4, -22.5],
    lookAt: [10.0, 2.8, -42.0],
    simulatePilotMode: true,
  },
  {
    id: 'trash-collection',
    label: 'Trash Collection',
    subtitle: 'Sala de reciclaje · Trash-Man',
    roomId: 'trash-collection',
    cameraPos: [10.0, 4.2, -22.5],
    lookAt: [10.0, 2.2, -38.0],
    simulatePilotMode: true,
  },
  {
    id: 'racing-room',
    label: 'Racing Room',
    subtitle: 'Bahía y circuito · Ball Bot',
    roomId: 'racing-room',
    cameraPos: [10.0, 4.5, -22.0],
    lookAt: [10.0, 2.2, -36.0],
    simulatePilotMode: true,
  },
];

export function summarizeFpsSamples(
  zone: FpsScanZoneSpec,
  frameDeltasMs: number[],
  trianglesSum: number,
  drawCallsSum: number
): FpsScanZoneResult {
  const count = frameDeltasMs.length;
  if (count === 0) {
    return {
      id: zone.id,
      label: zone.label,
      subtitle: zone.subtitle,
      avgFps: 0,
      minFps: 0,
      maxFps: 0,
      avgTriangles: 0,
      avgDrawCalls: 0,
      sampleFrames: 0,
    };
  }

  let totalMs = 0;
  for (let i = 0; i < count; i++) {
    totalMs += frameDeltasMs[i];
  }

  const sorted = [...frameDeltasMs].sort((a, b) => a - b);
  const p05Ms = sorted[Math.max(0, Math.floor(count * 0.05))];
  const p95Ms = sorted[Math.min(count - 1, Math.floor(count * 0.95))];

  const avgFps = Math.max(1, Math.round((count * 1000) / Math.max(1, totalMs)));
  const minFps = Math.max(1, Math.round(1000 / Math.max(1, p95Ms)));
  const maxFps = Math.max(avgFps, Math.round(1000 / Math.max(1, p05Ms)));

  return {
    id: zone.id,
    label: zone.label,
    subtitle: zone.subtitle,
    avgFps,
    minFps,
    maxFps,
    avgTriangles: Math.round(trianglesSum / count),
    avgDrawCalls: Math.round(drawCallsSum / count),
    sampleFrames: count,
  };
}
