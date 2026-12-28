# AGENTS.md — Aviv Showdown

## Adding a Battle Pass Alternate Skin

When a user attaches a picture and says *"this is the alternate skin for char XXX, add it to tier Y on the battle pass"*, follow these exact steps:

1. Crop the attached photo to match existing tight face-only framing and save to `public/characters/alts/<fighterId>_<skinId>.png`.
2. Wire the `altSkin` entry onto `tier: Y` inside `src/progression/battlePass.ts` (under `BATTLE_PASS_TIER_OVERRIDES`), e.g.:
   ```ts
   { tier: Y, reward: { type: 'altSkin', fighterId: '<fighterId>', skinId: '<skinId>', label: 'Alt Skin', portrait: '/characters/alts/<fighterId>_<skinId>.png' } }
   ```
3. Confirm Character Select toggle unlocks cleanly once Account Level >= `Y`.

## Progression Guardrails

- Never lock any playable character behind Account Levels or the Battle Pass.
- Keep existing combat balance, P2P multiplayer flow, fixed 60 FPS architecture, and responsive layouts intact.
- Scope mobile-landscape CSS rules inside `@media (orientation: landscape) and (max-height: 520px)` with `env(safe-area-inset-*)`.
