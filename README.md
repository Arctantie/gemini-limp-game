# Aviv Showdown

**Aviv Showdown** is a responsive, 8-bit retro arcade 2D fighting game built with **Vite + TypeScript + HTML5 Canvas 2D** and pure **Web Audio API** chiptune SFX. Drop in photos of your friends, assign custom special moves, and battle it out in **1P vs. CPU** or **Local 2P** mode on desktop or mobile.

---

## Features

- **Photo-to-8-Bit Avatar Pipeline (`src/rendering/pixelateAvatar.ts`)**: Automatically crops friend photos to a centered square around the face/head region, downscales with `imageSmoothingEnabled = false`, quantizes colors into a curated 48-color 8-bit arcade palette, and composites the pixelated head onto an animated 8-bit fighter body across all 9 combat states. Missing photos fall back automatically to procedural 8-bit pixel art.
- **Data-Driven Roster (`src/fighters/roster.ts`)**: All fighter names, photos, outfits, stats, and special moves live in a single config file with zero hardcoded character logic inside the engine.
- **Quick Add / Test Character Modal**: Upload a photo directly in the browser, preview the quantized 8-bit portrait live, pick a special move archetype, and save to `localStorage` for instant testing before committing assets to GitHub.
- **60 FPS Fixed-Timestep Fighting Engine (`src/engine/`)**: Finite State Machine (`IDLE`, `WALK`, `JUMP`, `LIGHT_ATTACK`, `HEAVY_ATTACK`, `BLOCK`, `SPECIAL`, `HITSTUN`, `KO`), AABB hitbox/hurtbox collisions, hit-stop frames, screen shake, 2-out-of-3 round structure, 99-second timer, and 4 modular special move archetypes (`PROJECTILE`, `DASH_STRIKE`, `AREA_SLAM`, `UPPERCUT_LAUNCH`).
- **PC & Mobile Cross-Platform Controls**: Full P1/P2 keyboard controls plus Pointer Events multi-touch virtual D-pad and attack buttons on mobile/narrow screens, with `touch-action: none` and a landscape orientation prompt.
- **Web Audio Chiptune SFX**: Synthesized retro arcade sounds with clean first-interaction unlock and persistent mute toggle.

---

## Project Structure

```text
├── public/
│   └── characters/          # Drop friend photos here (.png, .jpg, .webp)
├── src/
│   ├── audio/               # Web Audio API 8-bit chiptune SFX synthesizer
│   ├── engine/              # Fixed-timestep loop, Fighter FSM, AABB combat, AI, match & specials
│   ├── fighters/            # Data-driven roster.ts & localStorage custom fighter helpers
│   ├── input/               # Keyboard + multi-touch virtual input manager
│   ├── rendering/           # Photo pixelator, stage, fighter body, effects, and HUD renderers
│   ├── styles/              # Crisp retro arcade CSS & responsive 16:9 layout
│   ├── ui/                  # Character Select, Quick Add modal, touch controls, app shell
│   └── main.ts              # Application entry point
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## How to Add Your Friends

1. **Drop a photo into `public/characters/`**
   - Example: `public/characters/dani.jpg`
   - Front-facing portraits with decent lighting look sharpest after 8-bit quantization.
2. **Add an entry to `ROSTER` in `src/fighters/roster.ts`**:

```ts
{
  id: 'dani',
  name: 'DANI',
  tagline: 'Boardwalk Brawler',
  photoUrl: './characters/dani.jpg',
  palette: {
    shirt: '#e63946',
    outfit: '#1d3557',
    accent: '#ffb703',
    skin: '#f1c29b',
    hair: '#2b1d14',
  },
  stats: {
    speed: 7,
    power: 8,
    health: 6,
  },
  specialMove: {
    name: 'FALAFEL FURY',
    type: 'PROJECTILE', // 'PROJECTILE' | 'DASH_STRIKE' | 'AREA_SLAM' | 'UPPERCUT_LAUNCH'
    description: 'Fires a blazing golden energy blast across the boardwalk.',
    damage: 17,
    cooldownMs: 2600,
    projectileColor: '#ffd166',
    effectStyle: 'fire', // 'fire' | 'electric' | 'earth' | 'starlight'
  },
}
```

3. **Test first without committing**: Click **`+ ADD FIGHTER`** on the Character Select screen to upload a photo and test a custom character directly in `localStorage`.

---

## Controls

### Desktop (Keyboard)
| Action | Player 1 | Player 2 (Local 2P) |
| --- | --- | --- |
| Move Left / Right | `A` / `D` | `←` / `→` |
| Jump | `W` | `↑` |
| Light Attack (Punch) | `F` | `J` |
| Heavy Attack (Kick) | `G` | `K` |
| Block | `H` or `S` | `L` or `↓` |
| Special Move | `Space` | `Enter` |

### Mobile / Touch
- Rotate to **landscape** for the full 16:9 arena.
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
This runs strict TypeScript checking (`tsc --noEmit`) and bundles a self-contained static web app into `dist/` using relative asset paths (`base: './'`).

### Deploy via Antigravity / Static Web Hosting
1. Commit and push your repository (including any photos added to `public/characters/`).
2. Build command: `npm run build`
3. Output directory: `dist`
4. No environment variables, backend services, or external paid APIs are required.
