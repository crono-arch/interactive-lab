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
  name: 'Research Lab Facility (Main Level)',
  category: 'Facility',
  fileName: 'lab-compressed.glb',
  path: '/models/lab-compressed.glb',
  tagline: 'Main playable level with arrival corridor and player spawn point',
  description: 'The primary research complex. Spawns the player at [player-spawn] in the arrival corridor, leading past proximity airlock blast gates into the central laboratory and testing grounds.',
  accentColor: '#06b6d4',
  isEnvironment: true,
  scaleModifier: 1.0,
  specs: [
    { label: 'Main Level', value: 'lab-compressed.glb (Optimized Meshopt)' },
    { label: 'Spawn Coordinate', value: 'player-spawn [X: 0.86, Y: 3.77, Z: 39.47]' },
    { label: 'Initial Heading', value: 'Corridor North (towards Airlock Gate Z: 11.2)' },
    { label: 'Interactive Zones', value: 'Corridor, Trigger Gate, Central Lab, Ballistics Bay' }
  ]
};

export const LAB_MODELS: ModelItem[] = [MAIN_LEVEL];
