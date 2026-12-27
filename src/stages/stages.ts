import type { StageId, StagePlatform } from '../engine/types';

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
  /**
   * Optional one-way platforms in world coordinates (`x` = left edge, `y` = top surface).
   * Arena spans x ∈ [STAGE_LEFT, STAGE_RIGHT] = [28, 596], floor at GROUND_Y = 232.
   * A normal jump peaks ~77px above the floor, so keep platform tops at y ≥ ~165 to stay
   * reachable in a single jump.
   */
  platforms: StagePlatform[];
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
    // Two low, narrow wall-mounted physics lab shelves near each side of the room
    platforms: [
      { id: 'orna_shelf_left', x: 82, y: 170, width: 76, style: 'lab_shelf' },
      { id: 'orna_shelf_right', x: 466, y: 170, width: 76, style: 'lab_shelf' },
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
    // One suspended industrial catwalk directly above the center steam vent grate
    platforms: [{ id: 'steampunk_catwalk', x: 248, y: 172, width: 128, style: 'catwalk' }],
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
    // Classic completely flat competitive stage
    platforms: [],
  },
];

export function getStageConfig(stageId: StageId): StageConfig {
  return STAGES.find((s) => s.id === stageId) ?? STAGES[0];
}
