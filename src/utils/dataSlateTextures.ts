import * as THREE from 'three';
import { createCyberpunkCableMaterial } from './cyberpunkTextures';

export interface DataSlateSelectionContext {
  selectedId: string | null;
  selectedLabel: string | null;
  activeRoomId?: string | null;
  activeRoomLabel?: string | null;
  wateringBotDockedPulli?: 'pulli-1' | 'pulli-2' | null;
  wateringBotActive?: boolean;
  ballBotActive?: boolean;
  minotaurActive?: boolean;
  guardianSpireActive?: boolean;
  trashManActive?: boolean;
}

export interface DataSlateScreenController {
  updateScreen: (ctx: DataSlateSelectionContext) => void;
  dispose: () => void;
}

interface ModelProfile {
  code: string;
  title: string;
  subtitle: string;
  badgeText: string;
  accentHex: string;
  emissiveHex: string;
  railNodeKey: 'pulli-3' | 'tube-1' | 'pulli-2' | 'pulli-1' | 'tube-3' | 'tube-4' | null;
  specs: Array<[string, string]>;
  descriptionLines: string[];
  bars: number[];
  footer: string;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function resolveSelectedModelProfile(ctx: DataSlateSelectionContext): ModelProfile | null {
  const rawId = (ctx.selectedId || '').toLowerCase().trim();
  if (!rawId) return null;

  if (rawId === 'watering-bot') {
    const pulliTag = ctx.wateringBotDockedPulli
      ? ctx.wateringBotDockedPulli.toUpperCase()
      : 'PULLI-1';
    return {
      code: 'EXP-01 // HYDRO-DRONE',
      title: 'WATERING BOT',
      subtitle: 'DRON TÁCTICO DE PRESURIZACIÓN HIDRÁULICA',
      badgeText: 'SELECCIONADO ●',
      accentHex: '#38BDF8',
      emissiveHex: '#10b981',
      railNodeKey: pulliTag === 'PULLI-2' ? 'pulli-2' : 'pulli-1',
      specs: [
        ['PRESIÓN MANGUERA', '84.6 BAR'],
        ['CAUDAL MÁXIMO', '19.4 L/S'],
        ['MODOS ATAQUE', 'MANGUERA [1] / GLOBO [2]'],
        ['SISTEMA VUELO', 'ESTABILIZADO 6-DOF'],
        ['CAPACIDAD TANQUE', '420 LITROS'],
        ['ESTADO NÚCLEO', 'OPERATIVO'],
      ],
      descriptionLines: [
        'Unidad aérea estabilizada 6-DOF equipada con propulsión omnidireccional y sistema de presurización hidráulica.',
        'Combina un cañón de agua de chorro continuo de alta presión con un lanzador parabólico de globos hidráulicos.',
      ],
      bars: [0.88, 0.94, 0.76, 0.98, 0.85, 0.91, 0.79, 0.95, 0.87, 0.92],
      footer: '> WATERING-BOT ACTIVO  > TELEMETRÍA HIDRÁULICA NOMINAL',
    };
  }

  if (rawId === 'ball-bot' || rawId === 'ball_bot') {
    return {
      code: 'EXP-02 // SPHERE-MECH',
      title: 'BALL BOT',
      subtitle: 'UNIDAD ROBÓTICA ESFÉRICA DESPLEGABLE',
      badgeText: 'SELECCIONADO ●',
      accentHex: '#38bdf8',
      emissiveHex: '#0284c7',
      railNodeKey: 'pulli-2',
      specs: [
        ['ANCLAJE RIEL', 'PULLI-2 ACOPLADO'],
        ['SALA ASIGNADA', 'RACING ROOM'],
        ['CHASIS', 'ESFERA MODULAR BLINDADA'],
        ['GIROSCOPIO', 'AUTO-ESTABILIZACIÓN 360°'],
        ['PRUEBA ACTIVA', 'CIRCUITO, BOOSTS Y BUMPERS'],
        ['BLINDAJE', 'ALEACIÓN TITANIO-C'],
      ],
      descriptionLines: [
        'Autómata esférico de alta velocidad suspendido en pulli-2 y asignado al circuito experimental Racing Room.',
        'Rueda a gran velocidad usando su giroscopio 360° para superar impulsores turbo, parachoques y cronometrar vueltas.',
      ],
      bars: [0.91, 0.84, 0.88, 0.79, 0.95, 0.86, 0.82, 0.90, 0.93, 0.87],
      footer: '> BALL-BOT EN PULLI-2  > SALA: RACING ROOM ACTIVA',
    };
  }

  if (rawId === 'minotaur' || rawId.includes('minotaur')) {
    return {
      code: 'EXP-03 // BIO-TITAN 3006',
      title: 'MINOTAUR',
      subtitle: 'ESPÉCIMEN BIO-ESTRUCTURAL EN CÁMARA CRIOGÉNICA',
      badgeText: 'SELECCIONADO ●',
      accentHex: '#38BDF8',
      emissiveHex: '#65a30d',
      railNodeKey: 'tube-3',
      specs: [
        ['CONTENCIÓN', 'LAB-TUBE.3 SELLADO'],
        ['SALA ASIGNADA', 'TRAINING ROOM'],
        ['CLASE BIOMASA', '480 KG // ALTA DENSIDAD'],
        ['ESTRUCTURA', 'CORAZA ÓSEA REFORZADA'],
        ['PRUEBA ACTIVA', 'SACO Y BLOQUES DE IMPACTO'],
        ['ESTADO CÁPSULA', 'ACTIVO EN TUBO'],
      ],
      descriptionLines: [
        'Criatura experimental clase bio-titán preservada dentro de lab-tube.3 y asignada al cuarto de entrenamiento.',
        'En Training Room somete a prueba su fuerza de impacto contra el saco de boxeo y los bloques reforzados.',
      ],
      bars: [0.96, 0.89, 0.92, 0.85, 0.98, 0.91, 0.87, 0.94, 0.90, 0.95],
      footer: '> MINOTAUR EN LAB-TUBE.3  > SALA: TRAINING ROOM ACTIVA',
    };
  }

  if (rawId === 'guardian-spire' || rawId.includes('guardian')) {
    return {
      code: 'EXP-04 // GUARDIAN SPIRE',
      title: 'GUARDIAN_SPIRE',
      subtitle: 'TORRETA CENTINELA DE RESONANCIA ARCANO-TECNOLÓGICA',
      badgeText: 'SELECCIONADO ●',
      accentHex: '#a78bfa',
      emissiveHex: '#7c3aed',
      railNodeKey: 'tube-4',
      specs: [
        ['CONTENCIÓN', 'LAB-TUBE.4 SELLADO'],
        ['NÚCLEO EMISOR', 'CRISTAL VERDE 438 MHz'],
        ['ALETAS DORADAS', 'BLINDAJE MULTI-CAPA'],
        ['CAMPO DEFENSIVO', 'DIELÉCTRICO ACTIVO'],
        ['ESTABILIDAD', '99.2 %'],
        ['SALA ASIGNADA', '[BAJO CONSTRUCCION]'],
      ],
      descriptionLines: [
        'Centinela vertical de defensa modular resguardada dentro de lab-tube.4 para calibración de armónicos y escudo.',
        'Integra placas doradas articuladas y un núcleo de energía verde estabilizado por doble cámara de vacío.',
      ],
      bars: [0.94, 0.87, 0.96, 0.82, 0.91, 0.89, 0.95, 0.84, 0.93, 0.90],
      footer: '> GUARDIAN_SPIRE EN LAB-TUBE.4  > RESONANCIA ESTABLE',
    };
  }

  if (rawId === 'trash-man' || rawId.includes('trash')) {
    return {
      code: 'EXP-05 // HEAVY SHREDDER',
      title: 'TRASH-MAN',
      subtitle: 'UNIDAD DE TRITURACIÓN Y RECICLAJE INDUSTRIAL',
      badgeText: 'SELECCIONADO ●',
      accentHex: '#facc15',
      emissiveHex: '#eab308',
      railNodeKey: 'pulli-3',
      specs: [
        ['ANCLAJE RIEL', 'PULLI-3 ACOPLADO'],
        ['SALA ASIGNADA', 'TRASH COLLECTION'],
        ['ARMAMENTO', '3X SIERRAS CIRCULARES'],
        ['MANDÍBULA', 'COMPRESOR HIDRÁULICO'],
        ['PRUEBA ACTIVA', 'TOLVA Y FOSO DE RECICLAJE'],
        ['ESTADO NÚCLEO', 'EN LÍNEA'],
      ],
      descriptionLines: [
        'Autómata pesado suspendido en pulli-3 y asignado a la cámara industrial Trash Collection.',
        'Equipa mandíbula frontal articulada y sierras de acero para empujar residuos hacia el scrap hole.',
      ],
      bars: [0.89, 0.95, 0.81, 0.92, 0.86, 0.94, 0.78, 0.90, 0.88, 0.93],
      footer: '> TRASH-MAN EN PULLI-3  > SALA: TRASH COLLECTION ACTIVA',
    };
  }

  if (/lab[-_]?tube[._]?(00)?1\b/.test(rawId)) {
    return {
      code: 'EXP-02 // CRYO-UNIT 01',
      title: 'LAB-TUBE 01',
      subtitle: 'CÁPSULA DE PRESERVACIÓN CRIO-ESTÁTICA',
      badgeText: 'SELECCIONADO ●',
      accentHex: '#38bdf8',
      emissiveHex: '#0ea5e9',
      railNodeKey: 'tube-1',
      specs: [
        ['TEMPERATURA NÚCLEO', '-142.0 °C'],
        ['INTEGRIDAD SELLO', '99.4 %'],
        ['ATMÓSFERA INTERNA', 'NITRÓGENO / ARGÓN'],
        ['AISLAMIENTO', 'DOBLE CÁMARA VACÍO'],
        ['FLUJO TÉRMICO', '0.02 W/m·K'],
        ['ESTADO MÓDULO', 'ESTABILIZADO'],
      ],
      descriptionLines: [
        'Cilindro primario de aislamiento térmico suspendido en el monorriel superior. Diseñado para resguardar cultivos criogénicos.',
        'Mantiene regulación pasiva durante el desplazamiento sin fuga de presión ni vibración estructural.',
      ],
      bars: [0.62, 0.74, 0.68, 0.81, 0.59, 0.77, 0.72, 0.66, 0.84, 0.70],
      footer: '> LAB-TUBE 01 EN ESCÁNER  > CRIO-ESTABILIDAD NOMINAL',
    };
  }

  if (/lab[-_]?tube[._]?(00)?3\b/.test(rawId)) {
    return {
      code: 'EXP-03 // BIO-SPECIMEN 03',
      title: 'LAB-TUBE 03',
      subtitle: 'CONTENEDOR EXPERIMENTAL DE ALTA MASA',
      badgeText: 'SELECCIONADO ●',
      accentHex: '#fbbf24',
      emissiveHex: '#f59e0b',
      railNodeKey: 'tube-3',
      specs: [
        ['ESPÉCIMEN INTERNO', ctx.minotaurActive ? 'MINOTAUR ACOPLADO' : 'VACÍO'],
        ['CLASE CONTENCIÓN', 'NIVEL III SELLADO'],
        ['FLUJO MAGNÉTICO', '61.8 mT'],
        ['MASA SOPORTADA', '480 KG'],
        ['ESTABILIDAD PULSO', '98.7 %'],
        ['ANILLO SOPORTE', 'BLOQUEO ACTIVO'],
      ],
      descriptionLines: [
        'Módulo de contención reforzado con anclaje doble para especímenes experimentales pesados y calibración estructural.',
        'Monitorea densidad de flujo interno y amortiguación dinámica frente a cambios de estación en el laboratorio.',
      ],
      bars: [0.78, 0.86, 0.91, 0.72, 0.88, 0.69, 0.93, 0.81, 0.75, 0.84],
      footer: '> LAB-TUBE 03 EN ESCÁNER  > CONTENCIÓN CLASE III ACTIVA',
    };
  }

  if (/lab[-_]?tube[._]?(00)?4\b/.test(rawId)) {
    return {
      code: 'EXP-04 // RESONANCE 04',
      title: 'LAB-TUBE 04',
      subtitle: 'CÁMARA TERMINAL DE ALTA ENERGÍA',
      badgeText: 'SELECCIONADO ●',
      accentHex: '#a78bfa',
      emissiveHex: '#8b5cf6',
      railNodeKey: 'tube-4',
      specs: [
        ['UNID. CONTENIDA', ctx.guardianSpireActive ? 'GUARDIAN_SPIRE ACOPLADO' : 'VACÍO'],
        ['RESONANCIA BASE', '438.2 MHz'],
        ['BLINDAJE EXTERIOR', 'TITANIO / CUARZO'],
        ['CARGA RESIDUAL', '12.7 kW'],
        ['CAMPO INTERNO', 'DIELÉCTRICO PURO'],
        ['ESTADO MÓDULO', 'CONTENCIÓN ESTABLE'],
      ],
      descriptionLines: [
        'Unidad terminal construida con refuerzo dieléctrico para ensayos de resonancia y almacenamiento energético.',
        'Aísla armónicos de alta frecuencia mediante doble cámara de vacío controlada desde la consola central.',
      ],
      bars: [0.91, 0.64, 0.89, 0.95, 0.71, 0.86, 0.92, 0.68, 0.83, 0.90],
      footer: '> LAB-TUBE 04 EN ESCÁNER  > RESONANCIA 438.2 MHz  > LECTURA DIRECTA',
    };
  }

  if (/pulli[-_.]?[123]\b/.test(rawId)) {
    const isP1 = /pulli[-_.]?1\b/.test(rawId);
    const isP2 = /pulli[-_.]?2\b/.test(rawId);
    const num = isP1 ? '01' : isP2 ? '02' : '03';
    const hasWateringOnThis =
      ctx.wateringBotActive &&
      ((isP1 && ctx.wateringBotDockedPulli === 'pulli-1') ||
        (isP2 && ctx.wateringBotDockedPulli === 'pulli-2'));
    const hasBallOnThis = isP2 && Boolean(ctx.ballBotActive);
    const hasTrashOnThis = !isP1 && !isP2 && Boolean(ctx.trashManActive);
    const yokeStatus = hasWateringOnThis
      ? 'WATERING BOT ACOPLADO'
      : hasBallOnThis
        ? 'BALL BOT ACOPLADO'
        : hasTrashOnThis
          ? 'TRASH-MAN ACOPLADO'
          : 'LIBRE';
    return {
      code: `CARRIAGE-${num} // RAIL HOIST`,
      title: `PULLI-${num}`,
      subtitle: 'GRÚA POLIPASTO MOTORIZADA DE MONORRIEL',
      badgeText: 'SELECCIONADO ●',
      accentHex: '#38bdf8',
      emissiveHex: '#0284c7',
      railNodeKey: isP1 ? 'pulli-1' : isP2 ? 'pulli-2' : 'pulli-3',
      specs: [
        ['CAPACIDAD CARGA', '1,250 KG'],
        ['VELOCIDAD AVANCE', '0.17 U/S'],
        ['YUGO DE SUJECIÓN', yokeStatus],
        ['TORQUE MOTOR', '340 N·m'],
        ['TRACCIÓN MOTOR', 'SINCRONIZADA'],
        ['ESTADO PINZA', 'OPERATIVA'],
      ],
      descriptionLines: [
        `Carro polipasto #${num} del circuito aéreo encargado de suspender, alinear y trasladar módulos experimentales frente a la mesa.`,
        'Cuenta con sujeción electromagnética de alta resistencia y tracción sincronizada de precisión.',
      ],
      bars: [0.55, 0.72, 0.64, 0.79, 0.68, 0.75, 0.61, 0.82, 0.70, 0.66],
      footer: `> PULLI-${num} SELECCIONADO  > SISTEMA DE ARRASTRE NOMINAL`,
    };
  }

  const fallbackName = (ctx.selectedLabel || ctx.selectedId || 'MODELO').toUpperCase();
  return {
    code: 'EXP-GEN // LAB ARCHIVE',
    title: fallbackName,
    subtitle: 'FICHA TÉCNICA DE MODELO SELECCIONADO',
    badgeText: 'SELECCIONADO ●',
    accentHex: '#38bdf8',
    emissiveHex: '#0ea5e9',
    railNodeKey: null,
    specs: [
      ['IDENTIFICADOR', rawId.toUpperCase()],
      ['TELEMETRÍA', 'ACTIVA'],
      ['CALIBRACIÓN', 'NOMINAL'],
      ['ESTADO MÓDULO', 'SINCRONIZADO'],
    ],
    descriptionLines: [
      `Información de diagnóstico cargada exclusivamente para el modelo seleccionado (${fallbackName}).`,
      'Usa los botones laterales de la mesa para rotar otro experimento o presiona [F] nuevamente para limpiar la selección.',
    ],
    bars: [0.65, 0.75, 0.7, 0.8, 0.6, 0.78, 0.72, 0.85, 0.68, 0.74],
    footer: `> ${fallbackName} ACTIVO  > DATA SLATE SINCRONIZADO`,
  };
}

function drawGrid(ctx: CanvasRenderingContext2D, width: number, height: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  const step = 48;
  for (let x = 0; x <= width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}

function drawStandbyScreen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isEmissive: boolean
) {
  const pad = 56;
  const primary = isEmissive ? '#38bdf8' : '#7dd3fc';
  const muted = isEmissive ? 'rgba(56, 189, 248, 0.35)' : 'rgba(148, 163, 184, 0.45)';
  const amber = isEmissive ? '#f59e0b' : '#fbbf24';

  if (!isEmissive) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#04101c');
    bgGrad.addColorStop(0.5, '#071828');
    bgGrad.addColorStop(1, '#030b14');
    ctx.fillStyle = bgGrad;
  } else {
    ctx.fillStyle = '#020b14';
  }
  ctx.fillRect(0, 0, width, height);

  drawGrid(
    ctx,
    width,
    height,
    isEmissive ? 'rgba(56, 189, 248, 0.08)' : 'rgba(56, 189, 248, 0.12)'
  );

  // Outer Frame
  ctx.strokeStyle = primary;
  ctx.lineWidth = 4;
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  // Header
  ctx.fillStyle = 'rgba(14, 116, 144, 0.22)';
  ctx.fillRect(pad + 18, pad + 18, width - (pad + 18) * 2, 100);
  ctx.strokeStyle = primary;
  ctx.lineWidth = 2;
  ctx.strokeRect(pad + 18, pad + 18, width - (pad + 18) * 2, 100);

  ctx.fillStyle = primary;
  ctx.font = 'bold 34px monospace';
  ctx.fillText('DATA SLATE // TERMINAL 04', pad + 40, pad + 64);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '20px monospace';
  ctx.fillText('ARCHIVO DE EXPERIMENTOS DEL LABORATORIO', pad + 40, pad + 98);

  // Standby badge
  ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
  ctx.fillRect(width - pad - 230, pad + 38, 190, 48);
  ctx.strokeStyle = amber;
  ctx.strokeRect(width - pad - 230, pad + 38, 190, 48);
  ctx.fillStyle = amber;
  ctx.font = 'bold 22px monospace';
  ctx.fillText('EN ESPERA ○', width - pad - 208, pad + 70);

  // Center Lock / Awaiting Selection Box
  const centerY = pad + 170;
  const centerH = 510;
  ctx.fillStyle = 'rgba(4, 16, 28, 0.84)';
  ctx.fillRect(pad + 24, centerY, width - (pad + 24) * 2, centerH);
  ctx.strokeStyle = muted;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad + 24, centerY, width - (pad + 24) * 2, centerH);

  // Lock icon / Radar reticle in center
  const cx = width / 2;
  const cy = centerY + 140;
  ctx.strokeStyle = amber;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = muted;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 82, 0, Math.PI * 2);
  ctx.stroke();

  // Padlock body
  ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
  ctx.fillRect(cx - 26, cy - 8, 52, 40);
  ctx.strokeStyle = amber;
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - 26, cy - 8, 52, 40);
  ctx.beginPath();
  ctx.arc(cx, cy - 8, 17, Math.PI, 0);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('SIN MODELO SELECCIONADO', cx, centerY + 275);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '22px monospace';
  ctx.fillText('La información técnica solo se muestra cuando', cx, centerY + 332);
  ctx.fillText('el experimento correspondiente está seleccionado.', cx, centerY + 366);

  ctx.fillStyle = primary;
  ctx.font = 'bold 23px monospace';
  ctx.fillText('1. Posiciona un modelo frente a la mesa', cx, centerY + 428);
  ctx.fillText('2. Presiona el botón central [F] para activarlo', cx, centerY + 464);
  ctx.textAlign = 'left';

  // Bottom standby rail map (locked slots only, zero model data shown)
  const slotsY = centerY + centerH + 34;
  const slotsH = height - pad - 24 - slotsY;
  ctx.fillStyle = 'rgba(4, 16, 28, 0.78)';
  ctx.fillRect(pad + 24, slotsY, width - (pad + 24) * 2, slotsH);
  ctx.strokeStyle = muted;
  ctx.lineWidth = 2;
  ctx.strokeRect(pad + 24, slotsY, width - (pad + 24) * 2, slotsH);

  ctx.fillStyle = primary;
  ctx.font = 'bold 22px monospace';
  ctx.fillText('ESTACIONES DE RIEL // ENLACE EN ESPERA', pad + 46, slotsY + 42);

  const slotLabels = ['SLOT 01', 'SLOT 02', 'SLOT 03', 'SLOT 04', 'SLOT 05'];
  const slotW = (width - (pad + 46) * 2 - 4 * 16) / 5;
  slotLabels.forEach((lbl, idx) => {
    const sx = pad + 46 + idx * (slotW + 16);
    const sy = slotsY + 78;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(sx, sy, slotW, 130);
    ctx.strokeStyle = muted;
    ctx.strokeRect(sx, sy, slotW, 130);

    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(lbl, sx + 22, sy + 52);
    ctx.font = '16px monospace';
    ctx.fillText('OCULTO', sx + 28, sy + 92);
  });

  ctx.fillStyle = '#94a3b8';
  ctx.font = '19px monospace';
  ctx.fillText('> DATA SLATE LISTO  > ESPERANDO SELECCIÓN EN CONSOLA [F]', pad + 46, slotsY + slotsH - 30);
}

function drawSelectedModelScreen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  profile: ModelProfile,
  isEmissive: boolean
) {
  const pad = 56;
  const accent = profile.accentHex;
  const primary = '#38BDF8';
  const secondary = isEmissive ? '#22d3ee' : '#67e8f9';
  const dim = isEmissive ? 'rgba(52, 211, 153, 0.30)' : 'rgba(52, 211, 153, 0.40)';

  if (!isEmissive) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#041a16');
    bgGrad.addColorStop(0.5, '#03271e');
    bgGrad.addColorStop(1, '#02120f');
    ctx.fillStyle = bgGrad;
  } else {
    ctx.fillStyle = '#02130e';
  }
  ctx.fillRect(0, 0, width, height);

  drawGrid(
    ctx,
    width,
    height,
    isEmissive ? 'rgba(16, 185, 129, 0.09)' : 'rgba(16, 185, 129, 0.14)'
  );

  // Outer Frame
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  // Header Banner
  ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
  ctx.fillRect(pad + 16, pad + 16, width - (pad + 16) * 2, 118);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad + 16, pad + 16, width - (pad + 16) * 2, 118);

  ctx.fillStyle = secondary;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(profile.code, pad + 38, pad + 48);

  ctx.fillStyle = accent;
  ctx.font = 'bold 42px monospace';
  ctx.fillText(profile.title, pad + 38, pad + 92);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '19px monospace';
  ctx.fillText(profile.subtitle, pad + 38, pad + 122);

  // Active Badge Top-Right
  ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
  ctx.fillRect(width - pad - 248, pad + 36, 210, 46);
  ctx.strokeStyle = accent;
  ctx.strokeRect(width - pad - 248, pad + 36, 210, 46);
  ctx.fillStyle = accent;
  ctx.font = 'bold 21px monospace';
  ctx.fillText(profile.badgeText, width - pad - 230, pad + 67);

  // Rail Position Schematic Panel
  const railY = pad + 154;
  const railH = 220;
  ctx.fillStyle = 'rgba(3, 22, 17, 0.78)';
  ctx.fillRect(pad + 16, railY, width - (pad + 16) * 2, railH);
  ctx.strokeStyle = dim;
  ctx.lineWidth = 2;
  ctx.strokeRect(pad + 16, railY, width - (pad + 16) * 2, railH);

  ctx.fillStyle = secondary;
  ctx.font = 'bold 20px monospace';
  ctx.fillText('LOCALIZACIÓN EN MONORRIEL & ESTADO DE VÍNCULO', pad + 36, railY + 36);

  ctx.strokeStyle = secondary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(pad + 76, railY + 118);
  ctx.bezierCurveTo(
    pad + 260,
    railY + 62,
    width - pad - 260,
    railY + 166,
    width - pad - 76,
    railY + 112
  );
  ctx.stroke();

  const nodes: Array<{
    key: ModelProfile['railNodeKey'];
    x: number;
    y: number;
    label: string;
  }> = [
    { key: 'pulli-3', x: pad + 100, y: railY + 110, label: 'PULLI-3' },
    { key: 'tube-1', x: pad + 235, y: railY + 95, label: 'TUBE-1' },
    { key: 'pulli-2', x: pad + 375, y: railY + 94, label: 'PULLI-2' },
    { key: 'pulli-1', x: width - pad - 375, y: railY + 115, label: 'PULLI-1' },
    { key: 'tube-3', x: width - pad - 235, y: railY + 130, label: 'TUBE-3' },
    { key: 'tube-4', x: width - pad - 100, y: railY + 116, label: 'TUBE-4' },
  ];

  nodes.forEach((nd) => {
    const active = profile.railNodeKey === nd.key;
    ctx.fillStyle = active ? accent : '#334155';
    ctx.beginPath();
    ctx.arc(nd.x, nd.y, active ? 17 : 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = active ? accent : '#64748b';
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(nd.x, nd.y, active ? 27 : 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = active ? accent : '#94a3b8';
    ctx.font = active ? 'bold 18px monospace' : '15px monospace';
    ctx.fillText(nd.label, nd.x - 35, nd.y + 48);
  });

  ctx.fillStyle = primary;
  ctx.font = '18px monospace';
  ctx.fillText(
    `MODELO EN PANTALLA: ${profile.title}   |   ESTADO: ACTIVO`,
    pad + 36,
    railY + railH - 22
  );

  // Two-column specs + spectrum bars
  const statsY = railY + railH + 22;
  const totalInnerW = width - (pad + 16) * 2;
  const leftW = Math.round(totalInnerW * 0.62);
  const rightW = totalInnerW - leftW - 20;
  const statsH = 310;

  // Left: Model Specifications Table
  ctx.fillStyle = 'rgba(3, 22, 17, 0.78)';
  ctx.fillRect(pad + 16, statsY, leftW, statsH);
  ctx.strokeStyle = dim;
  ctx.strokeRect(pad + 16, statsY, leftW, statsH);

  ctx.fillStyle = secondary;
  ctx.font = 'bold 21px monospace';
  ctx.fillText('ESPECIFICACIONES DEL MODELO', pad + 36, statsY + 36);

  profile.specs.slice(0, 6).forEach(([k, v], idx) => {
    const ry = statsY + 78 + idx * 38;
    ctx.fillStyle = '#38BDF8';
    ctx.font = '17px monospace';
    ctx.fillText(k, pad + 36, ry);
    ctx.fillStyle = idx === 0 ? accent : '#f8fafc';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(v, pad + 245, ry);
  });

  // Right: Flux Bars
  const rightX = pad + 16 + leftW + 20;
  ctx.fillStyle = 'rgba(3, 22, 17, 0.78)';
  ctx.fillRect(rightX, statsY, rightW, statsH);
  ctx.strokeStyle = dim;
  ctx.strokeRect(rightX, statsY, rightW, statsH);

  ctx.fillStyle = secondary;
  ctx.font = 'bold 20px monospace';
  ctx.fillText('PERFIL ENERGÍA', rightX + 20, statsY + 36);

  const barW = (rightW - 44) / profile.bars.length;
  profile.bars.forEach((val, idx) => {
    const bx = rightX + 22 + idx * barW;
    const maxBh = 210;
    const bh = maxBh * val;
    const by = statsY + statsH - 28 - bh;
    ctx.fillStyle = val > 0.88 ? accent : idx % 2 === 0 ? primary : secondary;
    ctx.fillRect(bx + 3, by, barW - 8, bh);
  });

  // Bottom Description & Lore Panel
  const descY = statsY + statsH + 22;
  const descH = height - pad - 16 - descY;
  ctx.fillStyle = 'rgba(3, 22, 17, 0.82)';
  ctx.fillRect(pad + 16, descY, totalInnerW, descH);
  ctx.strokeStyle = dim;
  ctx.strokeRect(pad + 16, descY, totalInnerW, descH);

  ctx.fillStyle = accent;
  ctx.font = 'bold 21px monospace';
  ctx.fillText(`INFORME TÉCNICO // ${profile.title}`, pad + 36, descY + 38);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '20px monospace';
  let textCursorY = descY + 78;
  const maxTextW = totalInnerW - 72;
  for (const paragraph of profile.descriptionLines) {
    const wrapped = wrapTextLines(ctx, paragraph, maxTextW);
    for (const line of wrapped) {
      if (textCursorY < descY + descH - 48) {
        ctx.fillText(line, pad + 36, textCursorY);
        textCursorY += 29;
      }
    }
    textCursorY += 10;
  }

  ctx.fillStyle = primary;
  ctx.font = '18px monospace';
  ctx.fillText(profile.footer, pad + 36, descY + descH - 22);
}

function createDynamicScreenController(): {
  screenMat: THREE.MeshStandardMaterial;
  controller: DataSlateScreenController;
} {
  const width = 1024;
  const height = 1280;

  const dCanvas = document.createElement('canvas');
  dCanvas.width = width;
  dCanvas.height = height;
  const dCtx = dCanvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = width;
  eCanvas.height = height;
  const eCtx = eCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = width;
  rCanvas.height = height;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#222222';
  rCtx.fillRect(0, 0, width, height);

  const map = new THREE.CanvasTexture(dCanvas);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.anisotropy = 8;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  const screenMat = new THREE.MeshStandardMaterial({
    name: 'DataSlateScreenMat',
    map,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap,
    emissiveIntensity: 1.55,
    roughnessMap,
    roughness: 0.22,
    metalness: 0.15,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
  });

  let lastSignature = '';

  const applyPostFX = () => {
    for (let y = 0; y < height; y += 6) {
      dCtx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      dCtx.fillRect(0, y, width, 2);
      eCtx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      eCtx.fillRect(0, y, width, 2);
    }
    const vig = dCtx.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.25,
      width / 2,
      height / 2,
      height * 0.65
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,8,6,0.55)');
    dCtx.fillStyle = vig;
    dCtx.fillRect(0, 0, width, height);
  };

  const updateScreen = (ctx: DataSlateSelectionContext) => {
    const signature = JSON.stringify([
      ctx.selectedId ?? null,
      ctx.selectedLabel ?? null,
      ctx.activeRoomId ?? null,
      ctx.activeRoomLabel ?? null,
      ctx.wateringBotDockedPulli ?? null,
      Boolean(ctx.wateringBotActive),
      Boolean(ctx.ballBotActive),
      Boolean(ctx.minotaurActive),
      Boolean(ctx.guardianSpireActive),
      Boolean(ctx.trashManActive),
    ]);
    if (signature === lastSignature) return;
    lastSignature = signature;

    const profile = resolveSelectedModelProfile(ctx);
    if (!profile) {
      drawStandbyScreen(dCtx, width, height, false);
      drawStandbyScreen(eCtx, width, height, true);
      screenMat.emissive.set('#38bdf8');
      screenMat.emissiveIntensity = 1.2;
    } else {
      drawSelectedModelScreen(dCtx, width, height, profile, false);
      drawSelectedModelScreen(eCtx, width, height, profile, true);
      screenMat.emissive.set(profile.emissiveHex);
      screenMat.emissiveIntensity = 1.55;
    }

    applyPostFX();
    map.needsUpdate = true;
    emissiveMap.needsUpdate = true;
  };

  // Start in standby ("sin modelo seleccionado") so no model info shows until selected
  updateScreen({ selectedId: null, selectedLabel: null });

  const dispose = () => {
    map.dispose();
    emissiveMap.dispose();
    roughnessMap.dispose();
    screenMat.dispose();
  };

  return {
    screenMat,
    controller: { updateScreen, dispose },
  };
}

function createDataSlateChassisTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 512;

  const dCanvas = document.createElement('canvas');
  dCanvas.width = size;
  dCanvas.height = size;
  const dCtx = dCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = size;
  eCanvas.height = size;
  const eCtx = eCanvas.getContext('2d')!;

  const baseGrad = dCtx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#2a3952');
  baseGrad.addColorStop(0.5, '#1e293d');
  baseGrad.addColorStop(1, '#141c2b');
  dCtx.fillStyle = baseGrad;
  dCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#7a7a7a';
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 18 + Math.random() * 54;
    dCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(10,15,25,0.06)';
    dCtx.fillRect(x, y, len, 1.5);
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.08)' : 'rgba(80,80,80,0.08)';
    bCtx.fillRect(x, y, len, 1.5);
  }

  const step = 256;
  for (let px = 0; px < size; px += step) {
    for (let py = 0; py < size; py += step) {
      dCtx.strokeStyle = '#1e293b';
      dCtx.lineWidth = 5;
      dCtx.strokeRect(px + 4, py + 4, step - 8, step - 8);

      bCtx.strokeStyle = '#262626';
      bCtx.lineWidth = 6;
      bCtx.strokeRect(px + 4, py + 4, step - 8, step - 8);

      dCtx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
      dCtx.lineWidth = 1.5;
      dCtx.strokeRect(px + 14, py + 14, step - 28, step - 28);

      const rivets = [
        [px + 22, py + 22],
        [px + step - 22, py + 22],
        [px + 22, py + step - 22],
        [px + step - 22, py + step - 22],
      ];
      for (const [rx, ry] of rivets) {
        dCtx.fillStyle = '#1e293b';
        dCtx.beginPath();
        dCtx.arc(rx, ry, 5, 0, Math.PI * 2);
        dCtx.fill();
        dCtx.fillStyle = '#94a3b8';
        dCtx.beginPath();
        dCtx.arc(rx - 1, ry - 1, 2.5, 0, Math.PI * 2);
        dCtx.fill();

        bCtx.fillStyle = '#dedede';
        bCtx.beginPath();
        bCtx.arc(rx, ry, 4, 0, Math.PI * 2);
        bCtx.fill();
      }

      dCtx.fillStyle = '#1e293b';
      for (let v = 0; v < 4; v++) {
        dCtx.fillRect(px + 48 + v * 16, py + step - 34, 10, 14);
        bCtx.fillStyle = '#202020';
        bCtx.fillRect(px + 48 + v * 16, py + step - 34, 10, 14);
      }

      dCtx.fillStyle = '#38bdf8';
      dCtx.beginPath();
      dCtx.arc(px + step - 46, py + 32, 3.5, 0, Math.PI * 2);
      dCtx.fill();

      eCtx.fillStyle = '#38bdf8';
      eCtx.beginPath();
      eCtx.arc(px + step - 46, py + 32, 4, 0, Math.PI * 2);
      eCtx.fill();

      dCtx.fillStyle = '#eab308';
      dCtx.fillRect(px + 44, py + 28, 36, 4);
      rCtx.fillStyle = '#484848';
      rCtx.fillRect(px + 44, py + 28, 36, 4);
    }
  }

  const makeTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: makeTex(dCanvas, true),
    roughnessMap: makeTex(rCanvas, false),
    bumpMap: makeTex(bCanvas, false),
    emissiveMap: makeTex(eCanvas, true),
  };
}

function createChassisMaterial(): THREE.MeshStandardMaterial {
  const chassis = createDataSlateChassisTextures();
  return new THREE.MeshStandardMaterial({
    name: 'DataSlateChassisMat',
    map: chassis.map,
    roughnessMap: chassis.roughnessMap,
    bumpMap: chassis.bumpMap,
    bumpScale: 0.03,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: chassis.emissiveMap,
    emissiveIntensity: 1.2,
    roughness: 0.45,
    metalness: 0.65,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });
}

/**
 * Remaps the planar screen primitive UVs cleanly to [0, 1] x [0, 1] using local XY bounds,
 * applies procedural chassis + dynamic selection-gated screen textures to data slate.glb,
 * and returns a controller to update the displayed model info whenever selection changes.
 */
export function applyDataSlateTexturesAndUVs(slateRoot: THREE.Object3D): DataSlateScreenController {
  const { screenMat, controller } = createDynamicScreenController();
  const chassisMat = createChassisMaterial();
  const cybertechMat = createCyberpunkCableMaterial();

  slateRoot.traverse((obj) => {
    const lower = (obj.name || '').toLowerCase();
    // Hide the spawn anchor cube (e.g. "slate spawn" / "slate_spawn") so it does not poke out of the textured slate base
    if (
      obj !== slateRoot &&
      !lower.endsWith('_spawned_model') &&
      /(?:^|[\s_-])spawn(?:er)?(?:[._-]?\d+)?$/i.test(lower)
    ) {
      obj.visible = false;
      obj.castShadow = false;
      obj.receiveShadow = false;
      return;
    }

    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;

    const geom = obj.geometry;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const isScreenMaterial = (m: THREE.Material | undefined) => {
      if (!m) return false;
      const mName = (m.name || '').toLowerCase();
      if (mName === 'material.001' || mName === 'material.002' || mName.includes('screen')) return true;
      if (mName === 'material.016' || mName.includes('cybertech')) return false;
      if ('transmission' in m && typeof (m as THREE.MeshPhysicalMaterial).transmission === 'number' && (m as THREE.MeshPhysicalMaterial).transmission > 0) {
        return false;
      }
      if ('color' in m && m.color instanceof THREE.Color) {
        // Screen material in data slate.glb is opaque dark green (g > r*1.8 && g > b*1.8)
        if (m.color.g > m.color.r * 1.8 && m.color.g > m.color.b * 1.8) return true;
      }
      return false;
    };

    const isBaseChassisMaterial = (m: THREE.Material | undefined) => {
      if (!m) return false;
      const mName = (m.name || '').toLowerCase();
      return mName === 'base' || mName.startsWith('base.') || mName === 'material';
    };

    const isCybertechMaterial = (m: THREE.Material | undefined) => {
      if (!m) return false;
      const mName = (m.name || '').toLowerCase();
      return mName.includes('cybertech');
    };

    const singleScreen = !Array.isArray(obj.material) && isScreenMaterial(obj.material);

    if (singleScreen) {
      const posAttr = geom.attributes.position;
      if (posAttr && posAttr.count > 0) {
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const y = posAttr.getY(i);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        const spanX = Math.max(0.001, maxX - minX);
        const spanY = Math.max(0.001, maxY - minY);
        const uvArr = new Float32Array(posAttr.count * 2);
        for (let i = 0; i < posAttr.count; i++) {
          uvArr[i * 2] = (posAttr.getX(i) - minX) / spanX;
          uvArr[i * 2 + 1] = (posAttr.getY(i) - minY) / spanY;
        }
        geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      }
      obj.material = screenMat;
    } else if (Array.isArray(obj.material)) {
      obj.material = mats.map((m) =>
        isScreenMaterial(m)
          ? screenMat
          : isBaseChassisMaterial(m)
            ? chassisMat
            : isCybertechMaterial(m)
              ? cybertechMat
              : m
      );
    } else if (isBaseChassisMaterial(obj.material)) {
      obj.material = chassisMat;
    } else if (isCybertechMaterial(obj.material)) {
      obj.material = cybertechMat;
    }

    // Add crisp glowing cyan/emerald wireframe edge highlight on every Data Slate mesh
    if (!obj.getObjectByName('data-slate-edge-highlight')) {
      const edges = new THREE.EdgesGeometry(geom, 24);
      const edgeMat = new THREE.LineBasicMaterial({
        color: singleScreen ? 0x34d399 : 0x38bdf8,
        transparent: true,
        opacity: singleScreen ? 0.95 : 0.72,
        depthWrite: false,
      });
      const edgeLines = new THREE.LineSegments(edges, edgeMat);
      edgeLines.name = 'data-slate-edge-highlight';
      edgeLines.userData.isHighlightHelper = true;
      obj.add(edgeLines);
    }
  });

  // Attach controller reference on slateRoot userData so spawnerSystem or LabCanvas can locate it effortlessly
  slateRoot.userData.dataSlateScreenController = controller;

  // Add holographic floor halo, floating overhead beacon, and dedicated illumination around the Data Slate
  if (!slateRoot.getObjectByName('data-slate-highlight-rig')) {
    slateRoot.updateMatrixWorld(true);
    const slateNode =
      slateRoot.getObjectByName('data_slate') ||
      slateRoot.getObjectByName('data slate') ||
      slateRoot;

    const slateBox = new THREE.Box3();
    slateNode.traverse((child) => {
      if (child instanceof THREE.Mesh && child.visible && !child.userData?.isHighlightHelper) {
        slateBox.expandByObject(child);
      }
    });

    if (!slateBox.isEmpty()) {
      const center = new THREE.Vector3();
      slateBox.getCenter(center);

      const rig = new THREE.Group();
      rig.name = 'data-slate-highlight-rig';
      rig.userData.isHighlightHelper = true;

      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(2.35, 2.75, 48),
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.set(center.x, slateBox.min.y + 0.04, center.z);
      outerRing.userData.isHighlightHelper = true;
      rig.add(outerRing);

      const innerRing = new THREE.Mesh(
        new THREE.RingGeometry(1.85, 2.02, 48),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.set(center.x, slateBox.min.y + 0.05, center.z);
      innerRing.userData.isHighlightHelper = true;
      rig.add(innerRing);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 2.15, 6.8, 32, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.11,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      pillar.position.set(center.x, slateBox.min.y + 3.45, center.z);
      pillar.userData.isHighlightHelper = true;
      rig.add(pillar);

      const beacon = new THREE.Group();
      beacon.name = 'data-slate-highlight-beacon';
      beacon.position.set(center.x, slateBox.max.y + 0.95, center.z);
      beacon.userData.baseY = slateBox.max.y + 0.95;
      beacon.userData.isHighlightHelper = true;

      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
        })
      );
      diamond.userData.isHighlightHelper = true;
      beacon.add(diamond);

      const beaconRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.045, 12, 36),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
        })
      );
      beaconRing.rotation.x = Math.PI / 2;
      beaconRing.userData.isHighlightHelper = true;
      beacon.add(beaconRing);

      rig.add(beacon);

      const slateQuat = new THREE.Quaternion();
      slateNode.getWorldQuaternion(slateQuat);
      const screenFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(slateQuat);
      screenFwd.y = 0;
      if (screenFwd.lengthSq() < 0.001) screenFwd.set(-0.75, 0, -0.66);
      screenFwd.normalize();

      const frontLight = new THREE.PointLight(0x6ee7b7, 7.0, 20, 1.35);
      frontLight.position.set(
        center.x + screenFwd.x * 3.0,
        center.y + 0.8,
        center.z + screenFwd.z * 3.0
      );
      rig.add(frontLight);

      const topRimLight = new THREE.PointLight(0x38bdf8, 4.5, 16, 1.4);
      topRimLight.position.set(center.x, slateBox.max.y + 1.4, center.z);
      rig.add(topRimLight);

      slateRoot.add(rig);
    }
  }

  return controller;
}
