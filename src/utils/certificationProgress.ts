export type CertifiableUnitId = 'watering-bot' | 'minotaur' | 'trash-man' | 'ball-bot';

export interface CertifiableUnitSpec {
  id: CertifiableUnitId;
  label: string;
  shortLabel: string;
  roomLabel: string;
  goalLabel: string;
  targetCount: number;
  accentHex: number;
  accentCss: string;
}

export const CERTIFIABLE_UNITS: readonly CertifiableUnitSpec[] = [
  {
    id: 'watering-bot',
    label: 'Watering Bot',
    shortLabel: 'Watering',
    roomLabel: 'Water Bot Range',
    goalLabel: 'objetivos',
    targetCount: 3,
    accentHex: 0x06b6d4,
    accentCss: '#06b6d4',
  },
  {
    id: 'minotaur',
    label: 'Minotaur',
    shortLabel: 'Minotaur',
    roomLabel: 'Training Room 2',
    goalLabel: 'enemigo',
    targetCount: 1,
    accentHex: 0xf97316,
    accentCss: '#f97316',
  },
  {
    id: 'trash-man',
    label: 'Trash Man',
    shortLabel: 'Trash Man',
    roomLabel: 'Trash Collection',
    goalLabel: 'desechos',
    targetCount: 5,
    accentHex: 0x10b981,
    accentCss: '#10b981',
  },
  {
    id: 'ball-bot',
    label: 'Ball Bot',
    shortLabel: 'Ball Bot',
    roomLabel: 'Racing Room',
    goalLabel: 'vuelta',
    targetCount: 1,
    accentHex: 0xf59e0b,
    accentCss: '#f59e0b',
  },
] as const;

export const CERTIFIABLE_UNIT_MAP: Record<CertifiableUnitId, CertifiableUnitSpec> = {
  'watering-bot': CERTIFIABLE_UNITS[0],
  minotaur: CERTIFIABLE_UNITS[1],
  'trash-man': CERTIFIABLE_UNITS[2],
  'ball-bot': CERTIFIABLE_UNITS[3],
};

export interface UnitCertificationRecord {
  certified: boolean;
  calibratedCount: number;
  bestProgress: number;
  certifiedAt: number | null;
}

export interface LabCertificationState {
  version: 1;
  units: Record<CertifiableUnitId, UnitCertificationRecord>;
}

export interface LabRankInfo {
  title: string;
  certifiedCount: number;
  totalCount: number;
  isMaster: boolean;
}

const STORAGE_KEY = 'cyberlab_certifications_v1';

export function createEmptyCertificationState(): LabCertificationState {
  return {
    version: 1,
    units: {
      'watering-bot': { certified: false, calibratedCount: 0, bestProgress: 0, certifiedAt: null },
      minotaur: { certified: false, calibratedCount: 0, bestProgress: 0, certifiedAt: null },
      'trash-man': { certified: false, calibratedCount: 0, bestProgress: 0, certifiedAt: null },
      'ball-bot': { certified: false, calibratedCount: 0, bestProgress: 0, certifiedAt: null },
    },
  };
}

export function isCertifiableUnitId(id: string | null | undefined): id is CertifiableUnitId {
  return id === 'watering-bot' || id === 'minotaur' || id === 'trash-man' || id === 'ball-bot';
}

export function loadCertificationState(): LabCertificationState {
  const fallback = createEmptyCertificationState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LabCertificationState> | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.units) return fallback;

    const next = createEmptyCertificationState();
    for (const spec of CERTIFIABLE_UNITS) {
      const rec = parsed.units[spec.id];
      if (rec && typeof rec === 'object') {
        next.units[spec.id] = {
          certified: Boolean(rec.certified),
          calibratedCount:
            typeof rec.calibratedCount === 'number' && Number.isFinite(rec.calibratedCount)
              ? Math.max(0, Math.floor(rec.calibratedCount))
              : 0,
          bestProgress:
            typeof rec.bestProgress === 'number' && Number.isFinite(rec.bestProgress)
              ? Math.max(0, Math.min(spec.targetCount, Math.floor(rec.bestProgress)))
              : 0,
          certifiedAt:
            typeof rec.certifiedAt === 'number' && Number.isFinite(rec.certifiedAt)
              ? rec.certifiedAt
              : null,
        };
      }
    }
    return next;
  } catch {
    return fallback;
  }
}

export function saveCertificationState(state: LabCertificationState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully
  }
}

export function clearCertificationStorage(): LabCertificationState {
  const empty = createEmptyCertificationState();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return empty;
}

export function getCertifiedCount(state: LabCertificationState): number {
  let count = 0;
  for (const spec of CERTIFIABLE_UNITS) {
    if (state.units[spec.id].certified) count++;
  }
  return count;
}

export function getLabRankInfo(state: LabCertificationState): LabRankInfo {
  const certifiedCount = getCertifiedCount(state);
  const totalCount = CERTIFIABLE_UNITS.length;
  const titles = ['Aprendiz', 'Técnico', 'Especialista', 'Ingeniero', 'Maestro'];
  return {
    title: titles[Math.min(certifiedCount, titles.length - 1)],
    certifiedCount,
    totalCount,
    isMaster: certifiedCount >= totalCount,
  };
}
