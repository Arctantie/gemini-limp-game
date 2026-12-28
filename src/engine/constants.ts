/**
 * VIEW = the fixed 16:9 logical screen the HUD is drawn in (rendered at 2x = 960x540).
 * WORLD/STAGE = the expanded playable arena (~30% wider than the view, future-proofed for 2v2),
 * framed by the dynamic fighter-tracking camera (`src/rendering/camera.ts`).
 */
export const VIEW_WIDTH = 480;
export const VIEW_HEIGHT = 270;
/** HUD bar height in screen space (camera keeps fighters framed below it) */
export const HUD_HEIGHT = 52;

/** Expanded world width (was 480 — now +30%) */
export const STAGE_WIDTH = 624;
/** Legacy art baseline height (background art is authored in 0..270) */
export const STAGE_HEIGHT = 270;
export const GROUND_Y = 232;
export const STAGE_LEFT = 28;
export const STAGE_RIGHT = STAGE_WIDTH - 28;
/** Horizontal offset that centers legacy 480-wide stage art inside the wider world */
export const STAGE_ART_OFFSET_X = (STAGE_WIDTH - VIEW_WIDTH) / 2;
/** Vertical world bounds incl. headroom (sized so the fully zoomed-out camera never shows void) */
export const WORLD_TOP = -76;
export const WORLD_BOTTOM = 276;
/** Fighter spawn offset from arena center */
export const SPAWN_OFFSET_X = 108;

/** Camera zoom bounds (min zoom shows the full stage width) */
export const CAMERA_MAX_ZOOM = 1.25;
export const CAMERA_MIN_ZOOM = VIEW_WIDTH / STAGE_WIDTH;

/** One-way platform drop-through window (~200ms) */
export const DROP_THROUGH_FRAMES = 12;

export const FIXED_FPS = 60;
export const FIXED_DT = 1 / FIXED_FPS;
export const FIXED_DT_MS = 1000 / FIXED_FPS;

export const GRAVITY = 0.48;
export const LOW_GRAVITY_MULTIPLIER = 0.56;
export const JUMP_VELOCITY = -8.6;
export const GROUND_FRICTION = 0.78;
export const LOW_FRICTION_SURFACE = 0.965;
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

// Perfect Block (Parry) timing window: 11 frames ≈ 183ms
export const PARRY_WINDOW_FRAMES = 11;
export const PARRY_FLASH_FRAMES = 10;
export const PARRY_ATTACKER_STAGGER_FRAMES = 22;

// Dodge Dash / Roll timing
export const DASH_DURATION_FRAMES = 14;
export const DASH_IFRAMES = 10;
export const DASH_SPEED = 7.2;
export const DASH_COOLDOWN_FRAMES = 46;

// Close-range Guard-Break Throw (slightly buffed reach + 3s cooldown)
export const THROW_RANGE = 43;
export const THROW_COOLDOWN_FRAMES = 3 * FIXED_FPS; // 3000ms
export const THROW_DURATION_FRAMES = 22;
export const THROWN_DURATION_FRAMES = 26;

// Mid-Round Supply Drops
export const DROP_MIN_INTERVAL_FRAMES = 15 * FIXED_FPS;
export const DROP_MAX_INTERVAL_FRAMES = 19 * FIXED_FPS;
export const DROP_TELEGRAPH_FRAMES = 60;

// Sudden Death Final Seconds
export const SUDDEN_DEATH_SECONDS = 10;
export const SUDDEN_DEATH_WALL_SPEED = 0.33;
export const SUDDEN_DEATH_MAX_INSET = 186;

export const ROUNDS_TO_WIN = 2;
export const ROUND_TIME_SECONDS = 99;
export const RIVAL_INTRO_BEAT_FRAMES = 390; // 6.5s per speaker beat (skippable anytime)
export const RIVAL_INTRO_FRAMES = RIVAL_INTRO_BEAT_FRAMES * 2;
export const ROUND_INTRO_FRAMES = 96;
export const ROUND_OVER_FRAMES = 140;
