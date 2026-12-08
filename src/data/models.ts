export interface ModelItem {
  id: string;
  name: string;
  category: 'Environment' | 'Facility';
  fileName: string;
  path: string;
  tagline: string;
  description: string;
  specs: { label: string; value: string }[];
  accentColor: string;
  isEnvironment?: boolean;
  scaleModifier?: number;
  rotationOffset?: [number, number, number];
}

export const MAIN_LEVEL: ModelItem = {
  id: 'lab-main',
  name: 'Research Lab Facility (laboratoy3)',
  category: 'Facility',
  fileName: 'laboratoy3.glb',
  path: './models/laboratoy3.glb',
  tagline: 'Main playable level with spawner-counterpart placement and player spawn point',
  description: 'The primary research complex (laboratoy3.glb). Automatically pairs every ("something" spawner) with its counterpart spawn/model at the exact same world position and aligns the player at player-spawn.',
  accentColor: '#06b6d4',
  isEnvironment: true,
  scaleModifier: 1.0,
  specs: [
    { label: 'Main Level', value: 'laboratoy3.glb' },
    { label: 'Spawn Coordinate', value: 'player-spawn / player spawner' },
    { label: 'Spawner System', value: 'Auto-pairs "<something> spawner" with counterpart spawn/model' },
    { label: 'Interactive Zones', value: 'Corridor, Trigger Gate, Central Lab, Rail Console, Spawners' }
  ]
};

export const LAB_MODELS: ModelItem[] = [MAIN_LEVEL];
