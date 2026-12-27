/* ============================================================================
 * Honkai: Star Rail x Three Kingdoms Kill — Cinema-Grade Canvas 2D + SVG + CSS VFX
 * 100% Pure Local (Zero external CDN/network dependencies)
 * Shared 60fps requestAnimationFrame loop (auto-pauses at 0% CPU when idle)
 * Export: window.HSR_VFX
 * ============================================================================ */
(function (global) {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeOutQuart = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
  const easeInCubic = (t) => { const c = clamp(t, 0, 1); return c * c * c; };
  const easeInExpo = (t) => (t <= 0 ? 0 : Math.pow(2, 10 * (clamp(t, 0, 1) - 1)));
  const easeOutBack = (t) => {
    const c1 = 1.70158, c3 = c1 + 1, x = clamp(t, 0, 1) - 1;
    return 1 + c3 * x * x * x + c1 * x * x;
  };
  const easeInOutSine = (t) => -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;

  /* ---------- Injected Hardware-Accelerated CSS ---------- */
  const VFX_CSS = `
.hsr-vfx-root {
  position: absolute;
  inset: 0;
  pointer-events: none !important;
  z-index: 62;
  overflow: visible;
  border-radius: inherit;
}
.hsr-vfx-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none !important;
  display: block;
}
.hsr-vfx-dom {
  position: absolute;
  inset: 0;
  pointer-events: none !important;
  overflow: visible;
}

/* ---------- 3D Aventurine Poker-Chip Coin ---------- */
.hsr-coin-stage {
  position: absolute;
  left: 50%;
  top: 46%;
  width: 118px;
  height: 118px;
  margin-left: -59px;
  margin-top: -59px;
  perspective: 920px;
  pointer-events: none;
  z-index: 5;
}
.hsr-coin-arc {
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  will-change: transform, opacity;
}
.hsr-coin-body {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  will-change: transform;
}
.hsr-coin-face {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  filter: drop-shadow(0 10px 22px rgba(15, 10, 40, 0.42));
}
.hsr-coin-face.front { transform: translateZ(4px); }
.hsr-coin-face.back  { transform: rotateX(180deg) translateZ(4px); }
.hsr-coin-rim {
  position: absolute;
  inset: 2px;
  border-radius: 50%;
  background: linear-gradient(135deg, #fef08a, #d97706, #fde68a, #92400e);
  transform: translateZ(0px);
  box-shadow: 0 0 18px rgba(251, 191, 36, 0.55);
}

/* ---------- 3D Bagua Taiji Judge Token ---------- */
.hsr-bagua-stage {
  position: absolute;
  width: 86px;
  height: 86px;
  margin-left: -43px;
  margin-top: -43px;
  perspective: 760px;
  pointer-events: none;
  z-index: 6;
}
.hsr-bagua-disc {
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  position: relative;
  will-change: transform, opacity;
}
.hsr-bagua-face {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  filter: drop-shadow(0 6px 16px rgba(14, 165, 233, 0.45));
}
.hsr-bagua-face.front { transform: translateZ(3px); }
.hsr-bagua-face.back  { transform: rotateY(180deg) translateZ(3px); }

/* ---------- Crisp HSR Cut-In & Result Banners ---------- */
.hsr-vfx-banner {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  padding: 7px 20px;
  border-radius: 999px;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  font-weight: 900;
  font-size: 15px;
  letter-spacing: 0.8px;
  white-space: nowrap;
  pointer-events: none;
  z-index: 8;
  will-change: transform, opacity;
  box-shadow: 0 8px 24px rgba(15, 12, 42, 0.36);
}
.hsr-vfx-banner.gold {
  color: #fffbeb;
  background: linear-gradient(120deg, #b91c1c 0%, #ea580c 46%, #f59e0b 100%);
  border: 2px solid #fef08a;
  text-shadow: 0 1px 4px rgba(120, 20, 10, 0.7);
  box-shadow: 0 0 24px rgba(251, 191, 36, 0.72), 0 8px 24px rgba(0, 0, 0, 0.35);
}
.hsr-vfx-banner.obsidian {
  color: #e2e8f0;
  background: linear-gradient(120deg, #1e1b4b 0%, #312e81 55%, #0f172a 100%);
  border: 2px solid #818cf8;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
}
.hsr-vfx-banner.emerald {
  color: #ecfdf5;
  background: linear-gradient(120deg, #064e3b 0%, #059669 52%, #0891b2 100%);
  border: 2px solid #6ee7b7;
  text-shadow: 0 0 10px rgba(16, 185, 129, 0.9);
  box-shadow: 0 0 26px rgba(16, 185, 129, 0.68), 0 8px 22px rgba(0, 0, 0, 0.35);
}
.hsr-vfx-banner.thunder {
  color: #fefce8;
  background: linear-gradient(120deg, #451a03 0%, #b45309 48%, #eab308 100%);
  border: 2px solid #fef08a;
  text-shadow: 0 1px 6px rgba(120, 53, 15, 0.95);
  box-shadow: 0 0 26px rgba(250, 204, 21, 0.75);
}
.hsr-vfx-banner.bagua-ok {
  color: #fffbeb;
  background: linear-gradient(120deg, #0e7490 0%, #0284c7 48%, #f59e0b 100%);
  border: 2px solid #bae6fd;
  font-size: 13px;
  padding: 5px 14px;
}
.hsr-vfx-banner.bagua-fail {
  color: #cbd5e1;
  background: linear-gradient(120deg, #1e293b 0%, #334155 100%);
  border: 1.5px solid #64748b;
  font-size: 13px;
  padding: 5px 14px;
}
.hsr-vfx-whisper {
  position: absolute;
  transform: translate(-50%, -50%);
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  font-size: 19px;
  font-weight: 900;
  letter-spacing: 2px;
  color: #fdf2f8;
  text-shadow: -2.2px 0 rgba(56, 189, 248, 0.95), 2.2px 0 rgba(244, 63, 94, 0.95), 0 0 18px rgba(192, 132, 252, 0.95);
  white-space: nowrap;
  pointer-events: none;
  z-index: 9;
  will-change: transform, opacity;
}

/* ---------- Kafka Persistent Hypnosis Chromatic Aberration & Blur Overlay ---------- */
#hsr-kafka-hypnosis {
  position: fixed;
  inset: 0;
  pointer-events: none !important;
  z-index: 64;
  opacity: 0;
  transition: opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1);
  overflow: hidden;
}
#hsr-kafka-hypnosis.active {
  opacity: 1;
}
#hsr-kafka-hypnosis.pulse {
  opacity: 0.92;
}
.hsr-kh-blur {
  position: absolute;
  inset: 0;
  backdrop-filter: blur(2.3px) saturate(1.18) contrast(1.03);
  -webkit-backdrop-filter: blur(2.3px) saturate(1.18) contrast(1.03);
  -webkit-mask-image: radial-gradient(ellipse 66% 62% at 50% 50%, transparent 45%, rgba(0,0,0,0.42) 72%, #000 100%);
  mask-image: radial-gradient(ellipse 66% 62% at 50% 50%, transparent 45%, rgba(0,0,0,0.42) 72%, #000 100%);
}
/* Cyan & Rose-Magenta soft color-fringe edge glow matching HSR chromatic reference */
.hsr-kh-fringe-cyan {
  position: absolute;
  inset: -12px;
  background:
    radial-gradient(ellipse 84% 78% at 52% 52%, transparent 58%, rgba(56, 189, 248, 0.30) 84%, rgba(34, 211, 238, 0.56) 100%),
    linear-gradient(96deg, rgba(56, 189, 248, 0.40) 0%, transparent 18%, transparent 86%, rgba(168, 85, 247, 0.16) 100%);
  mix-blend-mode: screen;
  animation: hsrKhShiftCyan 3.4s ease-in-out infinite alternate;
}
.hsr-kh-fringe-magenta {
  position: absolute;
  inset: -12px;
  background:
    radial-gradient(ellipse 84% 78% at 48% 48%, transparent 56%, rgba(236, 72, 153, 0.30) 82%, rgba(244, 63, 94, 0.58) 100%),
    linear-gradient(276deg, rgba(244, 63, 94, 0.36) 0%, transparent 19%, transparent 82%, rgba(236, 72, 153, 0.24) 100%);
  mix-blend-mode: screen;
  animation: hsrKhShiftPink 3.1s ease-in-out infinite alternate;
}
.hsr-kh-vignette {
  position: absolute;
  inset: 0;
  box-shadow:
    inset 10px 0 38px rgba(56, 189, 248, 0.48),
    inset -10px 0 38px rgba(244, 63, 94, 0.48),
    inset 0 12px 44px rgba(168, 85, 247, 0.36),
    inset 0 -14px 48px rgba(139, 92, 246, 0.42);
  animation: hsrKhBreathe 2.8s ease-in-out infinite alternate;
}
.hsr-kh-silks {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0.88;
  animation: hsrKhSilkSway 4.6s ease-in-out infinite alternate;
}
.hsr-kh-whisper-pill {
  position: absolute;
  top: 16px;
  bottom: auto;
  left: 50%;
  transform: translateX(-50%);
  z-index: 60;
  padding: 8px 24px;
  border-radius: 999px;
  white-space: nowrap;
  pointer-events: none !important;
  opacity: 0;
  transition: opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1);
  background: linear-gradient(90deg, rgba(26, 11, 46, 0.86), rgba(59, 13, 62, 0.88), rgba(26, 11, 46, 0.86));
  border: 1.5px solid rgba(244, 114, 182, 0.72);
  box-shadow:
    -3px 0 16px rgba(56, 189, 248, 0.58),
    3px 0 16px rgba(244, 63, 94, 0.58),
    0 6px 24px rgba(15, 6, 32, 0.52);
  color: #fdf2f8;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 2px;
  text-shadow: -1.6px 0 rgba(56, 189, 248, 0.92), 1.6px 0 rgba(244, 63, 94, 0.92);
}
.hsr-kh-whisper-pill.hsr-kh-pill-fallback {
  position: fixed;
  top: 16px;
  bottom: auto;
  left: 50%;
  transform: translateX(-50%);
  z-index: 65;
}
.hsr-kh-whisper-pill.active {
  opacity: 1;
  animation: hsrKhWhisperPulse 2.1s ease-in-out infinite;
}
.hsr-kh-whisper-pill.pulse {
  opacity: 0.92;
  animation: hsrKhWhisperPulse 2.1s ease-in-out infinite;
}
.hsr-kafka-hypno-table {
  box-shadow:
    -6px 0 28px rgba(56, 189, 248, 0.58),
    6px 0 28px rgba(244, 63, 94, 0.58),
    0 0 42px rgba(192, 132, 252, 0.42) !important;
  transition: box-shadow 0.35s ease;
}

@keyframes hsrKhShiftCyan {
  0%   { transform: translate(-4px, -2px) scale(1.005); opacity: 0.82; }
  100% { transform: translate(3px, 2px) scale(1.018); opacity: 1; }
}
@keyframes hsrKhShiftPink {
  0%   { transform: translate(4px, 2px) scale(1.015); opacity: 0.84; }
  100% { transform: translate(-3px, -2px) scale(1.004); opacity: 1; }
}
@keyframes hsrKhBreathe {
  0%   { opacity: 0.72; }
  100% { opacity: 1; }
}
@keyframes hsrKhSilkSway {
  0%   { transform: scale(1) translateY(0); }
  100% { transform: scale(1.016) translateY(4px); }
}
@keyframes hsrKhWhisperPulse {
  0%, 100% { opacity: 0.82; transform: translateX(-50%) scale(0.985); }
  50%      { opacity: 1;    transform: translateX(-50%) scale(1.02); }
}

/* ---------- Silver Wolf Lv.999 Retro-Cyber Terminal & Cheat Overlays ---------- */
.hsr-sw-terminal {
  position: absolute;
  left: 50%;
  top: 47%;
  transform: translate(-50%, -50%);
  width: min(460px, 88%);
  background: rgba(9, 10, 26, 0.92);
  border: 2px solid #22d3ee;
  border-radius: 10px;
  box-shadow:
    -4px 0 18px rgba(34, 211, 238, 0.55),
    4px 0 18px rgba(244, 63, 94, 0.55),
    0 14px 40px rgba(0, 0, 0, 0.65);
  font-family: Consolas, "Cascadia Mono", "Courier New", monospace;
  overflow: hidden;
  z-index: 12;
  pointer-events: none;
  will-change: transform, opacity;
}
.hsr-sw-term-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  background: linear-gradient(90deg, #1e1b4b, #4c1d95, #831843);
  border-bottom: 1px solid rgba(34, 211, 238, 0.55);
  color: #67e8f9;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1px;
}
.hsr-sw-term-dots {
  display: inline-flex;
  gap: 5px;
}
.hsr-sw-term-dots i {
  width: 8px; height: 8px; border-radius: 2px; display: inline-block;
}
.hsr-sw-term-body {
  padding: 12px 15px 14px;
  color: #a5f3fc;
  font-size: 13px;
  line-height: 1.62;
  min-height: 148px;
  background: repeating-linear-gradient(
    0deg,
    rgba(34, 211, 238, 0.04) 0px,
    rgba(34, 211, 238, 0.04) 1px,
    transparent 1px,
    transparent 3px
  );
}
.hsr-sw-term-line {
  white-space: nowrap;
  overflow: hidden;
  text-shadow: 0 0 8px rgba(34, 211, 238, 0.65);
}
.hsr-sw-term-line.ok {
  color: #4ade80;
  font-weight: 900;
  text-shadow: -1.5px 0 #22d3ee, 1.5px 0 #f43f5e, 0 0 12px rgba(74, 222, 128, 0.9);
}
.hsr-sw-cursor {
  display: inline-block;
  width: 8px;
  height: 14px;
  background: #f43f5e;
  vertical-align: -2px;
  margin-left: 3px;
  animation: hsrBlink 0.35s steps(2) infinite;
}
@keyframes hsrBlink { 50% { opacity: 0; } }

/* Boss Cheat HUD (Heal / Draw) */
.hsr-cheat-hud {
  position: absolute;
  transform: translate(-50%, -50%);
  min-width: 158px;
  padding: 7px 11px 8px;
  background: rgba(12, 10, 30, 0.92);
  border: 2px solid #4ade80;
  border-radius: 8px;
  box-shadow: -3px 0 14px rgba(34, 211, 238, 0.55), 3px 0 14px rgba(244, 63, 94, 0.5), 0 8px 20px rgba(0,0,0,0.45);
  font-family: Consolas, "Microsoft YaHei", monospace;
  z-index: 10;
  pointer-events: none;
  will-change: transform, opacity;
}
.hsr-cheat-hud.draw {
  border-color: #22d3ee;
}
.hsr-cheat-badge {
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.7px;
  color: #4ade80;
  text-shadow: -1px 0 #22d3ee, 1px 0 #f43f5e;
  white-space: nowrap;
  text-align: center;
}
.hsr-cheat-hud.draw .hsr-cheat-badge {
  color: #67e8f9;
  font-size: 13px;
}
.hsr-cheat-bar-track {
  margin-top: 6px;
  height: 11px;
  border-radius: 3px;
  background: rgba(30, 41, 59, 0.95);
  border: 1px solid rgba(74, 222, 128, 0.65);
  overflow: hidden;
  position: relative;
}
.hsr-cheat-bar-fill {
  height: 100%;
  width: 18%;
  background: repeating-linear-gradient(90deg, #4ade80 0px, #4ade80 9px, #22c55e 9px, #22c55e 12px);
  box-shadow: 0 0 14px #4ade80;
  transition: width 0.52s cubic-bezier(0.16, 1, 0.3, 1);
}

/* Boss Ban Roulette Judge */
.hsr-ban-judge {
  position: absolute;
  left: 50%;
  top: 46%;
  transform: translate(-50%, -50%);
  min-width: 264px;
  padding: 12px 18px 14px;
  border-radius: 14px;
  background: linear-gradient(150deg, rgba(15, 11, 36, 0.94), rgba(45, 13, 66, 0.94));
  border: 2px solid #e879f9;
  box-shadow: -4px 0 22px rgba(34, 211, 238, 0.55), 4px 0 22px rgba(244, 63, 94, 0.55), 0 14px 36px rgba(0,0,0,0.55);
  text-align: center;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  z-index: 12;
  pointer-events: none;
  will-change: transform, opacity;
}
.hsr-ban-title {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 1.5px;
  color: #67e8f9;
  text-shadow: 0 0 10px rgba(34, 211, 238, 0.8);
}
.hsr-ban-slot {
  margin: 8px auto 7px;
  width: 72px;
  height: 72px;
  border-radius: 14px;
  background: rgba(9, 8, 22, 0.92);
  border: 2px solid rgba(103, 232, 249, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40px;
  font-weight: 900;
  box-shadow: inset 0 0 18px rgba(168, 85, 247, 0.4);
}
.hsr-ban-result {
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 0.8px;
  color: #f8fafc;
}
.hsr-ban-judge.win-ban {
  border-color: #fb7185;
  box-shadow: 0 0 32px rgba(244, 63, 94, 0.72), 0 14px 36px rgba(0, 0, 0, 0.55);
}
.hsr-ban-judge.win-ban .hsr-ban-slot {
  border-color: #fda4af;
  color: #fb7185;
  text-shadow: 0 0 18px rgba(251, 113, 133, 0.95);
}
.hsr-ban-judge.win-ban .hsr-ban-result {
  color: #fecdd3;
}
.hsr-ban-judge.exempt {
  border-color: #4ade80;
  box-shadow: 0 0 32px rgba(34, 211, 238, 0.65), 0 14px 36px rgba(0, 0, 0, 0.55);
}
.hsr-ban-judge.exempt .hsr-ban-slot {
  border-color: #67e8f9;
  color: #c4b5fd;
  text-shadow: 0 0 16px rgba(168, 85, 247, 0.9);
}
.hsr-ban-judge.exempt .hsr-ban-result {
  color: #86efac;
}

.hsr-glitch-tag {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: 4px 12px;
  border-radius: 6px;
  background: rgba(15, 10, 35, 0.88);
  border: 1.5px solid #22d3ee;
  color: #e0f2fe;
  font-family: Consolas, "Microsoft YaHei", monospace;
  font-size: 12.5px;
  font-weight: 900;
  letter-spacing: 0.8px;
  text-shadow: -1.5px 0 #22d3ee, 1.5px 0 #f43f5e;
  white-space: nowrap;
  z-index: 9;
  pointer-events: none;
}
`;

  /* ---------- Inline Crisp Vector SVGs ---------- */

  const SVG_COIN_RED = `<svg viewBox="0 0 120 120" width="118" height="118" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="avGoldRim" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#fffbeb"/>
        <stop offset="32%" stop-color="#fcd34d"/>
        <stop offset="72%" stop-color="#d97706"/>
        <stop offset="100%" stop-color="#78350f"/>
      </radialGradient>
      <radialGradient id="avGoldCore" cx="38%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#fef9c3"/>
        <stop offset="48%" stop-color="#fbbf24"/>
        <stop offset="100%" stop-color="#b45309"/>
      </radialGradient>
      <linearGradient id="avRuby" x1="20%" y1="15%" x2="80%" y2="85%">
        <stop offset="0%" stop-color="#ff6b81"/>
        <stop offset="48%" stop-color="#e11d48"/>
        <stop offset="100%" stop-color="#881337"/>
      </linearGradient>
    </defs>
    <circle cx="60" cy="60" r="57" fill="url(#avGoldRim)" stroke="#fef08a" stroke-width="2.5"/>
    <circle cx="60" cy="60" r="48" fill="none" stroke="#14b8a6" stroke-width="6.5" stroke-dasharray="12 13.13"/>
    <circle cx="60" cy="60" r="43" fill="url(#avGoldCore)" stroke="#fffbeb" stroke-width="1.8"/>
    <circle cx="60" cy="60" r="37" fill="none" stroke="#b45309" stroke-width="1.2" stroke-dasharray="4 4"/>
    <path d="M60 84 C60 84 35 67 35 51 C35 42 42 36 50 36 C55 36 58.5 39 60 42.5 C61.5 39 65 36 70 36 C78 36 85 42 85 51 C85 67 60 84 60 84 Z"
          fill="url(#avRuby)" stroke="#fef08a" stroke-width="2.2"/>
    <path d="M44 48 C44 44 48 41 52 42" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="2.6" stroke-linecap="round"/>
    <polygon points="60,11 63,18 60,21 57,18" fill="#fef08a"/>
    <polygon points="60,109 63,102 60,99 57,102" fill="#fef08a"/>
    <path d="M22 36 L86 14 L96 24 L30 48 Z" fill="rgba(255,255,255,0.22)"/>
  </svg>`;

  const SVG_COIN_BLACK = `<svg viewBox="0 0 120 120" width="118" height="118" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="avObsRim" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#c7d2fe"/>
        <stop offset="35%" stop-color="#4338ca"/>
        <stop offset="76%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#090818"/>
      </radialGradient>
      <radialGradient id="avObsCore" cx="36%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#312e81"/>
        <stop offset="55%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#09091a"/>
      </radialGradient>
    </defs>
    <circle cx="60" cy="60" r="57" fill="url(#avObsRim)" stroke="#a5b4fc" stroke-width="2.2"/>
    <circle cx="60" cy="60" r="48" fill="none" stroke="#818cf8" stroke-width="6" stroke-dasharray="12 13.13"/>
    <circle cx="60" cy="60" r="43" fill="url(#avObsCore)" stroke="#c7d2fe" stroke-width="1.6"/>
    <path d="M60 32 C60 32 37 52 37 64 C37 72 44 77 51 75 C55 74 58 71 58.5 69 L53 84 L67 84 L61.5 69 C62 71 65 74 69 75 C76 77 83 72 83 64 C83 52 60 32 60 32 Z"
          fill="#e2e8f0" stroke="#818cf8" stroke-width="2"/>
    <path d="M22 36 L86 14 L96 24 L30 48 Z" fill="rgba(165,180,252,0.16)"/>
  </svg>`;

  function makeBaguaSvg(isRed) {
    const coreColor = isRed ? "#f43f5e" : "#94a3b8";
    const ringColor = isRed ? "#38bdf8" : "#64748b";
    const sym = isRed ? "♥" : "♠";
    return `<svg viewBox="0 0 100 100" width="86" height="86" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="46" fill="#0f172a" stroke="${ringColor}" stroke-width="3"/>
      <polygon points="50,8 79,21 92,50 79,79 50,92 21,79 8,50 21,21"
               fill="none" stroke="${isRed ? "#fbbf24" : "#94a3b8"}" stroke-width="2" stroke-dasharray="8 4"/>
      <circle cx="50" cy="50" r="32" fill="${isRed ? "rgba(14,116,144,0.42)" : "rgba(30,41,59,0.85)"}" stroke="#e0f2fe" stroke-width="1.5"/>
      <path d="M50 18 A32 32 0 0 1 50 82 A16 16 0 0 1 50 50 A16 16 0 0 0 50 18 Z"
            fill="${isRed ? "rgba(56,189,248,0.28)" : "rgba(148,163,184,0.18)"}"/>
      <text x="50" y="61" text-anchor="middle" font-size="34" font-weight="900" fill="${coreColor}"
            stroke="#fff" stroke-width="0.9">${sym}</text>
    </svg>`;
  }

  const SVG_KAFKA_CORNERS = `<svg class="hsr-kh-silks" viewBox="0 0 1200 720" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="khSilkA" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.85"/>
        <stop offset="45%" stop-color="#ec4899" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#a855f7" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="khSilkB" x1="100%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#f43f5e" stop-opacity="0.88"/>
        <stop offset="50%" stop-color="#c084fc" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <!-- Top-left silk web -->
    <g fill="none" stroke="url(#khSilkA)" stroke-linecap="round">
      <path d="M0,0 Q135,55 280,14" stroke-width="1.8"/>
      <path d="M0,0 Q110,120 225,132" stroke-width="1.5"/>
      <path d="M0,0 Q52,145 96,245" stroke-width="1.6"/>
      <path d="M18,108 Q82,92 135,44" stroke-width="1.1" stroke-opacity="0.75"/>
      <path d="M44,175 Q118,142 195,86" stroke-width="1.1" stroke-opacity="0.68"/>
    </g>
    <!-- Top-right silk web -->
    <g fill="none" stroke="url(#khSilkB)" stroke-linecap="round">
      <path d="M1200,0 Q1060,60 915,18" stroke-width="1.8"/>
      <path d="M1200,0 Q1080,125 975,142" stroke-width="1.5"/>
      <path d="M1200,0 Q1145,148 1105,250" stroke-width="1.6"/>
      <path d="M1182,115 Q1112,95 1065,42" stroke-width="1.1" stroke-opacity="0.75"/>
      <path d="M1152,182 Q1076,145 1004,90" stroke-width="1.1" stroke-opacity="0.68"/>
    </g>
    <!-- Bottom-left silk web -->
    <g fill="none" stroke="url(#khSilkA)" stroke-linecap="round">
      <path d="M0,720 Q138,655 285,705" stroke-width="1.8"/>
      <path d="M0,720 Q112,598 228,582" stroke-width="1.5"/>
      <path d="M0,720 Q56,575 102,480" stroke-width="1.6"/>
      <path d="M22,610 Q95,622 148,672" stroke-width="1.1" stroke-opacity="0.7"/>
    </g>
    <!-- Bottom-right silk web -->
    <g fill="none" stroke="url(#khSilkB)" stroke-linecap="round">
      <path d="M1200,720 Q1055,655 910,704" stroke-width="1.8"/>
      <path d="M1200,720 Q1085,595 968,582" stroke-width="1.5"/>
      <path d="M1200,720 Q1144,578 1098,480" stroke-width="1.6"/>
      <path d="M1178,612 Q1104,625 1052,674" stroke-width="1.1" stroke-opacity="0.7"/>
    </g>
  </svg>`;

  /* ---------- Drawing Primitives for Canvas 2D ---------- */

  function drawStar4(ctx, x, y, r, rot, fill, stroke) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    const inner = r * 0.3;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : inner;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.restore();
  }

  function drawHexagon(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + (i * TAU) / 6;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function buildLightningPolyline(x1, y1, x2, y2, jitter, depth) {
    let pts = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
    for (let d = 0; d < depth; d++) {
      const next = [pts[0]];
      const scale = jitter / Math.pow(1.85, d);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const off = (Math.random() * 2 - 1) * scale;
        next.push({ x: (a.x + b.x) * 0.5 + nx * off, y: (a.y + b.y) * 0.5 + ny * off });
        next.push(b);
      }
      pts = next;
    }
    return pts;
  }

  function strokePolyline(ctx, pts) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  function drawFoxMask(ctx, x, y, size, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    const s = size;

    // Luminous crimson-pink aura behind mask
    const grd = ctx.createRadialGradient(0, 0, s * 0.15, 0, 0, s * 1.45);
    grd.addColorStop(0, "rgba(244, 63, 94, 0.55)");
    grd.addColorStop(0.6, "rgba(251, 191, 36, 0.25)");
    grd.addColorStop(1, "rgba(244, 63, 94, 0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(0, 0, s * 1.45, 0, TAU);
    ctx.fill();

    // Fox mask silhouette (pointed kitsune ears + tapered chin)
    ctx.beginPath();
    ctx.moveTo(0, s * 0.92);
    ctx.quadraticCurveTo(s * 0.78, s * 0.45, s * 0.72, -s * 0.18);
    ctx.lineTo(s * 0.86, -s * 0.98);
    ctx.lineTo(s * 0.28, -s * 0.48);
    ctx.quadraticCurveTo(0, -s * 0.56, -s * 0.28, -s * 0.48);
    ctx.lineTo(-s * 0.86, -s * 0.98);
    ctx.lineTo(-s * 0.72, -s * 0.18);
    ctx.quadraticCurveTo(-s * 0.78, s * 0.45, 0, s * 0.92);
    ctx.closePath();

    ctx.fillStyle = "#fff5f7";
    ctx.strokeStyle = "#e11d48";
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.fill();
    ctx.stroke();

    // Inner crimson ear accents
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.moveTo(-s * 0.68, -s * 0.76);
    ctx.lineTo(-s * 0.36, -s * 0.46);
    ctx.lineTo(-s * 0.56, -s * 0.24);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(s * 0.68, -s * 0.76);
    ctx.lineTo(s * 0.36, -s * 0.46);
    ctx.lineTo(s * 0.56, -s * 0.24);
    ctx.closePath();
    ctx.fill();

    // Mischievous kitsune eyes & forehead diamond
    ctx.fillStyle = "#be123c";
    drawStar4(ctx, 0, -s * 0.22, s * 0.16, 0, "#e11d48");

    ctx.strokeStyle = "#9f1239";
    ctx.lineWidth = Math.max(2.2, s * 0.09);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-s * 0.46, -s * 0.02);
    ctx.quadraticCurveTo(-s * 0.26, -s * 0.18, -s * 0.12, s * 0.04);
    ctx.moveTo(s * 0.46, -s * 0.02);
    ctx.quadraticCurveTo(s * 0.26, -s * 0.18, s * 0.12, s * 0.04);
    ctx.stroke();

    // Playful gold cheek marks & grin
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = Math.max(1.6, s * 0.06);
    ctx.beginPath();
    ctx.moveTo(-s * 0.24, s * 0.36);
    ctx.quadraticCurveTo(0, s * 0.56, s * 0.24, s * 0.36);
    ctx.stroke();

    ctx.restore();
  }

  /* ---------- Core Engine Class ---------- */

  class HsrVfxEngine {
    constructor() {
      this.container = null;
      this.rootEl = null;
      this.canvas = null;
      this.ctx = null;
      this.domLayer = null;
      this.width = 900;
      this.height = 600;
      this.dpr = 1;

      this.effects = [];
      this.particles = [];
      this.rafId = null;
      this.lastTime = 0;

      this._resizeObs = null;
      this._winResizeHandler = null;
      this._hypnoEl = null;
      this._hypnoPillEl = null;
      this._hypnoActive = false;
      this._hypnoPulseTimer = null;
    }

    _injectStyles() {
      if (document.getElementById("hsr-vfx-styles")) return;
      const style = document.createElement("style");
      style.id = "hsr-vfx-styles";
      style.textContent = VFX_CSS;
      document.head.appendChild(style);
    }

    attach(containerEl) {
      this._injectStyles();
      const target = containerEl || document.getElementById("partyTable") || document.body;
      if (!target) return this;
      if (this.container === target && this.rootEl && this.rootEl.parentNode === target) {
        this._syncCanvasSize();
        return this;
      }

      this._detachObservers();
      if (this.rootEl && this.rootEl.parentNode) {
        this.rootEl.parentNode.removeChild(this.rootEl);
      }

      this.container = target;
      const computedPos = global.getComputedStyle ? global.getComputedStyle(target).position : "static";
      if (computedPos === "static" && target !== document.body) {
        target.style.position = "relative";
      }

      const root = document.createElement("div");
      root.className = "hsr-vfx-root";

      const canvas = document.createElement("canvas");
      canvas.className = "hsr-vfx-canvas";

      const domLayer = document.createElement("div");
      domLayer.className = "hsr-vfx-dom";

      root.appendChild(canvas);
      root.appendChild(domLayer);
      target.appendChild(root);

      this.rootEl = root;
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.domLayer = domLayer;

      if (this._hypnoPillEl) {
        this._hypnoPillEl.classList.remove("hsr-kh-pill-fallback");
        domLayer.appendChild(this._hypnoPillEl);
      }

      this._syncCanvasSize();

      if (typeof ResizeObserver !== "undefined") {
        this._resizeObs = new ResizeObserver(() => this._syncCanvasSize());
        this._resizeObs.observe(target);
      }
      this._winResizeHandler = () => this._syncCanvasSize();
      global.addEventListener("resize", this._winResizeHandler, { passive: true });

      return this;
    }

    _detachObservers() {
      if (this._resizeObs) {
        this._resizeObs.disconnect();
        this._resizeObs = null;
      }
      if (this._winResizeHandler) {
        global.removeEventListener("resize", this._winResizeHandler);
        this._winResizeHandler = null;
      }
    }

    _ensureAttached() {
      if (!this.container || !this.canvas || !this.rootEl || !document.body.contains(this.rootEl)) {
        this.attach(document.getElementById("partyTable") || document.body);
      }
      if (!this.width || !this.height) this._syncCanvasSize();
    }

    _syncCanvasSize() {
      if (!this.container || !this.canvas || !this.ctx) return;
      const rect = this.container.getBoundingClientRect();
      const w = Math.max(100, Math.round(rect.width));
      const h = Math.max(100, Math.round(rect.height));
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      if (w === this.width && h === this.height && dpr === this.dpr) return;
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _pt(el, fallbackXRatio, fallbackYRatio) {
      this._ensureAttached();
      const cRect = this.container.getBoundingClientRect();
      if (el && typeof el.getBoundingClientRect === "function") {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          return {
            x: r.left - cRect.left + r.width * 0.5,
            y: r.top - cRect.top + r.height * 0.5,
            w: r.width,
            h: r.height,
            top: r.top - cRect.top,
            bottom: r.bottom - cRect.top
          };
        }
      }
      return {
        x: this.width * (fallbackXRatio !== undefined ? fallbackXRatio : 0.5),
        y: this.height * (fallbackYRatio !== undefined ? fallbackYRatio : 0.5),
        w: 120,
        h: 140,
        top: this.height * (fallbackYRatio !== undefined ? fallbackYRatio : 0.5) - 70,
        bottom: this.height * (fallbackYRatio !== undefined ? fallbackYRatio : 0.5) + 70
      };
    }

    _shake(el, px, ms) {
      if (!el || typeof el.animate !== "function") return;
      const a = px || 6;
      try {
        el.animate(
          [
            { transform: "translate(0px, 0px)" },
            { transform: `translate(${-a}px, ${a * 0.55}px)` },
            { transform: `translate(${a}px, ${-a * 0.6}px)` },
            { transform: `translate(${-a * 0.7}px, ${-a * 0.35}px)` },
            { transform: `translate(${a * 0.5}px, ${a * 0.35}px)` },
            { transform: "translate(0px, 0px)" }
          ],
          { duration: ms || 300, easing: "cubic-bezier(0.36, 0.07, 0.19, 0.97)" }
        );
      } catch (_) {}
    }

    _spawnBanner(text, cls, x, y, durationMs) {
      this._ensureAttached();
      const el = document.createElement("div");
      el.className = `hsr-vfx-banner ${cls || "gold"}`;
      el.textContent = text;
      if (typeof x === "number") el.style.left = `${x}px`;
      if (typeof y === "number") el.style.top = `${y}px`;
      this.domLayer.appendChild(el);
      const dur = durationMs || 1150;
      if (el.animate) {
        el.animate(
          [
            { opacity: 0, transform: "translate(-50%, 10px) scale(0.82)" },
            { opacity: 1, transform: "translate(-50%, 0px) scale(1.04)", offset: 0.16 },
            { opacity: 1, transform: "translate(-50%, 0px) scale(1)", offset: 0.78 },
            { opacity: 0, transform: "translate(-50%, -12px) scale(0.95)" }
          ],
          { duration: dur, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
        );
      }
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, dur + 40);
      return el;
    }

    _addEffect(eff) {
      this._ensureAttached();
      eff.age = 0;
      eff.duration = eff.duration || 1.0;
      this.effects.push(eff);
      this._kickLoop();
    }

    _addParticle(p) {
      this._ensureAttached();
      this.particles.push(Object.assign({
        x: 0, y: 0, vx: 0, vy: 0,
        ax: 0, ay: 0, drag: 0.98,
        size: 5, sizeEnd: 0,
        rot: 0, vrot: 0,
        life: 0.7, age: 0,
        color: "#ffffff",
        stroke: null,
        shape: "circle",
        alpha: 1,
        spin3d: 0,
        suit: "♥"
      }, p));
      this._kickLoop();
    }

    _kickLoop() {
      if (this.rafId !== null) return;
      this.lastTime = performance.now();
      const step = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        this._tick(dt);
        if (this.effects.length > 0 || this.particles.length > 0) {
          this.rafId = global.requestAnimationFrame(step);
        } else {
          this.rafId = null;
          if (this.ctx) this.ctx.clearRect(0, 0, this.width, this.height);
        }
      };
      this.rafId = global.requestAnimationFrame(step);
    }

    _tick(dt) {
      if (!this.ctx) return;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);

      // Update & render custom effects
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const eff = this.effects[i];
        eff.age += dt;
        const p = clamp(eff.age / eff.duration, 0, 1);
        ctx.save();
        try {
          if (eff.update) eff.update(dt, p, eff.age);
          if (eff.draw) eff.draw(ctx, p, eff.age);
        } catch (_) {}
        ctx.restore();
        if (eff.age >= eff.duration) {
          if (eff.onEnd) { try { eff.onEnd(); } catch (_) {} }
          this.effects.splice(i, 1);
        }
      }

      // Update & render shared particle system
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.age += dt;
        if (pt.age >= pt.life) {
          this.particles.splice(i, 1);
          continue;
        }
        const t = pt.age / pt.life;
        const dragMul = Math.pow(pt.drag, dt * 60);
        pt.vx = (pt.vx + pt.ax * dt) * dragMul;
        pt.vy = (pt.vy + pt.ay * dt) * dragMul;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rot += pt.vrot * dt;

        const fade = t < 0.14 ? t / 0.14 : (1 - t);
        const alpha = clamp(pt.alpha * fade, 0, 1);
        const sz = lerp(pt.size, pt.sizeEnd, t);
        if (sz <= 0.15 || alpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);

        if (pt.shape === "circle") {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(0, 0, sz, 0, TAU);
          ctx.fill();
        } else if (pt.shape === "bubble") {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(0, 0, sz, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 251, 235, 0.85)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
          ctx.beginPath();
          ctx.arc(-sz * 0.32, -sz * 0.32, sz * 0.25, 0, TAU);
          ctx.fill();
        } else if (pt.shape === "square") {
          ctx.fillStyle = pt.color;
          ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
          if (pt.stroke) {
            ctx.strokeStyle = pt.stroke;
            ctx.lineWidth = 1;
            ctx.strokeRect(-sz * 0.5, -sz * 0.5, sz, sz);
          }
        } else if (pt.shape === "star") {
          drawStar4(ctx, 0, 0, sz, 0, pt.color, pt.stroke);
        } else if (pt.shape === "diamond") {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.moveTo(0, -sz);
          ctx.lineTo(sz * 0.62, 0);
          ctx.lineTo(0, sz);
          ctx.lineTo(-sz * 0.62, 0);
          ctx.closePath();
          ctx.fill();
          if (pt.stroke) { ctx.strokeStyle = pt.stroke; ctx.lineWidth = 1; ctx.stroke(); }
        } else if (pt.shape === "spark") {
          const spd = Math.hypot(pt.vx, pt.vy);
          const ang = Math.atan2(pt.vy, pt.vx);
          ctx.rotate(ang - pt.rot);
          const len = clamp(spd * 0.045 + sz * 1.4, sz, sz * 5.2);
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = Math.max(1.5, sz * 0.45);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-len * 0.5, 0);
          ctx.lineTo(len * 0.5, 0);
          ctx.stroke();
        } else if (pt.shape === "chip") {
          const sy = Math.max(0.22, Math.abs(Math.cos(pt.age * (pt.spin3d || 11))));
          ctx.scale(1, sy);
          ctx.fillStyle = "#f59e0b";
          ctx.beginPath();
          ctx.arc(0, 0, sz, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = "#fef08a";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.strokeStyle = "#14b8a6";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, sz * 0.72, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (pt.shape === "confetti") {
          const sx = Math.cos(pt.age * (pt.spin3d || 9));
          ctx.scale(sx, 1);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-sz * 0.65, -sz * 0.32, sz * 1.3, sz * 0.64);
        } else if (pt.shape === "miniCard") {
          const sx = Math.max(0.18, Math.abs(Math.cos(pt.age * (pt.spin3d || 8))));
          ctx.scale(sx, 1);
          const cw = sz * 1.15, ch = sz * 1.55;
          ctx.fillStyle = "#fffdf7";
          ctx.strokeStyle = "#ec4899";
          ctx.lineWidth = 1.4;
          ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
          ctx.strokeRect(-cw * 0.5, -ch * 0.5, cw, ch);
          ctx.fillStyle = (pt.suit === "♥" || pt.suit === "♦") ? "#e11d48" : "#1e1b4b";
          ctx.font = `bold ${Math.round(sz * 0.9)}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(pt.suit || "♥", 0, 1);
        } else if (pt.shape === "shard") {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.moveTo(0, -sz);
          ctx.lineTo(sz * 0.52, -sz * 0.15);
          ctx.lineTo(sz * 0.12, sz);
          ctx.lineTo(-sz * 0.55, sz * 0.2);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.9)";
          ctx.lineWidth = 1;
          ctx.stroke();
        } else if (pt.shape === "petal") {
          const flutter = 0.55 + 0.45 * Math.cos(pt.age * (pt.spin3d || 7));
          ctx.scale(flutter, 1);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.moveTo(0, -sz);
          ctx.bezierCurveTo(sz * 0.72, -sz * 0.48, sz * 0.68, sz * 0.54, 0, sz * 0.92);
          ctx.bezierCurveTo(-sz * 0.68, sz * 0.54, -sz * 0.72, -sz * 0.48, 0, -sz);
          ctx.closePath();
          ctx.fill();
          if (pt.stroke) {
            ctx.strokeStyle = pt.stroke;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    /* ========================================================================
     * 1. AVENTURINE 3D COIN FLIP & BAGUA JUDGE
     * ======================================================================== */

    playAventurineCoin(isRedWin, labelText) {
      this._ensureAttached();
      const win = !!isRedWin;
      const cx = this.width * 0.5;
      const cy = this.height * 0.46;

      // 3D Coin DOM stage
      const stage = document.createElement("div");
      stage.className = "hsr-coin-stage";
      const arc = document.createElement("div");
      arc.className = "hsr-coin-arc";
      const body = document.createElement("div");
      body.className = "hsr-coin-body";

      const rim = document.createElement("div");
      rim.className = "hsr-coin-rim";
      const front = document.createElement("div");
      front.className = "hsr-coin-face front";
      front.innerHTML = SVG_COIN_RED;
      const back = document.createElement("div");
      back.className = "hsr-coin-face back";
      back.innerHTML = SVG_COIN_BLACK;

      body.appendChild(rim);
      body.appendChild(front);
      body.appendChild(back);
      arc.appendChild(body);
      stage.appendChild(arc);
      this.domLayer.appendChild(stage);

      const finalDeg = win ? 1080 : 1260;
      const totalMs = 1800;

      if (arc.animate) {
        arc.animate(
          [
            { transform: "translateY(42px) scale(0.65)", opacity: 0 },
            { transform: "translateY(-136px) scale(1.18)", opacity: 1, offset: 0.24 },
            { transform: "translateY(-92px) scale(1.08)", opacity: 1, offset: 0.36 },
            { transform: "translateY(4px) scale(1.14, 0.86)", opacity: 1, offset: 0.48 },
            { transform: "translateY(-12px) scale(0.96, 1.05)", opacity: 1, offset: 0.55 },
            { transform: "translateY(0px) scale(1.02)", opacity: 1, offset: 0.62 },
            { transform: "translateY(0px) scale(1.0)", opacity: 1, offset: 0.86 },
            { transform: "translateY(-14px) scale(0.86)", opacity: 0 }
          ],
          { duration: totalMs, easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)", fill: "forwards" }
        );
      }
      if (body.animate) {
        body.animate(
          [
            { transform: "rotateX(0deg) rotateZ(-14deg)" },
            { transform: `rotateX(${finalDeg * 0.62}deg) rotateZ(12deg)`, offset: 0.28 },
            { transform: `rotateX(${finalDeg}deg) rotateZ(0deg)`, offset: 0.49 },
            { transform: `rotateX(${finalDeg}deg) rotateZ(0deg)`, offset: 1.0 }
          ],
          { duration: totalMs, easing: "cubic-bezier(0.18, 0.84, 0.28, 1)", fill: "forwards" }
        );
      }

      setTimeout(() => { if (stage.parentNode) stage.parentNode.removeChild(stage); }, totalMs + 60);

      // Canvas midair golden gleam sparks + landing burst
      let landed = false;
      let sparkAccum = 0;
      this._addEffect({
        duration: 1.78,
        update: (dt, p, age) => {
          if (age < 0.82) {
            sparkAccum += dt;
            if (sparkAccum > 0.032) {
              sparkAccum = 0;
              const arcY = cy + 42 - Math.sin((age / 0.82) * Math.PI) * 155;
              this._addParticle({
                x: cx + rand(-34, 34),
                y: arcY + rand(-20, 20),
                vx: rand(-55, 55),
                vy: rand(-35, 35),
                size: rand(5, 11),
                sizeEnd: 0,
                life: rand(0.32, 0.55),
                color: pick(["#fef08a", "#fbbf24", "#ffffff", "#2dd4bf"]),
                shape: "star",
                vrot: rand(-6, 6)
              });
            }
          }
          if (!landed && age >= 0.84) {
            landed = true;
            if (win) {
              // Burst of golden Aventurine poker chips + gold diamond sparkles!
              for (let i = 0; i < 18; i++) {
                const ang = (i / 18) * TAU + rand(-0.18, 0.18);
                const spd = rand(145, 340);
                this._addParticle({
                  x: cx,
                  y: cy,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd - rand(55, 120),
                  ay: 430,
                  drag: 0.985,
                  size: rand(9, 14),
                  sizeEnd: 5,
                  life: rand(0.78, 1.15),
                  shape: "chip",
                  spin3d: rand(8, 15),
                  vrot: rand(-5, 5)
                });
              }
              for (let i = 0; i < 30; i++) {
                const ang = rand(0, TAU);
                const spd = rand(80, 290);
                this._addParticle({
                  x: cx,
                  y: cy,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  drag: 0.94,
                  size: rand(5, 12),
                  sizeEnd: 0,
                  life: rand(0.45, 0.85),
                  color: pick(["#fef08a", "#fbbf24", "#fb7185", "#ffffff", "#5eead4"]),
                  shape: i % 2 === 0 ? "star" : "diamond",
                  vrot: rand(-7, 7)
                });
              }
              this._spawnBanner(labelText || "♥ 豪赌成功！+2牌", "gold", cx, cy + 74, 1120);
            } else {
              // Dim obsidian puff + slate sparks
              for (let i = 0; i < 16; i++) {
                const ang = rand(0, TAU);
                const spd = rand(50, 175);
                this._addParticle({
                  x: cx + rand(-14, 14),
                  y: cy + rand(-14, 14),
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd - 20,
                  drag: 0.93,
                  size: rand(12, 24),
                  sizeEnd: 3,
                  life: rand(0.5, 0.88),
                  color: pick(["rgba(30,27,75,0.65)", "rgba(79,70,229,0.5)", "rgba(148,163,184,0.55)"]),
                  shape: "circle"
                });
              }
              this._spawnBanner(labelText || "♠ 判定黑色", "obsidian", cx, cy + 74, 1050);
            }
          }
        },
        draw: (ctx, p, age) => {
          if (age < 0.84) return;
          const lt = clamp((age - 0.84) / 0.72, 0, 1);
          const r = lerp(24, win ? 175 : 120, easeOutQuart(lt));
          ctx.save();
          ctx.globalAlpha = (1 - lt) * (win ? 0.92 : 0.65);
          if (win) {
            const rad = ctx.createRadialGradient(cx, cy, 8, cx, cy, r * 1.05);
            rad.addColorStop(0, "rgba(254, 240, 138, 0.62)");
            rad.addColorStop(0.55, "rgba(245, 158, 11, 0.25)");
            rad.addColorStop(1, "rgba(245, 158, 11, 0)");
            ctx.fillStyle = rad;
            ctx.beginPath();
            ctx.arc(cx, cy, r * 1.05, 0, TAU);
            ctx.fill();
            // Sunburst rays
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(age * 0.9);
            for (let i = 0; i < 12; i++) {
              ctx.rotate(TAU / 12);
              ctx.fillStyle = "rgba(254, 240, 138, 0.34)";
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(-6, -r * 0.92);
              ctx.lineTo(6, -r * 0.92);
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
          }
          ctx.strokeStyle = win ? "#fef08a" : "#818cf8";
          ctx.lineWidth = lerp(6, 1.2, lt);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    playBaguaJudge(targetEl, isRed) {
      this._ensureAttached();
      const pt = this._pt(targetEl, 0.5, 0.5);
      const red = !!isRed;

      // 3D flipping Taiji/Matrix judge token over defender
      const stage = document.createElement("div");
      stage.className = "hsr-bagua-stage";
      stage.style.left = `${pt.x}px`;
      stage.style.top = `${pt.y - 12}px`;

      const disc = document.createElement("div");
      disc.className = "hsr-bagua-disc";
      const front = document.createElement("div");
      front.className = "hsr-bagua-face front";
      front.innerHTML = makeBaguaSvg(true);
      const back = document.createElement("div");
      back.className = "hsr-bagua-face back";
      back.innerHTML = makeBaguaSvg(false);

      disc.appendChild(front);
      disc.appendChild(back);
      stage.appendChild(disc);
      this.domLayer.appendChild(stage);

      const finalY = red ? 720 : 900;
      const durMs = 1380;
      if (disc.animate) {
        disc.animate(
          [
            { transform: "scale(0.35) rotateY(0deg)", opacity: 0 },
            { transform: `scale(1.12) rotateY(${finalY * 0.55}deg)`, opacity: 1, offset: 0.28 },
            { transform: `scale(1.0) rotateY(${finalY}deg)`, opacity: 1, offset: 0.52 },
            { transform: `scale(1.0) rotateY(${finalY}deg)`, opacity: 1, offset: 0.82 },
            { transform: `scale(0.84) rotateY(${finalY}deg)`, opacity: 0 }
          ],
          { duration: durMs, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
        );
      }
      setTimeout(() => { if (stage.parentNode) stage.parentNode.removeChild(stage); }, durMs + 50);

      setTimeout(() => {
        this._spawnBanner(
          red ? "♥ 八卦闪避!" : "♠ 判定失效",
          red ? "bagua-ok" : "bagua-fail",
          pt.x,
          pt.y + 42,
          920
        );
      }, 560);

      // Luminous Bagua Octagram matrix ring on Canvas
      this._addEffect({
        duration: 1.35,
        draw: (ctx, p) => {
          const ease = easeOutCubic(Math.min(1, p * 2.1));
          const fade = p > 0.65 ? 1 - (p - 0.65) / 0.35 : 1;
          const r = lerp(24, 78, ease);
          ctx.save();
          ctx.translate(pt.x, pt.y - 12);
          ctx.rotate(p * 2.6);
          ctx.globalAlpha = fade * (red ? 0.92 : 0.62);

          // Octagon outer ring + 8 trigram bars
          ctx.strokeStyle = red ? "#38bdf8" : "#64748b";
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i * TAU) / 8;
            const px = Math.cos(a) * r, py = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();

          ctx.strokeStyle = red ? "#fef08a" : "#94a3b8";
          ctx.lineWidth = 2;
          for (let i = 0; i < 8; i++) {
            ctx.save();
            ctx.rotate((i * TAU) / 8);
            for (let b = 0; b < 3; b++) {
              const yy = -(r - 6 - b * 4.5);
              ctx.beginPath();
              if ((i + b) % 2 === 0) {
                ctx.moveTo(-8, yy); ctx.lineTo(8, yy);
              } else {
                ctx.moveTo(-8, yy); ctx.lineTo(-2, yy);
                ctx.moveTo(2, yy); ctx.lineTo(8, yy);
              }
              ctx.stroke();
            }
            ctx.restore();
          }
          ctx.restore();
        }
      });

      if (red) {
        setTimeout(() => {
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * TAU;
            this._addParticle({
              x: pt.x + Math.cos(a) * 44,
              y: pt.y - 12 + Math.sin(a) * 44,
              vx: Math.cos(a) * rand(45, 120),
              vy: Math.sin(a) * rand(45, 120),
              size: rand(4, 8),
              life: rand(0.45, 0.72),
              color: pick(["#38bdf8", "#fef08a", "#ffffff"]),
              shape: "diamond"
            });
          }
        }, 540);
      }
    }

    /* ========================================================================
     * 2. KAFKA SILK THREADS & PERSISTENT CHROMATIC HYPNOSIS OVERLAY
     * ======================================================================== */

    playKafkaThreads(fromEl, toEl, isTargetHuman) {
      this._ensureAttached();
      const src = this._pt(fromEl, 0.78, 0.18);
      const dst = this._pt(toEl, 0.22, 0.76);

      // 9 fanned crimson-magenta spider-silk threads (elegant sinister web, zero clumping)
      const threadCount = 9;
      const threads = [];
      for (let i = 0; i < threadCount; i++) {
        const tNorm = (i / (threadCount - 1)) * 2 - 1; // [-1, +1]
        const srcOffX = clamp(tNorm * 30 + rand(-2, 2), -30, 30);
        const srcOffY = (1 - tNorm * tNorm) * 7 + rand(-5, 5);
        const endOffX = clamp(tNorm * 26 + rand(-3, 3), -26, 26);
        const endOffY = Math.sin(tNorm * Math.PI * 0.9) * 18 + (i % 2 === 0 ? -13 : 13) + rand(-5, 5);
        const bow = tNorm * rand(42, 88) + (i % 2 === 0 ? 11 : -11);
        threads.push({
          delay: Math.abs(tNorm) * 0.055 + i * 0.012,
          srcOffX,
          srcOffY,
          endOffX,
          endOffY,
          bow1: bow * rand(0.8, 1.18),
          bow2: -bow * rand(0.32, 0.72),
          color: i % 2 === 0 ? "#f43f5e" : "#ec4899",
          phase: rand(0, TAU),
          width: rand(1.0, 1.6)
        });
      }

      let snapped = false;
      this._addEffect({
        duration: 1.38,
        update: (dt, p, age) => {
          if (!snapped && age >= 0.44) {
            snapped = true;
            this._shake(toEl, 7, 280);

            // Whisper text with chromatic cyan-pink aberration
            const w = document.createElement("div");
            w.className = "hsr-vfx-whisper";
            w.textContent = "听我说…";
            w.style.left = `${dst.x}px`;
            w.style.top = `${dst.y - 38}px`;
            this.domLayer.appendChild(w);
            if (w.animate) {
              w.animate(
                [
                  { opacity: 0, transform: "translate(-50%, -20%) scale(0.84)", filter: "blur(3px)" },
                  { opacity: 1, transform: "translate(-50%, -55%) scale(1.06)", filter: "blur(0px)", offset: 0.22 },
                  { opacity: 1, transform: "translate(-50%, -62%) scale(1.0)", filter: "blur(0px)", offset: 0.76 },
                  { opacity: 0, transform: "translate(-50%, -82%) scale(1.04)", filter: "blur(2px)" }
                ],
                { duration: 920, easing: "ease-out", fill: "forwards" }
              );
            }
            setTimeout(() => { if (w.parentNode) w.parentNode.removeChild(w); }, 960);

            // Crisp crimson-magenta & cyan chromatic burst sparks around target
            for (let i = 0; i < 24; i++) {
              const a = rand(0, TAU);
              const spd = rand(65, 205);
              this._addParticle({
                x: dst.x + rand(-24, 24),
                y: dst.y + rand(-22, 22),
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                drag: 0.93,
                size: rand(3.0, 6.2),
                life: rand(0.38, 0.74),
                color: pick(["#f43f5e", "#ec4899", "#fbcfe8", "#38bdf8", "#ffffff"]),
                shape: i % 3 === 0 ? "star" : "spark"
              });
            }

            if (isTargetHuman && !this._hypnoActive) {
              this._pulseKafkaHypnosis(1050);
            }
          }
        },
        draw: (ctx, p, age) => {
          const snapT = age >= 0.44 ? clamp((age - 0.44) / 0.14, 0, 1) : 0;
          const tautFactor = 1 - easeOutBack(snapT) * 0.84;
          const fadeOut = age > 0.92 ? 1 - clamp((age - 0.92) / 0.46, 0, 1) : 1;
          const snapPulse = age >= 0.44 && age < 0.74 ? Math.sin(((age - 0.44) / 0.30) * Math.PI) : 0;

          const anchors = [];
          const midNodes = [];
          const tips = [];

          for (let i = 0; i < threads.length; i++) {
            const th = threads[i];
            const grow = easeOutQuart(clamp((age - th.delay) / 0.34, 0, 1));
            if (grow <= 0.01) continue;

            const sx = src.x + th.srcOffX;
            const sy = src.y + th.srcOffY;
            const tx = dst.x + th.endOffX * (1 - snapT * 0.15);
            const ty = dst.y + th.endOffY * (1 - snapT * 0.15);

            const tdx = tx - sx, tdy = ty - sy;
            const tDist = Math.hypot(tdx, tdy) || 1;
            const tnx = -tdy / tDist, tny = tdx / tDist;

            const shimmer = Math.sin(age * 26 + th.phase) * (age >= 0.44 ? 2.6 * (1 - snapT) : 8.5);
            const c1x = lerp(sx, tx, 0.32) + tnx * (th.bow1 * tautFactor + shimmer);
            const c1y = lerp(sy, ty, 0.32) + tny * (th.bow1 * tautFactor + shimmer);
            const c2x = lerp(sx, tx, 0.68) + tnx * (th.bow2 * tautFactor - shimmer);
            const c2y = lerp(sy, ty, 0.68) + tny * (th.bow2 * tautFactor - shimmer);

            // Sample cubic bezier up to grow
            const steps = 24;
            const maxStep = Math.max(2, Math.floor(steps * grow));
            const pts = [];
            for (let s = 0; s <= maxStep; s++) {
              const u = s / steps;
              const inv = 1 - u;
              const px = inv * inv * inv * sx + 3 * inv * inv * u * c1x + 3 * inv * u * u * c2x + u * u * u * tx;
              const py = inv * inv * inv * sy + 3 * inv * inv * u * c1y + 3 * inv * u * u * c2y + u * u * u * ty;
              pts.push({ x: px, y: py });
            }

            anchors.push({ x: sx, y: sy, grow, phase: th.phase });
            if (maxStep >= Math.floor(steps * 0.72)) {
              midNodes.push({
                x: pts[Math.floor(steps * 0.72)].x,
                y: pts[Math.floor(steps * 0.72)].y,
                phase: th.phase
              });
            }
            tips.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y, grow, phase: th.phase });

            ctx.save();
            ctx.lineCap = "round";

            // Razor-fine crimson-magenta core stroke (1.0px-1.6px) with subtle shadowBlur: 5
            ctx.globalAlpha = fadeOut * 0.94;
            ctx.strokeStyle = th.color;
            ctx.lineWidth = th.width;
            ctx.shadowColor = th.color;
            ctx.shadowBlur = 5;
            strokePolyline(ctx, pts);

            // Whisper-thin rose-white highlight filament
            ctx.shadowBlur = 0;
            ctx.globalAlpha = fadeOut * 0.80;
            ctx.strokeStyle = "#fbcfe8";
            ctx.lineWidth = Math.max(0.45, th.width * 0.36);
            strokePolyline(ctx, pts);
            ctx.restore();
          }

          // Delicate spiderweb cross-strands connecting adjacent threads (mid-web + target snare)
          if (age > 0.24 && midNodes.length >= 3) {
            const midAlpha = fadeOut * clamp((age - 0.24) / 0.20, 0, 1) * 0.56;
            ctx.save();
            ctx.globalAlpha = midAlpha;
            ctx.lineCap = "round";
            ctx.strokeStyle = "#ec4899";
            ctx.shadowColor = "#ec4899";
            ctx.shadowBlur = 4;
            ctx.lineWidth = 0.85;
            for (let i = 0; i < midNodes.length - 1; i++) {
              const a = midNodes[i], b = midNodes[i + 1];
              const mx = (a.x + b.x) * 0.5 + (src.x - (a.x + b.x) * 0.5) * 0.08;
              const my = (a.y + b.y) * 0.5 + (src.y - (a.y + b.y) * 0.5) * 0.08;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.quadraticCurveTo(mx, my, b.x, b.y);
              ctx.stroke();
            }
            ctx.restore();
          }

          if (age > 0.28 && tips.length >= 4) {
            const webAlpha = fadeOut * clamp((age - 0.28) / 0.20, 0, 1) * 0.72;
            ctx.save();
            ctx.globalAlpha = webAlpha;
            ctx.lineCap = "round";
            ctx.strokeStyle = "#f43f5e";
            ctx.shadowColor = "#f43f5e";
            ctx.shadowBlur = 5;
            ctx.lineWidth = 0.95;
            for (let i = 0; i < tips.length - 1; i++) {
              const a = tips[i];
              const b = tips[i + 1];
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.quadraticCurveTo(
                (a.x + b.x) * 0.5 + (dst.x - (a.x + b.x) * 0.5) * 0.28,
                (a.y + b.y) * 0.5 + (dst.y - (a.y + b.y) * 0.5) * 0.28,
                b.x,
                b.y
              );
              ctx.stroke();
            }
            // Faint highlight along snare cross-strands
            ctx.shadowBlur = 0;
            ctx.globalAlpha = webAlpha * 0.55;
            ctx.strokeStyle = "#fbcfe8";
            ctx.lineWidth = 0.45;
            for (let i = 0; i < tips.length - 1; i += 2) {
              const a = tips[i], b = tips[i + 1];
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.quadraticCurveTo(
                (a.x + b.x) * 0.5 + (dst.x - (a.x + b.x) * 0.5) * 0.28,
                (a.y + b.y) * 0.5 + (dst.y - (a.y + b.y) * 0.5) * 0.28,
                b.x,
                b.y
              );
              ctx.stroke();
            }
            ctx.restore();
          }

          // Glistening 4-point star-knot glints along source fan, mid-web intersections & target anchors
          ctx.save();
          ctx.shadowColor = "#ec4899";
          ctx.shadowBlur = 5;

          for (let i = 0; i < anchors.length; i += 2) {
            const an = anchors[i];
            const tw = 0.55 + 0.45 * Math.sin(age * 15 + an.phase);
            ctx.globalAlpha = fadeOut * 0.72 * tw;
            drawStar4(ctx, an.x, an.y, 3.2 + tw * 1.4, age * 0.8 + i, "#fbcfe8");
          }

          if (age > 0.24) {
            const nodeIn = clamp((age - 0.24) / 0.18, 0, 1);
            for (let i = 0; i < midNodes.length; i++) {
              const mn = midNodes[i];
              const tw = 0.45 + 0.55 * Math.sin(age * 16 + mn.phase * 1.3);
              ctx.globalAlpha = fadeOut * nodeIn * (0.55 + tw * 0.42);
              const r = (2.8 + tw * 2.2) + snapPulse * 1.6;
              drawStar4(ctx, mn.x, mn.y, r, age * 1.2 + i * 0.5, i % 2 === 0 ? "#ffffff" : "#fbcfe8");
            }
          }

          for (let i = 0; i < tips.length; i++) {
            const tp = tips[i];
            if (tp.grow < 0.72) continue;
            const tw = 0.55 + 0.45 * Math.sin(age * 18 + tp.phase);
            ctx.globalAlpha = fadeOut * clamp((tp.grow - 0.72) / 0.28, 0, 1) * (0.68 + tw * 0.32);
            const r = (3.4 + tw * 2.0) + snapPulse * 2.6;
            drawStar4(ctx, tp.x, tp.y, r, -age * 1.1 + i * 0.4, i % 3 === 0 ? "#ffffff" : "#fbcfe8", "#f43f5e");
          }
          ctx.restore();

          // Snap chromatic cyan/pink shock ring at target
          if (age >= 0.44 && age < 0.98) {
            const rt = (age - 0.44) / 0.54;
            const r = lerp(16, 92, easeOutQuart(rt));
            ctx.save();
            ctx.globalAlpha = (1 - rt) * 0.86;
            ctx.lineWidth = lerp(2.8, 0.8, rt);
            ctx.strokeStyle = "#38bdf8";
            ctx.beginPath();
            ctx.arc(dst.x - 3.5, dst.y, r, 0, TAU);
            ctx.stroke();
            ctx.strokeStyle = "#f43f5e";
            ctx.beginPath();
            ctx.arc(dst.x + 3.5, dst.y, r, 0, TAU);
            ctx.stroke();
            ctx.restore();
          }
        }
      });
    }

    _ensureHypnosisEl() {
      this._injectStyles();
      if (this._hypnoEl && document.body.contains(this._hypnoEl)) return this._hypnoEl;
      const el = document.createElement("div");
      el.id = "hsr-kafka-hypnosis";
      el.innerHTML = `
        <div class="hsr-kh-blur"></div>
        <div class="hsr-kh-fringe-cyan"></div>
        <div class="hsr-kh-fringe-magenta"></div>
        <div class="hsr-kh-vignette"></div>
        ${SVG_KAFKA_CORNERS}
      `;
      document.body.appendChild(el);
      this._hypnoEl = el;
      return el;
    }

    _ensureHypnosisPillEl() {
      this._injectStyles();
      const hasDomLayer = !!(
        this.domLayer &&
        (!document.body || !document.body.contains || document.body.contains(this.domLayer))
      );
      const mountHost = hasDomLayer ? this.domLayer : document.body;
      let pill = this._hypnoPillEl;
      if (!pill) {
        pill = document.createElement("div");
        pill.className = "hsr-kh-whisper-pill";
        pill.textContent = "✦ 听我说，交出你的牌… ✦";
        this._hypnoPillEl = pill;
      }
      pill.classList.toggle("hsr-kh-pill-fallback", !hasDomLayer);
      if (mountHost && pill.parentNode !== mountHost) {
        mountHost.appendChild(pill);
      }
      return pill;
    }

    _pulseKafkaHypnosis(ms) {
      const el = this._ensureHypnosisEl();
      const pill = this._ensureHypnosisPillEl();
      clearTimeout(this._hypnoPulseTimer);
      el.classList.add("pulse");
      if (pill) pill.classList.add("pulse");
      if (this.container) this.container.classList.add("hsr-kafka-hypno-table");
      this._hypnoPulseTimer = setTimeout(() => {
        if (!this._hypnoActive) {
          el.classList.remove("pulse");
          if (pill) pill.classList.remove("pulse");
          if (this.container) this.container.classList.remove("hsr-kafka-hypno-table");
        }
      }, ms || 1000);
    }

    setKafkaHypnosis(active) {
      const flag = !!active;
      this._hypnoActive = flag;
      clearTimeout(this._hypnoPulseTimer);
      const el = this._ensureHypnosisEl();
      const pill = this._ensureHypnosisPillEl();
      el.classList.remove("pulse");
      el.classList.toggle("active", flag);
      if (pill) {
        pill.classList.remove("pulse");
        pill.classList.toggle("active", flag);
      }
      if (this.container) {
        this.container.classList.toggle("hsr-kafka-hypno-table", flag);
      }
      return flag;
    }

    /* ========================================================================
     * 3. SILVER WOLF HOLOGRAPHIC PIXEL CUBE SLAM
     * ======================================================================== */

    playSilverWolfCube(targetEl) {
      this._ensureAttached();
      const dst = this._pt(targetEl, 0.5, 0.5);
      const palette = ["#22d3ee", "#a855f7", "#f43f5e", "#67e8f9", "#c084fc", "#ffffff"];

      // Pre-build 3D unit cube vertices & 6 faces with 3x3 mosaic colors
      const verts = [
        [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
        [-1, -1,  1], [1, -1,  1], [1, 1,  1], [-1, 1,  1]
      ];
      const faces = [
        { idx: [4, 5, 6, 7], n: [0, 0, 1] },
        { idx: [1, 0, 3, 2], n: [0, 0, -1] },
        { idx: [5, 1, 2, 6], n: [1, 0, 0] },
        { idx: [0, 4, 7, 3], n: [-1, 0, 0] },
        { idx: [3, 2, 6, 7], n: [0, 1, 0] },
        { idx: [0, 1, 5, 4], n: [0, -1, 0] }
      ];
      faces.forEach((f) => {
        f.tiles = Array.from({ length: 9 }, () => pick(palette));
      });

      const rotPt = (v, rx, ry, rz) => {
        let [x, y, z] = v;
        // RotY
        const cy = Math.cos(ry), sy = Math.sin(ry);
        let x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
        // RotX
        const cx = Math.cos(rx), sx = Math.sin(rx);
        let y2 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
        // RotZ
        const cz = Math.cos(rz), sz = Math.sin(rz);
        return [x1 * cz - y2 * sz, x1 * sz + y2 * cz, z2];
      };

      let slammed = false;
      this._addEffect({
        duration: 1.38,
        update: (dt, p, age) => {
          if (!slammed && age >= 0.66) {
            slammed = true;
            this._shake(targetEl, 9, 320);

            // Glitch tag
            const tag = document.createElement("div");
            tag.className = "hsr-glitch-tag";
            tag.textContent = "⚡ WEAKNESS IMPLANTED";
            tag.style.left = `${dst.x}px`;
            tag.style.top = `${Math.max(28, dst.y - 46)}px`;
            this.domLayer.appendChild(tag);
            if (tag.animate) {
              tag.animate(
                [
                  { opacity: 0, transform: "translate(-50%, -20%) scale(0.75)" },
                  { opacity: 1, transform: "translate(-50%, -50%) scale(1.06)", offset: 0.2 },
                  { opacity: 1, transform: "translate(-50%, -56%) scale(1)", offset: 0.78 },
                  { opacity: 0, transform: "translate(-50%, -74%) scale(0.92)" }
                ],
                { duration: 760, fill: "forwards" }
              );
            }
            setTimeout(() => { if (tag.parentNode) tag.parentNode.removeChild(tag); }, 800);

            // 28 glowing square pixel voxels bursting outward!
            for (let i = 0; i < 28; i++) {
              const ang = (i / 28) * TAU + rand(-0.18, 0.18);
              const spd = rand(110, 320);
              this._addParticle({
                x: dst.x + rand(-18, 18),
                y: dst.y + rand(-14, 14),
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - rand(20, 75),
                ay: 260,
                drag: 0.94,
                size: rand(7, 14),
                sizeEnd: 2,
                life: rand(0.45, 0.78),
                color: pick(["#22d3ee", "#a855f7", "#f43f5e", "#fef08a", "#e0f2fe"]),
                stroke: "rgba(15, 23, 42, 0.55)",
                shape: "square",
                vrot: rand(-7, 7)
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          const hoverY = Math.max(54, dst.y - 96);
          // Phase 1 (0..0.52): Spawn & 360° spin charge; Phase 2 (0.52..0.66): SLAM down!
          if (age < 0.72) {
            let cyPos = hoverY;
            let scale = 34;
            let ry = age * 11.2;
            let rx = 0.52 + Math.sin(age * 8) * 0.12;
            let rz = Math.sin(age * 6) * 0.14;
            let alpha = clamp(age / 0.12, 0, 1);

            if (age >= 0.52 && age < 0.66) {
              const st = easeInExpo((age - 0.52) / 0.14);
              cyPos = lerp(hoverY, dst.y, st);
              scale = lerp(34, 42, st);
              ry = 0.52 * 11.2 + st * 0.8;
              // Vertical neon slam streak
              ctx.save();
              const grad = ctx.createLinearGradient(dst.x, hoverY - 30, dst.x, cyPos);
              grad.addColorStop(0, "rgba(34, 211, 238, 0)");
              grad.addColorStop(0.55, "rgba(168, 85, 247, 0.55)");
              grad.addColorStop(1, "rgba(34, 211, 238, 0.95)");
              ctx.fillStyle = grad;
              ctx.fillRect(dst.x - 28, hoverY - 24, 56, Math.max(0, cyPos - hoverY + 24));
              ctx.restore();
            } else if (age >= 0.66) {
              const dt2 = (age - 0.66) / 0.06;
              cyPos = dst.y;
              scale = lerp(42, 54, dt2);
              alpha = 1 - dt2;
            }

            // Orbiting charge rings while hovering
            if (age < 0.56) {
              ctx.save();
              ctx.translate(dst.x, cyPos);
              ctx.scale(1, 0.42);
              ctx.strokeStyle = "#22d3ee";
              ctx.lineWidth = 2.4;
              ctx.globalAlpha = 0.85 * alpha;
              ctx.setLineDash([12, 8]);
              ctx.beginPath();
              ctx.arc(0, 0, 56 - age * 28, age * 5, age * 5 + TAU);
              ctx.stroke();
              ctx.strokeStyle = "#f43f5e";
              ctx.beginPath();
              ctx.arc(0, 0, 44 + Math.sin(age * 14) * 6, -age * 6, -age * 6 + TAU);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.restore();
            }

            // Project & depth-sort 3D cube faces
            const proj = verts.map((v) => {
              const r = rotPt(v, rx, ry, rz);
              const persp = 320 / (320 - r[2] * scale);
              return [dst.x + r[0] * scale * persp, cyPos + r[1] * scale * persp, r[2]];
            });
            const drawList = faces.map((f) => {
              const rn = rotPt(f.n, rx, ry, rz);
              return { f, z: rn[2] };
            }).filter((item) => item.z > -0.15).sort((a, b) => a.z - b.z);

            ctx.save();
            ctx.globalAlpha = alpha;
            const shiftTick = Math.floor(age * 16);
            drawList.forEach(({ f }) => {
              const p0 = proj[f.idx[0]], p1 = proj[f.idx[1]], p2 = proj[f.idx[2]], p3 = proj[f.idx[3]];
              // Draw 3x3 bilinear voxel tiles on face
              for (let u = 0; u < 3; u++) {
                for (let v = 0; v < 3; v++) {
                  const bilerp = (su, sv) => {
                    const topX = lerp(p0[0], p1[0], su), topY = lerp(p0[1], p1[1], su);
                    const botX = lerp(p3[0], p2[0], su), botY = lerp(p3[1], p2[1], su);
                    return [lerp(topX, botX, sv), lerp(topY, botY, sv)];
                  };
                  const a = bilerp(u / 3, v / 3);
                  const b = bilerp((u + 1) / 3, v / 3);
                  const c = bilerp((u + 1) / 3, (v + 1) / 3);
                  const d = bilerp(u / 3, (v + 1) / 3);
                  const tileIdx = (u * 3 + v + shiftTick) % 9;
                  ctx.fillStyle = f.tiles[tileIdx];
                  ctx.globalAlpha = alpha * 0.86;
                  ctx.beginPath();
                  ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
                  ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
                  ctx.closePath();
                  ctx.fill();
                  ctx.strokeStyle = "rgba(15, 23, 42, 0.75)";
                  ctx.lineWidth = 1.2;
                  ctx.stroke();
                }
              }
              // Crisp neon wireframe outline
              ctx.globalAlpha = alpha;
              ctx.strokeStyle = "#e0f2fe";
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]);
              ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]);
              ctx.closePath();
              ctx.stroke();
            });

            // Horizontal glitch scanlines across cube
            ctx.fillStyle = "rgba(34, 211, 238, 0.45)";
            for (let g = 0; g < 3; g++) {
              const gy = cyPos + rand(-34, 34);
              ctx.fillRect(dst.x - 46 + rand(-8, 8), gy, rand(52, 92), 2.2);
            }
            ctx.restore();
          }

          // Phase 3 (0.66..1.35): Heavy pixel impact shockwave!
          if (age >= 0.66) {
            const it = clamp((age - 0.66) / 0.56, 0, 1);
            const r = lerp(24, 128, easeOutQuart(it));
            ctx.save();
            ctx.globalAlpha = (1 - it) * 0.95;

            // Flash core
            if (it < 0.35) {
              const fl = 1 - it / 0.35;
              const rad = ctx.createRadialGradient(dst.x, dst.y, 4, dst.x, dst.y, 76);
              rad.addColorStop(0, `rgba(255,255,255,${fl})`);
              rad.addColorStop(0.5, `rgba(34,211,238,${fl * 0.7})`);
              rad.addColorStop(1, "rgba(168,85,247,0)");
              ctx.fillStyle = rad;
              ctx.beginPath();
              ctx.arc(dst.x, dst.y, 76, 0, TAU);
              ctx.fill();
            }

            // Segmented pixel-block shockwave ring
            const segs = 16;
            for (let i = 0; i < segs; i++) {
              const a = (i / segs) * TAU + it * 0.5;
              const px = dst.x + Math.cos(a) * r;
              const py = dst.y + Math.sin(a) * r * 0.76;
              ctx.fillStyle = i % 2 === 0 ? "#22d3ee" : "#f43f5e";
              const sq = lerp(11, 3, it);
              ctx.fillRect(px - sq * 0.5, py - sq * 0.5, sq, sq);
            }
            ctx.strokeStyle = "#a855f7";
            ctx.lineWidth = lerp(5, 1, it);
            ctx.beginPath();
            ctx.ellipse(dst.x, dst.y, r * 0.94, r * 0.72, 0, 0, TAU);
            ctx.stroke();
            ctx.restore();
          }
        }
      });
    }

    /* ========================================================================
     * 4. JING YUAN — LIGHTNING-LORD (神君) SUMMON & THUNDER CLEAVE
     * ======================================================================== */

    playJingYuanStrike(fromEl, toEl) {
      this._ensureAttached();
      const dst = this._pt(toEl, 0.5, 0.54);
      const lordX = clamp(dst.x, 112, Math.max(112, this.width - 112));
      const lordY = Math.max(96, dst.y - 36);
      const lordScale = clamp((lordY - 8) / 96, 0.84, 1.02);

      let bolts = [];
      let slashBolts = [];
      let boltTimer = 0;
      let cleaved = false;

      const clampBoltY = (pts) => {
        for (let k = 0; k < pts.length; k++) {
          if (pts[k].y < 6) pts[k].y = 6;
        }
        return pts;
      };

      const regenBolts = () => {
        bolts = [];
        for (let i = 0; i < 3; i++) {
          const sx = lordX + rand(-95, 95) * lordScale;
          const sy = Math.max(14, lordY - 76 * lordScale);
          const main = clampBoltY(buildLightningPolyline(sx, sy, dst.x + rand(-24, 24), dst.y + rand(-18, 18), 28, 4));
          bolts.push(main);
          const mid = main[Math.floor(main.length * 0.48)];
          bolts.push(clampBoltY(buildLightningPolyline(mid.x, mid.y, mid.x + rand(-68, 68), mid.y + rand(36, 96), 16, 3)));
        }
        slashBolts = [];
        for (let i = 0; i < 2; i++) {
          const off = (i === 0 ? -10 : 10);
          const arcLine = clampBoltY(buildLightningPolyline(
            Math.min(this.width - 10, dst.x + 126), Math.max(14, dst.y - 84 + off),
            Math.max(10, dst.x - 128), Math.min(this.height - 10, dst.y + 82 + off),
            20, 4
          ));
          slashBolts.push(arcLine);
          const forkPt = arcLine[Math.floor(arcLine.length * rand(0.32, 0.68))];
          slashBolts.push(clampBoltY(buildLightningPolyline(
            forkPt.x, forkPt.y,
            clamp(forkPt.x + rand(-56, 56), 10, this.width - 10),
            clamp(forkPt.y + rand(-30, 52), 12, this.height - 10),
            12, 3
          )));
        }
      };
      regenBolts();

      // Helper: ornate crescent polearm glaive (阵刀·石火梦身) drawn around pivot (0, 0)
      const drawCelestialGlaive = (ctx, alphaScale, ghostMode) => {
        ctx.save();
        ctx.globalAlpha *= alphaScale;

        // Ornate gilded shaft
        if (!ghostMode) {
          const shaftGrad = ctx.createLinearGradient(-3, -52, 3, 66);
          shaftGrad.addColorStop(0, "#fffbeb");
          shaftGrad.addColorStop(0.45, "#facc15");
          shaftGrad.addColorStop(1, "#92400e");
          ctx.strokeStyle = shaftGrad;
          ctx.lineWidth = 4.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(0, 62);
          ctx.lineTo(0, -48);
          ctx.stroke();

          // Decorative shaft rings & spear pommel
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.moveTo(0, 72);
          ctx.lineTo(-4.5, 60);
          ctx.lineTo(4.5, 60);
          ctx.closePath();
          ctx.fill();

          // Xianzhou cloud-scroll collar guard
          ctx.fillStyle = "#f59e0b";
          ctx.strokeStyle = "#fef9c3";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-10, -42);
          ctx.quadraticCurveTo(0, -52, 12, -42);
          ctx.quadraticCurveTo(0, -35, -10, -42);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Giant sweeping crescent glaive blade (阵刀)
        const bladeGrad = ctx.createLinearGradient(-10, -96, 30, -44);
        bladeGrad.addColorStop(0, "#fef9c3");
        bladeGrad.addColorStop(0.45, "#eab308");
        bladeGrad.addColorStop(1, "#78350f");
        ctx.fillStyle = ghostMode ? "rgba(234, 179, 8, 0.56)" : bladeGrad;
        ctx.shadowColor = "#f59e0b";
        ctx.shadowBlur = ghostMode ? 12 : 18;

        ctx.beginPath();
        ctx.moveTo(1, -96); // razor tip
        ctx.bezierCurveTo(26, -86, 38, -62, 14, -36); // sweeping convex crescent cutting edge
        ctx.quadraticCurveTo(5, -43, -2, -44); // inner collar notch
        ctx.quadraticCurveTo(-5, -54, -12, -59); // hooked dragon-tooth back-spur
        ctx.quadraticCurveTo(-4, -64, -3, -76); // concave inner spine
        ctx.quadraticCurveTo(-2, -88, 1, -96);
        ctx.closePath();
        ctx.fill();

        if (!ghostMode) {
          // Crisp deep-amber bronze outline for contrast over light backgrounds
          ctx.shadowBlur = 0;
          ctx.strokeStyle = "rgba(120, 53, 15, 0.85)";
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Blinding white-gold cutting edge glint
          ctx.shadowColor = "#fef08a";
          ctx.shadowBlur = 8;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(1, -96);
          ctx.bezierCurveTo(26, -86, 37, -62, 14, -36);
          ctx.stroke();
        }
        ctx.restore();
      };

      this._addEffect({
        duration: 1.58,
        update: (dt, p, age) => {
          boltTimer += dt;
          if (boltTimer > 0.08) {
            boltTimer = 0;
            regenBolts();
          }
          if (!cleaved && age >= 0.68) {
            cleaved = true;
            this._shake(this.container, 8, 320);
            this._shake(toEl, 12, 380);
            this._spawnBanner("⚡ 神君敕令 · 斩无赦", "thunder", dst.x, Math.min(this.height - 44, Math.max(64, dst.y + 68)), 920);
            // Rich golden sparks & 4-point star bursts biased along the cleave arc + radial spray
            for (let i = 0; i < 40; i++) {
              const alongSlash = i < 18;
              const tPos = rand(-1, 1);
              const px = alongSlash ? dst.x + tPos * 92 + rand(-14, 14) : dst.x + rand(-28, 28);
              const py = alongSlash ? dst.y - tPos * 62 + rand(-14, 14) : dst.y + rand(-28, 28);
              const ang = alongSlash ? (Math.PI * 0.78 + rand(-0.65, 0.65)) : rand(0, TAU);
              const spd = rand(110, 390);
              this._addParticle({
                x: px,
                y: py,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                drag: 0.91,
                size: rand(3.8, 9.6),
                life: rand(0.36, 0.78),
                color: pick(["#fef08a", "#facc15", "#ffffff", "#fb923c", "#fef9c3"]),
                shape: i % 3 === 0 ? "star" : "spark"
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          // 1) Dramatic dark-amber celestial sky veil + rich dark indigo-violet storm-cloud backdrop behind 神君
          const skyIn = clamp(age / 0.16, 0, 1);
          const skyOut = age > 1.12 ? 1 - clamp((age - 1.12) / 0.46, 0, 1) : 1;
          const skyAlpha = skyIn * skyOut;
          ctx.save();
          ctx.fillStyle = `rgba(22, 13, 36, ${0.38 * skyAlpha})`;
          ctx.fillRect(0, 0, this.width, this.height);

          // Rich dark indigo-violet storm-cloud radial backdrop behind Lightning-Lord for crisp contrast over bright seat cards
          const stormCloud = ctx.createRadialGradient(
            lordX, lordY - 14 * lordScale, 16 * lordScale,
            lordX, lordY - 14 * lordScale, 224 * lordScale
          );
          stormCloud.addColorStop(0, `rgba(22, 14, 52, ${0.64 * skyAlpha})`);
          stormCloud.addColorStop(0.52, `rgba(26, 16, 62, ${0.46 * skyAlpha})`);
          stormCloud.addColorStop(0.80, `rgba(22, 14, 52, ${0.16 * skyAlpha})`);
          stormCloud.addColorStop(1, "rgba(22, 14, 52, 0)");
          ctx.fillStyle = stormCloud;
          ctx.beginPath();
          ctx.arc(lordX, lordY - 14 * lordScale, 224 * lordScale, 0, TAU);
          ctx.fill();

          // Focused golden celestial rim bloom behind the mandala halo (keeps dark storm contrast around silhouette)
          const bloom = ctx.createRadialGradient(lordX, lordY - 30 * lordScale, 8, lordX, lordY - 30 * lordScale, 128 * lordScale);
          bloom.addColorStop(0, `rgba(254, 249, 195, ${0.34 * skyAlpha})`);
          bloom.addColorStop(0.48, `rgba(234, 179, 8, ${0.18 * skyAlpha})`);
          bloom.addColorStop(1, "rgba(234, 179, 8, 0)");
          ctx.fillStyle = bloom;
          ctx.beginPath();
          ctx.arc(lordX, lordY - 30 * lordScale, 128 * lordScale, 0, TAU);
          ctx.fill();
          ctx.restore();

          // 2) Ornate Xianzhou Lightning-Lord (神君) celestial silhouette (clamped, zero top clipping!)
          const rise = easeOutCubic(clamp((age - 0.06) / 0.34, 0, 1));
          const lordFade = age > 1.06 ? 1 - clamp((age - 1.06) / 0.50, 0, 1) : 1;
          const windup = clamp((age - 0.36) / 0.24, 0, 1);
          const swingT = age >= 0.62 ? easeOutQuart(clamp((age - 0.62) / 0.20, 0, 1)) : 0;
          const followT = age >= 0.82 ? easeOutCubic(clamp((age - 0.82) / 0.45, 0, 1)) : 0;
          const glaiveAngle = age < 0.62
            ? lerp(0.76, 0.56, easeInOutSine(windup))
            : lerp(0.56, 3.84, swingT) + followT * 0.16;

          const flutterA = Math.sin(age * 6.5) * 4.5;
          const flutterB = Math.cos(age * 5.2) * 5.0;

          ctx.save();
          ctx.translate(lordX, lordY + (1 - rise) * 26);
          ctx.scale(lordScale, lordScale);
          ctx.globalAlpha = rise * lordFade * 0.94;

          // --- 2A. Radiant Segmented Mandala Halo (仙舟神轮) behind head at (0, -34) ---
          ctx.save();
          ctx.translate(0, -34);

          // Outer 8-segment mandala arc ring (r = 45, max top y = -34 - 48 = -82 -> zero top clipping)
          ctx.save();
          ctx.rotate(age * 0.42);
          ctx.strokeStyle = "#fef08a";
          ctx.shadowColor = "#f59e0b";
          ctx.shadowBlur = 14;
          ctx.lineCap = "round";
          const segs = 8;
          for (let i = 0; i < segs; i++) {
            const a0 = (i / segs) * TAU;
            const a1 = ((i + 1) / segs) * TAU;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(0, 0, 44, a0 + 0.12, a1 - 0.12);
            ctx.stroke();

            // Delicate outer double-bracket arc
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(0, 0, 48, a0 + 0.22, a1 - 0.22);
            ctx.stroke();

            // Luminous 4-point star jewel in each segment gap
            const gx = Math.cos(a0) * 44;
            const gy = Math.sin(a0) * 44;
            drawStar4(ctx, gx, gy, 4.2, a0, "#fffbeb");
          }
          ctx.restore();

          // Inner counter-rotating lotus-ray sacred ring
          ctx.save();
          ctx.rotate(-age * 0.58);
          ctx.strokeStyle = "rgba(254, 249, 195, 0.80)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, 29, 0, TAU);
          ctx.stroke();
          for (let i = 0; i < 12; i++) {
            const ra = (i / 12) * TAU;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ra) * 29, Math.sin(ra) * 29);
            ctx.lineTo(Math.cos(ra) * 37, Math.sin(ra) * 37);
            ctx.stroke();
          }
          ctx.restore();
          ctx.restore(); // end mandala halo

          // --- 2B. Luminous Celestial Silk Ribbon Scarf (混天绫/仙带) — Back Arch ---
          const drawSilkRibbon = (side, isFront) => {
            ctx.save();
            ctx.scale(side, 1);
            const silkGrad = ctx.createLinearGradient(16, -24, 102, 48);
            silkGrad.addColorStop(0, "#fef9c3");
            silkGrad.addColorStop(0.46, "#eab308");
            silkGrad.addColorStop(1, "rgba(120, 53, 15, 0.28)");
            ctx.fillStyle = silkGrad;
            ctx.strokeStyle = "rgba(120, 53, 15, 0.85)";
            ctx.lineWidth = 1.6;
            ctx.shadowColor = "#eab308";
            ctx.shadowBlur = 10;

            ctx.beginPath();
            if (!isFront) {
              // Sweeping upper back loop billowing outward behind shoulders
              const f = side > 0 ? flutterA : -flutterB;
              ctx.moveTo(14, -20);
              ctx.bezierCurveTo(54, -46 + f * 0.5, 92, -32 + f, 104, -4 + f);
              ctx.bezierCurveTo(96, -16 + f, 62, -28 + f * 0.4, 20, -8);
              ctx.closePath();
            } else {
              // Lower swirling celestial ribbon trailing gracefully down each flank
              const f = side > 0 ? flutterB : -flutterA;
              ctx.moveTo(34, 4);
              ctx.bezierCurveTo(72, 10 + f * 0.5, 96, 30 + f, 78, 52 + f * 0.6);
              ctx.bezierCurveTo(90, 56 + f, 106, 44 + f * 0.8, 100, 22 + f * 0.6);
              ctx.bezierCurveTo(92, 4 + f * 0.4, 66, -2 + f * 0.3, 38, -4);
              ctx.closePath();
            }
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          };
          drawSilkRibbon(-1, false);
          drawSilkRibbon(1, false);

          // --- 2C. Sculpted Xianzhou Celestial Warrior Torso & Ethereal Tassets ---
          const armorGrad = ctx.createLinearGradient(0, 58, 0, -28);
          armorGrad.addColorStop(0, "rgba(120, 53, 15, 0.45)");
          armorGrad.addColorStop(0.24, "#78350f");
          armorGrad.addColorStop(0.62, "#eab308");
          armorGrad.addColorStop(1, "#fef9c3");

          ctx.save();
          ctx.fillStyle = armorGrad;
          ctx.strokeStyle = "rgba(120, 53, 15, 0.85)";
          ctx.lineWidth = 1.6;
          ctx.shadowColor = "#eab308";
          ctx.shadowBlur = 12;

          // Smooth curved torso & flaring armored skirt dissolving into golden mist
          ctx.beginPath();
          ctx.moveTo(0, -24);
          ctx.bezierCurveTo(22, -24, 42, -14, 40, 8);
          ctx.bezierCurveTo(36, 22, 30, 32, 40, 52);
          ctx.bezierCurveTo(22, 48, 10, 56, 0, 58);
          ctx.bezierCurveTo(-10, 56, -22, 48, -40, 52);
          ctx.bezierCurveTo(-30, 32, -36, 22, -40, 8);
          ctx.bezierCurveTo(-42, -14, -22, -24, 0, -24);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Ornate V-shaped Xianzhou breastplate ridges & central celestial seal
          ctx.shadowBlur = 0;
          ctx.strokeStyle = "rgba(120, 53, 15, 0.82)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-26, -10);
          ctx.quadraticCurveTo(0, 12, 26, -10);
          ctx.moveTo(-22, 8);
          ctx.quadraticCurveTo(0, 24, 22, 8);
          ctx.moveTo(-18, 26);
          ctx.quadraticCurveTo(0, 36, 18, 26);
          ctx.stroke();

          ctx.strokeStyle = "#fef9c3";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-24, -12);
          ctx.quadraticCurveTo(0, 8, 24, -12);
          ctx.stroke();
          drawStar4(ctx, 0, 2, 7.5, 0, "#fef9c3", "#78350f");

          // Upturned ceremonial high collar framing the head
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.scale(side, 1);
            const collarGrad = ctx.createLinearGradient(8, -20, 24, -42);
            collarGrad.addColorStop(0, "#78350f");
            collarGrad.addColorStop(0.55, "#eab308");
            collarGrad.addColorStop(1, "#fef9c3");
            ctx.fillStyle = collarGrad;
            ctx.strokeStyle = "rgba(120, 53, 15, 0.85)";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(10, -20);
            ctx.bezierCurveTo(22, -22, 28, -32, 23, -42);
            ctx.bezierCurveTo(18, -32, 13, -27, 8, -24);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();

          // --- 2D. Sweeping Curved Layered Xianzhou Shoulder Pauldrons (飞檐肩甲) ---
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.scale(side, 1);
            const pauldGrad = ctx.createLinearGradient(84, 14, 18, -32);
            pauldGrad.addColorStop(0, "#78350f");
            pauldGrad.addColorStop(0.52, "#eab308");
            pauldGrad.addColorStop(1, "#fef9c3");

            ctx.fillStyle = pauldGrad;
            ctx.strokeStyle = "rgba(120, 53, 15, 0.85)";
            ctx.lineWidth = 1.6;
            ctx.shadowColor = "#eab308";
            ctx.shadowBlur = 10;

            // Lower layered curved eave plate
            ctx.beginPath();
            ctx.moveTo(22, -8);
            ctx.bezierCurveTo(46, -8, 66, 2, 74, -6);
            ctx.bezierCurveTo(70, 12, 52, 22, 30, 14);
            ctx.quadraticCurveTo(24, 4, 22, -8);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Upper grand sweeping upturned Xianzhou eave pauldron
            ctx.beginPath();
            ctx.moveTo(16, -22);
            ctx.bezierCurveTo(42, -32, 70, -24, 86, -34); // sweeping upturned pagoda eave tip!
            ctx.bezierCurveTo(78, -14, 62, -2, 36, 0);
            ctx.bezierCurveTo(24, 1, 18, -8, 16, -22);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Inner bronze contrast filigree + white-gold shoulder highlight bevel & jewel
            ctx.shadowBlur = 0;
            ctx.strokeStyle = "rgba(120, 53, 15, 0.72)";
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(24, -18);
            ctx.bezierCurveTo(46, -22, 64, -18, 76, -24);
            ctx.stroke();
            ctx.strokeStyle = "rgba(254, 249, 195, 0.85)";
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(20, -23);
            ctx.bezierCurveTo(44, -30, 68, -24, 82, -32);
            ctx.stroke();
            drawStar4(ctx, 36, -13, 4.5, 0, "#fef9c3", "#78350f");
            ctx.restore();
          }

          // --- 2E. Celestial Helm, Golden Crown & Phoenix-Plume Crest (凤羽金冠) + Eyes ---
          ctx.save();
          // Shadowed celestial visage for sharp golden-eye contrast
          ctx.fillStyle = "rgba(45, 18, 6, 0.90)";
          ctx.strokeStyle = "rgba(120, 53, 15, 0.85)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, -14);
          ctx.bezierCurveTo(15, -18, 18, -32, 16, -44);
          ctx.quadraticCurveTo(0, -52, -16, -44);
          ctx.bezierCurveTo(-18, -32, -15, -18, 0, -14);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Ornate golden cheek-guards & helm brow diadem
          const crownGrad = ctx.createLinearGradient(0, -40, 0, -82);
          crownGrad.addColorStop(0, "#78350f");
          crownGrad.addColorStop(0.52, "#eab308");
          crownGrad.addColorStop(1, "#fef9c3");
          ctx.fillStyle = crownGrad;
          ctx.strokeStyle = "rgba(120, 53, 15, 0.85)";
          ctx.lineWidth = 1.6;
          ctx.shadowColor = "#eab308";
          ctx.shadowBlur = 12;

          // Central lotus-flame golden crown spire (peaks at y = -80)
          ctx.beginPath();
          ctx.moveTo(-17, -42);
          ctx.quadraticCurveTo(-8, -50, -5, -62);
          ctx.quadraticCurveTo(-2, -73, 0, -80);
          ctx.quadraticCurveTo(2, -73, 5, -62);
          ctx.quadraticCurveTo(8, -50, 17, -42);
          ctx.quadraticCurveTo(0, -47, -17, -42);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Twin sweeping curved golden phoenix-plume crests (双凤翎)
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.scale(side, 1);
            ctx.beginPath();
            ctx.moveTo(7, -48);
            ctx.bezierCurveTo(18, -56, 30, -64, 37, -77);
            ctx.bezierCurveTo(32, -62, 23, -50, 13, -43);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Secondary delicate plume feather
            ctx.beginPath();
            ctx.moveTo(12, -45);
            ctx.bezierCurveTo(24, -48, 34, -54, 42, -62);
            ctx.bezierCurveTo(32, -50, 22, -42, 14, -39);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          // Glowing white-gold upturned phoenix eyes + trailing electric eye-wisps + brow seal
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = "#fef08a";
          ctx.shadowBlur = 14;
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.scale(side, 1);
            ctx.beginPath();
            ctx.moveTo(3.5, -29.5);
            ctx.quadraticCurveTo(8.5, -34, 14, -32.2);
            ctx.quadraticCurveTo(8.5, -28.8, 3.5, -29.5);
            ctx.closePath();
            ctx.fill();

            // Luminous eye-corner light flare
            ctx.strokeStyle = "rgba(254, 249, 195, 0.82)";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(13, -32.2);
            ctx.quadraticCurveTo(19, -34, 24, -37.5);
            ctx.stroke();
            ctx.restore();
          }
          drawStar4(ctx, 0, -40, 3.6, 0, "#ffffff");
          ctx.restore();

          // --- 2F. Celestial Silk Ribbon Scarf — Front Swirling Tails ---
          drawSilkRibbon(-1, true);
          drawSilkRibbon(1, true);

          // --- 2G. Giant Golden Crescent Polearm Glaive (阵刀·石火梦身) ---
          ctx.save();
          ctx.translate(40, 4);
          if (age >= 0.62 && age <= 0.90) {
            // Sweeping motion-blur blade afterimages during thunder cleave
            const trailOffsets = [-0.52, -0.32, -0.15];
            for (let t = 0; t < trailOffsets.length; t++) {
              const ghostAng = glaiveAngle + trailOffsets[t];
              if (ghostAng < 0.56) continue;
              ctx.save();
              ctx.rotate(ghostAng);
              drawCelestialGlaive(ctx, 0.16 + t * 0.12, true);
              ctx.restore();
            }
          }
          ctx.rotate(glaiveAngle);
          drawCelestialGlaive(ctx, 1.0, false);
          ctx.restore();

          ctx.restore(); // end Lightning-Lord transform

          // 3) Branching golden-white lightning arcs crackling from sky/halo to target (0.30..1.12)
          if (age >= 0.30 && age < 1.12) {
            const boltAlpha = age > 0.84 ? 1 - (age - 0.84) / 0.28 : 1;
            ctx.save();
            ctx.globalAlpha = boltAlpha;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            bolts.forEach((pts, idx) => {
              const isMain = idx % 2 === 0;
              ctx.strokeStyle = "rgba(120, 53, 15, 0.40)";
              ctx.lineWidth = isMain ? 9.5 : 5.2;
              strokePolyline(ctx, pts);
              ctx.strokeStyle = "#facc15";
              ctx.shadowColor = "#f59e0b";
              ctx.shadowBlur = 14;
              ctx.lineWidth = isMain ? 5.6 : 3.0;
              strokePolyline(ctx, pts);
              ctx.shadowBlur = 0;
              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = isMain ? 2.2 : 1.2;
              strokePolyline(ctx, pts);
            });
            ctx.restore();
          }

          // 4) Rich Multi-Layered Golden-White Curved Crescent Lightning Slash Arc across dst (0.66..1.38)
          if (age >= 0.66 && age < 1.38) {
            const ct = clamp((age - 0.66) / 0.72, 0, 1);
            const extend = easeOutQuart(clamp(ct / 0.20, 0, 1));
            const fade = ct > 0.20 ? 1 - (ct - 0.20) / 0.80 : 1;
            const span = 162 * extend;

            // Curved crescent slash sweeping diagonally from upper-right to lower-left across dst
            const sx = Math.min(this.width - 8, dst.x + span * 0.84);
            const sy = Math.max(8, dst.y - span * 0.62);
            const ex = Math.max(8, dst.x - span * 0.84);
            const ey = Math.min(this.height - 8, dst.y + span * 0.62);
            const thickness = lerp(34, 4, ct);

            const drawCrescentWave = (outerPull, innerPull, fillStyle, shadowCol, shadowB) => {
              ctx.save();
              ctx.fillStyle = fillStyle;
              if (shadowCol) {
                ctx.shadowColor = shadowCol;
                ctx.shadowBlur = shadowB || 0;
              }
              ctx.beginPath();
              ctx.moveTo(sx, sy);
              ctx.quadraticCurveTo(dst.x + outerPull * 0.62, dst.y + outerPull * 0.78, ex, ey);
              ctx.quadraticCurveTo(dst.x + innerPull * 0.62, dst.y + innerPull * 0.78, sx, sy);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            };

            ctx.save();
            ctx.globalAlpha = fade;

            // Layer 1: Dark amber-obsidian contrast under-glow
            drawCrescentWave(thickness * 1.42, -thickness * 0.42, "rgba(69, 26, 3, 0.46)", null, 0);
            // Layer 2: Wide electric amber-gold wave
            drawCrescentWave(thickness * 1.12, -thickness * 0.16, "#f59e0b", "#f59e0b", 26);
            // Layer 3: Radiant golden slash body
            drawCrescentWave(thickness * 0.82, thickness * 0.04, "#facc15", "#fef08a", 16);
            // Layer 4: Blinding white-gold razor core
            drawCrescentWave(thickness * 0.48, thickness * 0.14, "#ffffff", "#ffffff", 8);

            // Secondary leading golden-white shock filament arc
            ctx.strokeStyle = "#fef9c3";
            ctx.lineWidth = lerp(3.4, 0.8, ct);
            ctx.shadowColor = "#facc15";
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(dst.x + thickness * 1.25 * 0.62, dst.y + thickness * 1.25 * 0.78, ex, ey);
            ctx.stroke();

            // Crisp branching electric arcs crackling right along the slash wave
            if (ct < 0.75) {
              ctx.save();
              ctx.globalAlpha = fade * (1 - ct / 0.75) * 0.95;
              ctx.lineCap = "round";
              ctx.lineJoin = "round";
              slashBolts.forEach((pts, idx) => {
                const isMain = idx % 2 === 0;
                ctx.strokeStyle = "#facc15";
                ctx.shadowColor = "#f59e0b";
                ctx.shadowBlur = 10;
                ctx.lineWidth = isMain ? 4.2 : 2.2;
                strokePolyline(ctx, pts);
                ctx.shadowBlur = 0;
                ctx.strokeStyle = "#ffffff";
                ctx.lineWidth = isMain ? 1.8 : 0.9;
                strokePolyline(ctx, pts);
              });
              ctx.restore();
            }

            // Double concentric golden impact shockwave rings + 4-point star flare at dst
            const rr1 = lerp(18, 126, easeOutQuart(ct));
            const rr2 = lerp(10, 86, easeOutQuart(ct));
            ctx.shadowColor = "#f59e0b";
            ctx.shadowBlur = 12;
            ctx.strokeStyle = "#fef08a";
            ctx.lineWidth = lerp(4.5, 0.9, ct);
            ctx.beginPath();
            ctx.arc(dst.x, dst.y, rr1, 0, TAU);
            ctx.stroke();

            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = lerp(2.4, 0.5, ct);
            ctx.beginPath();
            ctx.arc(dst.x, dst.y, rr2, 0, TAU);
            ctx.stroke();

            if (ct < 0.42) {
              const starFade = 1 - ct / 0.42;
              ctx.globalAlpha = starFade * 0.95;
              drawStar4(ctx, dst.x, dst.y, lerp(16, 56, easeOutQuart(ct / 0.42)), ct * 1.4, "#ffffff", "#fef08a");
            }
            ctx.restore();
          }
        }
      });
    }

    /* ========================================================================
     * 5. SPARKLE (花火) — FOX MASK & ELATION MAGIC RIBBON
     * ======================================================================== */

    playSparkleMagic(fromEl, toEl) {
      this._ensureAttached();
      const src = this._pt(fromEl, 0.78, 0.22);
      const dst = this._pt(toEl, 0.28, 0.72);
      const midX = (src.x + dst.x) * 0.5 + (src.y - dst.y) * 0.24;
      const midY = (src.y + dst.y) * 0.5 - Math.abs(dst.x - src.x) * 0.22 - 42;

      const bezier = (u) => {
        const inv = 1 - u;
        return {
          x: inv * inv * src.x + 2 * inv * u * midX + u * u * dst.x,
          y: inv * inv * src.y + 2 * inv * u * midY + u * u * dst.y
        };
      };

      let trailAccum = 0;
      let arrived = false;
      this._addEffect({
        duration: 1.48,
        update: (dt, p, age) => {
          // Spawn tumbling mini playing cards, confetti & diamond sparkles along ribbon
          if (age >= 0.16 && age <= 0.88) {
            trailAccum += dt;
            if (trailAccum > 0.026) {
              trailAccum = 0;
              const u = clamp((age - 0.16) / 0.68, 0, 1);
              const pos = bezier(u);
              const roll = Math.random();
              if (roll < 0.34) {
                this._addParticle({
                  x: pos.x + rand(-14, 14),
                  y: pos.y + rand(-14, 14),
                  vx: rand(-65, 65),
                  vy: rand(-80, 30),
                  ay: 210,
                  size: rand(8, 12),
                  sizeEnd: 6,
                  life: rand(0.55, 0.92),
                  shape: "miniCard",
                  suit: pick(["♥", "♦", "♠", "♣"]),
                  vrot: rand(-6, 6),
                  spin3d: rand(7, 13)
                });
              } else if (roll < 0.72) {
                this._addParticle({
                  x: pos.x + rand(-16, 16),
                  y: pos.y + rand(-16, 16),
                  vx: rand(-90, 90),
                  vy: rand(-90, 40),
                  ay: 185,
                  size: rand(7, 12),
                  sizeEnd: 4,
                  life: rand(0.5, 0.88),
                  color: pick(["#f43f5e", "#fbbf24", "#ec4899", "#38bdf8", "#e879f9"]),
                  shape: "confetti",
                  vrot: rand(-9, 9),
                  spin3d: rand(8, 14)
                });
              } else {
                this._addParticle({
                  x: pos.x + rand(-18, 18),
                  y: pos.y + rand(-18, 18),
                  vx: rand(-45, 45),
                  vy: rand(-45, 45),
                  size: rand(6, 12),
                  sizeEnd: 0,
                  life: rand(0.38, 0.68),
                  color: pick(["#fef08a", "#f472b6", "#ffffff"]),
                  shape: "star",
                  vrot: rand(-5, 5)
                });
              }
            }
          }

          if (!arrived && age >= 0.78) {
            arrived = true;
            // Festive starburst of stars, confetti & cards at target
            for (let i = 0; i < 28; i++) {
              const a = (i / 28) * TAU + rand(-0.12, 0.12);
              const spd = rand(80, 250);
              this._addParticle({
                x: dst.x,
                y: dst.y,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd - 35,
                ay: 190,
                drag: 0.95,
                size: rand(7, 13),
                sizeEnd: 3,
                life: rand(0.55, 0.92),
                color: pick(["#f43f5e", "#fbbf24", "#f472b6", "#e879f9", "#fef08a"]),
                shape: i % 4 === 0 ? "miniCard" : (i % 2 === 0 ? "star" : "confetti"),
                suit: pick(["♥", "♦", "♠", "♣"]),
                vrot: rand(-7, 7)
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          // 1) Spinning Crimson-White Sparkle Fox Mask at fromEl
          if (age < 0.76) {
            const mt = clamp(age / 0.24, 0, 1);
            const mf = age > 0.52 ? 1 - (age - 0.52) / 0.24 : 1;
            const scale = lerp(12, 34, easeOutBack(mt));
            const rot = lerp(-Math.PI * 0.9, 0.14, easeOutCubic(mt)) + Math.sin(age * 10) * 0.08;
            drawFoxMask(ctx, src.x, src.y - 12, scale, rot, mf);
          }

          // 2) Playful swirling magenta-gold ribbon arc from fromEl -> toEl
          if (age >= 0.14 && age < 1.15) {
            const head = clamp((age - 0.14) / 0.66, 0, 1);
            const tail = clamp((age - 0.42) / 0.68, 0, 1);
            if (head > tail) {
              const pts = [];
              const steps = 28;
              for (let s = 0; s <= steps; s++) {
                const u = lerp(tail, head, s / steps);
                const pt = bezier(u);
                const wave = Math.sin(u * 14 - age * 16) * 10 * Math.sin(u * Math.PI);
                pts.push({ x: pt.x + wave, y: pt.y - wave * 0.5 });
              }
              ctx.save();
              ctx.lineCap = "round";
              ctx.strokeStyle = "#f43f5e";
              ctx.shadowColor = "#ec4899";
              ctx.shadowBlur = 14;
              ctx.lineWidth = 8.5;
              strokePolyline(ctx, pts);
              ctx.shadowBlur = 0;
              ctx.strokeStyle = "#fef08a";
              ctx.lineWidth = 3.2;
              strokePolyline(ctx, pts);
              ctx.restore();
            }
          }

          // 3) Swirling magenta-gold theatrical spotlight rings around toEl
          if (age >= 0.76) {
            const rt = clamp((age - 0.76) / 0.70, 0, 1);
            const fade = 1 - rt;
            ctx.save();
            ctx.translate(dst.x, dst.y);
            ctx.globalAlpha = fade * 0.92;
            const r1 = lerp(24, 108, easeOutQuart(rt));
            const r2 = lerp(16, 86, easeOutCubic(rt));

            ctx.rotate(rt * 3.2);
            ctx.strokeStyle = "#ec4899";
            ctx.lineWidth = lerp(5.5, 1.2, rt);
            ctx.setLineDash([18, 10]);
            ctx.beginPath();
            ctx.arc(0, 0, r1, 0, TAU);
            ctx.stroke();

            ctx.rotate(-rt * 6.2);
            ctx.strokeStyle = "#fbbf24";
            ctx.lineWidth = lerp(4, 1, rt);
            ctx.setLineDash([10, 10]);
            ctx.beginPath();
            ctx.arc(0, 0, r2, 0, TAU);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
        }
      });
    }

    /* ========================================================================
     * 6. MARCH 7TH (三月七) — SIX-PHASED ICE (六相冰) CRYSTAL PRISM
     * ======================================================================== */

    playMarchIce(fromEl, toEl) {
      this._ensureAttached();
      const src = this._pt(fromEl, 0.82, 0.52);
      const dst = this._pt(toEl, 0.24, 0.74);
      let bloomed = false;
      let moteAccum = 0;

      this._addEffect({
        duration: 1.52,
        update: (dt, p, age) => {
          // Crystalline trail from caster to target
          if (age < 0.34) {
            moteAccum += dt;
            if (moteAccum > 0.025) {
              moteAccum = 0;
              const u = age / 0.34;
              const x = lerp(src.x, dst.x, u);
              const y = lerp(src.y, dst.y, u) - Math.sin(u * Math.PI) * 46;
              this._addParticle({
                x: x + rand(-8, 8),
                y: y + rand(-8, 8),
                vx: rand(-30, 30),
                vy: rand(-40, 10),
                size: rand(5, 10),
                life: rand(0.35, 0.6),
                color: pick(["#67e8f9", "#f9a8d4", "#ffffff"]),
                shape: "diamond"
              });
            }
          }
          if (!bloomed && age >= 0.30) {
            bloomed = true;
            // Sparkling cyan-blue & cherry-pink light refraction shards + rising frost motes
            for (let i = 0; i < 24; i++) {
              const a = (i / 24) * TAU;
              const isMote = i % 2 === 0;
              this._addParticle({
                x: dst.x + Math.cos(a) * rand(14, 52),
                y: dst.y + Math.sin(a) * rand(14, 48),
                vx: Math.cos(a) * (isMote ? rand(12, 42) : rand(65, 165)),
                vy: isMote ? rand(-85, -35) : Math.sin(a) * rand(65, 155),
                drag: 0.96,
                size: isMote ? rand(5, 9) : rand(7, 13),
                sizeEnd: 1,
                life: rand(0.65, 1.15),
                color: pick(["#67e8f9", "#38bdf8", "#f9a8d4", "#f472b6", "#ffffff"]),
                shape: isMote ? "star" : "shard",
                vrot: rand(-4, 4)
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          // Swift icy ribbon arc
          if (age < 0.44) {
            const u = clamp(age / 0.34, 0, 1);
            const pts = [];
            for (let s = 0; s <= 18; s++) {
              const t = (s / 18) * u;
              pts.push({
                x: lerp(src.x, dst.x, t),
                y: lerp(src.y, dst.y, t) - Math.sin(t * Math.PI) * 46
              });
            }
            ctx.save();
            ctx.globalAlpha = 1 - clamp((age - 0.24) / 0.2, 0, 1);
            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 6;
            ctx.shadowColor = "#67e8f9";
            ctx.shadowBlur = 12;
            strokePolyline(ctx, pts);
            ctx.shadowBlur = 0;
            ctx.strokeStyle = "#fdf2f8";
            ctx.lineWidth = 2.4;
            strokePolyline(ctx, pts);
            ctx.restore();
          }

          // Six-Phased Ice hexagonal crystal prism + 6-petal frost flower around target
          if (age >= 0.26) {
            const bt = clamp((age - 0.26) / 1.24, 0, 1);
            const open = easeOutBack(clamp(bt / 0.28, 0, 1));
            const fade = bt > 0.65 ? 1 - (bt - 0.65) / 0.35 : 1;
            const r = 68 * open;

            ctx.save();
            ctx.translate(dst.x, dst.y);
            ctx.globalAlpha = fade * 0.94;
            ctx.rotate(bt * 0.65);

            // Outer translucent hexagonal prism with cyan/cherry-pink iridescent gradient
            const prismGrad = ctx.createLinearGradient(-r, -r, r, r);
            prismGrad.addColorStop(0, "rgba(103, 232, 249, 0.48)");
            prismGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.38)");
            prismGrad.addColorStop(0.78, "rgba(249, 168, 212, 0.46)");
            prismGrad.addColorStop(1, "rgba(56, 189, 248, 0.50)");

            drawHexagon(ctx, 0, 0, r, Math.PI / 6);
            ctx.fillStyle = prismGrad;
            ctx.fill();
            ctx.strokeStyle = "#e0f2fe";
            ctx.shadowColor = "#38bdf8";
            ctx.shadowBlur = 14;
            ctx.lineWidth = 2.6;
            ctx.stroke();

            // Inner rotated facet hexagon
            drawHexagon(ctx, 0, 0, r * 0.58, 0);
            ctx.strokeStyle = "rgba(249, 168, 212, 0.9)";
            ctx.lineWidth = 1.8;
            ctx.stroke();

            // 6-petal Six-Phased frost flower crystals
            ctx.shadowBlur = 0;
            for (let i = 0; i < 6; i++) {
              ctx.save();
              ctx.rotate((i * TAU) / 6);
              ctx.beginPath();
              ctx.moveTo(0, -10);
              ctx.lineTo(r * 0.19, -r * 0.56);
              ctx.lineTo(0, -r * 0.96);
              ctx.lineTo(-r * 0.19, -r * 0.56);
              ctx.closePath();
              ctx.fillStyle = i % 2 === 0 ? "rgba(103, 232, 249, 0.65)" : "rgba(249, 168, 212, 0.65)";
              ctx.fill();
              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = 1.5;
              ctx.stroke();

              // Crystalline spoke ridge
              ctx.beginPath();
              ctx.moveTo(0, -10);
              ctx.lineTo(0, -r * 0.94);
              ctx.stroke();
              ctx.restore();
            }

            // Center star glint
            drawStar4(ctx, 0, 0, 16 * open, -bt * 1.4, "#ffffff", "#38bdf8");
            ctx.restore();
          }
        }
      });
    }

    /* ========================================================================
     * 7. FIREFLY SAM TRANSFORM & BOOSTED SAM FIRE-SLASH METEOR
     * ======================================================================== */

    playFireflySamTransform(seatEl) {
      this._ensureAttached();
      const pt = this._pt(seatEl, 0.5, 0.5);
      this._shake(seatEl, 7, 300);
      this._spawnBanner("🔥 焦土强袭 · 萨姆启动", "emerald", pt.x, Math.max(46, pt.top - 16), 1280);

      let sparkAccum = 0;
      this._addEffect({
        duration: 1.52,
        update: (dt, p, age) => {
          if (age < 1.05) {
            sparkAccum += dt;
            if (sparkAccum > 0.022) {
              sparkAccum = 0;
              const ang = rand(0, TAU);
              const rad = rand(36, 68);
              this._addParticle({
                x: pt.x + Math.cos(ang) * rad,
                y: pt.y + Math.sin(ang) * rad * 0.55 + 16,
                vx: Math.cos(ang) * rand(25, 95),
                vy: rand(-230, -95),
                drag: 0.97,
                size: rand(4, 10),
                sizeEnd: 0,
                life: rand(0.42, 0.85),
                color: pick(["#10b981", "#22d3ee", "#fef08a", "#6ee7b7", "#ffffff"]),
                shape: Math.random() < 0.45 ? "spark" : "diamond"
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          // 1) Blazing emerald-cyan thruster ring + upward plasma plumes
          const open = easeOutQuart(clamp(age / 0.34, 0, 1));
          const fade = age > 0.95 ? 1 - clamp((age - 0.95) / 0.57, 0, 1) : 1;

          ctx.save();
          ctx.globalAlpha = fade;

          // Twin upward emerald thruster plumes flanking seat
          [-48, 48].forEach((ox) => {
            const ph = lerp(24, 138, open) * (0.85 + Math.sin(age * 36 + ox) * 0.15);
            const g = ctx.createLinearGradient(pt.x + ox, pt.y + 42, pt.x + ox, pt.y + 42 - ph);
            g.addColorStop(0, "rgba(254, 240, 138, 0.92)");
            g.addColorStop(0.35, "rgba(16, 185, 129, 0.72)");
            g.addColorStop(0.75, "rgba(34, 211, 238, 0.32)");
            g.addColorStop(1, "rgba(34, 211, 238, 0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(pt.x + ox - 18, pt.y + 42);
            ctx.quadraticCurveTo(pt.x + ox, pt.y + 42 - ph * 1.15, pt.x + ox + 18, pt.y + 42);
            ctx.closePath();
            ctx.fill();
          });

          // Expanding emerald-cyan thruster rings
          const r1 = lerp(26, 98, open);
          ctx.strokeStyle = "#10b981";
          ctx.shadowColor = "#22d3ee";
          ctx.shadowBlur = 18;
          ctx.lineWidth = lerp(8, 2, p);
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y + 22, r1, r1 * 0.44, 0, 0, TAU);
          ctx.stroke();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = "#fef08a";
          ctx.lineWidth = lerp(3.5, 1, p);
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y + 22, r1 * 0.84, r1 * 0.36, 0, 0, TAU);
          ctx.stroke();
          ctx.restore();

          // 2) Diagonal mecha-visor optical slash flash sweeping across seatEl
          if (age >= 0.22 && age < 0.86) {
            const vt = (age - 0.22) / 0.64;
            const ext = easeOutCubic(clamp(vt / 0.28, 0, 1));
            const vFade = vt > 0.26 ? 1 - (vt - 0.26) / 0.74 : 1;
            const len = 128 * ext;
            ctx.save();
            ctx.globalAlpha = vFade;
            ctx.lineCap = "round";
            ctx.strokeStyle = "#10b981";
            ctx.shadowColor = "#22d3ee";
            ctx.shadowBlur = 20;
            ctx.lineWidth = lerp(18, 2, vt);
            ctx.beginPath();
            ctx.moveTo(pt.x - len * 0.88, pt.y + len * 0.38);
            ctx.lineTo(pt.x + len * 0.88, pt.y - len * 0.38);
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.strokeStyle = "#fef9c3";
            ctx.lineWidth = lerp(7, 1, vt);
            ctx.beginPath();
            ctx.moveTo(pt.x - len * 0.88, pt.y + len * 0.38);
            ctx.lineTo(pt.x + len * 0.88, pt.y - len * 0.38);
            ctx.stroke();
            ctx.restore();
          }
        }
      });
    }

    playSamFireSlash(fromEl, toEl) {
      this._ensureAttached();
      const src = this._pt(fromEl, 0.24, 0.72);
      const dst = this._pt(toEl, 0.5, 0.22);
      let impacted = false;
      let trailAccum = 0;

      this._addEffect({
        duration: 1.24,
        update: (dt, p, age) => {
          if (age < 0.36) {
            trailAccum += dt;
            if (trailAccum > 0.018) {
              trailAccum = 0;
              const u = easeInCubic(age / 0.36);
              const mx = lerp(src.x, dst.x, u);
              const my = lerp(src.y, dst.y, u);
              this._addParticle({
                x: mx + rand(-10, 10),
                y: my + rand(-10, 10),
                vx: rand(-55, 55),
                vy: rand(-55, 55),
                size: rand(6, 13),
                life: rand(0.28, 0.52),
                color: pick(["#10b981", "#22d3ee", "#fb923c", "#fef08a"]),
                shape: "diamond"
              });
            }
          }
          if (!impacted && age >= 0.36) {
            impacted = true;
            this._shake(toEl, 11, 340);
            this._shake(this.container, 6, 240);
            for (let i = 0; i < 34; i++) {
              const a = rand(0, TAU);
              const spd = rand(110, 350);
              this._addParticle({
                x: dst.x,
                y: dst.y,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                drag: 0.93,
                size: rand(5, 11),
                life: rand(0.42, 0.84),
                color: pick(["#10b981", "#22d3ee", "#fb923c", "#fef08a", "#ffffff"]),
                shape: i % 2 === 0 ? "spark" : "diamond"
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          // Blazing emerald-gold meteor streak
          if (age < 0.42) {
            const u = easeInCubic(clamp(age / 0.36, 0, 1));
            const tail = Math.max(0, u - 0.38);
            const hx = lerp(src.x, dst.x, u), hy = lerp(src.y, dst.y, u);
            const tx = lerp(src.x, dst.x, tail), ty = lerp(src.y, dst.y, tail);
            ctx.save();
            ctx.lineCap = "round";
            const g = ctx.createLinearGradient(tx, ty, hx, hy);
            g.addColorStop(0, "rgba(16, 185, 129, 0)");
            g.addColorStop(0.55, "#10b981");
            g.addColorStop(0.85, "#fb923c");
            g.addColorStop(1, "#fef9c3");
            ctx.strokeStyle = g;
            ctx.lineWidth = 18;
            ctx.beginPath();
            ctx.moveTo(tx, ty); ctx.lineTo(hx, hy);
            ctx.stroke();

            ctx.fillStyle = "#ffffff";
            ctx.shadowColor = "#10b981";
            ctx.shadowBlur = 22;
            ctx.beginPath();
            ctx.arc(hx, hy, 13, 0, TAU);
            ctx.fill();
            ctx.restore();
          }

          // Scorching Twin-X fire-slash meteor detonation
          if (age >= 0.36) {
            const it = clamp((age - 0.36) / 0.86, 0, 1);
            const ext = easeOutQuart(clamp(it / 0.22, 0, 1));
            const fade = it > 0.2 ? 1 - (it - 0.2) / 0.8 : 1;
            const r = lerp(24, 132, easeOutQuart(it));

            ctx.save();
            ctx.globalAlpha = fade;

            // Emerald-orange shockwave
            ctx.strokeStyle = "#10b981";
            ctx.shadowColor = "#22d3ee";
            ctx.shadowBlur = 18;
            ctx.lineWidth = lerp(8, 1.2, it);
            ctx.beginPath();
            ctx.arc(dst.x, dst.y, r, 0, TAU);
            ctx.stroke();

            // Twin crossed scorching slashes
            const sl = 115 * ext;
            [[-1, -0.82, 1, 0.82], [1, -0.78, -1, 0.78]].forEach(([ax, ay, bx, by]) => {
              ctx.strokeStyle = "#fb923c";
              ctx.shadowColor = "#10b981";
              ctx.shadowBlur = 20;
              ctx.lineWidth = lerp(20, 2.5, it);
              ctx.lineCap = "round";
              ctx.beginPath();
              ctx.moveTo(dst.x + ax * sl, dst.y + ay * sl);
              ctx.lineTo(dst.x + bx * sl, dst.y + by * sl);
              ctx.stroke();

              ctx.shadowBlur = 0;
              ctx.strokeStyle = "#fef9c3";
              ctx.lineWidth = lerp(8, 1, it);
              ctx.beginPath();
              ctx.moveTo(dst.x + ax * sl, dst.y + ay * sl);
              ctx.lineTo(dst.x + bx * sl, dst.y + by * sl);
              ctx.stroke();
            });
            ctx.restore();
          }
        }
      });
    }

    /* ========================================================================
     * 8. SILVER WOLF LV.999 BOSS AWAKEN & BOSS CHEAT OVERLAYS
     * ======================================================================== */

    playSilverWolfBossAwaken(bossSeatEl) {
      this._ensureAttached();
      const bossPt = this._pt(bossSeatEl, 0.5, 0.20);

      const commands = [
        "> HACK_ENGINE v9.99 ATTACHED",
        "> silverwolf.LV = 999",
        "> HP_REGEN = FULL_EVERY_TURN",
        "> DRAW_BONUS = +3",
        "> BAN_RULE = HEART_ONLY",
        "> [OVERRIDE SUCCESS]"
      ];

      // Translucent retro-cyber dark terminal overlay
      const term = document.createElement("div");
      term.className = "hsr-sw-terminal";
      term.innerHTML = `
        <div class="hsr-sw-term-bar">
          <span>ROOT://AETHER_EDIT_v9.99</span>
          <span class="hsr-sw-term-dots">
            <i style="background:#f43f5e"></i>
            <i style="background:#fbbf24"></i>
            <i style="background:#4ade80"></i>
          </span>
        </div>
        <div class="hsr-sw-term-body"></div>
      `;
      const bodyEl = term.querySelector(".hsr-sw-term-body");
      this.domLayer.appendChild(term);

      if (term.animate) {
        term.animate(
          [
            { opacity: 0, transform: "translate(-50%, -50%) scale(0.92, 0.14)" },
            { opacity: 1, transform: "translate(-50%, -50%) scale(1.02, 1.02)", offset: 0.08 },
            { opacity: 1, transform: "translate(-50%, -50%) scale(1, 1)", offset: 0.84 },
            { opacity: 0, transform: "translate(-50%, -50%) scale(1.06, 0.08)" }
          ],
          { duration: 2220, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
        );
      }

      // Soft crisp 8-bit terminal keypress tick (respects HSR_SFX mute & voice-duck)
      const playTerminalKeyTick = (isFinalLine) => {
        try {
          const sfx = global.HSR_SFX;
          if (!sfx) return;
          if (typeof sfx.isEnabled === "function" && !sfx.isEnabled()) return;
          if (typeof sfx._tone === "function") {
            sfx._tone({
              freq: isFinalLine ? 1318 : 840 + Math.floor(Math.random() * 220),
              freqEnd: isFinalLine ? 1760 : 660,
              dur: isFinalLine ? 0.068 : 0.026,
              type: "square",
              gain: isFinalLine ? 0.052 : 0.030,
              attack: 0.002,
              filterFreq: 3100
            });
          } else if (typeof sfx.cardHover === "function") {
            sfx.cardHover();
          }
        } catch (_) {}
      };

      // Rapid line-by-line command typing
      const lineTimers = [];
      commands.forEach((txt, idx) => {
        const isFinal = idx === commands.length - 1;
        const tId = setTimeout(() => {
          playTerminalKeyTick(isFinal);
          const prevCur = bodyEl.querySelector(".hsr-sw-cursor");
          if (prevCur) prevCur.remove();
          const line = document.createElement("div");
          line.className = "hsr-sw-term-line" + (isFinal ? " ok" : "");
          const span = document.createElement("span");
          const cur = document.createElement("span");
          cur.className = "hsr-sw-cursor";
          line.appendChild(span);
          line.appendChild(cur);
          bodyEl.appendChild(line);

          let c = 0;
          const stepMs = isFinal ? 14 : 9;
          const typer = setInterval(() => {
            c = Math.min(txt.length, c + 2);
            span.textContent = txt.slice(0, c);
            if (c === 10) playTerminalKeyTick(false);
            if (c >= txt.length) clearInterval(typer);
          }, stepMs);
          lineTimers.push(typer);
        }, 120 + idx * 215);
        lineTimers.push(tId);
      });

      setTimeout(() => {
        lineTimers.forEach((id) => { clearTimeout(id); clearInterval(id); });
        if (term.parentNode) term.parentNode.removeChild(term);
      }, 2280);

      // Canvas RGB chromatic glitch tear + Boss Seat pixel explosion at climax
      let exploded = false;
      this._addEffect({
        duration: 2.25,
        update: (dt, p, age) => {
          if (!exploded && age >= 1.42) {
            exploded = true;
            this._shake(this.container, 10, 380);
            this._shake(bossSeatEl, 12, 420);
            for (let i = 0; i < 48; i++) {
              const a = (i / 48) * TAU + rand(-0.15, 0.15);
              const spd = rand(120, 440);
              this._addParticle({
                x: bossPt.x + rand(-24, 24),
                y: bossPt.y + rand(-24, 24),
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                drag: 0.94,
                size: rand(7, 16),
                sizeEnd: 2,
                life: rand(0.52, 0.92),
                color: pick(["#22d3ee", "#f43f5e", "#a855f7", "#4ade80", "#fef08a"]),
                shape: "square",
                vrot: rand(-6, 6)
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          const fade = age > 1.85 ? 1 - clamp((age - 1.85) / 0.4, 0, 1) : 1;
          ctx.save();
          ctx.globalAlpha = fade;

          // Subtle cyber grid flash
          ctx.fillStyle = "rgba(15, 8, 36, 0.24)";
          ctx.fillRect(0, 0, this.width, this.height);

          // Horizontal RGB chromatic glitch tear bars
          const sliceCount = age >= 1.38 && age < 1.72 ? 12 : 6;
          for (let i = 0; i < sliceCount; i++) {
            const sy = rand(0, this.height);
            const sh = rand(3, 15);
            const sx = rand(-24, this.width * 0.45);
            const sw = rand(this.width * 0.25, this.width * 0.85);
            ctx.fillStyle = i % 3 === 0
              ? "rgba(34, 211, 238, 0.34)"
              : (i % 3 === 1 ? "rgba(244, 63, 94, 0.32)" : "rgba(168, 85, 247, 0.28)");
            ctx.fillRect(sx, sy, sw, sh);
          }

          // Neon shockwave exploding from bossSeatEl at t >= 1.42s
          if (age >= 1.42) {
            const et = clamp((age - 1.42) / 0.78, 0, 1);
            const r1 = lerp(22, Math.max(this.width, this.height) * 0.62, easeOutQuart(et));
            const r2 = lerp(12, Math.max(this.width, this.height) * 0.44, easeOutCubic(et));
            ctx.globalAlpha = (1 - et) * 0.92;

            ctx.strokeStyle = "#22d3ee";
            ctx.lineWidth = lerp(9, 1.5, et);
            ctx.beginPath();
            ctx.arc(bossPt.x - 4, bossPt.y, r1, 0, TAU);
            ctx.stroke();

            ctx.strokeStyle = "#f43f5e";
            ctx.lineWidth = lerp(7, 1.2, et);
            ctx.beginPath();
            ctx.arc(bossPt.x + 4, bossPt.y, r2, 0, TAU);
            ctx.stroke();
          }
          ctx.restore();
        }
      });
    }

    playBossCheatOverlay(bossSeatEl, kind, detail) {
      this._ensureAttached();
      const bossPt = this._pt(bossSeatEl, 0.5, 0.20);

      if (kind === "heal") {
        const hud = document.createElement("div");
        hud.className = "hsr-cheat-hud";
        hud.style.left = `${bossPt.x}px`;
        hud.style.top = `${bossPt.y - 10}px`;
        hud.innerHTML = `
          <div class="hsr-cheat-badge">${(detail && detail.text) || "[CHEAT] HP → MAX"}</div>
          <div class="hsr-cheat-bar-track"><div class="hsr-cheat-bar-fill"></div></div>
        `;
        this.domLayer.appendChild(hud);
        const fill = hud.querySelector(".hsr-cheat-bar-fill");
        requestAnimationFrame(() => {
          requestAnimationFrame(() => { if (fill) fill.style.width = "100%"; });
        });
        if (hud.animate) {
          hud.animate(
            [
              { opacity: 0, transform: "translate(-50%, -20%) scale(0.82)" },
              { opacity: 1, transform: "translate(-50%, -50%) scale(1.04)", offset: 0.14 },
              { opacity: 1, transform: "translate(-50%, -52%) scale(1)", offset: 0.80 },
              { opacity: 0, transform: "translate(-50%, -74%) scale(0.92)" }
            ],
            { duration: 1320, fill: "forwards" }
          );
        }
        setTimeout(() => { if (hud.parentNode) hud.parentNode.removeChild(hud); }, 1360);

        for (let i = 0; i < 20; i++) {
          this._addParticle({
            x: bossPt.x + rand(-56, 56),
            y: bossPt.y + rand(-24, 34),
            vx: rand(-25, 25),
            vy: rand(-120, -45),
            size: rand(5, 10),
            life: rand(0.55, 0.95),
            color: pick(["#4ade80", "#22d3ee", "#fef08a"]),
            shape: "square"
          });
        }
        return;
      }

      if (kind === "draw") {
        const hud = document.createElement("div");
        hud.className = "hsr-cheat-hud draw";
        hud.style.left = `${bossPt.x}px`;
        hud.style.top = `${bossPt.y - 16}px`;
        hud.innerHTML = `<div class="hsr-cheat-badge">${(detail && detail.text) || "[CHEAT] DRAW +3"}</div>`;
        this.domLayer.appendChild(hud);
        if (hud.animate) {
          hud.animate(
            [
              { opacity: 0, transform: "translate(-50%, -18%) scale(0.76)" },
              { opacity: 1, transform: "translate(-50%, -52%) scale(1.08)", offset: 0.18 },
              { opacity: 1, transform: "translate(-50%, -56%) scale(1)", offset: 0.78 },
              { opacity: 0, transform: "translate(-50%, -80%) scale(0.9)" }
            ],
            { duration: 1180, fill: "forwards" }
          );
        }
        setTimeout(() => { if (hud.parentNode) hud.parentNode.removeChild(hud); }, 1220);

        for (let i = 0; i < 22; i++) {
          const a = rand(0, TAU);
          const spd = rand(60, 210);
          this._addParticle({
            x: bossPt.x,
            y: bossPt.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd - 30,
            drag: 0.94,
            size: rand(6, 11),
            life: rand(0.45, 0.85),
            color: pick(["#22d3ee", "#f43f5e", "#e879f9", "#ffffff"]),
            shape: i < 5 ? "miniCard" : "square",
            suit: pick(["♥", "♠", "♦", "♣"])
          });
        }
        return;
      }

      if (kind === "ban_judge") {
        const isHeart = !!(detail && detail.isHeart);
        const cx = this.width * 0.5, cy = this.height * 0.46;

        const box = document.createElement("div");
        box.className = "hsr-ban-judge";
        box.innerHTML = `
          <div class="hsr-ban-title">⚡ 封号判定中…</div>
          <div class="hsr-ban-slot">♠</div>
          <div class="hsr-ban-result">CHECKING SUIT…</div>
        `;
        this.domLayer.appendChild(box);
        const slotEl = box.querySelector(".hsr-ban-slot");
        const resEl = box.querySelector(".hsr-ban-result");
        const titleEl = box.querySelector(".hsr-ban-title");

        const suits = ["♠", "♥", "♣", "♦"];
        const suitColors = { "♥": "#fb7185", "♦": "#f87171", "♠": "#c4b5fd", "♣": "#93c5fd" };
        let tick = 0;
        const spinId = setInterval(() => {
          tick++;
          const s = suits[tick % 4];
          slotEl.textContent = s;
          slotEl.style.color = suitColors[s];
        }, 62);

        if (box.animate) {
          box.animate(
            [
              { opacity: 0, transform: "translate(-50%, -50%) scale(0.82)" },
              { opacity: 1, transform: "translate(-50%, -50%) scale(1.03)", offset: 0.12 },
              { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.86 },
              { opacity: 0, transform: "translate(-50%, -50%) scale(0.9)" }
            ],
            { duration: 1920, fill: "forwards" }
          );
        }

        // Lock-in result at 820ms
        setTimeout(() => {
          clearInterval(spinId);
          if (isHeart) {
            slotEl.textContent = "♥";
            box.classList.add("win-ban");
            titleEl.textContent = "BAN_RULE :: MATCHED";
            resEl.textContent = "♥ 红桃 · 封号成功！";
            this._shake(this.container, 9, 340);
            this._shake(bossSeatEl, 13, 420);

            // Exploding glitch-dissolve pixels from center & bossSeat
            [bossPt, { x: cx, y: cy }].forEach((orig) => {
              for (let i = 0; i < 24; i++) {
                const a = rand(0, TAU);
                const spd = rand(110, 340);
                this._addParticle({
                  x: orig.x + rand(-24, 24),
                  y: orig.y + rand(-24, 24),
                  vx: Math.cos(a) * spd,
                  vy: Math.sin(a) * spd,
                  drag: 0.94,
                  size: rand(7, 15),
                  sizeEnd: 1,
                  life: rand(0.55, 0.95),
                  color: pick(["#fb7185", "#f43f5e", "#22d3ee", "#fef08a", "#ffffff"]),
                  shape: "square",
                  vrot: rand(-8, 8)
                });
              }
            });
          } else {
            slotEl.textContent = "♠";
            box.classList.add("exempt");
            titleEl.textContent = "BAN_RULE :: BYPASSED";
            resEl.textContent = "♠ 判定豁免 · 满血复活！";
            // Neon glitch restore pulse back into bossSeat
            this._addEffect({
              duration: 0.95,
              draw: (ctx, p) => {
                const r = lerp(110, 18, easeOutQuart(p));
                ctx.save();
                ctx.globalAlpha = (1 - p) * 0.95;
                ctx.strokeStyle = "#4ade80";
                ctx.lineWidth = lerp(6, 2, p);
                ctx.beginPath();
                ctx.arc(bossPt.x, bossPt.y, r, 0, TAU);
                ctx.stroke();
                ctx.strokeStyle = "#22d3ee";
                ctx.beginPath();
                ctx.arc(bossPt.x, bossPt.y, r * 0.72, 0, TAU);
                ctx.stroke();
                ctx.restore();
              }
            });
            for (let i = 0; i < 24; i++) {
              const a = rand(0, TAU);
              const rad = rand(45, 95);
              this._addParticle({
                x: bossPt.x + Math.cos(a) * rad,
                y: bossPt.y + Math.sin(a) * rad,
                vx: -Math.cos(a) * rand(85, 165),
                vy: -Math.sin(a) * rand(85, 165),
                drag: 0.96,
                size: rand(6, 11),
                life: rand(0.48, 0.8),
                color: pick(["#4ade80", "#22d3ee", "#a855f7"]),
                shape: "square"
              });
            }
          }
        }, 820);

        setTimeout(() => {
          clearInterval(spinId);
          if (box.parentNode) box.parentNode.removeChild(box);
        }, 1980);
      }
    }

    /* ========================================================================
     * 9. UNIVERSAL COMBAT & CARD VFX
     * ======================================================================== */

    playSlashHit(toEl, isBoosted) {
      this._ensureAttached();
      const dst = this._pt(toEl, 0.5, 0.5);
      const boost = !!isBoosted;
      this._shake(toEl, boost ? 10 : 6, boost ? 320 : 220);

      for (let i = 0; i < (boost ? 28 : 18); i++) {
        const a = rand(0, TAU);
        const spd = rand(90, boost ? 320 : 220);
        this._addParticle({
          x: dst.x + rand(-18, 18),
          y: dst.y + rand(-18, 18),
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          drag: 0.92,
          size: rand(4, boost ? 9 : 7),
          life: rand(0.32, 0.62),
          color: boost ? pick(["#fef08a", "#fb923c", "#f43f5e", "#ffffff"]) : pick(["#f43f5e", "#fda4af", "#ffffff"]),
          shape: "spark"
        });
      }

      this._addEffect({
        duration: boost ? 0.64 : 0.50,
        draw: (ctx, p) => {
          const ext = easeOutQuart(clamp(p / 0.25, 0, 1));
          const fade = p > 0.22 ? 1 - (p - 0.22) / 0.78 : 1;
          const len = (boost ? 122 : 94) * ext;

          ctx.save();
          ctx.globalAlpha = fade;
          ctx.lineCap = "round";

          // Primary razor crescent diagonal slash
          const drawArcSlash = (flip, colOuter, colCore, wOuter) => {
            const sx = dst.x + len * 0.76 * flip, sy = dst.y - len * 0.66;
            const ex = dst.x - len * 0.76 * flip, ey = dst.y + len * 0.66;
            const cx = dst.x + 22 * flip, cy = dst.y - 16;

            ctx.strokeStyle = colOuter;
            ctx.shadowColor = colOuter;
            ctx.shadowBlur = 18;
            ctx.lineWidth = lerp(wOuter, 2, p);
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(cx, cy, ex, ey);
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.strokeStyle = colCore;
            ctx.lineWidth = lerp(wOuter * 0.42, 1, p);
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(cx, cy, ex, ey);
            ctx.stroke();
          };

          drawArcSlash(1, boost ? "#f59e0b" : "#e11d48", "#ffffff", boost ? 22 : 15);
          if (boost) {
            drawArcSlash(-1, "#f43f5e", "#fef08a", 15);
          }

          // Impact ring
          ctx.strokeStyle = boost ? "#fef08a" : "#fda4af";
          ctx.lineWidth = lerp(4, 0.8, p);
          ctx.beginPath();
          ctx.arc(dst.x, dst.y, lerp(14, boost ? 92 : 68, easeOutQuart(p)), 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    playDodgeShield(seatEl) {
      this._ensureAttached();
      const pt = this._pt(seatEl, 0.5, 0.5);

      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        this._addParticle({
          x: pt.x + Math.cos(a) * 44,
          y: pt.y + Math.sin(a) * 44,
          vx: Math.cos(a) * rand(40, 110),
          vy: Math.sin(a) * rand(40, 110),
          size: rand(4, 8),
          life: rand(0.36, 0.62),
          color: pick(["#38bdf8", "#bae6fd", "#ffffff"]),
          shape: "diamond"
        });
      }

      this._addEffect({
        duration: 0.72,
        draw: (ctx, p) => {
          const open = easeOutBack(clamp(p / 0.28, 0, 1));
          const fade = p > 0.42 ? 1 - (p - 0.42) / 0.58 : 1;
          const r = 56 * open;

          ctx.save();
          ctx.globalAlpha = fade;
          drawHexagon(ctx, pt.x, pt.y, r, Math.PI / 6);
          ctx.fillStyle = "rgba(56, 189, 248, 0.24)";
          ctx.fill();
          ctx.strokeStyle = "#38bdf8";
          ctx.shadowColor = "#38bdf8";
          ctx.shadowBlur = 14;
          ctx.lineWidth = 3.2;
          ctx.stroke();

          // Deflect ripple rings
          ctx.shadowBlur = 0;
          ctx.strokeStyle = "#e0f2fe";
          ctx.lineWidth = lerp(3.5, 0.8, p);
          drawHexagon(ctx, pt.x, pt.y, lerp(34, 96, easeOutQuart(p)), Math.PI / 6 + p * 0.35);
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    playHealMotes(seatEl) {
      this._ensureAttached();
      const pt = this._pt(seatEl, 0.5, 0.5);

      for (let i = 0; i < 24; i++) {
        this._addParticle({
          x: pt.x + rand(-54, 54),
          y: pt.y + rand(-10, 48),
          vx: rand(-18, 18),
          vy: rand(-115, -48),
          drag: 0.985,
          size: rand(5, 11),
          sizeEnd: 1,
          life: rand(0.65, 1.15),
          color: pick(["#34d399", "#6ee7b7", "#f9a8d4", "#f472b6", "#fef08a", "#ffffff"]),
          shape: i % 3 === 0 ? "circle" : "star",
          vrot: rand(-3, 3)
        });
      }

      this._addEffect({
        duration: 0.92,
        draw: (ctx, p) => {
          const fade = Math.sin(p * Math.PI);
          ctx.save();
          ctx.globalAlpha = fade * 0.55;
          const g = ctx.createLinearGradient(pt.x, pt.y + 56, pt.x, pt.y - 78);
          g.addColorStop(0, "rgba(52, 211, 153, 0)");
          g.addColorStop(0.4, "rgba(52, 211, 153, 0.52)");
          g.addColorStop(0.75, "rgba(249, 168, 212, 0.42)");
          g.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = g;
          ctx.fillRect(pt.x - 46, pt.y - 78, 92, 134);
          ctx.restore();
        }
      });
    }

    playAlcoholAura(seatEl) {
      this._ensureAttached();
      const pt = this._pt(seatEl, 0.5, 0.5);
      let bubbleAccum = 0;

      this._addEffect({
        duration: 1.12,
        update: (dt, p, age) => {
          if (age < 0.85) {
            bubbleAccum += dt;
            if (bubbleAccum > 0.032) {
              bubbleAccum = 0;
              this._addParticle({
                x: pt.x + rand(-52, 52),
                y: pt.y + rand(12, 52),
                vx: rand(-24, 24),
                vy: rand(-130, -68),
                drag: 0.99,
                size: rand(5, 13),
                sizeEnd: rand(3, 8),
                life: rand(0.55, 0.95),
                color: pick(["rgba(251, 191, 36, 0.65)", "rgba(245, 158, 11, 0.72)", "rgba(254, 240, 138, 0.65)"]),
                shape: "bubble"
              });
            }
          }
        },
        draw: (ctx, p) => {
          const fade = Math.sin(p * Math.PI);
          ctx.save();
          ctx.globalAlpha = fade * 0.72;
          const rad = ctx.createRadialGradient(pt.x, pt.y + 8, 8, pt.x, pt.y + 8, 78);
          rad.addColorStop(0, "rgba(254, 240, 138, 0.55)");
          rad.addColorStop(0.6, "rgba(245, 158, 11, 0.28)");
          rad.addColorStop(1, "rgba(245, 158, 11, 0)");
          ctx.fillStyle = rad;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y + 8, 78, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      });
    }

    playWanjianVolley() {
      this._ensureAttached();
      const arrows = [];
      for (let i = 0; i < 18; i++) {
        const endX = rand(this.width * 0.08, this.width * 0.86);
        const endY = rand(this.height * 0.20, this.height * 0.84);
        const travel = rand(240, 380);
        const ang = 2.28 + rand(-0.08, 0.08); // Diagonal rain top-right -> bottom-left
        arrows.push({
          delay: (i * 0.036) + rand(0, 0.04),
          dur: rand(0.32, 0.44),
          sx: endX - Math.cos(ang) * travel,
          sy: endY - Math.sin(ang) * travel,
          ex: endX,
          ey: endY,
          ang,
          color: i % 2 === 0 ? "#38bdf8" : "#f472b6",
          impacted: false
        });
      }

      this._addEffect({
        duration: 1.32,
        update: (dt, p, age) => {
          arrows.forEach((ar) => {
            if (!ar.impacted && age >= ar.delay + ar.dur) {
              ar.impacted = true;
              for (let k = 0; k < 4; k++) {
                const a = rand(0, TAU);
                this._addParticle({
                  x: ar.ex,
                  y: ar.ey,
                  vx: Math.cos(a) * rand(45, 115),
                  vy: Math.sin(a) * rand(45, 115),
                  size: rand(3.5, 6.5),
                  life: rand(0.24, 0.42),
                  color: pick([ar.color, "#ffffff"]),
                  shape: "diamond"
                });
              }
            }
          });
        },
        draw: (ctx, p, age) => {
          arrows.forEach((ar) => {
            const lt = (age - ar.delay) / ar.dur;
            if (lt < 0 || lt > 1.55) return;

            if (lt <= 1) {
              const u = easeInCubic(lt);
              const hx = lerp(ar.sx, ar.ex, u);
              const hy = lerp(ar.sy, ar.ey, u);
              const len = 74;
              const tx = hx - Math.cos(ar.ang) * len;
              const ty = hy - Math.sin(ar.ang) * len;

              ctx.save();
              ctx.lineCap = "round";
              const g = ctx.createLinearGradient(tx, ty, hx, hy);
              g.addColorStop(0, "rgba(255,255,255,0)");
              g.addColorStop(0.55, ar.color);
              g.addColorStop(1, "#ffffff");
              ctx.strokeStyle = g;
              ctx.shadowColor = ar.color;
              ctx.shadowBlur = 10;
              ctx.lineWidth = 4.6;
              ctx.beginPath();
              ctx.moveTo(tx, ty); ctx.lineTo(hx, hy);
              ctx.stroke();

              // Crystalline arrowhead
              ctx.translate(hx, hy);
              ctx.rotate(ar.ang);
              ctx.fillStyle = "#ffffff";
              ctx.beginPath();
              ctx.moveTo(9, 0); ctx.lineTo(-5, -4.5); ctx.lineTo(-2, 0); ctx.lineTo(-5, 4.5);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            } else {
              const rt = (lt - 1) / 0.55;
              ctx.save();
              ctx.globalAlpha = (1 - rt) * 0.85;
              ctx.strokeStyle = ar.color;
              ctx.lineWidth = lerp(3, 0.8, rt);
              ctx.beginPath();
              ctx.ellipse(ar.ex, ar.ey, lerp(6, 36, easeOutQuart(rt)), lerp(3, 16, easeOutQuart(rt)), 0, 0, TAU);
              ctx.stroke();
              ctx.restore();
            }
          });
        }
      });
    }

    playNanmanStampede() {
      this._ensureAttached();
      const stomps = [
        { delay: 0.00, x: this.width * 0.24, y: this.height * 0.52 },
        { delay: 0.17, x: this.width * 0.42, y: this.height * 0.46 },
        { delay: 0.34, x: this.width * 0.60, y: this.height * 0.53 },
        { delay: 0.51, x: this.width * 0.77, y: this.height * 0.47 }
      ];

      this._addEffect({
        duration: 1.28,
        update: (dt, p, age) => {
          stomps.forEach((st) => {
            if (!st.fired && age >= st.delay) {
              st.fired = true;
              this._shake(this.container, 6.5, 190);
              for (let i = 0; i < 12; i++) {
                const a = rand(0, TAU);
                const spd = rand(45, 145);
                this._addParticle({
                  x: st.x + rand(-14, 14),
                  y: st.y + rand(-8, 8),
                  vx: Math.cos(a) * spd,
                  vy: Math.sin(a) * spd * 0.55 - rand(15, 55),
                  drag: 0.93,
                  size: rand(10, 22),
                  sizeEnd: 3,
                  life: rand(0.45, 0.78),
                  color: pick(["rgba(217, 119, 6, 0.58)", "rgba(245, 158, 11, 0.52)", "rgba(120, 53, 15, 0.48)"]),
                  shape: "circle"
                });
              }
            }
          });
        },
        draw: (ctx, p, age) => {
          stomps.forEach((st) => {
            if (age < st.delay) return;
            const lt = clamp((age - st.delay) / 0.68, 0, 1);
            if (lt >= 1) return;
            const rx = lerp(18, 128, easeOutQuart(lt));
            const ry = rx * 0.45;
            ctx.save();
            ctx.globalAlpha = (1 - lt) * 0.92;
            ctx.strokeStyle = "#f59e0b";
            ctx.shadowColor = "#b45309";
            ctx.shadowBlur = 12;
            ctx.lineWidth = lerp(7.5, 1.2, lt);
            ctx.beginPath();
            ctx.ellipse(st.x, st.y, rx, ry, 0, 0, TAU);
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.strokeStyle = "#fef08a";
            ctx.lineWidth = lerp(3, 0.8, lt);
            ctx.beginPath();
            ctx.ellipse(st.x, st.y, rx * 0.72, ry * 0.72, 0, 0, TAU);
            ctx.stroke();

            // Cracked ground radial ticks
            ctx.strokeStyle = "rgba(120, 53, 15, 0.75)";
            ctx.lineWidth = 2;
            for (let k = 0; k < 6; k++) {
              const a = (k / 6) * TAU + 0.3;
              ctx.beginPath();
              ctx.moveTo(st.x + Math.cos(a) * rx * 0.2, st.y + Math.sin(a) * ry * 0.2);
              ctx.lineTo(st.x + Math.cos(a) * rx * 0.65, st.y + Math.sin(a) * ry * 0.65);
              ctx.stroke();
            }
            ctx.restore();
          });
        }
      });
    }

    playDuelClash() {
      this._ensureAttached();
      const cx = this.width * 0.5, cy = this.height * 0.48;
      let clashed = false;

      this._addEffect({
        duration: 0.95,
        update: (dt, p, age) => {
          if (!clashed && age >= 0.22) {
            clashed = true;
            this._shake(this.container, 7, 250);
            for (let i = 0; i < 30; i++) {
              const a = rand(0, TAU);
              const spd = rand(120, 340);
              this._addParticle({
                x: cx,
                y: cy,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                drag: 0.92,
                size: rand(4, 9),
                life: rand(0.35, 0.68),
                color: i % 2 === 0 ? "#22d3ee" : "#f43f5e",
                shape: "spark"
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          const inT = easeOutCubic(clamp(age / 0.22, 0, 1));
          const fade = age > 0.34 ? 1 - clamp((age - 0.34) / 0.61, 0, 1) : 1;
          const span = 155 * inT;

          ctx.save();
          ctx.globalAlpha = fade;
          ctx.lineCap = "round";

          // Cyan energy blade from top-left
          ctx.strokeStyle = "#22d3ee";
          ctx.shadowColor = "#38bdf8";
          ctx.shadowBlur = 18;
          ctx.lineWidth = lerp(16, 3, p);
          ctx.beginPath();
          ctx.moveTo(cx - span, cy - span * 0.65);
          ctx.lineTo(cx + span * 0.78, cy + span * 0.52);
          ctx.stroke();

          // Crimson energy blade from top-right
          ctx.strokeStyle = "#f43f5e";
          ctx.shadowColor = "#e11d48";
          ctx.beginPath();
          ctx.moveTo(cx + span, cy - span * 0.65);
          ctx.lineTo(cx - span * 0.78, cy + span * 0.52);
          ctx.stroke();

          // White core clash star
          if (age >= 0.20) {
            const ct = clamp((age - 0.20) / 0.72, 0, 1);
            ctx.shadowBlur = 0;
            drawStar4(ctx, cx, cy, lerp(52, 8, ct), ct * 1.4, "#ffffff", "#fef08a");
            ctx.strokeStyle = "#22d3ee";
            ctx.lineWidth = lerp(5, 1, ct);
            ctx.beginPath();
            ctx.arc(cx - 5, cy, lerp(16, 118, easeOutQuart(ct)), 0, TAU);
            ctx.stroke();
            ctx.strokeStyle = "#f43f5e";
            ctx.beginPath();
            ctx.arc(cx + 5, cy, lerp(16, 118, easeOutQuart(ct)), 0, TAU);
            ctx.stroke();
          }
          ctx.restore();
        }
      });
    }

    playNullifyBarrier() {
      this._ensureAttached();
      const cx = this.width * 0.5, cy = this.height * 0.48;
      let shattered = false;

      this._addEffect({
        duration: 1.02,
        update: (dt, p, age) => {
          if (!shattered && age >= 0.34) {
            shattered = true;
            for (let i = 0; i < 24; i++) {
              const a = (i / 24) * TAU + rand(-0.14, 0.14);
              const spd = rand(100, 270);
              this._addParticle({
                x: cx + Math.cos(a) * 44,
                y: cy + Math.sin(a) * 44,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                drag: 0.94,
                size: rand(7, 13),
                sizeEnd: 2,
                life: rand(0.45, 0.78),
                color: pick(["#10b981", "#22d3ee", "#6ee7b7", "#ffffff"]),
                shape: "shard",
                vrot: rand(-7, 7)
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          ctx.save();
          // Incoming magenta ripple being intercepted
          if (age < 0.46) {
            const mt = clamp(age / 0.46, 0, 1);
            ctx.globalAlpha = 1 - mt;
            ctx.strokeStyle = "#ec4899";
            ctx.lineWidth = lerp(6, 1.5, mt);
            ctx.beginPath();
            ctx.arc(cx, cy, lerp(145, 58, easeOutCubic(mt)), 0, TAU);
            ctx.stroke();
          }

          // Emerald-cyan hexagonal holo-shield
          const open = easeOutBack(clamp(age / 0.24, 0, 1));
          const fade = age > 0.46 ? 1 - clamp((age - 0.46) / 0.56, 0, 1) : 1;
          const r = 74 * open;
          ctx.globalAlpha = fade * 0.94;
          drawHexagon(ctx, cx, cy, r, Math.PI / 6);
          ctx.fillStyle = "rgba(16, 185, 129, 0.26)";
          ctx.fill();
          ctx.strokeStyle = "#10b981";
          ctx.shadowColor = "#22d3ee";
          ctx.shadowBlur = 18;
          ctx.lineWidth = 4;
          ctx.stroke();

          // Inner honeycomb lines
          ctx.shadowBlur = 0;
          drawHexagon(ctx, cx, cy, r * 0.62, 0);
          ctx.strokeStyle = "#67e8f9";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    playStripEffect(toEl, isSteal) {
      this._ensureAttached();
      const dst = this._pt(toEl, 0.5, 0.5);
      const steal = !!isSteal;

      if (!steal) {
        // 过河拆桥: neon magenta-amber card shatter pixel break
        this._shake(toEl, 6, 220);
        for (let i = 0; i < 24; i++) {
          const a = rand(0, TAU);
          const spd = rand(85, 240);
          this._addParticle({
            x: dst.x + rand(-18, 18),
            y: dst.y + rand(-24, 24),
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            ay: 140,
            drag: 0.94,
            size: rand(6, 12),
            sizeEnd: 2,
            life: rand(0.45, 0.78),
            color: pick(["#f43f5e", "#f59e0b", "#e879f9", "#ffffff"]),
            shape: "square",
            vrot: rand(-8, 8)
          });
        }
        this._addEffect({
          duration: 0.62,
          draw: (ctx, p) => {
            const sep = easeOutCubic(p) * 28;
            const fade = 1 - p;
            ctx.save();
            ctx.globalAlpha = fade;
            // Two splitting card halves
            [-1, 1].forEach((dir) => {
              ctx.save();
              ctx.translate(dst.x + dir * sep, dst.y + dir * sep * 0.25);
              ctx.rotate(dir * p * 0.45);
              ctx.fillStyle = "rgba(244, 63, 94, 0.35)";
              ctx.strokeStyle = "#fbbf24";
              ctx.lineWidth = 2.4;
              ctx.fillRect(dir < 0 ? -24 : 0, -32, 24, 64);
              ctx.strokeRect(dir < 0 ? -24 : 0, -32, 24, 64);
              ctx.restore();
            });
            // Jagged fracture flash
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = lerp(4, 0.8, p);
            ctx.beginPath();
            ctx.moveTo(dst.x - 4, dst.y - 42);
            ctx.lineTo(dst.x + 8, dst.y - 12);
            ctx.lineTo(dst.x - 7, dst.y + 12);
            ctx.lineTo(dst.x + 5, dst.y + 42);
            ctx.stroke();
            ctx.restore();
          }
        });
      } else {
        // 顺手牵羊: playful cyan-gold cat-tail swoop shimmer snatching a glowing card mote
        let accum = 0;
        this._addEffect({
          duration: 0.88,
          update: (dt, p, age) => {
            accum += dt;
            if (accum > 0.025 && p < 0.88) {
              accum = 0;
              const ang = lerp(-2.6, 1.4, easeInOutSine(p));
              const rad = lerp(68, 22, Math.sin(p * Math.PI));
              const px = dst.x + Math.cos(ang) * rad;
              const py = dst.y + Math.sin(ang) * rad - p * 44;
              this._addParticle({
                x: px,
                y: py,
                vx: rand(-35, 35),
                vy: rand(-55, 10),
                size: rand(5, 10),
                life: rand(0.32, 0.56),
                color: pick(["#22d3ee", "#fef08a", "#ffffff"]),
                shape: "star"
              });
            }
          },
          draw: (ctx, p) => {
            const head = clamp(p * 1.25, 0, 1);
            const tail = clamp(p * 1.25 - 0.55, 0, 1);
            if (head <= tail) return;
            const pts = [];
            for (let s = 0; s <= 24; s++) {
              const u = lerp(tail, head, s / 24);
              const ang = lerp(-2.6, 1.5, easeInOutSine(u));
              const rad = lerp(74, 24, Math.sin(u * Math.PI));
              pts.push({
                x: dst.x + Math.cos(ang) * rad,
                y: dst.y + Math.sin(ang) * rad - u * 48
              });
            }
            ctx.save();
            ctx.globalAlpha = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;
            ctx.lineCap = "round";
            ctx.strokeStyle = "#22d3ee";
            ctx.shadowColor = "#38bdf8";
            ctx.shadowBlur = 14;
            ctx.lineWidth = 7;
            strokePolyline(ctx, pts);
            ctx.shadowBlur = 0;
            ctx.strokeStyle = "#fef08a";
            ctx.lineWidth = 2.6;
            strokePolyline(ctx, pts);

            // Snatched glowing mini-card tip
            const tip = pts[pts.length - 1];
            ctx.translate(tip.x, tip.y);
            ctx.rotate(p * 3.2);
            ctx.fillStyle = "#fffbeb";
            ctx.strokeStyle = "#22d3ee";
            ctx.lineWidth = 2;
            ctx.fillRect(-9, -12, 18, 24);
            ctx.strokeRect(-9, -12, 18, 24);
            ctx.restore();
          }
        });
      }
    }

    playEliminationShatter(targetEl, roleColor = "#e11d48") {
      this._ensureAttached();
      const dst = this._pt(targetEl, 0.5, 0.5);
      const accent = roleColor || "#e11d48";
      this._shake(targetEl, 10, 360);

      // 26 faceted diamond/shard crystal particles bursting outward with gravity & spin
      const palette = [accent, accent, "#ffffff", "#c4b5fd"];
      for (let i = 0; i < 26; i++) {
        const ang = (i / 26) * TAU + rand(-0.16, 0.16);
        const spd = rand(125, 325);
        this._addParticle({
          x: dst.x + rand(-14, 14),
          y: dst.y + rand(-14, 14),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - rand(35, 95),
          ay: 360,
          drag: 0.955,
          size: rand(6.5, 13.5),
          sizeEnd: rand(1.5, 3.5),
          rot: rand(0, TAU),
          vrot: rand(-9, 9),
          life: rand(0.68, 1.08),
          color: palette[i % palette.length],
          stroke: "rgba(255, 255, 255, 0.92)",
          shape: i % 2 === 0 ? "shard" : "diamond"
        });
      }

      // 1.1s dramatic star-crystal shatter burst + crisp radial flash ring
      const crackAngles = Array.from({ length: 8 }, (_, idx) => (idx / 8) * TAU + rand(-0.14, 0.14));
      this._addEffect({
        duration: 1.1,
        draw: (ctx, p, age) => {
          // 1) Initial luminous star-crystal core flash bloom (0..0.42s)
          if (age < 0.42) {
            const ft = clamp(age / 0.42, 0, 1);
            const flashFade = 1 - easeOutCubic(ft);
            const bloomR = lerp(24, 108, easeOutQuart(ft));
            ctx.save();
            ctx.globalAlpha = flashFade * 0.92;
            const rad = ctx.createRadialGradient(dst.x, dst.y, 4, dst.x, dst.y, bloomR);
            rad.addColorStop(0, "#ffffff");
            rad.addColorStop(0.34, "#c4b5fd");
            rad.addColorStop(0.68, accent);
            rad.addColorStop(1, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = rad;
            ctx.beginPath();
            ctx.arc(dst.x, dst.y, bloomR, 0, TAU);
            ctx.fill();

            // Faceted 4-point HSR star burst core
            drawStar4(ctx, dst.x, dst.y, lerp(18, 64, easeOutQuart(ft)), ft * 0.9, "#ffffff", accent);
            ctx.restore();
          }

          // 2) Crisp radial crystal fracture rays (0..0.52s)
          if (age < 0.52) {
            const ct = clamp(age / 0.52, 0, 1);
            const innerR = lerp(8, 32, easeOutCubic(ct));
            const outerR = lerp(26, 112, easeOutQuart(ct));
            ctx.save();
            ctx.globalAlpha = (1 - ct) * 0.9;
            ctx.lineCap = "round";
            for (let k = 0; k < crackAngles.length; k++) {
              const a = crackAngles[k];
              ctx.strokeStyle = k % 2 === 0 ? "#ffffff" : "#c4b5fd";
              ctx.lineWidth = lerp(2.8, 0.6, ct);
              ctx.beginPath();
              ctx.moveTo(dst.x + Math.cos(a) * innerR, dst.y + Math.sin(a) * innerR);
              ctx.lineTo(dst.x + Math.cos(a) * outerR, dst.y + Math.sin(a) * outerR);
              ctx.stroke();
            }
            ctx.restore();
          }

          // 3) Crisp radial flash rings expanding outward across full 1.1s
          const ringT = clamp(p / 0.86, 0, 1);
          if (ringT < 1) {
            const ringFade = 1 - easeOutCubic(ringT);
            const rOuter = lerp(16, 134, easeOutQuart(ringT));
            const rInner = lerp(10, 96, easeOutQuart(ringT));

            ctx.save();
            ctx.globalAlpha = ringFade * 0.95;
            ctx.strokeStyle = accent;
            ctx.shadowColor = accent;
            ctx.shadowBlur = 16;
            ctx.lineWidth = lerp(6.2, 1.0, ringT);
            ctx.beginPath();
            ctx.arc(dst.x, dst.y, rOuter, 0, TAU);
            ctx.stroke();

            ctx.shadowBlur = 8;
            ctx.shadowColor = "#c4b5fd";
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = lerp(3.2, 0.6, ringT);
            ctx.beginPath();
            ctx.arc(dst.x, dst.y, rInner, 0, TAU);
            ctx.stroke();

            // Faceted crystal octagon shock outline
            ctx.shadowBlur = 0;
            ctx.globalAlpha = ringFade * 0.72;
            ctx.strokeStyle = "#c4b5fd";
            ctx.lineWidth = lerp(2.2, 0.6, ringT);
            ctx.beginPath();
            const polyR = lerp(20, 114, easeOutQuart(ringT));
            for (let s = 0; s < 8; s++) {
              const sa = (s / 8) * TAU + ringT * 0.45;
              const px = dst.x + Math.cos(sa) * polyR;
              const py = dst.y + Math.sin(sa) * polyR;
              if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
            ctx.restore();
          }

          // 4) Residual violet-white starlight halo fading gently to 1.1s
          if (p > 0.25) {
            const tailT = clamp((p - 0.25) / 0.75, 0, 1);
            ctx.save();
            ctx.globalAlpha = (1 - tailT) * 0.36;
            ctx.strokeStyle = "#c4b5fd";
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(dst.x, dst.y, lerp(62, 146, easeOutCubic(tailT)), 0, TAU);
            ctx.stroke();
            ctx.restore();
          }
        }
      });
    }

    /* ========================================================================
     * 10. SIGNATURE MICRO-VFX: TAOYUAN BLOOM, RENWANG DEFLECT, HEAVY IMPACT
     * ======================================================================== */

    playTaoyuanBloom() {
      this._ensureAttached();
      const cx = this.width * 0.5;
      const cy = this.height * 0.48;
      const maxRadius = Math.min(this.width, this.height) * 0.47;

      // Gentle floating rose-pink peach petals & warm-gold 4-point star motes
      for (let i = 0; i < 30; i++) {
        const ang = (i / 30) * TAU + rand(-0.22, 0.22);
        const startR = rand(14, 72);
        const isStar = i % 3 === 0;
        this._addParticle({
          x: cx + Math.cos(ang) * startR,
          y: cy + Math.sin(ang) * startR * 0.72 + rand(-10, 18),
          vx: Math.cos(ang) * rand(28, 108) + rand(-14, 14),
          vy: Math.sin(ang) * rand(18, 72) - rand(28, 74),
          drag: 0.965,
          size: isStar ? rand(5.5, 10.5) : rand(6.5, 11.5),
          sizeEnd: isStar ? 1.2 : 3.0,
          rot: rand(0, TAU),
          vrot: rand(-2.8, 2.8),
          spin3d: rand(5.5, 9.5),
          life: rand(0.62, 0.94),
          color: isStar
            ? pick(["#fef08a", "#fde047", "#fffbeb", "#ffffff"])
            : pick(["#f9a8d4", "#fbcfe8", "#f472b6", "#fda4af"]),
          stroke: isStar ? "rgba(245, 158, 11, 0.55)" : "rgba(255, 241, 242, 0.78)",
          shape: isStar ? "star" : "petal"
        });
      }

      // ~900ms soft rose-pink & warm-gold Astral Express 4-point starlight bloom wave
      this._addEffect({
        duration: 0.92,
        draw: (ctx, p) => {
          const expand = easeOutQuart(p);
          const fade = p < 0.16 ? p / 0.16 : 1 - clamp((p - 0.24) / 0.76, 0, 1);
          const waveR = lerp(22, maxRadius, expand);

          ctx.save();
          ctx.globalAlpha = clamp(fade, 0, 1);

          // 1) Luminous rose-pink & warm-gold ambient radial bloom
          const bloomR = lerp(46, maxRadius * 0.92, easeOutCubic(p));
          const rad = ctx.createRadialGradient(cx, cy, 6, cx, cy, bloomR);
          rad.addColorStop(0, "rgba(255, 251, 235, 0.72)");
          rad.addColorStop(0.36, "rgba(251, 207, 232, 0.44)");
          rad.addColorStop(0.72, "rgba(253, 224, 71, 0.20)");
          rad.addColorStop(1, "rgba(244, 114, 182, 0)");
          ctx.fillStyle = rad;
          ctx.beginPath();
          ctx.arc(cx, cy, bloomR, 0, TAU);
          ctx.fill();

          // 2) Dual expanding starlight wave rings (rose-pink outer + warm-gold inner)
          ctx.strokeStyle = "#f472b6";
          ctx.shadowColor = "#f9a8d4";
          ctx.shadowBlur = 16;
          ctx.lineWidth = lerp(5.2, 1.0, p);
          ctx.beginPath();
          ctx.ellipse(cx, cy, waveR, waveR * 0.72, 0, 0, TAU);
          ctx.stroke();

          ctx.shadowColor = "#fbbf24";
          ctx.shadowBlur = 12;
          ctx.strokeStyle = "#fef08a";
          ctx.lineWidth = lerp(3.2, 0.7, p);
          ctx.beginPath();
          ctx.ellipse(cx, cy, waveR * 0.76, waveR * 0.55, 0, 0, TAU);
          ctx.stroke();

          // 3) 6 delicate orbiting 4-point star motes riding the bloom wave crest
          ctx.shadowBlur = 6;
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU + p * 0.95;
            const sx = cx + Math.cos(a) * waveR;
            const sy = cy + Math.sin(a) * waveR * 0.72;
            const sr = lerp(4.5, 9.5, Math.sin(p * Math.PI));
            drawStar4(ctx, sx, sy, sr, -p * 2.2 + i, i % 2 === 0 ? "#fffbeb" : "#fbcfe8", "#fbbf24");
          }

          // 4) Central Astral Express 4-point starlight crest
          const starScale = easeOutBack(clamp(p / 0.30, 0, 1)) * (1 - clamp((p - 0.50) / 0.50, 0, 1) * 0.45);
          const mainR = 54 * Math.max(0.1, starScale);
          ctx.shadowColor = "#fde047";
          ctx.shadowBlur = 18;
          drawStar4(ctx, cx, cy, mainR, p * 0.55, "rgba(254, 240, 138, 0.90)", "#f472b6");
          ctx.shadowColor = "#f472b6";
          ctx.shadowBlur = 12;
          drawStar4(ctx, cx, cy, mainR * 0.66, Math.PI / 4 - p * 0.7, "rgba(251, 207, 232, 0.92)");
          ctx.shadowBlur = 0;
          drawStar4(ctx, cx, cy, mainR * 0.40, p * 0.55, "#ffffff");

          ctx.restore();
        }
      });
    }

    playRenwangDeflect(targetEl) {
      this._ensureAttached();
      const pt = this._pt(targetEl, 0.5, 0.5);
      const hitX = pt.x - 16;
      const hitY = pt.y - 12;
      let deflected = false;

      // ~750ms golden Preservation hexagonal shield deflecting dark-violet black-Slash arc
      this._addEffect({
        duration: 0.76,
        update: (dt, p, age) => {
          if (!deflected && age >= 0.14) {
            deflected = true;
            this._shake(targetEl, 2.5, 110);

            // Ricocheting golden-amber sparks spraying off the Preservation shield
            for (let i = 0; i < 20; i++) {
              const a = rand(-Math.PI * 0.95, Math.PI * 0.45);
              const spd = rand(120, 310);
              this._addParticle({
                x: hitX + rand(-10, 10),
                y: hitY + rand(-10, 10),
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd - rand(15, 55),
                ay: 240,
                drag: 0.93,
                size: rand(3.5, 7.5),
                sizeEnd: 0.8,
                life: rand(0.32, 0.58),
                color: pick(["#fbbf24", "#f59e0b", "#fef08a", "#ffffff"]),
                shape: i % 3 === 0 ? "diamond" : "spark"
              });
            }
            // Fractured dark-violet black-Slash splinters recoiling away
            for (let i = 0; i < 6; i++) {
              const a = rand(Math.PI * 0.55, Math.PI * 1.45);
              const spd = rand(95, 220);
              this._addParticle({
                x: hitX + rand(-8, 8),
                y: hitY + rand(-8, 8),
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                drag: 0.92,
                size: rand(5, 9),
                sizeEnd: 1,
                life: rand(0.24, 0.42),
                color: pick(["#7c3aed", "#a855f7", "#3b0764"]),
                shape: "shard",
                vrot: rand(-8, 8)
              });
            }
          }
        },
        draw: (ctx, p, age) => {
          // 1) Incoming dark-violet black-Slash arc (0..0.34s) halted & shattered on shield
          if (age < 0.34) {
            const st = clamp(age / 0.16, 0, 1);
            const slashFade = age > 0.16 ? 1 - clamp((age - 0.16) / 0.18, 0, 1) : 1;
            const recoil = age > 0.16 ? easeOutCubic((age - 0.16) / 0.18) * 18 : 0;
            const startX = pt.x - 102 - recoil;
            const startY = pt.y - 78 - recoil * 0.6;
            const endX = lerp(startX, hitX + 4, easeOutCubic(st)) - recoil * 0.4;
            const endY = lerp(startY, hitY + 6, easeOutCubic(st)) - recoil * 0.3;
            const ctrlX = lerp(startX, endX, 0.48) + 22;
            const ctrlY = lerp(startY, endY, 0.48) - 24;

            ctx.save();
            ctx.globalAlpha = slashFade * 0.95;
            ctx.lineCap = "round";
            ctx.strokeStyle = "#4c1d95";
            ctx.shadowColor = "#9333ea";
            ctx.shadowBlur = 14;
            ctx.lineWidth = lerp(14, 4, clamp(age / 0.34, 0, 1));
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.strokeStyle = "#e9d5ff";
            ctx.lineWidth = lerp(4.5, 1.2, clamp(age / 0.34, 0, 1));
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
            ctx.stroke();
            ctx.restore();
          }

          // 2) Crisp golden Preservation hexagonal shield flash over targetEl (0.08..0.76s)
          if (age >= 0.08) {
            const bt = clamp((age - 0.08) / 0.68, 0, 1);
            const open = easeOutBack(clamp(bt / 0.24, 0, 1));
            const fade = bt > 0.44 ? 1 - clamp((bt - 0.44) / 0.56, 0, 1) : 1;
            const r = 60 * open;

            ctx.save();
            ctx.globalAlpha = clamp(fade, 0, 1);

            // Golden hexagonal Preservation barrier fill & glowing rim
            const fillGrad = ctx.createRadialGradient(pt.x, pt.y, 8, pt.x, pt.y, r);
            fillGrad.addColorStop(0, "rgba(255, 251, 235, 0.36)");
            fillGrad.addColorStop(0.55, "rgba(251, 191, 36, 0.26)");
            fillGrad.addColorStop(1, "rgba(217, 119, 6, 0.34)");
            drawHexagon(ctx, pt.x, pt.y, r, Math.PI / 6);
            ctx.fillStyle = fillGrad;
            ctx.fill();
            ctx.strokeStyle = "#fbbf24";
            ctx.shadowColor = "#f59e0b";
            ctx.shadowBlur = 16;
            ctx.lineWidth = 3.4;
            ctx.stroke();

            // Inner Preservation geometric crest hexagon
            ctx.shadowBlur = 0;
            drawHexagon(ctx, pt.x, pt.y, r * 0.64, Math.PI / 6);
            ctx.strokeStyle = "rgba(254, 240, 138, 0.88)";
            ctx.lineWidth = 1.6;
            ctx.stroke();

            // Expanding golden hexagonal deflection shockwave
            ctx.strokeStyle = "#fef08a";
            ctx.lineWidth = lerp(3.6, 0.7, bt);
            drawHexagon(ctx, pt.x, pt.y, lerp(36, 98, easeOutQuart(bt)), Math.PI / 6 + bt * 0.24);
            ctx.stroke();

            // Impact flash star at the exact deflection contact point
            if (age >= 0.14 && age < 0.48) {
              const ft = clamp((age - 0.14) / 0.34, 0, 1);
              ctx.globalAlpha = (1 - ft) * 0.96;
              drawStar4(ctx, hitX, hitY, lerp(28, 6, ft), ft * 1.3, "#ffffff", "#fbbf24");
              ctx.strokeStyle = "#fef08a";
              ctx.lineWidth = lerp(3.2, 0.6, ft);
              ctx.beginPath();
              ctx.arc(hitX, hitY, lerp(8, 42, easeOutQuart(ft)), 0, TAU);
              ctx.stroke();
            }

            ctx.restore();
          }
        }
      });
    }

    playHeavyImpactFlash(targetEl, tableEl) {
      this._ensureAttached();

      // 1) Crisp 75ms white-rose impact flash on targetEl
      const flashFilter = "brightness(1.85) drop-shadow(0 0 14px #f43f5e)";
      if (targetEl && typeof targetEl.animate === "function") {
        try {
          targetEl.animate(
            [
              { filter: flashFilter },
              { filter: flashFilter, offset: 0.65 },
              { filter: "brightness(1) drop-shadow(0 0 0 rgba(244, 63, 94, 0))" }
            ],
            { duration: 75, easing: "ease-out" }
          );
        } catch (_) {}
      } else if (targetEl && targetEl.style) {
        const prevFilter = targetEl.style.filter;
        targetEl.style.filter = flashFilter;
        setTimeout(() => {
          targetEl.style.filter = prevFilter;
        }, 75);
      }

      // 2) Restrained 120ms micro-shake (3px) on tableEl
      const shakeHost = tableEl || this.container || (typeof document !== "undefined" ? document.getElementById("partyTable") : null);
      if (shakeHost) {
        this._shake(shakeHost, 3, 120);
      }

      // 3) Crisp 115ms white-rose impact glint ring over targetEl on Canvas
      if (targetEl) {
        const pt = this._pt(targetEl, 0.5, 0.5);
        this._addEffect({
          duration: 0.13,
          draw: (ctx, p) => {
            const fade = 1 - easeOutCubic(p);
            const r = lerp(18, 76, easeOutQuart(p));
            ctx.save();
            ctx.globalAlpha = fade * 0.92;
            ctx.strokeStyle = "#f43f5e";
            ctx.shadowColor = "#f43f5e";
            ctx.shadowBlur = 14;
            ctx.lineWidth = lerp(4.5, 0.8, p);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, r, 0, TAU);
            ctx.stroke();

            ctx.shadowBlur = 0;
            drawStar4(ctx, pt.x, pt.y, lerp(34, 8, p), p * 0.8, "#ffffff", "#fda4af");
            ctx.restore();
          }
        });
      }
    }
  }

  const engine = new HsrVfxEngine();
  global.HSR_VFX = engine;

  if (typeof document !== "undefined") {
    const autoAttach = () => {
      const pt = document.getElementById("partyTable");
      if (pt) engine.attach(pt);
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", autoAttach, { once: true });
    } else {
      autoAttach();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
