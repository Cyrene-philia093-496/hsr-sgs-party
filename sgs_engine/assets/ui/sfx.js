/* ============================================================================
 * Honkai: Star Rail x Three Kingdoms Kill — Procedural Web Audio SFX Engine
 * 100% Pure Local Web Audio API (Zero external audio/CDN dependencies)
 * Export: window.HSR_SFX
 * ============================================================================ */
(function (global) {
  "use strict";

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  class ProceduralSfxEngine {
    constructor() {
      this.enabled = true;
      this.masterVolume = 0.85;
      this.voiceDucked = false;
      this.duckRatio = 0.28;

      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this._noiseBuffer = null;
      this._pinkBuffer = null;
      this._lastCardHoverMs = 0;
    }

    _ensureContext() {
      if (!this.enabled) return null;
      try {
        if (!this.ctx) {
          const AC = global.AudioContext || global.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();

          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
          this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
          this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
          this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
          this.compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.setValueAtTime(this._targetGain(), this.ctx.currentTime);

          this.masterGain.connect(this.compressor);
          this.compressor.connect(this.ctx.destination);
        }
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        this._syncMasterGain();
        return this.ctx;
      } catch (_) {
        return null;
      }
    }

    _isVoicePlaying() {
      if (this.voiceDucked) return true;
      try {
        return !!(global.VOICE_STATE && global.VOICE_STATE.playing);
      } catch (_) {
        return false;
      }
    }

    _targetGain() {
      if (!this.enabled) return 0.0001;
      const duck = this._isVoicePlaying() ? this.duckRatio : 1.0;
      return clamp(this.masterVolume * duck, 0.0001, 1.0);
    }

    _syncMasterGain() {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this._targetGain(), now, 0.035);
    }

    unlock() {
      this._ensureContext();
    }

    setEnabled(flag) {
      this.enabled = !!flag;
      this._syncMasterGain();
      return this.enabled;
    }

    isEnabled() {
      return this.enabled;
    }

    setMasterVolume(vol) {
      this.masterVolume = clamp(Number(vol) || 0, 0, 1);
      this._syncMasterGain();
    }

    setVoiceDuck(active) {
      this.voiceDucked = !!active;
      this._syncMasterGain();
    }

    _getNoiseBuffer(ctx, pink) {
      if (pink) {
        if (this._pinkBuffer && this._pinkBuffer.sampleRate === ctx.sampleRate) {
          return this._pinkBuffer;
        }
        const len = Math.floor(ctx.sampleRate * 1.5);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const out = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        }
        this._pinkBuffer = buf;
        return buf;
      }
      if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
        return this._noiseBuffer;
      }
      const len = Math.floor(ctx.sampleRate * 1.5);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._noiseBuffer = buf;
      return buf;
    }

    /* ---------- Low-level Synthesis Primitives ---------- */

    _tone(opts) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const {
        freq = 440,
        freqEnd = null,
        dur = 0.16,
        type = "sine",
        gain = 0.14,
        delay = 0,
        attack = 0.01,
        filterFreq = null,
        filterEnd = null,
        q = 1.2,
        detune = 0
      } = opts || {};

      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (detune) osc.detune.setValueAtTime(detune, t0);
      if (freqEnd !== null && freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
      }

      const atk = Math.min(attack, dur * 0.45);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      if (filterFreq) {
        const flt = ctx.createBiquadFilter();
        flt.type = "lowpass";
        flt.frequency.setValueAtTime(filterFreq, t0);
        flt.Q.setValueAtTime(q, t0);
        if (filterEnd) {
          flt.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), t0 + dur);
        }
        osc.connect(flt);
        flt.connect(g);
      } else {
        osc.connect(g);
      }

      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }

    _fm(opts) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const {
        carrier = 880,
        carrierEnd = null,
        modFreq = 1320,
        modIndex = 260,
        dur = 0.25,
        gain = 0.12,
        delay = 0,
        attack = 0.006,
        carrierType = "sine",
        modType = "sine"
      } = opts || {};

      const t0 = ctx.currentTime + delay;
      const car = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const outGain = ctx.createGain();

      car.type = carrierType;
      mod.type = modType;
      car.frequency.setValueAtTime(Math.max(20, carrier), t0);
      if (carrierEnd) {
        car.frequency.exponentialRampToValueAtTime(Math.max(20, carrierEnd), t0 + dur);
      }
      mod.frequency.setValueAtTime(Math.max(10, modFreq), t0);
      modGain.gain.setValueAtTime(modIndex, t0);
      modGain.gain.exponentialRampToValueAtTime(1, t0 + dur);

      const atk = Math.min(attack, dur * 0.4);
      outGain.gain.setValueAtTime(0.0001, t0);
      outGain.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + atk);
      outGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      mod.connect(modGain);
      modGain.connect(car.frequency);
      car.connect(outGain);
      outGain.connect(this.masterGain);

      mod.start(t0);
      car.start(t0);
      mod.stop(t0 + dur + 0.03);
      car.stop(t0 + dur + 0.03);
    }

    _noise(opts) {
      const ctx = this._ensureContext();
      if (!ctx) return;
      const {
        dur = 0.14,
        gain = 0.14,
        filterType = "bandpass",
        cutoff = 1800,
        cutoffEnd = null,
        q = 1.4,
        delay = 0,
        attack = 0.008,
        pink = false
      } = opts || {};

      const t0 = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this._getNoiseBuffer(ctx, pink);
      const maxOffset = Math.max(0, src.buffer.duration - dur - 0.05);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

      const flt = ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(Math.max(40, cutoff), t0);
      flt.Q.setValueAtTime(q, t0);
      if (cutoffEnd) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(40, cutoffEnd), t0 + dur);
      }

      const g = ctx.createGain();
      const atk = Math.min(attack, dur * 0.4);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(flt);
      flt.connect(g);
      g.connect(this.masterGain);

      src.start(t0, offset, dur + 0.02);
    }

    _chord(freqs, opts) {
      const { stagger = 0.038, delay = 0, ...rest } = opts || {};
      freqs.forEach((f, idx) => {
        this._tone({ ...rest, freq: f, delay: delay + idx * stagger });
      });
    }

    /* ==================== CORE TABLETOP & COMBAT SFX ==================== */

    cardHover() {
      // Internally throttled (>= 65ms cooldown) feather-soft glossy card slide brush
      const nowMs = (global.performance && typeof global.performance.now === "function")
        ? global.performance.now()
        : Date.now();
      if (nowMs - this._lastCardHoverMs < 65) return false;
      this._lastCardHoverMs = nowMs;
      this._noise({
        dur: 0.035,
        gain: 0.032,
        filterType: "bandpass",
        cutoff: 2600,
        cutoffEnd: 3100,
        q: 2.2,
        attack: 0.005
      });
      return true;
    }

    cardSelect() {
      // Crisp tactile pop-snap (soft wood/card click: 420Hz -> 680Hz sine tick + 25ms filtered click)
      this._tone({
        freq: 420,
        freqEnd: 680,
        dur: 0.055,
        type: "sine",
        gain: 0.11,
        attack: 0.003
      });
      this._noise({
        dur: 0.025,
        gain: 0.11,
        filterType: "bandpass",
        cutoff: 2900,
        cutoffEnd: 1600,
        q: 2.3,
        attack: 0.002
      });
    }

    chatSend() {
      // Airy Star-Rail UI send bubble chime (880Hz -> 1318Hz gentle glassy bell, 95ms)
      this._tone({
        freq: 880,
        freqEnd: 1318.5,
        dur: 0.095,
        type: "sine",
        gain: 0.08,
        attack: 0.006
      });
      this._tone({
        freq: 1760,
        freqEnd: 2637,
        dur: 0.075,
        type: "triangle",
        gain: 0.022,
        delay: 0.012,
        attack: 0.005
      });
    }

    elimination() {
      // Dramatic elimination sting: deep resonant 110Hz -> 52Hz sub thud + descending crystalline minor chord (E5 -> C5 -> A4)
      this._tone({
        freq: 110,
        freqEnd: 52,
        dur: 0.42,
        type: "triangle",
        gain: 0.20,
        attack: 0.004
      });
      this._tone({
        freq: 110,
        freqEnd: 52,
        dur: 0.46,
        type: "sine",
        gain: 0.15,
        attack: 0.005
      });
      this._noise({
        dur: 0.14,
        gain: 0.10,
        filterType: "highpass",
        cutoff: 3600,
        cutoffEnd: 6400,
        attack: 0.004
      });
      const notes = [659.25, 523.25, 440.0]; // E5 -> C5 -> A4
      notes.forEach((f, i) => {
        const delay = 0.04 + i * 0.10;
        const dur = Math.max(0.24, 0.62 - delay);
        this._fm({
          carrier: f,
          modFreq: f * 2.0,
          modIndex: 170,
          dur,
          gain: 0.095,
          delay,
          attack: 0.005
        });
        this._tone({
          freq: f,
          dur,
          type: "sine",
          gain: 0.075,
          delay,
          attack: 0.006
        });
      });
    }

    cardPlay() {
      // Crisp tabletop snap + light crystalline HSR accent
      this._noise({ dur: 0.075, gain: 0.15, filterType: "bandpass", cutoff: 2600, cutoffEnd: 1100, q: 1.5, attack: 0.004 });
      this._tone({ freq: 390, freqEnd: 620, dur: 0.085, type: "triangle", gain: 0.10, attack: 0.005 });
      this._tone({ freq: 1180, freqEnd: 1480, dur: 0.09, type: "sine", gain: 0.045, delay: 0.015 });
    }

    drawCard() {
      // Soft card slide + airy chime
      this._noise({ dur: 0.085, gain: 0.11, filterType: "highpass", cutoff: 2200, cutoffEnd: 4600, q: 0.8, attack: 0.015 });
      this._tone({ freq: 640, freqEnd: 920, dur: 0.08, type: "sine", gain: 0.06, delay: 0.02 });
    }

    slash(isBoosted) {
      // Sharp blade air-cut + metallic edge
      const boost = !!isBoosted;
      this._noise({
        dur: boost ? 0.22 : 0.16,
        gain: boost ? 0.26 : 0.20,
        filterType: "bandpass",
        cutoff: boost ? 3400 : 2600,
        cutoffEnd: 480,
        q: 1.3,
        attack: 0.005
      });
      this._tone({
        freq: boost ? 680 : 560,
        freqEnd: 115,
        dur: boost ? 0.21 : 0.15,
        type: "sawtooth",
        gain: boost ? 0.14 : 0.10,
        filterFreq: 2200,
        filterEnd: 380,
        attack: 0.004
      });
      this._fm({
        carrier: boost ? 1420 : 1120,
        carrierEnd: 420,
        modFreq: 2100,
        modIndex: 320,
        dur: 0.12,
        gain: boost ? 0.10 : 0.065,
        delay: 0.01
      });
      if (boost) {
        this._tone({ freq: 140, freqEnd: 44, dur: 0.26, type: "triangle", gain: 0.22, delay: 0.03 });
      }
    }

    hit() {
      // Tight kinetic thud + crisp punch
      this._tone({ freq: 175, freqEnd: 46, dur: 0.21, type: "triangle", gain: 0.26, attack: 0.003 });
      this._tone({ freq: 92, freqEnd: 38, dur: 0.24, type: "sine", gain: 0.22, attack: 0.004 });
      this._noise({ dur: 0.14, gain: 0.24, filterType: "lowpass", cutoff: 980, cutoffEnd: 220, q: 1.1, pink: true, attack: 0.003 });
    }

    dodge() {
      // Crystalline icy deflect chime
      this._fm({ carrier: 987.77, carrierEnd: 1480, modFreq: 1975, modIndex: 190, dur: 0.18, gain: 0.11, attack: 0.004 });
      this._tone({ freq: 1318.5, freqEnd: 1760, dur: 0.17, type: "sine", gain: 0.09, delay: 0.035 });
      this._noise({ dur: 0.09, gain: 0.08, filterType: "highpass", cutoff: 4200, delay: 0.01 });
    }

    heal() {
      // Warm sparkling HSR restoration celesta
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
      notes.forEach((f, i) => {
        this._tone({ freq: f, dur: 0.28, type: "sine", gain: 0.095, delay: i * 0.048, attack: 0.012 });
        this._tone({ freq: f * 2, dur: 0.18, type: "triangle", gain: 0.028, delay: i * 0.048 + 0.01 });
      });
    }

    equip() {
      // Sleek magnetic latch + confirm harmonic
      this._tone({ freq: 330, freqEnd: 520, dur: 0.07, type: "triangle", gain: 0.11, attack: 0.004 });
      this._fm({ carrier: 784, carrierEnd: 1046.5, modFreq: 1568, modIndex: 140, dur: 0.16, gain: 0.09, delay: 0.055 });
      this._noise({ dur: 0.05, gain: 0.09, filterType: "bandpass", cutoff: 3200, delay: 0.04 });
    }

    turn() {
      // Tasteful HSR celestial turn bell
      this._tone({ freq: 783.99, dur: 0.20, type: "sine", gain: 0.085, attack: 0.008 });
      this._tone({ freq: 1174.66, dur: 0.16, type: "sine", gain: 0.035, delay: 0.01 });
      this._tone({ freq: 1046.5, dur: 0.26, type: "sine", gain: 0.095, delay: 0.075, attack: 0.008 });
      this._tone({ freq: 1567.98, dur: 0.22, type: "triangle", gain: 0.03, delay: 0.085 });
    }

    win() {
      // Triumphant luminous HSR victory fanfare
      const arp = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      arp.forEach((f, i) => {
        this._tone({ freq: f, dur: 0.36, type: "triangle", gain: 0.10, filterFreq: 3800, delay: i * 0.075 });
        this._tone({ freq: f * 0.5, dur: 0.42, type: "sine", gain: 0.06, delay: i * 0.075 });
      });
      // Final warm major chord bloom
      this._chord([523.25, 659.25, 783.99, 1046.5], { dur: 0.72, type: "sine", gain: 0.08, stagger: 0.02, delay: 0.48 });
      this._fm({ carrier: 2093, modFreq: 3139, modIndex: 140, dur: 0.45, gain: 0.05, delay: 0.52 });
    }

    lose() {
      // Wistful descending minor crystal motif
      const seq = [493.88, 440.0, 392.0, 329.63];
      seq.forEach((f, i) => {
        this._tone({ freq: f, dur: 0.34, type: "triangle", gain: 0.09, filterFreq: 1600, delay: i * 0.11 });
      });
      this._chord([220.0, 261.63, 329.63], { dur: 0.65, type: "sine", gain: 0.075, stagger: 0.03, delay: 0.44 });
    }

    /* ==================== SIGNATURE HSR CHARACTER SKILL SFX ==================== */

    coinFlip() {
      // Authentic ringing golden poker-chip flick + spin air ticks
      this._fm({ carrier: 2480, carrierEnd: 2920, modFreq: 3840, modIndex: 620, dur: 0.28, gain: 0.12, attack: 0.002 });
      this._tone({ freq: 3720, dur: 0.22, type: "sine", gain: 0.055, attack: 0.002 });
      for (let i = 0; i < 6; i++) {
        this._noise({ dur: 0.035, gain: 0.055, filterType: "bandpass", cutoff: 2900 + i * 180, q: 2.8, delay: 0.08 + i * 0.095 });
        this._tone({ freq: 1850 + i * 95, dur: 0.04, type: "sine", gain: 0.03, delay: 0.08 + i * 0.095 });
      }
    }

    coinWin() {
      // Aventurine golden casino jackpot cascade!
      this._fm({ carrier: 1760, modFreq: 2640, modIndex: 420, dur: 0.20, gain: 0.12, attack: 0.003 });
      const coins = [1046.5, 1318.5, 1567.98, 2093.0, 2637.0];
      coins.forEach((f, i) => {
        this._fm({ carrier: f, modFreq: f * 1.5, modIndex: 280, dur: 0.26, gain: 0.085, delay: 0.05 + i * 0.052 });
      });
      this._chord([523.25, 659.25, 783.99, 1046.5], { dur: 0.45, type: "triangle", gain: 0.075, filterFreq: 3200, stagger: 0.02, delay: 0.12 });
    }

    coinFail() {
      // Obsidian matte clink + muted descending interval
      this._fm({ carrier: 820, carrierEnd: 640, modFreq: 1180, modIndex: 260, dur: 0.18, gain: 0.10, attack: 0.003 });
      this._tone({ freq: 392, freqEnd: 311.13, dur: 0.26, type: "triangle", gain: 0.09, filterFreq: 1200, delay: 0.07 });
      this._noise({ dur: 0.12, gain: 0.09, filterType: "lowpass", cutoff: 720, pink: true, delay: 0.04 });
    }

    kafkaThreads() {
      // Silk-string glissando + eerie taut violin snap + hypnotic crimson-violet shimmer
      this._noise({ dur: 0.34, gain: 0.13, filterType: "bandpass", cutoff: 1400, cutoffEnd: 4600, q: 3.6, attack: 0.02 });
      [587.33, 698.46, 880.0, 1108.73].forEach((f, i) => {
        this._tone({
          freq: f,
          freqEnd: f * 1.06,
          dur: 0.34,
          type: "sawtooth",
          gain: 0.042,
          filterFreq: 1850,
          filterEnd: 900,
          delay: i * 0.045
        });
      });
      // Taut snap at 0.36s
      this._fm({ carrier: 1320, carrierEnd: 660, modFreq: 1980, modIndex: 480, dur: 0.22, gain: 0.12, delay: 0.36, attack: 0.003 });
      this._tone({ freq: 146.83, freqEnd: 110, dur: 0.50, type: "sine", gain: 0.11, delay: 0.36 });
      this._tone({ freq: 151.0, freqEnd: 114, dur: 0.50, type: "sine", gain: 0.09, delay: 0.36 }); // subtle binaural hypnotic pulse
    }

    swCube() {
      // Silver Wolf chiptune lock-on arpeggio -> heavy digital voxel SLAM
      const lock = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      lock.forEach((f, i) => {
        this._tone({ freq: f, dur: 0.075, type: "square", gain: 0.055, filterFreq: 2600, delay: i * 0.058, attack: 0.004 });
      });
      // Charge sweep
      this._tone({ freq: 260, freqEnd: 1180, dur: 0.22, type: "sawtooth", gain: 0.07, filterFreq: 2400, delay: 0.28 });
      // SLAM impact at 0.54s
      this._tone({ freq: 155, freqEnd: 38, dur: 0.34, type: "triangle", gain: 0.28, delay: 0.54, attack: 0.003 });
      this._noise({ dur: 0.24, gain: 0.24, filterType: "bandpass", cutoff: 1400, cutoffEnd: 280, q: 1.1, delay: 0.54, attack: 0.003 });
      // Glitch scatter blips
      [1480, 920, 1760, 1180].forEach((f, i) => {
        this._tone({ freq: f, dur: 0.055, type: "square", gain: 0.045, filterFreq: 3000, delay: 0.60 + i * 0.042 });
      });
    }

    jingyuanThunder() {
      // Deep celestial bronze summon -> electric arc crackle -> titanic Lightning-Lord thunder cleave
      this._tone({ freq: 110, freqEnd: 82.4, dur: 0.62, type: "triangle", gain: 0.19, attack: 0.04 });
      this._fm({ carrier: 220, modFreq: 330, modIndex: 180, dur: 0.55, gain: 0.11, attack: 0.03 });
      // Forked lightning crackles
      for (let i = 0; i < 4; i++) {
        this._noise({ dur: 0.07, gain: 0.14, filterType: "highpass", cutoff: 2800 + i * 450, q: 1.8, delay: 0.28 + i * 0.085, attack: 0.002 });
      }
      // Massive diagonal thunder cleave at 0.66s
      this._tone({ freq: 165, freqEnd: 34, dur: 0.52, type: "sawtooth", gain: 0.24, filterFreq: 680, filterEnd: 110, delay: 0.66, attack: 0.003 });
      this._noise({ dur: 0.46, gain: 0.28, filterType: "lowpass", cutoff: 2800, cutoffEnd: 240, pink: true, delay: 0.66, attack: 0.004 });
      this._fm({ carrier: 920, carrierEnd: 240, modFreq: 1840, modIndex: 520, dur: 0.24, gain: 0.11, delay: 0.66 });
    }

    sparkleMagic() {
      // Mischievous music-box / pizzicato theatrical flourish + festive confetti pop!
      const motif = [659.25, 783.99, 987.77, 1174.66, 1567.98, 1318.5, 1975.53];
      motif.forEach((f, i) => {
        this._fm({ carrier: f, modFreq: f * 2, modIndex: 140, dur: 0.18, gain: 0.085, delay: i * 0.052, attack: 0.004 });
      });
      // Festive pop at 0.34s
      this._tone({ freq: 340, freqEnd: 780, dur: 0.08, type: "sine", gain: 0.14, delay: 0.34, attack: 0.003 });
      this._noise({ dur: 0.16, gain: 0.15, filterType: "bandpass", cutoff: 3400, cutoffEnd: 1800, q: 1.0, delay: 0.34 });
      // Twinkling confetti sparkles
      [2093, 2637, 2349, 3136].forEach((f, i) => {
        this._tone({ freq: f, dur: 0.16, type: "sine", gain: 0.05, delay: 0.42 + i * 0.055 });
      });
    }

    marchIce() {
      // Faceted Six-Phased Ice crystal bells + frosty shimmer
      const chimes = [1174.66, 1479.98, 1760.0, 2217.46, 2637.02, 2959.96];
      chimes.forEach((f, i) => {
        this._fm({
          carrier: f,
          modFreq: f * 2.756,
          modIndex: 210,
          dur: 0.38,
          gain: 0.072,
          delay: i * 0.055,
          attack: 0.005
        });
      });
      this._noise({ dur: 0.36, gain: 0.085, filterType: "highpass", cutoff: 4800, cutoffEnd: 7200, delay: 0.06, attack: 0.04 });
    }

    samTransform() {
      // Emerald plasma mecha ignition + turbine spool + armored visor lock!
      this._tone({ freq: 130, freqEnd: 580, dur: 0.44, type: "sawtooth", gain: 0.13, filterFreq: 900, filterEnd: 3200, attack: 0.03 });
      this._noise({ dur: 0.54, gain: 0.22, filterType: "bandpass", cutoff: 620, cutoffEnd: 2600, q: 1.4, pink: true, attack: 0.04 });
      // Ignition punch at 0.36s
      this._tone({ freq: 180, freqEnd: 48, dur: 0.38, type: "triangle", gain: 0.26, delay: 0.36, attack: 0.005 });
      this._noise({ dur: 0.36, gain: 0.20, filterType: "lowpass", cutoff: 1800, cutoffEnd: 320, delay: 0.36 });
      // Mecha visor lock ping
      this._fm({ carrier: 1318.5, carrierEnd: 1760, modFreq: 2637, modIndex: 260, dur: 0.24, gain: 0.10, delay: 0.48 });
    }

    bossAwaken() {
      // Retro-cyber system hack sequence + terminal blips + Lv.999 override drop!
      this._tone({ freq: 88, freqEnd: 52, dur: 0.90, type: "sawtooth", gain: 0.16, filterFreq: 480, filterEnd: 180, attack: 0.03 });
      // Rapid cyber terminal typing blips
      const blips = [880, 1175, 988, 1318, 1046, 1568, 1175, 1760, 1480, 1975];
      blips.forEach((f, i) => {
        this._tone({ freq: f, dur: 0.042, type: "square", gain: 0.052, filterFreq: 2800, delay: 0.10 + i * 0.088, attack: 0.002 });
      });
      // Glitch tear sweep
      this._noise({ dur: 0.22, gain: 0.16, filterType: "bandpass", cutoff: 2600, cutoffEnd: 700, q: 2.2, delay: 0.55 });
      // Override climax burst at 1.08s
      this._tone({ freq: 140, freqEnd: 38, dur: 0.50, type: "triangle", gain: 0.26, delay: 1.08, attack: 0.004 });
      this._chord([440, 554.37, 659.25, 880, 1108.73], { dur: 0.55, type: "square", gain: 0.055, filterFreq: 2400, stagger: 0.025, delay: 1.08 });
    }

    bossCheat() {
      // Classic arcade power-up / 1-UP cyber cheat chime!
      const notes = [659.25, 783.99, 1318.5, 1046.5, 1174.66, 1567.98];
      notes.forEach((f, i) => {
        this._tone({ freq: f, dur: 0.085, type: "square", gain: 0.06, filterFreq: 3000, delay: i * 0.052, attack: 0.003 });
      });
    }

    wanjian() {
      // Staggered crystalline arrow volley rain
      for (let i = 0; i < 8; i++) {
        const d = i * 0.058;
        this._noise({ dur: 0.11, gain: 0.11, filterType: "bandpass", cutoff: 3400 - i * 110, cutoffEnd: 1200, q: 2.0, delay: d });
        this._tone({ freq: 1480 - i * 45, freqEnd: 620, dur: 0.09, type: "sine", gain: 0.055, delay: d + 0.01 });
      }
    }

    nanman() {
      // Heavy rhythmic stampede ground stomps + dust rumble
      [0, 0.17, 0.34, 0.52].forEach((d, i) => {
        this._tone({ freq: 135 - i * 8, freqEnd: 38, dur: 0.20, type: "triangle", gain: 0.23, delay: d, attack: 0.004 });
        this._noise({ dur: 0.18, gain: 0.18, filterType: "lowpass", cutoff: 640, cutoffEnd: 160, pink: true, delay: d });
      });
    }

    nullify() {
      // Hexagonal holo-barrier deploy + crystalline shatter
      this._fm({ carrier: 880, carrierEnd: 1320, modFreq: 1760, modIndex: 220, dur: 0.18, gain: 0.10, attack: 0.004 });
      this._noise({ dur: 0.18, gain: 0.14, filterType: "highpass", cutoff: 3200, cutoffEnd: 6200, delay: 0.10 });
      [1567.98, 2093.0, 2637.02].forEach((f, i) => {
        this._fm({ carrier: f, modFreq: f * 2.4, modIndex: 180, dur: 0.22, gain: 0.06, delay: 0.11 + i * 0.032 });
      });
    }

    /* ---------- Helpful Aliases & Generic Dispatcher ---------- */

    skill() {
      this._chord([440, 554.37, 659.25, 880], { dur: 0.26, type: "triangle", gain: 0.085, filterFreq: 3200, stagger: 0.038 });
    }

    boss() {
      this.bossAwaken();
    }

    play(name, ...args) {
      if (typeof this[name] === "function") {
        return this[name](...args);
      }
      return undefined;
    }
  }

  global.HSR_SFX = new ProceduralSfxEngine();
})(typeof window !== "undefined" ? window : globalThis);
