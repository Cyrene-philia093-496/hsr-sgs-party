/* ============================================================================
 * Honkai: Star Rail x Three Kingdoms Kill — Procedural Web Audio BGM Engine
 * 100% Pure Local Web Audio API (Zero external audio files / Zero CDN)
 * Modes:
 *   - "lounge": Astral Express Parlor Car dreamy Rhodes Maj7/add9 + celesta (~74 BPM)
 *   - "boss":   Silver Wolf Lv.999 Cyber-Hack Chiptune / Synthwave Boss (~134 BPM)
 * Export: window.HSR_BGM
 * ============================================================================ */
(function (global) {
  "use strict";

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* ---------- Musical Data: Mode "lounge" (F Major / D Minor, 74 BPM, 8 bars x 8 eighth-steps) ---------- */
  const LOUNGE_BPM = 74;
  const LOUNGE_STEP_SEC = 60 / LOUNGE_BPM / 2; // 8th-note grid (~0.4054s)

  // Lush Astral Express Maj9 / m9 / 9sus4 voicings
  const LOUNGE_BARS = [
    { bass: 41, chord: [57, 60, 64, 67], pad: [60, 64, 69] }, // Bar 0: Fmaj9
    { bass: 50, chord: [53, 57, 60, 64], pad: [57, 60, 64] }, // Bar 1: Dm9
    { bass: 46, chord: [57, 60, 62, 65], pad: [62, 65, 69] }, // Bar 2: Bbmaj9
    { bass: 48, chord: [55, 58, 62, 65], pad: [58, 62, 67], turnChord: [55, 58, 64, 69] }, // Bar 3: C9sus4 -> C13
    { bass: 45, chord: [55, 60, 62, 64], pad: [60, 64, 67] }, // Bar 4: Am7(add11)
    { bass: 50, chord: [53, 57, 60, 64], pad: [57, 62, 64] }, // Bar 5: Dm9
    { bass: 43, chord: [53, 57, 58, 62], pad: [58, 62, 65] }, // Bar 6: Gm9
    { bass: 48, chord: [55, 58, 62, 65], pad: [58, 64, 67], turnChord: [55, 60, 64, 67] }, // Bar 7: C9sus4 -> C6/9
  ];

  // Sparse, dreamy right-hand Rhodes motif across 64 eighth-note steps (null = rest)
  const LOUNGE_RHODES_MEL = {
    2: { n: 72, d: 1.4, v: 0.72 },
    4: { n: 69, d: 1.5, v: 0.65 },
    6: { n: 67, d: 1.8, v: 0.68 },
    10: { n: 69, d: 1.4, v: 0.66 },
    12: { n: 72, d: 2.1, v: 0.74 },
    18: { n: 74, d: 1.5, v: 0.72 },
    20: { n: 72, d: 1.4, v: 0.66 },
    22: { n: 69, d: 1.8, v: 0.64 },
    26: { n: 67, d: 1.6, v: 0.62 },
    29: { n: 69, d: 1.7, v: 0.68 },
    34: { n: 76, d: 1.7, v: 0.70 },
    36: { n: 72, d: 1.4, v: 0.64 },
    38: { n: 69, d: 1.9, v: 0.62 },
    42: { n: 67, d: 1.5, v: 0.64 },
    44: { n: 69, d: 2.0, v: 0.70 },
    50: { n: 70, d: 1.5, v: 0.68 },
    52: { n: 69, d: 1.4, v: 0.64 },
    54: { n: 65, d: 1.8, v: 0.62 },
    58: { n: 67, d: 1.6, v: 0.66 },
    61: { n: 64, d: 1.9, v: 0.60 },
  };

  // Delicate celesta / music-box starlight notes (high octave shimmer)
  const LOUNGE_STAR_NOTES = {
    3:  84, // C6
    7:  79, // G5
    14: 81, // A5
    19: 86, // D6
    23: 81, // A5
    31: 79, // G5
    35: 88, // E6
    39: 84, // C6
    46: 81, // A5
    51: 86, // D6
    55: 84, // C6
    62: 79, // G5
  };

  /* ---------- Musical Data: Mode "boss" (D Minor Cyber-Hack, 134 BPM, 8 bars x 16 sixteenth-steps) ---------- */
  const BOSS_BPM = 134;
  const BOSS_STEP_SEC = 60 / BOSS_BPM / 4; // 16th-note grid (~0.11194s)

  const BOSS_BARS = [
    { root: 38, arp: [62, 65, 69, 72, 74, 72, 69, 65] }, // Bar 0: Dm7
    { root: 34, arp: [58, 62, 65, 69, 70, 69, 65, 62] }, // Bar 1: Bbmaj7
    { root: 36, arp: [60, 64, 67, 71, 72, 71, 67, 64] }, // Bar 2: Cmaj7
    { root: 33, arp: [57, 60, 64, 67, 69, 67, 64, 60] }, // Bar 3: Am7
    { root: 38, arp: [62, 65, 69, 74, 76, 74, 69, 65] }, // Bar 4: Dm9
    { root: 34, arp: [58, 62, 65, 70, 74, 70, 65, 62] }, // Bar 5: Bbadd9
    { root: 43, arp: [55, 58, 62, 65, 67, 65, 62, 58] }, // Bar 6: Gm7
    { root: 45, arp: [57, 61, 64, 67, 69, 67, 64, 61] }, // Bar 7: A7 (cyber turnaround)
  ];

  // Catchy energetic 8-bit chiptune / synthwave lead hook (8 bars x 16 steps; null = rest)
  const BOSS_LEAD = [
    // Bar 0 (Dm)
    [74, 2], null, [74, 1], [77, 1], [81, 2], null, [79, 2], null, [77, 2], null, [76, 2], null, [74, 2], null, [72, 2], null,
    // Bar 1 (Bb)
    [70, 3], null, null, [74, 1], [77, 2], null, [74, 2], null, [72, 2], null, [70, 2], null, [69, 2], null, [70, 2], null,
    // Bar 2 (C)
    [72, 2], null, [76, 2], null, [79, 2], null, [76, 2], null, [74, 2], null, [72, 2], null, [74, 2], null, [76, 2], null,
    // Bar 3 (Am)
    [72, 3], null, null, [69, 1], [72, 2], null, [76, 2], null, [79, 4], null, null, null, [76, 2], null, [74, 2], null,
    // Bar 4 (Dm - higher energy answer)
    [81, 2], null, [81, 1], [84, 1], [86, 2], null, [84, 2], null, [81, 2], null, [79, 2], null, [77, 2], null, [79, 2], null,
    // Bar 5 (Bb)
    [81, 3], null, null, [77, 1], [74, 2], null, [77, 2], null, [79, 2], null, [77, 2], null, [74, 2], null, [72, 2], null,
    // Bar 6 (Gm7)
    [70, 2], null, [74, 2], null, [77, 2], null, [79, 2], null, [81, 2], null, [79, 2], null, [77, 2], null, [74, 2], null,
    // Bar 7 (A7 + 8-bit glitch riser!)
    [76, 3], null, null, [73, 1], [76, 2], null, [79, 2], null, [81, 2], null, [79, 2], null, [76, 1], [79, 1], [81, 1], [85, 1],
  ];

  class ProceduralBgmEngine {
    constructor() {
      this.enabled = true;
      this.baseVolume = 0.16;
      this.duckRatio = 0.24;
      this.duckDownSec = 0.12;
      this.duckUpSec = 0.45;

      this._mode = "lounge";
      this._wantedRunning = false;
      this._running = false;
      this._voiceDucked = false;

      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.loungeBus = null;
      this.bossBus = null;
      this.loungeEchoIn = null;
      this.bossEchoIn = null;
      this._noiseBuffer = null;

      this._timer = null;
      this._nextStepTime = 0;
      this._stepIndex = 0;
      this._phraseCounter = 0;
      this._unlockBound = false;
      this._boundUnlockHandler = null;
    }

    /* ---------- Audio Context & Dual-Mode Bus Graph ---------- */

    _ensureContext() {
      try {
        if (!this.ctx) {
          const AC = global.AudioContext || global.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();

          // Soft output compressor/limiter for zero clipping
          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
          this.compressor.knee.setValueAtTime(20, this.ctx.currentTime);
          this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
          this.compressor.attack.setValueAtTime(0.008, this.ctx.currentTime);
          this.compressor.release.setValueAtTime(0.22, this.ctx.currentTime);

          // Master gain (handles enabled, baseVolume, and smooth voice auto-ducking)
          this.masterGain = this.ctx.createGain();
          const initGain = this._computeTargetMasterGain();
          this.masterGain.gain.setValueAtTime(initGain, this.ctx.currentTime);

          // Separate mode buses for click-free crossfade transitions
          this.loungeBus = this.ctx.createGain();
          this.bossBus = this.ctx.createGain();
          this.loungeBus.gain.setValueAtTime(this._mode === "lounge" ? 1.0 : 0.0001, this.ctx.currentTime);
          this.bossBus.gain.setValueAtTime(this._mode === "boss" ? 1.0 : 0.0001, this.ctx.currentTime);

          this.loungeBus.connect(this.masterGain);
          this.bossBus.connect(this.masterGain);
          this.masterGain.connect(this.compressor);
          this.compressor.connect(this.ctx.destination);

          // Warm dual-tap reverb-like echo for Lounge Rhodes & Celesta
          this._buildLoungeEcho(this.ctx);
          // Crisp rhythmic synthwave echo for Boss lead
          this._buildBossEcho(this.ctx);
        }
        return this.ctx;
      } catch (_) {
        return null;
      }
    }

    _buildLoungeEcho(ctx) {
      this.loungeEchoIn = ctx.createGain();
      this.loungeEchoIn.gain.setValueAtTime(0.36, ctx.currentTime);

      const d1 = ctx.createDelay(1.5);
      const d2 = ctx.createDelay(1.5);
      d1.delayTime.setValueAtTime(0.36, ctx.currentTime);
      d2.delayTime.setValueAtTime(0.61, ctx.currentTime);

      const lp1 = ctx.createBiquadFilter();
      lp1.type = "lowpass";
      lp1.frequency.setValueAtTime(2100, ctx.currentTime);

      const lp2 = ctx.createBiquadFilter();
      lp2.type = "lowpass";
      lp2.frequency.setValueAtTime(1650, ctx.currentTime);

      const fb1 = ctx.createGain();
      const fb2 = ctx.createGain();
      fb1.gain.setValueAtTime(0.32, ctx.currentTime);
      fb2.gain.setValueAtTime(0.26, ctx.currentTime);

      const wetOut = ctx.createGain();
      wetOut.gain.setValueAtTime(0.52, ctx.currentTime);

      this.loungeEchoIn.connect(d1);
      this.loungeEchoIn.connect(d2);

      d1.connect(lp1);
      lp1.connect(fb1);
      fb1.connect(d2);
      lp1.connect(wetOut);

      d2.connect(lp2);
      lp2.connect(fb2);
      fb2.connect(d1);
      lp2.connect(wetOut);

      wetOut.connect(this.loungeBus);
    }

    _buildBossEcho(ctx) {
      this.bossEchoIn = ctx.createGain();
      this.bossEchoIn.gain.setValueAtTime(0.24, ctx.currentTime);

      const d = ctx.createDelay(1.0);
      d.delayTime.setValueAtTime(BOSS_STEP_SEC * 3, ctx.currentTime); // dotted 8th sync!

      const bp = ctx.createBiquadFilter();
      bp.type = "lowpass";
      bp.frequency.setValueAtTime(2400, ctx.currentTime);

      const fb = ctx.createGain();
      fb.gain.setValueAtTime(0.28, ctx.currentTime);

      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.45, ctx.currentTime);

      this.bossEchoIn.connect(d);
      d.connect(bp);
      bp.connect(fb);
      fb.connect(d);
      bp.connect(wet);
      wet.connect(this.bossBus);
    }

    _getNoiseBuffer(ctx) {
      if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
        return this._noiseBuffer;
      }
      const len = Math.floor(ctx.sampleRate * 0.6);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._noiseBuffer = buf;
      return buf;
    }

    _computeTargetMasterGain() {
      if (!this.enabled || !this._wantedRunning) return 0.0001;
      const duck = this._voiceDucked ? this.duckRatio : 1.0;
      return clamp(this.baseVolume * duck, 0.0001, 1.0);
    }

    _rampMasterGain(rampSec) {
      if (!this.ctx || !this.masterGain) return;
      try {
        const now = this.ctx.currentTime;
        const target = this._computeTargetMasterGain();
        const g = this.masterGain.gain;
        const cur = clamp(g.value, 0.0001, 1.0);
        g.cancelScheduledValues(now);
        g.setValueAtTime(cur, now);
        g.linearRampToValueAtTime(target, now + Math.max(0.015, rampSec));
      } catch (_) {}
    }

    _rampModeBuses(mode, fadeSec) {
      if (!this.ctx || !this.loungeBus || !this.bossBus) return;
      try {
        const now = this.ctx.currentTime;
        const dur = Math.max(0.05, fadeSec || 0.35);
        const lTarget = mode === "lounge" ? 1.0 : 0.0001;
        const bTarget = mode === "boss" ? 1.0 : 0.0001;

        const lg = this.loungeBus.gain;
        const bg = this.bossBus.gain;
        lg.cancelScheduledValues(now);
        bg.cancelScheduledValues(now);
        lg.setValueAtTime(clamp(lg.value, 0.0001, 1.0), now);
        bg.setValueAtTime(clamp(bg.value, 0.0001, 1.0), now);
        lg.linearRampToValueAtTime(lTarget, now + dur);
        bg.linearRampToValueAtTime(bTarget, now + dur);
      } catch (_) {}
    }

    _bindAutoUnlock() {
      if (this._unlockBound || typeof global.document === "undefined") return;
      this._unlockBound = true;
      this._boundUnlockHandler = () => {
        this.unlock();
        if (this.ctx && this.ctx.state === "running") {
          this._unbindAutoUnlock();
        }
      };
      ["pointerdown", "keydown", "touchstart"].forEach((evt) => {
        try {
          global.document.addEventListener(evt, this._boundUnlockHandler, { passive: true });
        } catch (_) {}
      });
    }

    _unbindAutoUnlock() {
      if (!this._unlockBound || !this._boundUnlockHandler || typeof global.document === "undefined") return;
      this._unlockBound = false;
      ["pointerdown", "keydown", "touchstart"].forEach((evt) => {
        try {
          global.document.removeEventListener(evt, this._boundUnlockHandler);
        } catch (_) {}
      });
    }

    /* ==================== PUBLIC API ==================== */

    unlock() {
      const ctx = this._ensureContext();
      if (!ctx) return false;
      if (ctx.state === "suspended") {
        try {
          ctx.resume().then(() => {
            if (this._wantedRunning && this.enabled && !this._running) {
              this._startScheduler();
            }
            this._rampMasterGain(0.18);
          }).catch(() => {});
        } catch (_) {}
      } else if (this._wantedRunning && this.enabled && !this._running) {
        this._startScheduler();
      }
      return true;
    }

    start(mode = "lounge") {
      const normMode = mode === "boss" ? "boss" : "lounge";
      const modeChanged = this._mode !== normMode;
      this._mode = normMode;
      this._wantedRunning = true;
      this._bindAutoUnlock();

      const ctx = this._ensureContext();
      if (!ctx) return false;

      if (ctx.state === "suspended") {
        try { ctx.resume().catch(() => {}); } catch (_) {}
      }

      if (modeChanged) {
        this._stepIndex = 0;
        this._nextStepTime = ctx.currentTime + 0.06;
      }

      this._rampModeBuses(this._mode, 0.32);
      this._rampMasterGain(0.35);

      if (this.enabled) {
        this._startScheduler();
      }
      return true;
    }

    setMode(mode) {
      const normMode = mode === "boss" ? "boss" : "lounge";
      if (this._mode === normMode) {
        if (this._wantedRunning && this.enabled && !this._running) {
          this.start(normMode);
        }
        return this._mode;
      }
      this._mode = normMode;
      const ctx = this._ensureContext();
      if (ctx) {
        this._stepIndex = 0;
        this._nextStepTime = ctx.currentTime + 0.08;
        this._rampModeBuses(this._mode, 0.38);
      }
      return this._mode;
    }

    stop() {
      this._wantedRunning = false;
      this._stopScheduler();
      this._rampMasterGain(0.18);
    }

    setEnabled(flag) {
      this.enabled = !!flag;
      if (!this.enabled) {
        this._stopScheduler();
        this._rampMasterGain(0.14);
      } else {
        const ctx = this._ensureContext();
        if (ctx && ctx.state === "suspended") {
          try { ctx.resume().catch(() => {}); } catch (_) {}
        }
        if (this._wantedRunning) {
          this._startScheduler();
        }
        this._rampMasterGain(0.28);
      }
      return this.enabled;
    }

    isEnabled() {
      return this.enabled;
    }

    setVoiceDuck(active) {
      const next = !!active;
      if (this._voiceDucked === next) return this._voiceDucked;
      this._voiceDucked = next;
      // Smoothly ramp down to 0.24x within 120ms, restore smoothly over 450ms
      this._rampMasterGain(next ? this.duckDownSec : this.duckUpSec);
      return this._voiceDucked;
    }

    getMode() {
      return this._mode;
    }

    isPlaying() {
      return !!(this._running && this.enabled && this._wantedRunning);
    }

    setVolume(vol) {
      this.baseVolume = clamp(Number(vol) || 0, 0, 0.8);
      this._rampMasterGain(0.12);
      return this.baseVolume;
    }

    /* ==================== LOOKAHEAD SCHEDULER ==================== */

    _startScheduler() {
      if (!this.ctx || !this.enabled || !this._wantedRunning) return;
      if (this._timer) return;
      this._running = true;
      this._nextStepTime = Math.max(this._nextStepTime, this.ctx.currentTime + 0.05);
      this._timer = setInterval(() => this._tick(), 42);
    }

    _stopScheduler() {
      this._running = false;
      if (this._timer) {
        clearInterval(this._timer);
        this._timer = null;
      }
    }

    _tick() {
      if (!this._running || !this.enabled || !this._wantedRunning || !this.ctx) {
        this._stopScheduler();
        return;
      }
      if (this.ctx.state !== "running") return;

      const now = this.ctx.currentTime;
      // Guard against browser tab background sleep bursts
      if (now - this._nextStepTime > 0.35) {
        this._nextStepTime = now + 0.05;
      }

      const lookahead = 0.16;
      const stepSec = this._mode === "boss" ? BOSS_STEP_SEC : LOUNGE_STEP_SEC;
      const totalSteps = this._mode === "boss" ? 128 : 64;

      let safety = 0;
      while (this._nextStepTime < now + lookahead && safety < 8) {
        if (this._mode === "boss") {
          this._scheduleBossStep(this._stepIndex % 128, this._nextStepTime);
        } else {
          this._scheduleLoungeStep(this._stepIndex % 64, this._nextStepTime);
        }
        this._nextStepTime += stepSec;
        this._stepIndex = (this._stepIndex + 1) % totalSteps;
        if (this._stepIndex === 0) this._phraseCounter += 1;
        safety++;
      }
    }

    /* ==================== MODE 1: LOUNGE (PARLOR CAR RHODES) ==================== */

    _scheduleLoungeStep(step, t) {
      const barIdx = Math.floor(step / 8);
      const sub = step % 8;
      const bar = LOUNGE_BARS[barIdx];
      if (!bar) return;

      // 1) Bar downbeat: dreamy rolled Rhodes Maj9 chord + warm bass root
      if (sub === 0) {
        this._playLoungeBass(midiToFreq(bar.bass), t, LOUNGE_STEP_SEC * 7.2, 0.24);
        bar.chord.forEach((m, idx) => {
          const strum = idx * 0.022;
          this._playRhodesVoice(midiToFreq(m), t + strum, LOUNGE_STEP_SEC * 6.4, 0.145, true);
        });
        // Subtle warm starry pad swell on alternating bars
        if (barIdx % 2 === 0 && bar.pad) {
          bar.pad.forEach((m) => {
            this._playLoungePad(midiToFreq(m), t, LOUNGE_STEP_SEC * 13.5, 0.036);
          });
        }
      }

      // 2) Turnaround voicing shift on beat 3 of bars 3 & 7, or soft ghost comping on beat 3.5
      if (sub === 4 && bar.turnChord) {
        bar.turnChord.forEach((m, idx) => {
          this._playRhodesVoice(midiToFreq(m), t + idx * 0.018, LOUNGE_STEP_SEC * 3.8, 0.115, true);
        });
      } else if (sub === 5 && barIdx % 2 === 1) {
        // Soft warm inner-voice touch
        const inner = bar.chord.slice(1, 3);
        inner.forEach((m, idx) => {
          this._playRhodesVoice(midiToFreq(m), t + idx * 0.016, LOUNGE_STEP_SEC * 2.4, 0.08, false);
        });
      }

      // 3) Gentle fifth/root walking bass anticipation on step 6 of odd bars
      if (sub === 6 && barIdx % 2 === 1) {
        this._playLoungeBass(midiToFreq(bar.bass + 7), t, LOUNGE_STEP_SEC * 1.9, 0.14);
      }

      // 4) Lyrical Rhodes right-hand melody
      const mel = LOUNGE_RHODES_MEL[step];
      if (mel) {
        this._playRhodesVoice(midiToFreq(mel.n), t, LOUNGE_STEP_SEC * mel.d * 1.65, 0.125 * mel.v, true);
      }

      // 5) Occasional delicate celesta / music-box starlight notes
      const starMidi = LOUNGE_STAR_NOTES[step];
      if (starMidi && ((this._phraseCounter + barIdx) % 2 === 0 || sub === 3 || sub === 7)) {
        this._playCelestaStar(midiToFreq(starMidi), t + 0.008, 1.35, 0.068);
      }
    }

    _playRhodesVoice(freq, t, dur, gain, sendEcho) {
      const ctx = this.ctx;
      if (!ctx || !this.loungeBus) return;

      // Warm low-pass filtered Rhodes body (sine + soft triangle)
      const oscMain = ctx.createOscillator();
      const oscWarm = ctx.createOscillator();
      const oscTine = ctx.createOscillator();
      oscMain.type = "sine";
      oscWarm.type = "triangle";
      oscTine.type = "sine";

      oscMain.frequency.setValueAtTime(freq, t);
      oscWarm.frequency.setValueAtTime(freq, t);
      oscWarm.detune.setValueAtTime(3.2, t);
      oscTine.frequency.setValueAtTime(freq * 2, t); // Gentle 2nd-harmonic bell tine

      const flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(1650, t);
      flt.frequency.exponentialRampToValueAtTime(760, t + dur);
      flt.Q.setValueAtTime(0.7, t);

      const gMain = ctx.createGain();
      const gWarm = ctx.createGain();
      const gTine = ctx.createGain();
      const env = ctx.createGain();

      gMain.gain.setValueAtTime(0.76, t);
      gWarm.gain.setValueAtTime(0.28, t);

      // Tine decays quickly for cozy electric-piano attack warmth
      gTine.gain.setValueAtTime(0.0001, t);
      gTine.gain.linearRampToValueAtTime(0.11, t + 0.008);
      gTine.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.16, dur * 0.25));

      // Smooth zero-click ADSR envelope
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.016);
      env.gain.exponentialRampToValueAtTime(gain * 0.42, t + dur * 0.42);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      oscMain.connect(gMain);
      oscWarm.connect(gWarm);
      oscTine.connect(gTine);
      gMain.connect(flt);
      gWarm.connect(flt);
      gTine.connect(flt);
      flt.connect(env);

      env.connect(this.loungeBus);
      if (sendEcho && this.loungeEchoIn) {
        env.connect(this.loungeEchoIn);
      }

      oscMain.start(t);
      oscWarm.start(t);
      oscTine.start(t);
      const stopT = t + dur + 0.04;
      oscMain.stop(stopT);
      oscWarm.stop(stopT);
      oscTine.stop(stopT);
    }

    _playLoungeBass(freq, t, dur, gain) {
      const ctx = this.ctx;
      if (!ctx || !this.loungeBus) return;

      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);

      const flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(280, t);
      flt.Q.setValueAtTime(0.6, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.045);
      env.gain.exponentialRampToValueAtTime(gain * 0.55, t + dur * 0.65);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(flt);
      flt.connect(env);
      env.connect(this.loungeBus);

      osc.start(t);
      osc.stop(t + dur + 0.04);
    }

    _playLoungePad(freq, t, dur, gain) {
      const ctx = this.ctx;
      if (!ctx || !this.loungeBus) return;

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + Math.min(1.1, dur * 0.3));
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(env);
      env.connect(this.loungeBus);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }

    _playCelestaStar(freq, t, dur, gain) {
      const ctx = this.ctx;
      if (!ctx || !this.loungeBus) return;

      // Pure music-box sine + delicate crystal 3rd harmonic sparkle
      const car = ctx.createOscillator();
      const bell = ctx.createOscillator();
      car.type = "sine";
      bell.type = "sine";
      car.frequency.setValueAtTime(freq, t);
      bell.frequency.setValueAtTime(freq * 3, t);

      const gCar = ctx.createGain();
      const gBell = ctx.createGain();

      gCar.gain.setValueAtTime(0.0001, t);
      gCar.gain.linearRampToValueAtTime(gain, t + 0.006);
      gCar.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      gBell.gain.setValueAtTime(0.0001, t);
      gBell.gain.linearRampToValueAtTime(gain * 0.16, t + 0.004);
      gBell.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      car.connect(gCar);
      bell.connect(gBell);
      gCar.connect(this.loungeBus);
      gBell.connect(this.loungeBus);
      if (this.loungeEchoIn) {
        gCar.connect(this.loungeEchoIn);
      }

      car.start(t);
      bell.start(t);
      car.stop(t + dur + 0.04);
      bell.stop(t + 0.18);
    }

    /* ==================== MODE 2: BOSS (SILVER WOLF LV.999 CYBER CHIPTUNE) ==================== */

    _scheduleBossStep(step, t) {
      const barIdx = Math.floor(step / 16);
      const sub = step % 16;
      const bar = BOSS_BARS[barIdx];
      if (!bar) return;

      // 1) Punchy synthwave octave bassline (8th-note pump + driving 16th pickup)
      if (sub % 2 === 0 || sub === 15) {
        const isHighOct = (sub % 4 === 2) || sub === 15;
        const bassMidi = bar.root + (isHighOct ? 12 : 0);
        const dur = sub === 15 ? BOSS_STEP_SEC * 0.95 : BOSS_STEP_SEC * 1.75;
        this._playBossBass(midiToFreq(bassMidi), t, dur, isHighOct ? 0.175 : 0.22);
      }

      // 2) Crisp 16th-note neon chiptune arpeggio
      const arpMidi = bar.arp[sub % bar.arp.length];
      const arpAccent = (sub % 4 === 0) ? 0.082 : 0.056;
      this._playBossArp(midiToFreq(arpMidi), t, BOSS_STEP_SEC * 0.88, arpAccent);

      // 3) Catchy cyber-boss lead melody
      const leadNote = BOSS_LEAD[step];
      if (leadNote) {
        const [midi, lenSteps] = leadNote;
        const dur = BOSS_STEP_SEC * Math.max(0.9, lenSteps * 0.92);
        this._playBossLead(midiToFreq(midi), t, dur, 0.135);
      }

      // 4) Cyber Percussion: Kick + Snare + Subtle Hi-Hat ticks
      if (sub === 0 || sub === 4 || sub === 8 || sub === 12 || (barIdx % 2 === 1 && sub === 10)) {
        this._playBossKick(t, (sub === 0 || sub === 8) ? 0.28 : 0.22);
      }
      if (sub === 4 || sub === 12 || (barIdx === 7 && sub === 14)) {
        this._playBossSnare(t, 0.13);
      }
      if (sub % 2 === 0 || sub === 11 || sub === 15) {
        const isOpen = sub === 2 || sub === 6 || sub === 10 || sub === 14;
        this._playBossHat(t, isOpen ? 0.045 : 0.022, isOpen ? 0.052 : 0.028);
      }
    }

    _playBossBass(freq, t, dur, gain) {
      const ctx = this.ctx;
      if (!ctx || !this.bossBus) return;

      const oscSaw = ctx.createOscillator();
      const oscSq = ctx.createOscillator();
      oscSaw.type = "sawtooth";
      oscSq.type = "square";
      oscSaw.frequency.setValueAtTime(freq, t);
      oscSq.frequency.setValueAtTime(freq, t);
      oscSq.detune.setValueAtTime(-5, t);

      const flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.Q.setValueAtTime(2.6, t);
      flt.frequency.setValueAtTime(1450, t);
      flt.frequency.exponentialRampToValueAtTime(340, t + Math.min(0.11, dur));

      const gSaw = ctx.createGain();
      const gSq = ctx.createGain();
      const env = ctx.createGain();
      gSaw.gain.setValueAtTime(0.62, t);
      gSq.gain.setValueAtTime(0.38, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.006);
      env.gain.exponentialRampToValueAtTime(gain * 0.52, t + dur * 0.55);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      oscSaw.connect(gSaw);
      oscSq.connect(gSq);
      gSaw.connect(flt);
      gSq.connect(flt);
      flt.connect(env);
      env.connect(this.bossBus);

      oscSaw.start(t);
      oscSq.start(t);
      const stopT = t + dur + 0.02;
      oscSaw.stop(stopT);
      oscSq.stop(stopT);
    }

    _playBossArp(freq, t, dur, gain) {
      const ctx = this.ctx;
      if (!ctx || !this.bossBus) return;

      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, t);

      const flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(2500, t);
      flt.Q.setValueAtTime(1.1, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(flt);
      flt.connect(env);
      env.connect(this.bossBus);

      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    _playBossLead(freq, t, dur, gain) {
      const ctx = this.ctx;
      if (!ctx || !this.bossBus) return;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = "square";
      osc2.type = "sawtooth";
      osc1.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq, t);
      osc2.detune.setValueAtTime(6.5, t);

      const flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(3400, t);
      flt.frequency.exponentialRampToValueAtTime(1900, t + dur);
      flt.Q.setValueAtTime(1.4, t);

      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      const env = ctx.createGain();
      g1.gain.setValueAtTime(0.68, t);
      g2.gain.setValueAtTime(0.32, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.007);
      env.gain.exponentialRampToValueAtTime(gain * 0.62, t + dur * 0.65);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(flt);
      g2.connect(flt);
      flt.connect(env);
      env.connect(this.bossBus);
      if (this.bossEchoIn) env.connect(this.bossEchoIn);

      osc1.start(t);
      osc2.start(t);
      const stopT = t + dur + 0.025;
      osc1.stop(stopT);
      osc2.stop(stopT);
    }

    _playBossKick(t, gain) {
      const ctx = this.ctx;
      if (!ctx || !this.bossBus) return;

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(138, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.095);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

      osc.connect(env);
      env.connect(this.bossBus);
      osc.start(t);
      osc.stop(t + 0.15);
    }

    _playBossSnare(t, gain) {
      const ctx = this.ctx;
      if (!ctx || !this.bossBus) return;

      // Crisp filtered noise snap
      const src = ctx.createBufferSource();
      src.buffer = this._getNoiseBuffer(ctx);
      const flt = ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(2200, t);
      flt.Q.setValueAtTime(0.9, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);

      src.connect(flt);
      flt.connect(env);
      env.connect(this.bossBus);
      src.start(t, Math.random() * 0.25, 0.11);

      // Subtle punch body
      const body = ctx.createOscillator();
      body.type = "triangle";
      body.frequency.setValueAtTime(195, t);
      body.frequency.exponentialRampToValueAtTime(105, t + 0.055);
      const bEnv = ctx.createGain();
      bEnv.gain.setValueAtTime(gain * 0.55, t);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

      body.connect(bEnv);
      bEnv.connect(this.bossBus);
      body.start(t);
      body.stop(t + 0.08);
    }

    _playBossHat(t, gain, dur) {
      const ctx = this.ctx;
      if (!ctx || !this.bossBus) return;

      const src = ctx.createBufferSource();
      src.buffer = this._getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(7600, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(hp);
      hp.connect(env);
      env.connect(this.bossBus);
      src.start(t, Math.random() * 0.3, dur + 0.015);
    }
  }

  global.HSR_BGM = new ProceduralBgmEngine();
})(typeof window !== "undefined" ? window : globalThis);
