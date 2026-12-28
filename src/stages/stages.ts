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
  | 'TEXTBOOK_DROP'
  // The School Cafeteria
  | 'SPILLED_DRINK'
  | 'LUNCH_TRAY'
  | 'FOOD_CART'
  // The Auditorium
  | 'MIC_FEEDBACK'
  | 'SPOTLIGHT_FLARE'
  | 'SANDBAG_DROP'
  // The Smoking Area
  | 'PATROL_FLASHLIGHT'
  | 'SMOKE_CLOUD'
  | 'OUTDOOR_GUST'
  // Abulafia (Nighttime Kfar Saba Bakery)
  | 'OVEN_HEAT'
  | 'DELIVERY_SCOOTER'
  | 'PASTRY_DROP'
  // Outside Tiv Taam (Nighttime 24/7 Parking Lot)
  | 'SPEEDING_CAR'
  | 'SHOPPING_CART'
  | 'LAMP_BUZZ';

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
  floorTheme:
    | 'lab_table'
    | 'workshop'
    | 'classroom'
    | 'cafeteria'
    | 'auditorium'
    | 'smoking_area'
    | 'abulafia'
    | 'tiv_taam';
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
  {
    id: 'school_cafeteria',
    name: 'THE SCHOOL CAFETERIA',
    subtitle: 'Green Tables & Lunch Counter',
    accentColor: '#22c55e',
    floorTheme: 'cafeteria',
    hazardSummary: 'Spilled Drink • Lunch Tray • Food Cart',
    hazards: [
      { kind: 'SPILLED_DRINK', name: 'SPILLED DRINK PATCH', telegraphFrames: 64, activeFrames: 300, damage: 0 },
      { kind: 'LUNCH_TRAY', name: 'FLYING LUNCH TRAY', telegraphFrames: 68, activeFrames: 105, damage: 7 },
      { kind: 'FOOD_CART', name: 'CAFETERIA BELL CART', telegraphFrames: 72, activeFrames: 115, damage: 10 },
    ],
    platforms: [],
  },
  {
    id: 'auditorium',
    name: 'THE AUDITORIUM',
    subtitle: 'Stage Curtains & Spotlights',
    accentColor: '#e11d48',
    floorTheme: 'auditorium',
    hazardSummary: 'Mic Feedback • Spotlight • Sandbag Drop',
    hazards: [
      { kind: 'MIC_FEEDBACK', name: 'MIC FEEDBACK RING', telegraphFrames: 72, activeFrames: 58, damage: 8 },
      { kind: 'SPOTLIGHT_FLARE', name: 'SPOTLIGHT FLARE', telegraphFrames: 78, activeFrames: 56, damage: 9 },
      { kind: 'SANDBAG_DROP', name: 'SANDBAG DROP', telegraphFrames: 74, activeFrames: 46, damage: 9 },
    ],
    platforms: [],
  },
  {
    id: 'smoking_area',
    name: 'THE SMOKING AREA',
    subtitle: 'Brick Wall & Bench Canopy',
    accentColor: '#eab308',
    floorTheme: 'smoking_area',
    hazardSummary: 'Patrol Beam • Smoke Cloud • Wind Gust',
    hazards: [
      { kind: 'PATROL_FLASHLIGHT', name: 'TEACHER FLASHLIGHT', telegraphFrames: 72, activeFrames: 110, damage: 7 },
      { kind: 'SMOKE_CLOUD', name: 'SMOKE CLOUD HAZE', telegraphFrames: 62, activeFrames: 260, damage: 0 },
      { kind: 'OUTDOOR_GUST', name: 'OUTDOOR WIND GUST', telegraphFrames: 68, activeFrames: 130, damage: 0 },
    ],
    platforms: [],
  },
  {
    id: 'abulafia',
    name: 'ABULAFIA',
    subtitle: 'Nighttime Kfar Saba Bakery',
    accentColor: '#fb923c',
    floorTheme: 'abulafia',
    hazardSummary: 'Oven Heat • Delivery Scooter • Pita Drop',
    hazards: [
      { kind: 'OVEN_HEAT', name: 'OVEN HEAT WAVE', telegraphFrames: 68, activeFrames: 56, damage: 7 },
      { kind: 'DELIVERY_SCOOTER', name: 'DELIVERY SCOOTER', telegraphFrames: 72, activeFrames: 108, damage: 9 },
      { kind: 'PASTRY_DROP', name: 'HOT PITA DROP', telegraphFrames: 74, activeFrames: 46, damage: 8 },
    ],
    // Asymmetric stepped bakery layout: higher left striped awning + lower right pita prep counter
    platforms: [
      { id: 'abulafia_awning_left', x: 112, y: 168, width: 108, style: 'bakery_awning' },
      { id: 'abulafia_counter_right', x: 382, y: 184, width: 118, style: 'pita_counter' },
    ],
  },
  {
    id: 'tiv_taam',
    name: 'OUTSIDE TIV TAAM',
    subtitle: '24/7 Parking Lot • Night',
    accentColor: '#38bdf8',
    floorTheme: 'tiv_taam',
    hazardSummary: 'Speeding Car • Cart • Lamp Buzz',
    hazards: [
      { kind: 'SPEEDING_CAR', name: 'CRAZY LOT DRIVER', telegraphFrames: 76, activeFrames: 92, damage: 11 },
      { kind: 'SHOPPING_CART', name: 'RUNAWAY CART', telegraphFrames: 68, activeFrames: 112, damage: 8 },
      { kind: 'LAMP_BUZZ', name: 'STREETLIGHT BUZZ', telegraphFrames: 74, activeFrames: 54, damage: 7 },
    ],
    // Distinct 3-platform night finale: low flanking crate stacks + high central neon gantry
    platforms: [
      { id: 'tiv_crates_left', x: 64, y: 188, width: 88, style: 'lot_crate' },
      { id: 'tiv_gantry_center', x: 242, y: 168, width: 140, style: 'lot_gantry' },
      { id: 'tiv_crates_right', x: 472, y: 188, width: 88, style: 'lot_crate' },
    ],
  },
];

export function getStageConfig(stageId: StageId): StageConfig {
  return STAGES.find((s) => s.id === stageId) ?? STAGES[0];
}
