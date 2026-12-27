import type { EffectStyle, FighterConfig, SpecialMoveType } from '../engine/types';
import { SPECIAL_MOVE_ARCHETYPES } from '../fighters/roster';
import {
  generateProceduralAvatar,
  loadPixelatedAvatar,
  processUploadedPhotoToDataUrl,
} from '../rendering/pixelateAvatar';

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
};

/**
 * Runtime "Quick Add / Test Character" modal allowing users to upload a friend's
 * photo, preview the quantized 8-bit avatar live, customize palette/stats/special,
 * and persist to localStorage before committing photos into public/characters/.
 */
export function openQuickAddModal({ onSave, onClose }: QuickAddModalOptions): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.id = 'quick-add-modal';

  let uploadedPhotoDataUrl = '';
  const tempId = `custom-${Date.now()}`;

  backdrop.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="quick-add-title">
      <header class="modal-header">
        <h2 id="quick-add-title">QUICK ADD TEST FIGHTER</h2>
        <button type="button" class="icon-btn" id="quick-add-close-btn" aria-label="Close modal">✕</button>
      </header>

      <form id="quick-add-form" class="modal-body">
        <div class="modal-top-grid">
          <div class="preview-column">
            <div class="preview-frame">
              <canvas id="quick-add-preview-canvas" width="40" height="40" class="pixel-canvas preview-canvas"></canvas>
            </div>
            <label for="qa-photo" class="arcade-btn arcade-btn-secondary upload-btn">
              UPLOAD PHOTO
              <input id="qa-photo" type="file" accept="image/*" hidden />
            </label>
            <p class="field-hint" id="qa-photo-status">Auto 8-bit pixel art (or upload photo)</p>
          </div>

          <div class="fields-column">
            <div class="field-row">
              <label for="qa-name">FIGHTER NAME</label>
              <input id="qa-name" type="text" maxlength="12" placeholder="e.g. DANI" required />
            </div>
            <div class="field-row">
              <label for="qa-tagline">TAGLINE</label>
              <input id="qa-tagline" type="text" maxlength="28" placeholder="e.g. Falafel Fury" />
            </div>
            <div class="color-row">
              <label class="color-chip">
                <span>SHIRT</span>
                <input id="qa-shirt" type="color" value="#e63946" />
              </label>
              <label class="color-chip">
                <span>OUTFIT</span>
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
          <h3>STATS <span id="qa-stat-total" class="stat-total">(21 / 24 PTS)</span></h3>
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
  const photoInput = backdrop.querySelector('#qa-photo') as HTMLInputElement;
  const photoStatus = backdrop.querySelector('#qa-photo-status') as HTMLParagraphElement;

  const nameInput = backdrop.querySelector('#qa-name') as HTMLInputElement;
  const taglineInput = backdrop.querySelector('#qa-tagline') as HTMLInputElement;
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
      photoUrl: uploadedPhotoDataUrl,
      palette: {
        shirt: shirtInput.value,
        outfit: outfitInput.value,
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

    const avatar = uploadedPhotoDataUrl
      ? await loadPixelatedAvatar(draft)
      : generateProceduralAvatar(draft);
    pctx.drawImage(avatar.portraitCanvas, 0, 0, 40, 40);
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

  photoInput.addEventListener('change', async () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    photoStatus.textContent = 'Pixelating to 8-bit...';
    try {
      uploadedPhotoDataUrl = await processUploadedPhotoToDataUrl(file);
      photoStatus.textContent = `8-bit ready: ${file.name}`;
      await refreshPreview();
    } catch {
      photoStatus.textContent = 'Could not read image; using fallback.';
    }
  });

  [shirtInput, outfitInput, accentInput].forEach((el) => {
    el.addEventListener('input', () => {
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
