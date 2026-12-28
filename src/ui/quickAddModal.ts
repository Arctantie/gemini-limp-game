import type {
  EffectStyle,
  FighterConfig,
  SpecialMoveType,
  SpriteFacing,
  SpriteMode,
} from '../engine/types';
import { SPECIAL_MOVE_ARCHETYPES } from '../fighters/roster';
import {
  createMissingSpriteSilhouette,
  drawSpriteContain,
  loadFighterSprites,
  readSpriteFileAsDataUrl,
} from '../rendering/spriteLoader';

interface QuickAddModalOptions {
  onSave: (fighter: FighterConfig) => void;
  onClose: () => void;
}

const ARCHETYPE_EFFECT_STYLE: Record<SpecialMoveType, EffectStyle> = {
  PROJECTILE: 'starlight',
  DASH_STRIKE: 'electric',
  AREA_SLAM: 'earth',
  UPPERCUT_LAUNCH: 'fire',
  BANANA_BUFF: 'banana',
  PHONE_VIDEO: 'phone',
  MEDICINE_DOT: 'medicine',
  CARD_21_SILENCE: 'card21',
  VIBECODE_GLITCH: 'gemini',
  EPILEPSY_FREEZE: 'epilepsy',
  GORILLA_MODE: 'gorilla',
  GUITAR_NOTES: 'guitar',
  BILBO_CHARGE: 'bilbo',
  LIAN_AIRSTRIKE: 'airstrike',
  OREO_BOOMERANG: 'oreo',
  STINKY_RAIN: 'rain',
  CANADIAN_FLASHBANG: 'flashbang',
  FRC_AUTONOMOUS: 'frc_bot',
  M16_BARRAGE: 'bullet',
  BEER_SCREWDRIVER: 'beer',
  ROLLER_COASTER: 'coaster',
  KIPA_BASH: 'kipa',
  SKIP_CLASS: 'deadlock',
  HOMING_BOTTLE: 'bottle',
  PROTEST_DRIVEBY: 'protest_sign',
  MOTORCYCLE_BURNOUT: 'motorcycle',
  CONTRACTOR_TENT: 'tent',
  FRC_BATTERY_TRAP: 'battery_trap',
  OREO_MINES: 'oreo_mine',
  INSOMNIA_TRASH_TALK: 'trash_talk',
  GLASSES_BLIND_THROW: 'glasses',
  WOLT_ABULAFYA_DELIVERY: 'wolt_scooter',
  GALACTUS_CHOMP: 'galactus',
  FOOT_BITE_DEBILITATE: 'foot_bite',
  PAPA_LOUIE_PIZZA: 'pizza',
  AI_PROMPT_BURST: 'ai_prompt',
  PING_PONG_SWARM_60: 'ping_pong',
  PARROT_EGG_FLOCK: 'parrot',
  LATHE_SPEAR_THRUST: 'lathe',
  JAMAICAN_DANCE_LOCK: 'jamaican',
  FLAG_TERRITORY_HOUSE: 'flag_house',
  SCAR_DOG_RIDE: 'scar_dog',
  YOGA_DRAGON_BEAM: 'yoga_dragon',
  CHISEL_MOG_BATTLE: 'chisel',
  PODIUM_DEBATE: 'debate',
};

/**
 * Runtime "Quick Add / Test Character" modal allowing users to upload a
 * transparent 8-bit PNG sprite directly (zero photo quantization or cropping),
 * select "head" or "fullbody" sprite mode & facing direction, and save to
 * localStorage for instant testing before committing PNGs to public/characters/.
 */
export function openQuickAddModal({ onSave, onClose }: QuickAddModalOptions): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.id = 'quick-add-modal';

  let uploadedSpriteDataUrl = '';
  const tempId = `custom-${Date.now()}`;

  backdrop.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="quick-add-title">
      <header class="modal-header">
        <h2 id="quick-add-title">QUICK ADD SPRITE FIGHTER</h2>
        <button type="button" class="icon-btn" id="quick-add-close-btn" aria-label="Close modal">✕</button>
      </header>

      <form id="quick-add-form" class="modal-body">
        <div class="modal-top-grid">
          <div class="preview-column">
            <div class="preview-frame">
              <canvas id="quick-add-preview-canvas" width="96" height="96" class="pixel-canvas preview-canvas"></canvas>
            </div>
            <label for="qa-sprite" class="arcade-btn arcade-btn-secondary upload-btn">
              UPLOAD PNG SPRITE
              <input id="qa-sprite" type="file" accept="image/png,image/*" hidden />
            </label>
            <p class="field-hint" id="qa-sprite-status">Direct transparent PNG (no cropping/quantizing)</p>
          </div>

          <div class="fields-column">
            <div class="field-row">
              <label for="qa-name">FIGHTER NAME</label>
              <input id="qa-name" type="text" maxlength="12" placeholder="e.g. DANI" required />
            </div>
            <div class="field-row">
              <label for="qa-tagline">TAGLINE</label>
              <input id="qa-tagline" type="text" maxlength="28" placeholder="e.g. Pixel Brawler" />
            </div>
            <div class="color-row">
              <div class="field-row" style="flex:1;min-width:110px">
                <label for="qa-sprite-mode">SPRITE MODE</label>
                <select id="qa-sprite-mode">
                  <option value="head">HEAD (on 8-bit body)</option>
                  <option value="fullbody">FULLBODY (single PNG)</option>
                </select>
              </div>
              <div class="field-row" style="flex:1;min-width:100px">
                <label for="qa-sprite-facing">PNG FACING</label>
                <select id="qa-sprite-facing">
                  <option value="right">RIGHT</option>
                  <option value="left">LEFT</option>
                </select>
              </div>
            </div>
            <div class="color-row">
              <label class="color-chip">
                <span>SHIRT</span>
                <input id="qa-shirt" type="color" value="#e63946" />
              </label>
              <label class="color-chip">
                <span>PANTS</span>
                <input id="qa-outfit" type="color" value="#1d3557" />
              </label>
              <label class="color-chip">
                <span>ACCENT</span>
                <input id="qa-accent" type="color" value="#ffb703" />
              </label>
            </div>
          </div>
        </div>

        <div class="modal-section">
          <h3>SPECIAL MOVE</h3>
          <div class="special-grid">
            <div class="field-row">
              <label for="qa-special-name">MOVE NAME</label>
              <input id="qa-special-name" type="text" maxlength="18" value="ARCADE BLAST" required />
            </div>
            <div class="field-row">
              <label for="qa-special-type">ARCHETYPE</label>
              <select id="qa-special-type">
                <option value="PROJECTILE">PROJECTILE — Energy Blast</option>
                <option value="DASH_STRIKE">DASH_STRIKE — Blitz Rush</option>
                <option value="AREA_SLAM">AREA_SLAM — Quake Slam</option>
                <option value="UPPERCUT_LAUNCH">UPPERCUT_LAUNCH — Rising Upper</option>
                <option value="BANANA_BUFF">BANANA_BUFF — 5s Power-Up</option>
                <option value="PHONE_VIDEO">PHONE_VIDEO — Viral Beam</option>
                <option value="MEDICINE_DOT">MEDICINE_DOT — Rx Poison DoT</option>
                <option value="CARD_21_SILENCE">CARD_21_SILENCE — 21 Silence</option>
                <option value="VIBECODE_GLITCH">VIBECODE_GLITCH — Gemini Glitch</option>
              </select>
            </div>
            <label class="color-chip">
              <span>FX COLOR</span>
              <input id="qa-special-color" type="color" value="#ffd166" />
            </label>
          </div>
          <p class="field-hint" id="qa-special-desc">${SPECIAL_MOVE_ARCHETYPES.PROJECTILE.defaultDescription}</p>
        </div>

        <div class="modal-section">
          <h3>STATS <span id="qa-stat-total" class="stat-total">(21 PTS)</span></h3>
          <div class="sliders-grid">
            <label class="slider-field">
              <span>SPEED <strong id="qa-speed-val">7</strong></span>
              <input id="qa-speed" type="range" min="4" max="10" value="7" />
            </label>
            <label class="slider-field">
              <span>POWER <strong id="qa-power-val">7</strong></span>
              <input id="qa-power" type="range" min="4" max="10" value="7" />
            </label>
            <label class="slider-field">
              <span>HEALTH <strong id="qa-health-val">7</strong></span>
              <input id="qa-health" type="range" min="4" max="10" value="7" />
            </label>
          </div>
        </div>

        <footer class="modal-footer">
          <button type="button" class="arcade-btn arcade-btn-ghost" id="quick-add-cancel-btn">CANCEL</button>
          <button type="submit" class="arcade-btn arcade-btn-primary" id="quick-add-submit-btn">SAVE TO ROSTER</button>
        </footer>
      </form>
    </div>
  `;

  const closeBtn = backdrop.querySelector('#quick-add-close-btn') as HTMLButtonElement;
  const cancelBtn = backdrop.querySelector('#quick-add-cancel-btn') as HTMLButtonElement;
  const form = backdrop.querySelector('#quick-add-form') as HTMLFormElement;
  const previewCanvas = backdrop.querySelector('#quick-add-preview-canvas') as HTMLCanvasElement;
  const spriteInput = backdrop.querySelector('#qa-sprite') as HTMLInputElement;
  const spriteStatus = backdrop.querySelector('#qa-sprite-status') as HTMLParagraphElement;

  const nameInput = backdrop.querySelector('#qa-name') as HTMLInputElement;
  const taglineInput = backdrop.querySelector('#qa-tagline') as HTMLInputElement;
  const spriteModeSelect = backdrop.querySelector('#qa-sprite-mode') as HTMLSelectElement;
  const spriteFacingSelect = backdrop.querySelector('#qa-sprite-facing') as HTMLSelectElement;
  const shirtInput = backdrop.querySelector('#qa-shirt') as HTMLInputElement;
  const outfitInput = backdrop.querySelector('#qa-outfit') as HTMLInputElement;
  const accentInput = backdrop.querySelector('#qa-accent') as HTMLInputElement;
  const specialNameInput = backdrop.querySelector('#qa-special-name') as HTMLInputElement;
  const specialTypeSelect = backdrop.querySelector('#qa-special-type') as HTMLSelectElement;
  const specialColorInput = backdrop.querySelector('#qa-special-color') as HTMLInputElement;
  const specialDesc = backdrop.querySelector('#qa-special-desc') as HTMLParagraphElement;

  const speedInput = backdrop.querySelector('#qa-speed') as HTMLInputElement;
  const powerInput = backdrop.querySelector('#qa-power') as HTMLInputElement;
  const healthInput = backdrop.querySelector('#qa-health') as HTMLInputElement;
  const speedVal = backdrop.querySelector('#qa-speed-val') as HTMLElement;
  const powerVal = backdrop.querySelector('#qa-power-val') as HTMLElement;
  const healthVal = backdrop.querySelector('#qa-health-val') as HTMLElement;
  const statTotal = backdrop.querySelector('#qa-stat-total') as HTMLElement;

  const buildDraftConfig = (): FighterConfig => {
    const spType = specialTypeSelect.value as SpecialMoveType;
    const arch = SPECIAL_MOVE_ARCHETYPES[spType];
    const cleanName = (nameInput.value.trim() || 'NEWBIE').toUpperCase();
    return {
      id: tempId,
      name: cleanName,
      tagline: taglineInput.value.trim() || 'Local Challenger',
      spriteUrl: uploadedSpriteDataUrl,
      spriteMode: spriteModeSelect.value as SpriteMode,
      facing: spriteFacingSelect.value as SpriteFacing,
      spriteScale: 1,
      spriteOffset: { x: 0, y: 0 },
      palette: {
        shirt: shirtInput.value,
        outfit: outfitInput.value,
        shoes: accentInput.value,
        accent: accentInput.value,
        skin: '#f1c29b',
        hair: '#2b1d14',
      },
      stats: {
        speed: Number(speedInput.value),
        power: Number(powerInput.value),
        health: Number(healthInput.value),
      },
      specialMove: {
        name: (specialNameInput.value.trim() || 'ARCADE BLAST').toUpperCase(),
        type: spType,
        description: arch.defaultDescription,
        damage: arch.defaultDamage,
        cooldownMs: arch.defaultCooldownMs,
        projectileColor: specialColorInput.value,
        effectStyle: ARCHETYPE_EFFECT_STYLE[spType],
      },
      isCustom: true,
    };
  };

  const refreshPreview = async () => {
    const draft = buildDraftConfig();
    const pctx = previewCanvas.getContext('2d')!;
    pctx.imageSmoothingEnabled = false;
    pctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);

    if (uploadedSpriteDataUrl) {
      const loaded = await loadFighterSprites(draft);
      drawSpriteContain(
        pctx,
        loaded.spriteSource,
        loaded.spriteWidth,
        loaded.spriteHeight,
        4,
        4,
        previewCanvas.width - 8,
        previewCanvas.height - 8
      );
    } else {
      const silhouette = createMissingSpriteSilhouette(draft, draft.spriteMode);
      drawSpriteContain(
        pctx,
        silhouette,
        silhouette.width,
        silhouette.height,
        4,
        4,
        previewCanvas.width - 8,
        previewCanvas.height - 8
      );
    }
  };

  const updateSliders = () => {
    const s = Number(speedInput.value);
    const p = Number(powerInput.value);
    const h = Number(healthInput.value);
    speedVal.textContent = String(s);
    powerVal.textContent = String(p);
    healthVal.textContent = String(h);
    statTotal.textContent = `(${s + p + h} PTS)`;
  };

  spriteInput.addEventListener('change', async () => {
    const file = spriteInput.files?.[0];
    if (!file) return;
    spriteStatus.textContent = 'Loading PNG sprite...';
    try {
      uploadedSpriteDataUrl = await readSpriteFileAsDataUrl(file);
      spriteStatus.textContent = `Loaded raw PNG: ${file.name}`;
      await refreshPreview();
    } catch {
      spriteStatus.textContent = 'Could not read image file.';
    }
  });

  [nameInput, spriteModeSelect, shirtInput, outfitInput, accentInput].forEach((el) => {
    el.addEventListener('input', () => {
      void refreshPreview();
    });
    el.addEventListener('change', () => {
      void refreshPreview();
    });
  });

  specialTypeSelect.addEventListener('change', () => {
    const spType = specialTypeSelect.value as SpecialMoveType;
    specialDesc.textContent = SPECIAL_MOVE_ARCHETYPES[spType].defaultDescription;
  });

  [speedInput, powerInput, healthInput].forEach((el) => {
    el.addEventListener('input', updateSliders);
  });

  const close = () => {
    backdrop.remove();
    onClose();
  };

  closeBtn.addEventListener('click', close);
  cancelBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const config = buildDraftConfig();
    backdrop.remove();
    onSave(config);
  });

  updateSliders();
  void refreshPreview();

  return backdrop;
}
