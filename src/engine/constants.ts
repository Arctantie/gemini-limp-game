export const STAGE_WIDTH = 480;
export const STAGE_HEIGHT = 270;
export const GROUND_Y = 232;
export const STAGE_LEFT = 28;
export const STAGE_RIGHT = 452;

export const FIXED_FPS = 60;
export const FIXED_DT = 1 / FIXED_FPS;
export const FIXED_DT_MS = 1000 / FIXED_FPS;

export const GRAVITY = 0.48;
export const JUMP_VELOCITY = -8.6;
export const GROUND_FRICTION = 0.78;
export const AIR_FRICTION = 0.96;

export const FIGHTER_WIDTH = 28;
export const FIGHTER_HEIGHT = 56;

// Rare, high-impact special economy: must charge a full 100% super meter
export const SPECIAL_METER_MAX = 100;
export const SPECIAL_METER_COST = 100;
export const SPECIAL_METER_START = 15;

// Block Fatigue & Guard Break mechanic (prevents infinite blocking)
export const GUARD_MAX = 100;
export const GUARD_HOLD_DRAIN = 0.48;
export const GUARD_REGEN_RATE = 0.55;
export const GUARD_REGEN_DELAY_FRAMES = 24;
export const GUARD_BREAK_STUN_FRAMES = 105;
export const GUARD_BREAK_RECOVER_VALUE = 45;

export const ROUNDS_TO_WIN = 2;
export const ROUND_TIME_SECONDS = 99;
export const ROUND_INTRO_FRAMES = 96;
export const ROUND_OVER_FRAMES = 140;
