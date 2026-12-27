# Character Photos Directory

Drop your friends' photo files here (`.png`, `.jpg`, or `.webp`) and reference them from `src/fighters/roster.ts`.

For example:
- `public/characters/aviv.png` -> `photoUrl: './characters/aviv.png'`
- `public/characters/noa.jpg` -> `photoUrl: './characters/noa.jpg'`

Tips for best 8-bit pixelation results:
- Front-facing portraits with good lighting look sharpest at 8-bit resolution.
- The game automatically crops to a centered square around the face/head region and quantizes colors into an 8-bit arcade palette.
- If a file is not present yet, Aviv Showdown automatically renders a procedural 8-bit pixel-art avatar based on the fighter's palette.
