# Aviv Showdown

**Aviv Showdown** is a responsive, 8-bit retro arcade 2D fighting game built with **Vite + TypeScript + HTML5 Canvas 2D** and pure **Web Audio API** chiptune SFX. Drop in custom transparent 8-bit pixel-art PNG sprites for your friends, assign custom special moves, and battle in **1P vs. CPU** or **Local 2P** mode on desktop or mobile.

---

## Features

- **Direct Custom 8-Bit PNG Sprite Pipeline (`src/rendering/spriteLoader.ts`):** Loads transparent PNG sprites directly from `public/characters/` with zero runtime cropping, masking, or color quantization, rendering with crisp nearest-neighbor scaling (`ctx.imageSmoothingEnabled = false` and CSS `image-rendering: pixelated`). Supports both **`"head"`** (PNG head on animated 8-bit body) and **`"fullbody"`** (single full-body PNG with procedural arcade bounce, lunges, hit smears, hit flash, and KO drop).
- **Data-Driven Roster (`src/fighters/roster.ts`):** All fighter sprites, facing, scale/offset alignment, palettes, builds, stats, and special moves live cleanly in a single config file with hitboxes/hurtboxes decoupled from raw PNG dimensions.
- **Quick Add / Test Character Modal:** Upload a transparent PNG sprite directly in the browser, pick `"head"` or `"fullbody"` mode and facing direction, and save to `localStorage` for instant testing before committing assets to GitHub.
- **60 FPS Fixed-Timestep Fighting Engine (`src/engine/`):** 9-state FSM (`IDLE`, `WALK`, `JUMP`, `LIGHT_ATTACK`, `HEAVY_ATTACK`, `BLOCK`, `SPECIAL`, `HITSTUN`, `KO`), AABB hitbox/hurtbox collisions, **Block Fatigue & Guard Break**, hit-stop frames, screen shake, 2-out-of-3 rounds, 99-second timer, and modular special moves with extravagant arcade VFX.
- **PC & Mobile Cross-Platform Controls:** Full P1/P2 keyboard controls plus Pointer Events multi-touch virtual D-pad and attack buttons on mobile/narrow screens, locked against double-tap/pinch zoom with a full-bleed landscape arena.
- **Web Audio Chiptune SFX:** Synthesized retro arcade sounds with clean first-interaction unlock and persistent mute toggle.

---

## Project Structure

```text
├── public/
│   └── characters/          # Drop custom transparent 8-bit PNG sprites here
├── src/
│   ├── audio/               # Web Audio API 8-bit chiptune SFX synthesizer
│   ├── engine/              # Fixed-timestep loop, Fighter FSM, AABB combat, Block Fatigue, AI, specials
│   ├── fighters/            # Data-driven roster.ts & localStorage custom fighter helpers
│   ├── input/               # Keyboard + multi-touch virtual input manager
│   ├── rendering/           # Direct PNG sprite loader, stage, head/fullbody fighter, VFX & HUD renderers
│   ├── styles/              # Crisp retro arcade CSS & responsive 16:9 full-bleed layout
│   ├── ui/                  # Character Select, Quick Add modal, touch controls, app shell
│   └── main.ts              # Application entry point
├── index.html
├── server.js                # Zero-dependency Node.js static server for Cloud Run
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Adding a Custom Character Sprite

1. **Place your transparent PNG in `public/characters/`**
   - Example: `public/characters/dani.png`
   - **Transparent PNG guidelines:**
     - **`spriteMode: "head"`:** Export a crisp transparent PNG around **`32×32` to `64×64` px** (rendered directly onto the animated 8-bit body colored by `palette`).
     - **`spriteMode: "fullbody"`:** Export a single crisp transparent PNG around **`64×96` to `128×128` px** (animated procedurally with idle breathing, walk bounce, jump stretch, punch/kick lunges & hit smears, hit flash, and KO drop — no multi-frame sprite sheet needed).
     - Optional: include a separate square portrait PNG via `portraitUrl`, or omit it to automatically reuse `spriteUrl`.

2. **Add or edit an entry in `src/fighters/roster.ts`**:

```ts
{
  id: 'dani',
  name: 'DANI',
  tagline: 'Boardwalk Brawler',
  spriteUrl: 'characters/dani.png',   // Resolved automatically via Vite BASE_URL
  // portraitUrl: 'characters/dani-portrait.png', // Optional; defaults to spriteUrl
  spriteMode: 'fullbody',             // 'head' | 'fullbody'
  facing: 'right',                    // 'right' | 'left' (matches source PNG orientation)
  spriteScale: 1,                     // Optional visual scale (hitboxes stay fixed!)
  spriteOffset: { x: 0, y: 0 },       // Optional { x, y } world-unit anchor tweak
  build: { heightScale: 1.0, widthScale: 1.0 },
  palette: {
    shirt: '#e63946',
    outfit: '#1d3557',
    shoes: '#ffb703',
    accent: '#ffb703',
    skin: '#f1c29b',
    hair: '#2b1d14',
  },
  stats: { speed: 7, power: 8, health: 6 },
  specialMove: {
    name: 'ARCADE BLAST',
    type: 'PROJECTILE',
    description: 'Fires a blazing energy blast across the boardwalk.',
    damage: 24,
    cooldownMs: 10000,
    projectileColor: '#ffd166',
    effectStyle: 'starlight',
  },
}
```

3. **Alignment & Debugging Tips:**
   - **Facing backwards?** Flip `facing` between `'right'` and `'left'` so the renderer mirrors accurately with `ctx.scale(-1, 1)`.
   - **Too large, small, or slightly off-center?** Tweak `spriteScale` (e.g. `1.15` or `0.85`) and `spriteOffset` (`{ x, y }`). Combat hitboxes and hurtboxes remain decoupled and fair.
   - **Missing file?** The game logs a clear `console.warn` with the exact failing URL and renders a palette-colored retro silhouette stamped with the character's initials so broken paths are immediately visible.
   - **Quick test before committing:** Click **`+ ADD FIGHTER`** on Character Select to upload a transparent PNG directly and preview `"head"` or `"fullbody"` mode in `localStorage`.

---

## Controls

### Desktop (Keyboard)
| Action | Player 1 | Player 2 (Local 2P) |
| --- | --- | --- |
| Move Left / Right | `A` / `D` | `←` / `→` |
| Jump | `W` | `↑` |
| Light Attack (Punch) | `F` | `J` |
| Heavy Attack (Kick) | `G` | `K` |
| Block *(drains Guard meter)* | `H` or `S` | `L` or `↓` |
| Special Move *(100% Super)* | `Space` | `Enter` |

### Mobile / Touch
- Rotate to **landscape** for the full-bleed 16:9 arena.
- Use the on-screen **Left / Right / Jump** pad on the bottom-left and **Punch / Kick / Block / Special (`★`)** buttons on the bottom-right with full multi-touch support.

---

## Local Development & Deployment

### Run Locally
```bash
npm install
npm run dev
```

### Production Build
```bash
npm run build
```
Runs strict TypeScript checking (`tsc --noEmit`) and bundles a self-contained static web app into `dist/` using relative asset paths (`base: './'`).
