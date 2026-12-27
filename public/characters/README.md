# Character Sprites Directory

Place your custom transparent 8-bit pixel-art PNG sprites here and reference them from `src/fighters/roster.ts`.

### Recommended PNG Guidelines
- **Format:** Transparent background PNG (`.png`). No runtime cropping, masking, or color quantization is applied — your exact pixels are rendered with nearest-neighbor scaling (`imageSmoothingEnabled = false`).
- **`spriteMode: "head"`:** ~`32×32` to `64×64` px transparent head/face sprite (composited onto the animated 8-bit body colored by `palette`).
- **`spriteMode: "fullbody"`:** ~`64×96` to `128×128` px transparent full-body character sprite (animated procedurally with bounce, lunges, smears, hit flash, and KO drop).
- Set `facing: "right"` or `"left"` in `src/fighters/roster.ts` to match whichever direction your PNG naturally faces.
- If a file is missing or fails to load, the game logs a console warning with the exact failing URL and draws a palette-colored silhouette with the character's initials so missing files are immediately obvious.
