import type { StageId } from '../engine/types';

export type HazardKind =
  // Orna's Classroom (Physics)
  | 'PENDULUM'
  | 'CIRCUIT_SPARK'
  | 'AIR_TRACK'
  // Steampunk's Lab (Robotics)
  | 'LATHE_SPRAY'
  | 'STEAM_VENT'
  | 'GANTRY_CRANE'
  // Nachson Class (English & Computer Lab)
  | 'COMPUTER_SURGE'
  | 'ROLLING_CHAIR'
  | 'TEXTBOOK_DROP';

export interface StageHazardDescriptor {
  kind: HazardKind;
  name: string;
  telegraphFrames: number;
  activeFrames: number;
  damage: number;
}

export interface StageConfig {
  id: StageId;
  name: string;
  subtitle: string;
  accentColor: string;
  floorTheme: 'lab_table' | 'workshop' | 'classroom';
  hazardSummary: string;
  hazards: StageHazardDescriptor[];
}

export const STAGES: StageConfig[] = [
  {
    id: 'orna_classroom',
    name: "ORNA'S CLASSROOM",
    subtitle: 'Physics Lab Tables',
    accentColor: '#38bdf8',
    floorTheme: 'lab_table',
    hazardSummary: 'Pendulum • Circuit Spark • Air-Track',
    hazards: [
      { kind: 'PENDULUM', name: 'SWINGING PENDULUM', telegraphFrames: 72, activeFrames: 110, damage: 9 },
      { kind: 'CIRCUIT_SPARK', name: 'CIRCUIT SPARK', telegraphFrames: 76, activeFrames: 52, damage: 10 },
      { kind: 'AIR_TRACK', name: 'AIR-TRACK ICE', telegraphFrames: 55, activeFrames: 280, damage: 0 },
    ],
  },
  {
    id: 'steampunk_lab',
    name: "STEAMPUNK'S LAB",
    subtitle: 'Robotics Workshop',
    accentColor: '#f59e0b',
    floorTheme: 'workshop',
    hazardSummary: 'Lathe Spray • Steam Vent • Gantry Crane',
    hazards: [
      { kind: 'LATHE_SPRAY', name: 'LATHE SPARK SPRAY', telegraphFrames: 72, activeFrames: 50, damage: 9 },
      { kind: 'STEAM_VENT', name: 'PNEUMATIC STEAM VENT', telegraphFrames: 72, activeFrames: 64, damage: 4 },
      { kind: 'GANTRY_CRANE', name: 'GANTRY CRANE HOOK', telegraphFrames: 66, activeFrames: 150, damage: 8 },
    ],
  },
  {
    id: 'nachson_class',
    name: 'NACHSON CLASS',
    subtitle: 'English & Computer Lab',
    accentColor: '#4ade80',
    floorTheme: 'classroom',
    hazardSummary: 'PC Surge • Rolling Chair • Textbook Drop',
    hazards: [
      { kind: 'COMPUTER_SURGE', name: 'PC MONITOR SURGE', telegraphFrames: 74, activeFrames: 52, damage: 10 },
      { kind: 'ROLLING_CHAIR', name: 'RUNAWAY CHAIR', telegraphFrames: 66, activeFrames: 110, damage: 10 },
      { kind: 'TEXTBOOK_DROP', name: 'POP-QUIZ DROP', telegraphFrames: 74, activeFrames: 42, damage: 9 },
    ],
  },
];

export function getStageConfig(stageId: StageId): StageConfig {
  return STAGES.find((s) => s.id === stageId) ?? STAGES[0];
}
