import type { Fighter } from '../engine/fighter';
import type { MatchEngine, SoundHooks } from '../engine/match';
import type { InputState, MatchSummary, Particle } from '../engine/types';
import type {
  FighterSnapshot,
  GuestInputPacket,
  MatchStateSnapshot,
  NetSfxEvent,
} from './protocol';

/**
 * Wraps the Host's SoundHooks so every chiptune SFX plays locally AND gets queued
 * into compact one-shot event tags sent inside the next 30 Hz state snapshot.
 */
export class HostSoundRecorder {
  public readonly hooks: SoundHooks;
  private queue: NetSfxEvent[] = [];

  constructor(localSound: SoundHooks) {
    this.hooks = {
      playLightAttack: () => {
        localSound.playLightAttack();
        this.queue.push('light');
      },
      playHeavyAttack: () => {
        localSound.playHeavyAttack();
        this.queue.push('heavy');
      },
      playHit: (heavy) => {
        localSound.playHit(heavy);
        this.queue.push(heavy ? 'hitHeavy' : 'hit');
      },
      playBlock: () => {
        localSound.playBlock();
        this.queue.push('block');
      },
      playParry: () => {
        localSound.playParry();
        this.queue.push('parry');
      },
      playDash: () => {
        localSound.playDash();
        this.queue.push('dash');
      },
      playThrow: () => {
        localSound.playThrow();
        this.queue.push('throw');
      },
      playPickup: () => {
        localSound.playPickup();
        this.queue.push('pickup');
      },
      playSuddenDeath: () => {
        localSound.playSuddenDeath();
        this.queue.push('suddenDeath');
      },
      playHazardWarn: () => {
        localSound.playHazardWarn();
        this.queue.push('hazardWarn');
      },
      playHazardHit: () => {
        localSound.playHazardHit();
        this.queue.push('hazardHit');
      },
      playDialogueBlip: (speakerIndex) => {
        localSound.playDialogueBlip(speakerIndex);
        this.queue.push(speakerIndex === 0 ? 'dialogue0' : 'dialogue1');
      },
      playJump: () => {
        localSound.playJump();
        this.queue.push('jump');
      },
      playSpecial: (type) => {
        localSound.playSpecial(type);
        this.queue.push(`sp_${type}`);
      },
      playRoundStart: () => {
        localSound.playRoundStart();
        this.queue.push('roundStart');
      },
      playFight: () => {
        localSound.playFight();
        this.queue.push('fight');
      },
      playKo: () => {
        localSound.playKo();
        this.queue.push('ko');
      },
      playVictory: () => {
        localSound.playVictory();
        this.queue.push('victory');
      },
    };
  }

  public drain(): NetSfxEvent[] {
    if (this.queue.length === 0) return [];
    const out = this.queue;
    this.queue = [];
    return out;
  }
}

export function playNetSfxEvent(sound: SoundHooks, ev: NetSfxEvent): void {
  switch (ev) {
    case 'light':
      sound.playLightAttack();
      break;
    case 'heavy':
      sound.playHeavyAttack();
      break;
    case 'hit':
      sound.playHit(false);
      break;
    case 'hitHeavy':
      sound.playHit(true);
      break;
    case 'block':
      sound.playBlock();
      break;
    case 'parry':
      sound.playParry();
      break;
    case 'dash':
      sound.playDash();
      break;
    case 'throw':
      sound.playThrow();
      break;
    case 'pickup':
      sound.playPickup();
      break;
    case 'suddenDeath':
      sound.playSuddenDeath();
      break;
    case 'hazardWarn':
      sound.playHazardWarn();
      break;
    case 'hazardHit':
      sound.playHazardHit();
      break;
    case 'jump':
      sound.playJump();
      break;
    case 'roundStart':
      sound.playRoundStart();
      break;
    case 'fight':
      sound.playFight();
      break;
    case 'ko':
      sound.playKo();
      break;
    case 'victory':
      sound.playVictory();
      break;
    case 'dialogue0':
      sound.playDialogueBlip(0);
      break;
    case 'dialogue1':
      sound.playDialogueBlip(1);
      break;
    case 'sp_special':
      sound.playSpecial('special');
      break;
    case 'sp_slam':
      sound.playSpecial('slam');
      break;
    case 'sp_dash':
      sound.playSpecial('dash');
      break;
    case 'sp_projectile':
      sound.playSpecial('projectile');
      break;
    case 'sp_uppercut':
      sound.playSpecial('uppercut');
      break;
  }
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function serializeFighter(f: Fighter): FighterSnapshot {
  return {
    x: round1(f.x),
    y: round1(f.y),
    vx: round1(f.vx),
    vy: round1(f.vy),
    fac: f.facing,
    st: f.state,
    sf: f.stateFrame,
    at: f.animTick,
    hp: round1(f.health),
    mhp: f.maxHealth,
    dhp: round1(f.displayHealth),
    sp: round1(f.specialMeter),
    scd: Math.round(f.specialCooldownMs),
    gm: round1(f.guardMeter),
    gbf: f.guardBrokenFrames,
    bhf: f.blockHoldFrames,
    pff: f.parryFlashFrames,
    dcf: f.dashCooldownFrames,
    dd: f.dashDir,
    itr: f.inThrowRange,
    hsf: f.hitstunFrames,
    hff: f.hitFlashFrames,
    inv: f.invulnerableFrames,
    bbf: f.bananaBuffFrames,
    pf: f.poisonFrames,
    slf: f.silenceFrames,
    glf: f.glitchFrames,
    sbf: f.speedBoostFrames,
    frf: f.freezeFrames,
    gmf: f.gorillaModeFrames,
    flf: f.fleeFrames,
    stf: f.stinkFrames,
    blf: f.blindFrames,
    wgf: f.whiteGlowFrames,
    pfb: f.pendingFlashbangFrames,
    uni: f.universityBuff,
    scb: f.skipClassBranch,
    bsp: f.beerSeqPhase,
    blure: f.beerLureFrames,
    bdrk: f.beerDrinkFrames,
    bdrl: f.beerDrillFrames,
    cst: f.coasterActive,
    cstr: f.coasterRidingWithEnemy,
    cstt: f.coasterTrappedFrames,
    smk: f.smokeHazeFrames,
    glmf: f.glassesMissFrames,
    sinv: f.specialInvulnActive,
    pdrl: f.pintoDrillFrames,
    mburn: f.motoBurnoutActive,
    mpin: f.motoPinnedFrames,
    tcd: f.throwCooldownFrames,
    gsc: f.galactusScaleFrames,
    gch: f.galactusChewFrames,
    eat: f.eatenByGalactusFrames,
    fba: f.footBiteActiveFrames,
    fbl: f.footBiteLiftedFrames,
    fdb: f.footDebuffFrames,
    aip: f.aiPromptFrames,
    lwu: f.latheWindupFrames,
    lth: f.latheThrustFrames,
    dnl: f.danceLockFrames,
    scr: f.scarRideFrames,
    mog: f.mogBattleFrames,
    mogw: f.mogBattleWinner,
    deb: f.debateFrames,
    debw: f.debateWinner,
    cc: f.comboCount,
    gnd: f.isGrounded,
    op: f.isOnPlatform,
  };
}

/**
 * Tracks newly spawned ephemeral VFX objects on the Host so each 30 Hz snapshot
 * sends only fresh rings, slashes, floating texts, and particle bursts.
 */
export class HostSnapshotBuilder {
  private seenRings = new WeakSet<object>();
  private seenSlashes = new WeakSet<object>();
  private seenTexts = new WeakSet<object>();
  private seenParticles = new WeakSet<object>();
  private tick = 0;

  public reset(): void {
    this.seenRings = new WeakSet();
    this.seenSlashes = new WeakSet();
    this.seenTexts = new WeakSet();
    this.seenParticles = new WeakSet();
    this.tick = 0;
  }

  public capture(
    match: MatchEngine,
    sfx: NetSfxEvent[],
    summary?: MatchSummary
  ): MatchStateSnapshot {
    this.tick++;

    const newRings = match.rings.filter((r) => {
      if (this.seenRings.has(r)) return false;
      this.seenRings.add(r);
      return true;
    });
    const newSlashes = match.slashes.filter((s) => {
      if (this.seenSlashes.has(s)) return false;
      this.seenSlashes.add(s);
      return true;
    });
    const newTexts = match.floatingTexts.filter((t) => {
      if (this.seenTexts.has(t)) return false;
      this.seenTexts.add(t);
      return true;
    });

    const newBursts: Particle[] = [];
    for (const pt of match.particles) {
      if (!this.seenParticles.has(pt)) {
        this.seenParticles.add(pt);
        if (newBursts.length < 28) {
          newBursts.push({ ...pt });
        }
      }
    }

    return {
      t: this.tick,
      ph: match.phase,
      pf: match.phaseFrames,
      rn: match.roundNumber,
      rw: [match.roundWins[0], match.roundWins[1]],
      tm: match.timerFrames,
      sd: match.suddenDeathActive,
      wi: round1(match.suddenDeathWallInset),
      sh: round1(match.screenShake),
      rf: match.rainFrames,
      fb: match.flashbangFrames,
      fbs: match.flashbangSource,
      fbo: match.flashbangOwnerIndex,
      lw: match.lastRoundWinner,
      mw: match.matchWinner,
      rer: match.roundEndReason,
      ri: match.rivalIntro ? { ...match.rivalIntro } : null,
      co: match.callout ? { ...match.callout } : null,
      sf: match.superFlash ? { ...match.superFlash } : null,
      f: match.fighters.map((fighter) => serializeFighter(fighter)),
      pr: match.projectiles.map((p) => ({
        ...p,
        x: round1(p.x),
        y: round1(p.y),
        vx: round1(p.vx),
        vy: round1(p.vy),
      })),
      dp: match.deployables.map((d) => ({ ...d, x: round1(d.x), y: round1(d.y) })),
      sw: match.shockwaves.map((s) => ({ ...s, x: round1(s.x), y: round1(s.y) })),
      hz: match.hazardManager.hazards.map((h) => ({
        ...h,
        x: round1(h.x),
        y: round1(h.y),
        hitCooldowns: [...h.hitCooldowns],
      })),
      dr: match.dropManager.drops.map((d) => ({ ...d, x: round1(d.x), y: round1(d.y) })),
      sfx,
      rings: newRings.map((r) => ({ ...r })),
      slashes: newSlashes.map((s) => ({ ...s })),
      texts: newTexts.map((t) => ({ ...t })),
      bursts: newBursts,
      summary,
    };
  }
}

/**
 * Host-side receiver that turns incoming GuestInputPackets into clean 60 FPS InputStates
 * without losing single-frame taps or dash flicks between network packets.
 */
export class RemoteInputAssembler {
  private lastSeq = -1;
  private held = {
    left: false,
    right: false,
    up: false,
    down: false,
    light: false,
    heavy: false,
    block: false,
    special: false,
  };
  private prevHeld = { ...this.held };
  private latched = {
    upTap: false,
    downTap: false,
    lightTap: false,
    heavyTap: false,
    blockTap: false,
    specialTap: false,
    grab: false,
    dash: 0 as -1 | 0 | 1,
  };

  public reset(): void {
    this.lastSeq = -1;
    this.held = {
      left: false,
      right: false,
      up: false,
      down: false,
      light: false,
      heavy: false,
      block: false,
      special: false,
    };
    this.prevHeld = { ...this.held };
    this.latched = {
      upTap: false,
      downTap: false,
      lightTap: false,
      heavyTap: false,
      blockTap: false,
      specialTap: false,
      grab: false,
      dash: 0,
    };
  }

  public receive(pkt: GuestInputPacket): void {
    if (pkt.seq <= this.lastSeq) return;
    this.lastSeq = pkt.seq;
    this.held.left = pkt.left;
    this.held.right = pkt.right;
    this.held.up = pkt.up;
    this.held.down = pkt.down;
    this.held.light = pkt.light;
    this.held.heavy = pkt.heavy;
    this.held.block = pkt.block;
    this.held.special = pkt.special;

    if (pkt.upTap) this.latched.upTap = true;
    if (pkt.downTap) this.latched.downTap = true;
    if (pkt.lightTap) this.latched.lightTap = true;
    if (pkt.heavyTap) this.latched.heavyTap = true;
    if (pkt.blockTap) this.latched.blockTap = true;
    if (pkt.specialTap) this.latched.specialTap = true;
    if (pkt.grab) this.latched.grab = true;
    if (pkt.dash !== 0) this.latched.dash = pkt.dash;
  }

  public consumeFrame(): InputState {
    const jumpPressed = (this.held.up && !this.prevHeld.up) || this.latched.upTap;
    const dropPressed = (this.held.down && !this.prevHeld.down) || this.latched.downTap;
    const lightPressed = (this.held.light && !this.prevHeld.light) || this.latched.lightTap;
    const heavyPressed = (this.held.heavy && !this.prevHeld.heavy) || this.latched.heavyTap;
    const blockPressed = (this.held.block && !this.prevHeld.block) || this.latched.blockTap;
    const specialPressed = (this.held.special && !this.prevHeld.special) || this.latched.specialTap;
    const throwPressed = this.latched.grab;
    const dashDir = this.latched.dash;

    this.prevHeld = { ...this.held };
    this.latched = {
      upTap: false,
      downTap: false,
      lightTap: false,
      heavyTap: false,
      blockTap: false,
      specialTap: false,
      grab: false,
      dash: 0,
    };

    const anyPressed =
      jumpPressed ||
      dropPressed ||
      lightPressed ||
      heavyPressed ||
      blockPressed ||
      specialPressed ||
      throwPressed ||
      dashDir !== 0;

    return {
      left: this.held.left,
      right: this.held.right,
      jump: this.held.up,
      light: this.held.light,
      heavy: this.held.heavy,
      block: this.held.block,
      special: this.held.special,
      jumpPressed,
      lightPressed,
      heavyPressed,
      blockPressed,
      specialPressed,
      dashDir,
      throwPressed,
      anyPressed,
      dropPressed,
    };
  }
}

/**
 * Guest-side snapshot applier & light 60 FPS interpolator so the Guest's MatchEngine
 * renders silky-smooth motion, particles, slash arcs, and SFX from ~30 Hz Host snapshots.
 */
export class GuestMatchSyncer {
  private lastSnapTick = -1;
  private targets: Array<{ x: number; y: number }> = [
    { x: 156, y: 232 },
    { x: 234, y: 232 },
    { x: 390, y: 232 },
    { x: 468, y: 232 },
  ];
  private hasAppliedFirst = false;
  private deliveredMatchOver = false;

  public reset(): void {
    this.lastSnapTick = -1;
    this.hasAppliedFirst = false;
    this.deliveredMatchOver = false;
  }

  public applySnapshot(
    match: MatchEngine,
    snap: MatchStateSnapshot,
    sound: SoundHooks,
    onMatchOver: (summary: MatchSummary) => void
  ): void {
    if (snap.t <= this.lastSnapTick) return;
    const roundChanged = match.roundNumber !== snap.rn;
    this.lastSnapTick = snap.t;

    match.phase = snap.ph;
    match.phaseFrames = snap.pf;
    match.roundNumber = snap.rn;
    match.roundWins[0] = snap.rw[0];
    match.roundWins[1] = snap.rw[1];
    match.timerFrames = snap.tm;
    match.suddenDeathActive = snap.sd;
    match.suddenDeathWallInset = snap.wi;
    match.screenShake = Math.max(match.screenShake, snap.sh);
    match.rainFrames = snap.rf;
    match.flashbangFrames = snap.fb;
    match.flashbangSource = snap.fbs ?? 'canadian';
    match.flashbangOwnerIndex = snap.fbo ?? null;
    match.lastRoundWinner = snap.lw;
    match.matchWinner = snap.mw;
    match.roundEndReason = snap.rer;
    match.rivalIntro = snap.ri ? { ...snap.ri } : null;
    match.callout = snap.co ? { ...snap.co } : null;
    match.superFlash = snap.sf ? { ...snap.sf } : null;

    const count = Math.min(match.fighters.length, snap.f.length);
    for (let i = 0; i < count; i++) {
      const f = match.fighters[i];
      const fs = snap.f[i];
      this.targets[i] = { x: fs.x, y: fs.y };

      // Snap immediately on first snapshot, round transition, or large teleport; otherwise smooth-lerp
      const jumpDist = Math.hypot(fs.x - f.x, fs.y - f.y);
      if (!this.hasAppliedFirst || roundChanged || jumpDist > 52) {
        f.x = fs.x;
        f.y = fs.y;
      }

      f.vx = fs.vx;
      f.vy = fs.vy;
      f.facing = fs.fac;
      f.state = fs.st;
      f.stateFrame = fs.sf;
      f.animTick = fs.at;
      f.health = fs.hp;
      f.maxHealth = fs.mhp;
      f.displayHealth = fs.dhp;
      f.specialMeter = fs.sp;
      f.specialCooldownMs = fs.scd;
      f.guardMeter = fs.gm;
      f.guardBrokenFrames = fs.gbf;
      f.blockHoldFrames = fs.bhf;
      f.parryFlashFrames = fs.pff;
      f.dashCooldownFrames = fs.dcf;
      f.dashDir = fs.dd;
      f.inThrowRange = fs.itr;
      f.hitstunFrames = fs.hsf;
      f.hitFlashFrames = fs.hff;
      f.invulnerableFrames = fs.inv;
      f.bananaBuffFrames = fs.bbf;
      f.poisonFrames = fs.pf;
      f.silenceFrames = fs.slf;
      f.glitchFrames = fs.glf;
      f.speedBoostFrames = fs.sbf;
      f.freezeFrames = fs.frf;
      f.gorillaModeFrames = fs.gmf;
      f.fleeFrames = fs.flf;
      f.stinkFrames = fs.stf;
      f.blindFrames = fs.blf;
      f.whiteGlowFrames = fs.wgf;
      f.pendingFlashbangFrames = fs.pfb ?? 0;
      f.universityBuff = Boolean(fs.uni);
      f.skipClassBranch = fs.scb ?? 'NONE';
      f.beerSeqPhase = fs.bsp ?? 'NONE';
      f.beerLureFrames = fs.blure ?? 0;
      f.beerDrinkFrames = fs.bdrk ?? 0;
      f.beerDrillFrames = fs.bdrl ?? 0;
      f.coasterActive = Boolean(fs.cst);
      f.coasterRidingWithEnemy = Boolean(fs.cstr);
      f.coasterTrappedFrames = fs.cstt ?? 0;
      f.smokeHazeFrames = fs.smk ?? 0;
      f.glassesMissFrames = fs.glmf ?? 0;
      f.specialInvulnActive = Boolean(fs.sinv);
      f.pintoDrillFrames = fs.pdrl ?? 0;
      f.motoBurnoutActive = Boolean(fs.mburn);
      f.motoPinnedFrames = fs.mpin ?? 0;
      f.throwCooldownFrames = fs.tcd ?? 0;
      f.galactusScaleFrames = fs.gsc ?? 0;
      f.galactusChewFrames = fs.gch ?? 0;
      f.eatenByGalactusFrames = fs.eat ?? 0;
      f.footBiteActiveFrames = fs.fba ?? 0;
      f.footBiteLiftedFrames = fs.fbl ?? 0;
      f.footDebuffFrames = fs.fdb ?? 0;
      f.aiPromptFrames = fs.aip ?? 0;
      f.latheWindupFrames = fs.lwu ?? 0;
      f.latheThrustFrames = fs.lth ?? 0;
      f.danceLockFrames = fs.dnl ?? 0;
      f.scarRideFrames = fs.scr ?? 0;
      f.mogBattleFrames = fs.mog ?? 0;
      f.mogBattleWinner = Boolean(fs.mogw);
      f.debateFrames = fs.deb ?? 0;
      f.debateWinner = Boolean(fs.debw);
      f.comboCount = fs.cc;
      f.applyNetGrounding(fs.gnd, fs.op);

      // Spawn afterimage ghost locally while opponent/player is dashing
      if (f.state === 'DASH' && f.stateFrame % 2 === 0) {
        match.afterimages.push({
          x: f.x,
          y: f.y,
          facing: f.facing,
          color: f.config.palette.accent,
          alpha: 0.78,
          state: 'DASH',
        });
      }
    }

    match.projectiles = snap.pr.map((p) => ({ ...p }));
    match.deployables = (snap.dp ?? []).map((d) => ({ ...d }));
    match.shockwaves = snap.sw.map((s) => ({ ...s }));
    match.hazardManager.hazards = snap.hz.map((h) => ({
      ...h,
      hitCooldowns: [...h.hitCooldowns],
    }));
    match.dropManager.drops = snap.dr.map((d) => ({ ...d }));

    if (roundChanged) {
      match.particles = [];
      match.rings = [];
      match.slashes = [];
      match.floatingTexts = [];
      match.afterimages = [];
    }

    if (snap.rings.length > 0) match.rings.push(...snap.rings);
    if (snap.slashes.length > 0) match.slashes.push(...snap.slashes);
    if (snap.texts.length > 0) match.floatingTexts.push(...snap.texts);
    if (snap.bursts.length > 0) match.particles.push(...snap.bursts);

    for (const ev of snap.sfx) {
      playNetSfxEvent(sound, ev);
    }

    if (snap.summary && !this.deliveredMatchOver) {
      this.deliveredMatchOver = true;
      onMatchOver(snap.summary);
    }

    this.hasAppliedFirst = true;
  }

  /** Runs at 60 FPS on Guest between 30 Hz snapshots for smooth interpolation and VFX fade. */
  public stepVisuals(match: MatchEngine): void {
    if (!this.hasAppliedFirst) return;

    if (match.screenShake > 0) {
      match.screenShake = Math.max(0, match.screenShake - 0.55);
    }

    for (let i = 0; i < match.fighters.length; i++) {
      const f = match.fighters[i];
      const tgt = this.targets[i];
      if (!tgt) continue;
      // Blend toward latest authoritative target + subtle velocity prediction
      f.x += (tgt.x - f.x) * 0.48;
      f.y += (tgt.y - f.y) * 0.52;
      f.animTick++;
    }

    for (const p of match.projectiles) {
      p.x += p.vx * 0.42;
      p.y += p.vy * 0.42;
    }

    // Advance ephemeral client-side VFX smoothly at 60 FPS
    for (let i = match.particles.length - 1; i >= 0; i--) {
      const pt = match.particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += pt.gravity;
      pt.life--;
      if (pt.life <= 0) match.particles.splice(i, 1);
    }
    for (let i = match.rings.length - 1; i >= 0; i--) {
      const r = match.rings[i];
      r.life--;
      r.radius += (r.maxRadius - r.radius) * 0.25;
      if (r.life <= 0) match.rings.splice(i, 1);
    }
    for (let i = match.slashes.length - 1; i >= 0; i--) {
      match.slashes[i].life--;
      if (match.slashes[i].life <= 0) match.slashes.splice(i, 1);
    }
    for (let i = match.afterimages.length - 1; i >= 0; i--) {
      match.afterimages[i].alpha -= 0.1;
      if (match.afterimages[i].alpha <= 0) match.afterimages.splice(i, 1);
    }
    for (let i = match.floatingTexts.length - 1; i >= 0; i--) {
      const ft = match.floatingTexts[i];
      ft.y += ft.vy;
      ft.life--;
      if (ft.life <= 0) match.floatingTexts.splice(i, 1);
    }
  }
}
