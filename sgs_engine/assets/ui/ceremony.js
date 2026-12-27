/* ============================================================================
 * Honkai: Star Rail x Three Kingdoms Kill — Ceremony, Atmosphere & Endgame UI
 * 100% Pure Local Canvas 2D + SVG + CSS (Zero external CDN/network dependencies)
 * Official HSR light-airy lavender/indigo glass aesthetic (zero heavy outlines)
 * Export: window.HSR_CEREMONY
 * ============================================================================ */
(function (global) {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const STAR4_PATH =
    "M12 0 Q13.7 10.3 24 12 Q13.7 13.7 12 24 Q10.3 13.7 0 12 Q10.3 10.3 12 0 Z";

  function makeStarSvg(size, fill, extraCls) {
    return `<svg class="${extraCls || ""}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR4_PATH}" fill="${fill}"/></svg>`;
  }

  /* ==================== INJECTED HSR CEREMONY CSS ==================== */
  const STYLE_ID = "hsr-ceremony-styles";
  const CEREMONY_CSS = `
/* ---------- 1. Ambient Tabletop Floating 4-Point HSR Stars ---------- */
.hsr-ceremony-stars {
  position: absolute;
  inset: 0;
  pointer-events: none !important;
  overflow: hidden;
  border-radius: inherit;
  z-index: 2;
}
.hsr-amb-star {
  position: absolute;
  pointer-events: none !important;
  will-change: transform, opacity;
  opacity: 0.2;
  animation:
    hsrStarFloat var(--float-dur, 11s) ease-in-out var(--delay, 0s) infinite alternate,
    hsrStarTwinkle var(--twinkle-dur, 4.8s) ease-in-out var(--delay, 0s) infinite;
}
.hsr-amb-star svg {
  display: block;
  filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.55));
}
body.boss-arena-mode .hsr-amb-star svg path {
  fill: #f0abfc;
}
body.boss-arena-mode .hsr-amb-star:nth-child(odd) svg path {
  fill: #67e8f9;
}
@keyframes hsrStarFloat {
  0%   { transform: translate3d(0, 0, 0) rotate(0deg) scale(0.94); }
  50%  { transform: translate3d(var(--dx, 10px), var(--dy, -12px), 0) rotate(16deg) scale(1.06); }
  100% { transform: translate3d(calc(var(--dx, 10px) * -0.6), calc(var(--dy, -12px) * -0.7), 0) rotate(-14deg) scale(0.96); }
}
@keyframes hsrStarTwinkle {
  0%, 100% { opacity: var(--op-lo, 0.14); }
  50%      { opacity: var(--op-hi, 0.31); }
}

/* ---------- 2. 3D Role Reveal Opening Ceremony ---------- */
.hsr-role-overlay {
  position: fixed;
  inset: 0;
  z-index: 265;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 50% 45%, rgba(226, 230, 255, 0.56) 0%, rgba(44, 47, 94, 0.36) 100%);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  cursor: pointer;
  user-select: none;
  opacity: 0;
  transition: opacity 0.18s ease;
}
body.boss-arena-mode .hsr-role-overlay {
  background: radial-gradient(circle at 50% 45%, rgba(88, 28, 135, 0.55) 0%, rgba(18, 9, 36, 0.72) 100%);
}
.hsr-role-overlay.visible { opacity: 1; }
.hsr-role-overlay.leaving {
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.25s ease;
}

.hsr-role-stage {
  width: 288px;
  height: 368px;
  perspective: 1150px;
  transform: scale(0.88);
  transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}
.hsr-role-overlay.visible .hsr-role-stage { transform: scale(1); }
.hsr-role-overlay.leaving .hsr-role-stage { transform: scale(1.05); }

.hsr-role-card3d {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transform: rotateY(0deg);
  transition: transform 0.52s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}
.hsr-role-card3d.flipped {
  transform: rotateY(180deg);
}

.hsr-role-face {
  position: absolute;
  inset: 0;
  border-radius: 24px;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-shadow: 0 22px 54px rgba(46, 48, 118, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.8);
}

.hsr-role-back {
  background: linear-gradient(155deg, #6260bf 0%, #837be0 52%, #a6a7f5 100%);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.42);
}
.hsr-role-back-ring {
  width: 132px;
  height: 132px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.44);
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.02) 72%);
  box-shadow: 0 0 32px rgba(255, 255, 255, 0.25);
}
.hsr-role-back-label {
  margin-top: 18px;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 3px;
  color: rgba(255, 255, 255, 0.92);
}

.hsr-role-front {
  transform: rotateY(180deg);
  background: linear-gradient(168deg, rgba(255, 255, 255, 0.96) 0%, rgba(244, 245, 255, 0.94) 100%);
  border: 1px solid rgba(255, 255, 255, 0.85);
  padding: 24px 22px 22px;
  text-align: center;
  color: #2c2f5e;
}
.hsr-role-front::before {
  content: "";
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 6px;
  background: var(--role-grad, linear-gradient(90deg, #6366f1, #38bdf8));
}
.hsr-role-shimmer {
  position: absolute;
  inset: -40%;
  background: linear-gradient(115deg, transparent 36%, rgba(255, 255, 255, 0.72) 50%, transparent 64%);
  transform: translateX(-110%);
  pointer-events: none;
}
.hsr-role-card3d.flipped .hsr-role-shimmer {
  animation: hsrRoleShimmer 0.68s ease-out 0.16s forwards;
}
@keyframes hsrRoleShimmer {
  0%   { transform: translateX(-110%); }
  100% { transform: translateX(120%); }
}

.hsr-role-kicker {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 2.2px;
  text-transform: uppercase;
  color: var(--role-ink, #4f46e5);
  opacity: 0.85;
  margin-bottom: 14px;
}
.hsr-role-medallion {
  width: 86px;
  height: 86px;
  border-radius: 50%;
  background: var(--role-grad, linear-gradient(135deg, #6366f1, #38bdf8));
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 38px;
  font-weight: 900;
  box-shadow: 0 12px 28px var(--role-glow, rgba(99, 102, 241, 0.34));
  margin-bottom: 16px;
  position: relative;
}
.hsr-role-medallion::after {
  content: "";
  position: absolute;
  inset: -7px;
  border-radius: 50%;
  border: 1.5px solid var(--role-ring, rgba(99, 102, 241, 0.28));
}
.hsr-role-title {
  font-size: 28px;
  font-weight: 900;
  letter-spacing: 2px;
  color: var(--role-ink, #2c2f5e);
  line-height: 1.2;
}
.hsr-role-hero-pill {
  margin-top: 11px;
  padding: 4px 13px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  background: var(--role-soft, rgba(99, 102, 241, 0.10));
  color: var(--role-ink, #393c74);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
}
.hsr-role-goal {
  margin-top: 15px;
  font-size: 12.5px;
  font-weight: 700;
  color: #54588c;
  line-height: 1.48;
  padding-top: 12px;
  border-top: 1px solid rgba(108, 112, 198, 0.16);
  width: 100%;
}
.hsr-role-skip-hint {
  margin-top: 16px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.6px;
  color: rgba(255, 255, 255, 0.90);
  text-shadow: 0 2px 10px rgba(32, 34, 86, 0.38);
}

/* ---------- 3. Whisper-Clean Turn Sweep Banner ---------- */
.hsr-turn-banner {
  position: absolute;
  top: 14px;
  left: 50%;
  z-index: 66;
  pointer-events: none !important;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 26px;
  border-radius: 999px;
  font-size: 13.5px;
  font-weight: 900;
  letter-spacing: 1.4px;
  white-space: nowrap;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  will-change: transform, opacity;
  animation: hsrTurnSweep 0.92s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.hsr-turn-banner.fixed-fallback {
  position: fixed;
  top: 58px;
}
.hsr-turn-banner.is-me {
  background: linear-gradient(90deg, rgba(224, 247, 250, 0.88) 0%, rgba(255, 250, 224, 0.94) 50%, rgba(224, 247, 250, 0.88) 100%);
  color: #78480a;
  box-shadow: 0 6px 22px rgba(245, 180, 52, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  border: 1px solid rgba(250, 204, 21, 0.36);
}
.hsr-turn-banner.is-other {
  background: linear-gradient(90deg, rgba(235, 238, 255, 0.78) 0%, rgba(248, 249, 255, 0.92) 50%, rgba(235, 238, 255, 0.78) 100%);
  color: #393c78;
  box-shadow: 0 6px 18px rgba(72, 76, 168, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  border: 1px solid rgba(132, 136, 224, 0.26);
}
body.boss-arena-mode .hsr-turn-banner.is-other {
  background: linear-gradient(90deg, rgba(56, 24, 96, 0.80) 0%, rgba(88, 28, 135, 0.90) 50%, rgba(56, 24, 96, 0.80) 100%);
  color: #f5d0fe;
  border-color: rgba(232, 121, 249, 0.36);
  box-shadow: 0 6px 22px rgba(217, 70, 239, 0.28);
}
.hsr-turn-banner::before,
.hsr-turn-banner::after {
  content: "";
  width: 22px;
  height: 1.5px;
  border-radius: 2px;
  background: currentColor;
  opacity: 0.36;
}
@keyframes hsrTurnSweep {
  0%   { opacity: 0; transform: translate3d(calc(-50% - 34px), 0, 0) scale(0.95); }
  20%  { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1); }
  76%  { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1); }
  100% { opacity: 0; transform: translate3d(calc(-50% + 34px), 0, 0) scale(0.96); }
}

/* ---------- 3B. Sleek HSR Frosted Glass & Crimson-Gold Elimination Banner ---------- */
.hsr-elim-banner {
  position: absolute;
  top: 20%;
  left: 50%;
  z-index: 72;
  pointer-events: none !important;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 10px 26px 11px;
  border-radius: 16px;
  background: linear-gradient(115deg, rgba(28, 12, 34, 0.90) 0%, rgba(58, 16, 46, 0.93) 50%, rgba(28, 14, 42, 0.90) 100%);
  border: 1.5px solid rgba(251, 191, 36, 0.68);
  box-shadow:
    0 12px 34px rgba(15, 6, 28, 0.44),
    0 0 26px rgba(225, 29, 72, 0.34),
    inset 0 1px 0 rgba(254, 240, 138, 0.48);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  color: #fff7ed;
  white-space: nowrap;
  will-change: transform, opacity;
  overflow: hidden;
  animation: hsrElimSweep 1.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.hsr-elim-banner.fixed-fallback {
  position: fixed;
  top: 76px;
  z-index: 230;
}
.hsr-elim-banner::before {
  content: "";
  position: absolute;
  top: 0;
  left: 10%;
  right: 10%;
  height: 2px;
  background: linear-gradient(90deg, transparent 0%, #f43f5e 22%, #fef08a 50%, #f43f5e 78%, transparent 100%);
}
.hsr-elim-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 16px;
  font-weight: 900;
  letter-spacing: 1px;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
}
.hsr-elim-star {
  color: #fde047;
  text-shadow: 0 0 10px rgba(250, 204, 21, 0.85);
}
.hsr-elim-role {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.6px;
  line-height: 1.35;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.28);
}
.hsr-elim-role.lord {
  background: linear-gradient(135deg, #d97706 0%, #f59e0b 100%);
  color: #fffbeb;
  border: 1px solid rgba(254, 240, 138, 0.72);
}
.hsr-elim-role.loyal {
  background: linear-gradient(135deg, #0284c7 0%, #2563eb 100%);
  color: #eff6ff;
  border: 1px solid rgba(186, 230, 253, 0.68);
}
.hsr-elim-role.rebel {
  background: linear-gradient(135deg, #be123c 0%, #f43f5e 100%);
  color: #fff1f2;
  border: 1px solid rgba(253, 164, 175, 0.72);
}
.hsr-elim-role.renegade {
  background: linear-gradient(135deg, #6d28d9 0%, #a855f7 100%);
  color: #f5f3ff;
  border: 1px solid rgba(216, 180, 254, 0.72);
}
.hsr-elim-role.boss {
  background: linear-gradient(135deg, #c026d3 0%, #e11d48 100%);
  color: #fdf4ff;
  border: 1px solid rgba(103, 232, 249, 0.75);
  box-shadow: -2px 0 10px rgba(34, 211, 238, 0.45), 2px 0 10px rgba(244, 63, 94, 0.45);
}
.hsr-elim-role.alliance {
  background: linear-gradient(135deg, #059669 0%, #06b6d4 100%);
  color: #ecfdf5;
  border: 1px solid rgba(167, 243, 208, 0.72);
}
.hsr-elim-role.other {
  background: rgba(148, 163, 184, 0.28);
  color: #f1f5f9;
  border: 1px solid rgba(226, 232, 240, 0.45);
}
.hsr-elim-note {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.7px;
  color: #fde68a;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.52);
}
@keyframes hsrElimSweep {
  0%   { opacity: 0; transform: translate3d(calc(-50% - 48px), -6px, 0) scale(0.93); }
  15%  { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1.02); }
  22%  { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1); }
  80%  { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1); }
  100% { opacity: 0; transform: translate3d(calc(-50% + 44px), -4px, 0) scale(0.96); }
}

/* ---------- 4. Low-HP & Dying Heartbeat Edge Vignette ---------- */
.hsr-lowhp-vignette {
  position: fixed;
  inset: 0;
  z-index: 205;
  pointer-events: none !important;
  opacity: 0;
  transition: opacity 0.32s ease;
  background: radial-gradient(
    ellipse at 50% 50%,
    rgba(244, 63, 94, 0) 54%,
    rgba(244, 63, 94, 0.16) 80%,
    rgba(225, 29, 72, 0.42) 100%
  );
  will-change: opacity;
}
.hsr-lowhp-vignette.active {
  opacity: 1;
  animation: hsrLowHpBreath 1.85s ease-in-out infinite;
}
.hsr-lowhp-vignette.active.dying {
  background: radial-gradient(
    ellipse at 50% 50%,
    rgba(225, 29, 72, 0) 44%,
    rgba(225, 29, 72, 0.26) 76%,
    rgba(190, 18, 60, 0.62) 100%
  );
  animation: hsrDyingHeartbeat 0.96s ease-in-out infinite;
}
@keyframes hsrLowHpBreath {
  0%, 100% { opacity: 0.46; }
  50%      { opacity: 0.92; }
}
@keyframes hsrDyingHeartbeat {
  0%   { opacity: 0.48; }
  14%  { opacity: 1.0; }
  28%  { opacity: 0.62; }
  42%  { opacity: 0.96; }
  68%  { opacity: 0.44; }
  100% { opacity: 0.48; }
}

/* ---------- 5. Crisp 240ms Card Launch Streak ---------- */
.hsr-launch-layer {
  position: fixed;
  inset: 0;
  z-index: 215;
  pointer-events: none !important;
  overflow: hidden;
}
.hsr-launch-streak {
  position: absolute;
  height: 4px;
  border-radius: 999px;
  transform-origin: 0 50%;
  pointer-events: none !important;
  will-change: transform, opacity;
}
.hsr-launch-card {
  position: absolute;
  width: 44px;
  height: 62px;
  margin-left: -22px;
  margin-top: -31px;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 17px;
  pointer-events: none !important;
  will-change: transform, opacity;
}
.hsr-launch-card.is-red {
  background: linear-gradient(145deg, #fb7185 0%, #e11d48 56%, #f59e0b 100%);
  box-shadow: 0 8px 20px rgba(244, 63, 94, 0.42), 0 0 14px rgba(251, 191, 36, 0.45);
}
.hsr-launch-card.is-blue {
  background: linear-gradient(145deg, #60a5fa 0%, #5b58c8 58%, #38bdf8 100%);
  box-shadow: 0 8px 20px rgba(91, 88, 200, 0.40), 0 0 14px rgba(56, 189, 248, 0.42);
}
.hsr-launch-ring {
  position: absolute;
  width: 34px;
  height: 34px;
  margin-left: -17px;
  margin-top: -17px;
  border-radius: 50%;
  pointer-events: none !important;
  will-change: transform, opacity;
  animation: hsrLaunchRing 0.25s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@keyframes hsrLaunchRing {
  0%   { transform: scale(0.45); opacity: 0.9; }
  100% { transform: scale(2.15); opacity: 0; }
}

/* ---------- 6. Endgame Celebration Modal ---------- */
.hsr-endgame-backdrop {
  position: fixed;
  inset: 0;
  z-index: 280;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: radial-gradient(circle at 50% 35%, rgba(212, 216, 255, 0.45) 0%, rgba(34, 36, 82, 0.56) 100%);
  backdrop-filter: blur(11px);
  -webkit-backdrop-filter: blur(11px);
  opacity: 0;
  transition: opacity 0.24s ease;
}
.hsr-endgame-backdrop.visible { opacity: 1; }
.hsr-endgame-backdrop.leaving {
  opacity: 0;
  pointer-events: none;
}
.hsr-endgame-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none !important;
}

.hsr-endgame-card {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 790px;
  max-height: 92vh;
  overflow-y: auto;
  border-radius: 24px;
  background: linear-gradient(168deg, rgba(255, 255, 255, 0.94) 0%, rgba(242, 244, 255, 0.92) 100%);
  border: 1px solid rgba(255, 255, 255, 0.86);
  box-shadow: 0 24px 64px rgba(36, 38, 102, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  padding: 18px 22px 17px;
  color: #2c2f5e;
  transform: translateY(14px) scale(0.96);
  transition: transform 0.30s cubic-bezier(0.22, 1, 0.36, 1);
}
.hsr-endgame-backdrop.visible .hsr-endgame-card {
  transform: translateY(0) scale(1);
}
.hsr-endgame-card.theme-loss {
  background: linear-gradient(168deg, rgba(248, 249, 255, 0.94) 0%, rgba(232, 234, 253, 0.93) 100%);
}
.hsr-endgame-accent {
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 5px;
  border-radius: 24px 24px 0 0;
}
.hsr-endgame-card.theme-win .hsr-endgame-accent {
  background: linear-gradient(90deg, #f59e0b 0%, #fde047 38%, #38bdf8 72%, #818cf8 100%);
}
.hsr-endgame-card.theme-loss .hsr-endgame-accent {
  background: linear-gradient(90deg, #6366f1 0%, #a855f7 52%, #ec4899 100%);
}
.hsr-endgame-card.theme-draw .hsr-endgame-accent {
  background: linear-gradient(90deg, #38bdf8 0%, #818cf8 50%, #34d399 100%);
}

.hsr-endgame-header {
  text-align: center;
  margin-bottom: 12px;
}
.hsr-endgame-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 2.2px;
  padding: 3px 13px;
  border-radius: 999px;
  margin-bottom: 5px;
}
.theme-win .hsr-endgame-badge {
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
}
.theme-loss .hsr-endgame-badge {
  background: rgba(109, 106, 214, 0.13);
  color: #4f46e5;
}
.theme-draw .hsr-endgame-badge {
  background: rgba(14, 165, 233, 0.13);
  color: #0369a1;
}
.hsr-endgame-title {
  font-size: 27px;
  font-weight: 900;
  letter-spacing: 2px;
  line-height: 1.16;
}
.theme-win .hsr-endgame-title {
  background: linear-gradient(135deg, #d97706 0%, #f59e0b 45%, #5b58c8 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.theme-loss .hsr-endgame-title { color: #393c74; }
.theme-draw .hsr-endgame-title { color: #2c5282; }
.hsr-endgame-sub {
  margin-top: 5px;
  font-size: 12.5px;
  font-weight: 700;
  color: #6468a2;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

.hsr-eg-section-title {
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 1px;
  color: #6d70a8;
  margin-bottom: 7px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.hsr-eg-roster {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(126px, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}
.hsr-eg-seat {
  position: relative;
  border-radius: 16px;
  padding: 10px 9px 9px;
  background: rgba(255, 255, 255, 0.84);
  border: 1px solid rgba(114, 118, 212, 0.16);
  box-shadow: 0 4px 14px rgba(64, 68, 148, 0.08);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 5px;
  transition: transform 0.18s ease;
}
.hsr-eg-seat:hover { transform: translateY(-2px); }
.hsr-eg-seat.is-winner {
  background: linear-gradient(180deg, rgba(255, 252, 238, 0.96) 0%, rgba(255, 255, 255, 0.90) 100%);
  border-color: rgba(245, 158, 11, 0.36);
  box-shadow: 0 6px 18px rgba(245, 158, 11, 0.14);
}
.hsr-eg-seat.is-dead {
  opacity: 0.82;
  background: rgba(245, 246, 252, 0.78);
}
.hsr-eg-me-tag {
  position: absolute;
  top: 7px;
  left: 7px;
  font-size: 10px;
  font-weight: 900;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.18);
  color: #0369a1;
}
.hsr-eg-ava {
  width: 60px;
  height: 60px;
  border-radius: 14px;
  background: linear-gradient(180deg, #6967bc 0%, #8682db 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
}
.hsr-eg-seat.is-dead .hsr-eg-ava img {
  filter: grayscale(0.75) brightness(0.92);
}
.hsr-eg-ava img {
  width: 56px;
  height: 56px;
  object-fit: contain;
}
.hsr-eg-name-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  max-width: 100%;
}
.hsr-eg-name {
  font-size: 12.5px;
  font-weight: 800;
  color: #2c2f5e;
  line-height: 1.25;
  white-space: nowrap;
}
.hsr-eg-borrow {
  font-size: 10px;
  font-weight: 700;
  color: #6354dc;
  white-space: nowrap;
  margin-top: 1px;
  line-height: 1.2;
}
.hsr-eg-role {
  margin-top: auto;
  font-size: 10.5px;
  font-weight: 800;
  padding: 2px 9px;
  border-radius: 999px;
}
.hsr-eg-role.lord     { background: #fef3c7; color: #92400e; }
.hsr-eg-role.loyal    { background: #dbeafe; color: #1d4ed8; }
.hsr-eg-role.rebel    { background: #ffe4e6; color: #be123c; }
.hsr-eg-role.renegade { background: #f3e8ff; color: #7e22ce; }
.hsr-eg-role.boss     { background: linear-gradient(135deg, #c026d3, #e11d48); color: #fff; }
.hsr-eg-role.alliance { background: #d1fae5; color: #065f46; }
.hsr-eg-role.other    { background: rgba(104, 108, 196, 0.14); color: #4a4894; }

.hsr-eg-status {
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 8px;
  border-radius: 999px;
}
.hsr-eg-status.alive { background: rgba(16, 185, 129, 0.13); color: #047857; }
.hsr-eg-status.dead  { background: rgba(148, 163, 184, 0.20); color: #64748b; }

.hsr-eg-awards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 12px;
}
@media (max-width: 640px) {
  .hsr-eg-awards { grid-template-columns: 1fr; }
}
.hsr-eg-award {
  border-radius: 14px;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.80);
  border: 1px solid rgba(114, 118, 212, 0.15);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hsr-eg-award-label {
  font-size: 11px;
  font-weight: 800;
  color: #6a6da4;
}
.hsr-eg-award-val {
  font-size: 13.5px;
  font-weight: 900;
  color: #2c2f5e;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hsr-eg-award-sub {
  font-size: 11px;
  font-weight: 600;
  color: #7c80b4;
}

.hsr-eg-quote {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  margin-bottom: 14px;
  border-radius: 14px;
  background: linear-gradient(125deg, rgba(255, 255, 255, 0.88) 0%, rgba(238, 240, 255, 0.84) 100%);
  border: 1px solid rgba(114, 118, 212, 0.22);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  box-shadow: 0 4px 14px rgba(64, 68, 148, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.92);
}
.hsr-eg-quote-ava {
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  border-radius: 10px;
  background: linear-gradient(180deg, #6967bc 0%, #8682db 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.36);
}
.hsr-eg-quote-ava img {
  width: 34px;
  height: 34px;
  object-fit: contain;
  display: block;
}
.hsr-eg-quote-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.hsr-eg-quote-kicker {
  font-size: 10.5px;
  font-weight: 800;
  color: #5e58c8;
  letter-spacing: 0.6px;
  line-height: 1.2;
}
.hsr-eg-quote-text {
  font-size: 12.5px;
  font-weight: 700;
  color: #2c2f5e;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.hsr-eg-quote-btn {
  flex-shrink: 0;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  border: 1px solid rgba(99, 102, 241, 0.28);
  background: rgba(255, 255, 255, 0.96);
  color: #4338ca;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: transform 0.14s ease, box-shadow 0.14s ease, background 0.14s ease, color 0.14s ease;
}
.hsr-eg-quote-btn:hover {
  transform: translateY(-1px);
  border-color: #6366f1;
  background: #ffffff;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.18);
}
.hsr-eg-quote-btn.is-playing {
  background: linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%);
  border-color: transparent;
  color: #ffffff;
  box-shadow: 0 4px 14px rgba(219, 39, 119, 0.30);
}

.hsr-eg-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
}
.hsr-eg-btn {
  padding: 9px 19px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  border: 1px solid rgba(104, 108, 196, 0.22);
  background: rgba(255, 255, 255, 0.92);
  color: #353870;
  transition: transform 0.14s ease, box-shadow 0.14s ease, background 0.14s ease;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.hsr-eg-btn:hover {
  transform: translateY(-1px);
  background: #fff;
  box-shadow: 0 6px 16px rgba(64, 68, 148, 0.16);
}
.hsr-eg-btn.primary {
  background: linear-gradient(135deg, #6a67cc 0%, #5652b8 100%);
  color: #fff;
  border: none;
  box-shadow: 0 6px 18px rgba(88, 84, 184, 0.30);
}
.hsr-eg-btn.primary:hover {
  background: linear-gradient(135deg, #7572d6 0%, #615dc4 100%);
  box-shadow: 0 8px 22px rgba(88, 84, 184, 0.36);
}
.hsr-eg-btn.subtle {
  background: rgba(104, 108, 196, 0.08);
  border-color: transparent;
  color: #5b5f98;
}
.hsr-eg-btn.subtle:hover {
  background: rgba(104, 108, 196, 0.15);
  box-shadow: none;
}
.hsr-eg-btn.is-saved {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(56, 189, 248, 0.14) 100%);
  border-color: rgba(16, 185, 129, 0.45);
  color: #047857;
}
.hsr-eg-btn:disabled {
  opacity: 0.72;
  cursor: wait;
  transform: none;
}

/* ---------- 7. Silver Wolf Lv.999 BOSS Full-Screen Warning Banner ---------- */
.hsr-boss-warn-overlay {
  position: fixed;
  inset: 0;
  z-index: 280;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(
    ellipse at 50% 50%,
    rgba(64, 12, 82, 0.72) 0%,
    rgba(18, 6, 36, 0.86) 60%,
    rgba(8, 3, 20, 0.93) 100%
  );
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  user-select: none;
  opacity: 0;
  transition: opacity 0.16s ease;
}
.hsr-boss-warn-overlay.visible {
  opacity: 1;
}
.hsr-boss-warn-overlay.can-skip {
  cursor: pointer;
}
.hsr-boss-warn-overlay.leaving {
  opacity: 0;
  pointer-events: none !important;
  transition: opacity 0.20s ease;
}

.hsr-boss-warn-scanlines {
  position: absolute;
  inset: 0;
  pointer-events: none !important;
  z-index: 1;
  background:
    repeating-linear-gradient(
      0deg,
      rgba(255, 255, 255, 0.035) 0px,
      rgba(255, 255, 255, 0.035) 1px,
      transparent 1px,
      transparent 4px
    ),
    radial-gradient(circle at 20% 25%, rgba(34, 211, 238, 0.12) 0%, transparent 45%),
    radial-gradient(circle at 80% 75%, rgba(244, 63, 94, 0.16) 0%, transparent 48%);
  animation: hsrBossScanPulse 1.6s ease-in-out infinite alternate;
}
@keyframes hsrBossScanPulse {
  0%   { opacity: 0.72; }
  50%  { opacity: 1; }
  100% { opacity: 0.78; }
}

.hsr-boss-warn-glitch-bar {
  position: absolute;
  left: 0;
  right: 0;
  height: 2px;
  z-index: 2;
  pointer-events: none !important;
  will-change: transform, opacity;
  opacity: 0;
}
.hsr-boss-warn-glitch-bar.top {
  top: 26%;
  background: linear-gradient(90deg, transparent 5%, rgba(34, 211, 238, 0.85) 35%, rgba(244, 63, 94, 0.90) 68%, transparent 95%);
  box-shadow: 0 0 12px rgba(34, 211, 238, 0.72);
  animation: hsrBossGlitchBarA 1.15s steps(2, end) infinite;
}
.hsr-boss-warn-glitch-bar.bot {
  bottom: 24%;
  background: linear-gradient(90deg, transparent 8%, rgba(217, 70, 239, 0.85) 40%, rgba(253, 224, 71, 0.88) 72%, transparent 94%);
  box-shadow: 0 0 12px rgba(217, 70, 239, 0.72);
  animation: hsrBossGlitchBarB 1.35s steps(2, end) 0.18s infinite;
}
@keyframes hsrBossGlitchBarA {
  0%, 100% { opacity: 0; transform: translate3d(0, 0, 0) scaleX(0.6); }
  12%      { opacity: 0.85; transform: translate3d(-18px, 6px, 0) scaleX(1); }
  20%      { opacity: 0; transform: translate3d(14px, -4px, 0) scaleX(0.8); }
  62%      { opacity: 0; }
  68%      { opacity: 0.65; transform: translate3d(22px, 12px, 0) scaleX(0.95); }
  74%      { opacity: 0; }
}
@keyframes hsrBossGlitchBarB {
  0%, 100% { opacity: 0; transform: translate3d(0, 0, 0) scaleX(0.7); }
  26%      { opacity: 0.80; transform: translate3d(16px, -8px, 0) scaleX(1); }
  34%      { opacity: 0; transform: translate3d(-12px, 5px, 0) scaleX(0.85); }
  78%      { opacity: 0.55; transform: translate3d(-20px, -6px, 0) scaleX(0.92); }
  84%      { opacity: 0; }
}

/* Scrolling crimson-magenta hazard caution tape strips */
.hsr-boss-tape {
  position: absolute;
  left: 0;
  right: 0;
  height: 36px;
  z-index: 3;
  pointer-events: none !important;
  overflow: hidden;
  display: flex;
  align-items: center;
  background: repeating-linear-gradient(
    -45deg,
    rgba(190, 18, 60, 0.94) 0px,
    rgba(190, 18, 60, 0.94) 16px,
    rgba(104, 15, 68, 0.96) 16px,
    rgba(104, 15, 68, 0.96) 32px
  );
  will-change: transform;
}
.hsr-boss-tape.is-top {
  top: 0;
  border-bottom: 1.5px solid rgba(253, 224, 71, 0.72);
  box-shadow: 0 5px 22px rgba(225, 29, 72, 0.48), inset 0 -1px 0 rgba(34, 211, 238, 0.35);
  transform: translate3d(0, -100%, 0);
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.hsr-boss-tape.is-bottom {
  bottom: 0;
  border-top: 1.5px solid rgba(253, 224, 71, 0.72);
  box-shadow: 0 -5px 22px rgba(225, 29, 72, 0.48), inset 0 1px 0 rgba(34, 211, 238, 0.35);
  transform: translate3d(0, 100%, 0);
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.hsr-boss-warn-overlay.visible .hsr-boss-tape.is-top,
.hsr-boss-warn-overlay.visible .hsr-boss-tape.is-bottom {
  transform: translate3d(0, 0, 0);
}
.hsr-boss-warn-overlay.leaving .hsr-boss-tape.is-top {
  transform: translate3d(0, -100%, 0);
}
.hsr-boss-warn-overlay.leaving .hsr-boss-tape.is-bottom {
  transform: translate3d(0, 100%, 0);
}

.hsr-boss-tape-track {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  width: max-content;
  will-change: transform;
}
.hsr-boss-tape.is-top .hsr-boss-tape-track {
  animation: hsrBossTapeScrollLeft 15s linear infinite;
}
.hsr-boss-tape.is-bottom .hsr-boss-tape-track {
  animation: hsrBossTapeScrollRight 15s linear infinite;
}
.hsr-boss-tape-seg {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 12.5px;
  font-weight: 900;
  letter-spacing: 2.4px;
  color: #fff7ed;
  text-shadow: 0 1px 6px rgba(10, 2, 20, 0.92), 0 0 10px rgba(253, 224, 71, 0.50);
  padding-right: 26px;
}
@keyframes hsrBossTapeScrollLeft {
  0%   { transform: translate3d(0, 0, 0); }
  100% { transform: translate3d(-50%, 0, 0); }
}
@keyframes hsrBossTapeScrollRight {
  0%   { transform: translate3d(-50%, 0, 0); }
  100% { transform: translate3d(0, 0, 0); }
}

/* Center full-width sweeping slanted neon warning banner */
.hsr-boss-warn-stage {
  position: relative;
  z-index: 4;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none !important;
  will-change: transform;
}
.hsr-boss-warn-overlay.visible .hsr-boss-warn-stage {
  animation: hsrBossWarnMicroShake 180ms cubic-bezier(0.36, 0.07, 0.19, 0.97) 45ms 1;
}
@keyframes hsrBossWarnMicroShake {
  0%   { transform: translate3d(0, 0, 0); }
  20%  { transform: translate3d(-5px, 3px, 0); }
  40%  { transform: translate3d(5px, -3px, 0); }
  62%  { transform: translate3d(-3.5px, -2px, 0); }
  82%  { transform: translate3d(2.5px, 2px, 0); }
  100% { transform: translate3d(0, 0, 0); }
}

.hsr-boss-warn-band {
  position: relative;
  width: 108%;
  margin-left: -4%;
  margin-right: -4%;
  overflow: hidden;
  background: linear-gradient(
    90deg,
    rgba(22, 6, 40, 0.92) 0%,
    rgba(104, 14, 70, 0.95) 18%,
    rgba(162, 16, 62, 0.96) 50%,
    rgba(92, 18, 120, 0.95) 82%,
    rgba(20, 7, 42, 0.92) 100%
  );
  box-shadow:
    0 0 58px rgba(225, 29, 72, 0.50),
    0 0 96px rgba(168, 85, 247, 0.34),
    inset 0 0 44px rgba(253, 224, 71, 0.12);
  transform: skewY(-1.7deg) scaleY(0.08);
  opacity: 0;
  will-change: transform, opacity;
}
.hsr-boss-warn-overlay.visible .hsr-boss-warn-band {
  animation: hsrBossBandSlam 0.34s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.hsr-boss-warn-overlay.leaving .hsr-boss-warn-band {
  animation: none;
  transform: skewY(-1.7deg) scaleY(0.86);
  opacity: 0;
  transition: transform 0.20s ease, opacity 0.20s ease;
}
@keyframes hsrBossBandSlam {
  0%   { opacity: 0; transform: skewY(-1.7deg) scaleY(0.08) scaleX(1.06); }
  58%  { opacity: 1; transform: skewY(-1.7deg) scaleY(1.05) scaleX(1); }
  100% { opacity: 1; transform: skewY(-1.7deg) scaleY(1) scaleX(1); }
}

.hsr-boss-warn-band::before,
.hsr-boss-warn-band::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  height: 3.5px;
  background: linear-gradient(90deg, #22d3ee 0%, #f43f5e 22%, #fde047 50%, #d946ef 78%, #22d3ee 100%);
  box-shadow: 0 0 16px rgba(244, 63, 94, 0.85), 0 0 28px rgba(217, 70, 239, 0.55);
  z-index: 2;
}
.hsr-boss-warn-band::before { top: 0; }
.hsr-boss-warn-band::after  { bottom: 0; }

.hsr-boss-warn-sweep {
  position: absolute;
  top: -20%;
  bottom: -20%;
  width: 34%;
  left: -40%;
  background: linear-gradient(
    112deg,
    transparent 0%,
    rgba(34, 211, 238, 0.14) 28%,
    rgba(255, 255, 255, 0.42) 50%,
    rgba(253, 224, 71, 0.22) 70%,
    transparent 100%
  );
  pointer-events: none !important;
  will-change: transform;
  z-index: 1;
}
.hsr-boss-warn-overlay.visible .hsr-boss-warn-sweep {
  animation: hsrBossWarnLightSweep 0.82s cubic-bezier(0.22, 1, 0.36, 1) 0.10s forwards;
}
@keyframes hsrBossWarnLightSweep {
  0%   { transform: translate3d(0, 0, 0); }
  100% { transform: translate3d(440%, 0, 0); }
}

.hsr-boss-warn-inner {
  position: relative;
  z-index: 3;
  transform: skewY(1.7deg);
  padding: 26px 40px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 10px;
}
.hsr-boss-warn-kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0;
  border-radius: 0;
  background: transparent;
  border: none;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: clamp(11px, 1.1vw, 13.5px);
  font-weight: 900;
  letter-spacing: 3px;
  color: #67e8f9;
  text-shadow: 0 0 12px rgba(34, 211, 238, 0.85), 0 1px 4px rgba(10, 3, 24, 0.92);
  box-shadow: none;
}
.hsr-boss-warn-headline {
  font-size: clamp(24px, 3.3vw, 44px);
  font-weight: 900;
  letter-spacing: 2px;
  line-height: 1.18;
  color: #ffffff;
  text-shadow:
    -2px 0 0 rgba(34, 211, 238, 0.82),
    2px 0 0 rgba(244, 63, 94, 0.85),
    0 0 24px rgba(253, 224, 71, 0.65),
    0 4px 16px rgba(10, 3, 24, 0.90);
  will-change: transform;
}
.hsr-boss-warn-overlay.visible .hsr-boss-warn-headline {
  animation: hsrBossHeadlinePop 0.42s cubic-bezier(0.22, 1, 0.36, 1) 0.08s 1;
}
@keyframes hsrBossHeadlinePop {
  0%   { transform: scale(1.12) skewX(-6deg); opacity: 0.4; }
  45%  { transform: scale(0.985) skewX(2.5deg); opacity: 1; }
  72%  { transform: scale(1.01) skewX(-1deg); }
  100% { transform: scale(1) skewX(0deg); }
}
.hsr-boss-warn-sub {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0 0;
  border-radius: 0;
  background: transparent;
  border: none;
  color: #fef08a;
  font-size: clamp(13.5px, 1.38vw, 17.5px);
  font-weight: 800;
  letter-spacing: 2.4px;
  text-shadow: 0 1px 10px rgba(8, 2, 20, 0.95), 0 0 16px rgba(250, 204, 21, 0.42);
  box-shadow: none;
}
.hsr-boss-warn-skip {
  position: absolute;
  bottom: 48px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 5;
  pointer-events: none !important;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 1.4px;
  color: rgba(245, 208, 254, 0.88);
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.80);
  opacity: 0;
  transition: opacity 0.24s ease;
}
.hsr-boss-warn-overlay.can-skip .hsr-boss-warn-skip {
  opacity: 0.92;
}

/* ---------- 8. Silver Wolf Lv.999 BOSS Rules Sub-Window Modal ---------- */
.hsr-boss-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 285;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  background: radial-gradient(
    circle at 50% 35%,
    rgba(88, 28, 135, 0.50) 0%,
    rgba(11, 5, 26, 0.84) 100%
  );
  backdrop-filter: blur(11px);
  -webkit-backdrop-filter: blur(11px);
  opacity: 0;
  transition: opacity 0.22s ease;
}
.hsr-boss-modal-backdrop.visible {
  opacity: 1;
}
.hsr-boss-modal-backdrop.leaving {
  opacity: 0;
  pointer-events: none !important;
  transition: opacity 0.18s ease;
}
.hsr-boss-modal-backdrop.is-review {
  cursor: pointer;
}

.hsr-boss-modal-card {
  position: relative;
  width: 100%;
  max-width: 580px;
  max-height: calc(100vh - 28px);
  overflow-y: auto;
  border-radius: 22px;
  background: linear-gradient(
    164deg,
    rgba(24, 11, 48, 0.96) 0%,
    rgba(36, 14, 68, 0.95) 54%,
    rgba(18, 9, 38, 0.97) 100%
  );
  border: 1px solid rgba(217, 70, 239, 0.46);
  box-shadow:
    0 26px 70px rgba(6, 2, 18, 0.74),
    0 0 42px rgba(192, 38, 211, 0.28),
    inset 0 1px 0 rgba(103, 232, 249, 0.34);
  padding: 17px 20px 15px;
  color: #f5f3ff;
  cursor: default;
  transform: translateY(14px) scale(0.95);
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}
.hsr-boss-modal-backdrop.visible .hsr-boss-modal-card {
  transform: translateY(0) scale(1);
}
.hsr-boss-modal-backdrop.leaving .hsr-boss-modal-card {
  transform: translateY(8px) scale(0.97);
}
.hsr-boss-modal-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none !important;
  background:
    linear-gradient(rgba(192, 132, 252, 0.06) 1px, transparent 1px),
    linear-gradient(90deg, rgba(192, 132, 252, 0.06) 1px, transparent 1px);
  background-size: 28px 28px;
  opacity: 0.45;
}
.hsr-boss-modal-accent {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  border-radius: 22px 22px 0 0;
  background: linear-gradient(90deg, #22d3ee 0%, #d946ef 42%, #f43f5e 74%, #fde047 100%);
  box-shadow: 0 0 14px rgba(217, 70, 239, 0.65);
}
.hsr-boss-modal-body {
  position: relative;
  z-index: 2;
}
.hsr-boss-modal-close {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 4;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid rgba(192, 132, 252, 0.34);
  background: rgba(46, 20, 84, 0.72);
  color: #e9d5ff;
  font-size: 14px;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.14s ease, border-color 0.14s ease, transform 0.14s ease;
}
.hsr-boss-modal-close:hover {
  background: rgba(217, 70, 239, 0.32);
  border-color: rgba(103, 232, 249, 0.68);
  color: #ffffff;
  transform: scale(1.06);
}

.hsr-boss-modal-header {
  display: flex;
  align-items: center;
  gap: 13px;
  margin-bottom: 10px;
}
.hsr-boss-modal-portrait {
  width: 68px;
  height: 68px;
  flex: 0 0 68px;
  border-radius: 16px;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 50% 35%, rgba(217, 70, 239, 0.44) 0%, rgba(56, 16, 98, 0.92) 100%);
  border: 1.5px solid rgba(103, 232, 249, 0.65);
  box-shadow: 0 0 20px rgba(217, 70, 239, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.34);
}
.hsr-boss-modal-portrait::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none !important;
  background: repeating-linear-gradient(
    0deg,
    rgba(103, 232, 249, 0.08) 0px,
    rgba(103, 232, 249, 0.08) 1px,
    transparent 1px,
    transparent 4px
  );
}
.hsr-boss-modal-portrait img {
  width: 64px;
  height: 64px;
  object-fit: contain;
  display: block;
  filter: drop-shadow(0 3px 8px rgba(217, 70, 239, 0.50));
  animation: hsrBossPortraitFloat 2.6s ease-in-out infinite;
  will-change: transform;
}
@keyframes hsrBossPortraitFloat {
  0%, 100% { transform: translate3d(0, 1px, 0) scale(1); }
  50%      { transform: translate3d(0, -3px, 0) scale(1.03); }
}

.hsr-boss-modal-headtext {
  flex: 1;
  min-width: 0;
  padding-right: 18px;
}
.hsr-boss-modal-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  border-radius: 0;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 1.4px;
  background: transparent;
  border: none;
  color: #fde047;
  text-shadow: 0 0 10px rgba(250, 204, 21, 0.45);
  box-shadow: none;
}
.hsr-boss-modal-title {
  margin-top: 5px;
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 0.5px;
  line-height: 1.2;
  background: linear-gradient(95deg, #67e8f9 0%, #ffffff 36%, #f0abfc 74%, #fde047 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hsr-boss-modal-code {
  margin-top: 2px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;
  color: rgba(165, 243, 252, 0.68);
}

.hsr-boss-modal-story {
  position: relative;
  padding: 3px 4px 3px 13px;
  border-radius: 0;
  margin-bottom: 12px;
  background: transparent;
  border: none;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.52;
  color: #e9d5ff;
}
.hsr-boss-modal-story::before {
  content: "";
  position: absolute;
  left: 0;
  top: 4px;
  bottom: 4px;
  width: 3px;
  border-radius: 2px;
  background: linear-gradient(180deg, #22d3ee 0%, #d946ef 100%);
}
.hsr-boss-modal-story strong {
  color: #fef08a;
  font-weight: 800;
}

.hsr-boss-rules-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
  margin-bottom: 12px;
  padding: 10px 0;
  border-top: 1px solid rgba(192, 132, 252, 0.20);
  border-bottom: 1px solid rgba(192, 132, 252, 0.20);
}
@media (max-width: 520px) {
  .hsr-boss-rules-grid {
    grid-template-columns: 1fr;
  }
}
.hsr-boss-rule-card {
  padding: 2px 4px 2px 10px;
  border-radius: 0;
  background: transparent;
  border: none;
  border-left: 2px solid rgba(103, 232, 249, 0.45);
  box-shadow: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hsr-boss-rule-card.is-featured {
  grid-column: 1 / -1;
  background: transparent;
  border: none;
  border-left: 2.5px solid rgba(251, 113, 133, 0.85);
  box-shadow: none;
  padding-top: 4px;
}
.hsr-boss-rule-head {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 900;
  color: #67e8f9;
  line-height: 1.25;
}
.hsr-boss-rule-card.is-featured .hsr-boss-rule-head {
  color: #fde047;
}
.hsr-boss-rule-desc {
  font-size: 12px;
  font-weight: 600;
  color: #e2e8f0;
  line-height: 1.42;
}
.hsr-boss-rule-desc strong {
  color: #ffffff;
  font-weight: 800;
}
.hsr-boss-rule-desc .hsr-boss-heart {
  color: #fb7185;
  font-weight: 900;
  text-shadow: 0 0 8px rgba(244, 63, 94, 0.58);
}

.hsr-boss-modal-tip {
  padding: 2px 0;
  border-radius: 0;
  margin-bottom: 12px;
  background: transparent;
  border: none;
  font-size: 12px;
  font-weight: 800;
  color: #6ee7b7;
  text-shadow: 0 0 10px rgba(16, 185, 129, 0.36);
  text-align: center;
  line-height: 1.4;
}

.hsr-boss-modal-actions {
  display: flex;
  align-items: center;
  justify-content: center;
}
.hsr-boss-modal-cta {
  position: relative;
  overflow: hidden;
  min-width: 272px;
  padding: 10px 26px;
  border-radius: 999px;
  border: 1px solid rgba(253, 224, 71, 0.58);
  cursor: pointer;
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.9px;
  color: #ffffff;
  background: linear-gradient(135deg, #e11d48 0%, #c026d3 52%, #7c3aed 100%);
  box-shadow:
    0 8px 24px rgba(217, 70, 239, 0.46),
    0 0 18px rgba(244, 63, 94, 0.34),
    inset 0 1px 0 rgba(255, 255, 255, 0.38);
  transition: transform 0.14s ease, box-shadow 0.14s ease, filter 0.14s ease;
}
.hsr-boss-modal-cta::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: -45%;
  width: 35%;
  background: linear-gradient(110deg, transparent 0%, rgba(255, 255, 255, 0.36) 50%, transparent 100%);
  pointer-events: none !important;
  animation: hsrBossCtaSheen 2.8s ease-in-out infinite;
}
@keyframes hsrBossCtaSheen {
  0%, 58%  { transform: translate3d(0, 0, 0); opacity: 0; }
  62%      { opacity: 1; }
  100%     { transform: translate3d(440%, 0, 0); opacity: 0; }
}
.hsr-boss-modal-cta:hover {
  transform: translateY(-1.5px) scale(1.015);
  filter: brightness(1.08);
  box-shadow:
    0 10px 28px rgba(217, 70, 239, 0.56),
    0 0 24px rgba(253, 224, 71, 0.30),
    inset 0 1px 0 rgba(255, 255, 255, 0.48);
}
.hsr-boss-modal-cta:active {
  transform: translateY(0) scale(0.99);
}
.hsr-boss-modal-cta.is-review {
  background: linear-gradient(135deg, #0891b2 0%, #4f46e5 100%);
  border-color: rgba(103, 232, 249, 0.60);
  box-shadow:
    0 8px 22px rgba(8, 145, 178, 0.38),
    inset 0 1px 0 rgba(255, 255, 255, 0.32);
}
`;

  function ensureStyles() {
    if (typeof global.document === "undefined") return;
    if (global.document.getElementById(STYLE_ID)) return;
    const style = global.document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CEREMONY_CSS;
    (global.document.head || global.document.documentElement).appendChild(style);
  }

  /* ==================== ROLE METADATA & HELPERS ==================== */
  function getRoleTheme(role, is5p) {
    const r = String(role || "").trim();
    if (r === "主公") {
      return {
        badge: "主",
        title: "主公",
        kicker: "IDENTITY REVEAL · LORD",
        goal: "明牌领衔 · 联合忠臣清剿全部反贼与内奸！",
        grad: "linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)",
        ink: "#92400e",
        soft: "rgba(245, 158, 11, 0.13)",
        glow: "rgba(245, 158, 11, 0.34)",
        ring: "rgba(245, 158, 11, 0.32)",
      };
    }
    if (r === "忠臣") {
      return {
        badge: "忠",
        title: "忠臣",
        kicker: "IDENTITY REVEAL · LOYALIST",
        goal: "隐匿护主 · 协助主公击败所有反贼与内奸！",
        grad: "linear-gradient(135deg, #38bdf8 0%, #3b82f6 100%)",
        ink: "#1d4ed8",
        soft: "rgba(56, 189, 248, 0.14)",
        glow: "rgba(56, 189, 248, 0.34)",
        ring: "rgba(56, 189, 248, 0.32)",
      };
    }
    if (r === "反贼") {
      return {
        badge: "反",
        title: "反贼",
        kicker: "IDENTITY REVEAL · REBEL",
        goal: "集火破阵 · 联手击倒主公即可夺取胜利！",
        grad: "linear-gradient(135deg, #fb7185 0%, #e11d48 100%)",
        ink: "#be123c",
        soft: "rgba(244, 63, 94, 0.12)",
        glow: "rgba(244, 63, 94, 0.34)",
        ring: "rgba(244, 63, 94, 0.30)",
      };
    }
    if (r === "内奸") {
      return {
        badge: "内",
        title: "内奸",
        kicker: "IDENTITY REVEAL · RENEGADE",
        goal: "步步为营 · 平衡局势并在终局单挑击败主公！",
        grad: "linear-gradient(135deg, #a78bfa 0%, #7c3aed 100%)",
        ink: "#6b21a8",
        soft: "rgba(139, 92, 246, 0.13)",
        glow: "rgba(139, 92, 246, 0.34)",
        ring: "rgba(139, 92, 246, 0.30)",
      };
    }
    if (r === "银狼BOSS") {
      return {
        badge: "王",
        title: "银狼 Lv.999",
        kicker: "SYSTEM OVERRIDE · RAID BOSS",
        goal: "改写服务器权限 · 独自击败全部讨伐同盟！",
        grad: "linear-gradient(135deg, #d946ef 0%, #e11d48 100%)",
        ink: "#a21caf",
        soft: "rgba(217, 70, 239, 0.14)",
        glow: "rgba(217, 70, 239, 0.38)",
        ring: "rgba(217, 70, 239, 0.34)",
      };
    }
    if (r === "讨伐同盟") {
      return {
        badge: "盟",
        title: "讨伐同盟",
        kicker: "EMERGENCY ALLIANCE · RAID",
        goal: "全员协力停火 · 击破银狼触发红桃封号！",
        grad: "linear-gradient(135deg, #10b981 0%, #06b6d4 100%)",
        ink: "#047857",
        soft: "rgba(16, 185, 129, 0.13)",
        glow: "rgba(16, 185, 129, 0.32)",
        ring: "rgba(16, 185, 129, 0.30)",
      };
    }
    if (r === "红方" || (!is5p && r.includes("红"))) {
      return {
        badge: "⚔",
        title: "1v1 · 红方先手",
        kicker: "STAR RAIL DUEL · 1V1",
        goal: "巅峰单挑对决 · 率先击败对手夺得胜利！",
        grad: "linear-gradient(135deg, #f43f5e 0%, #f59e0b 100%)",
        ink: "#be123c",
        soft: "rgba(244, 63, 94, 0.12)",
        glow: "rgba(244, 63, 94, 0.32)",
        ring: "rgba(244, 63, 94, 0.28)",
      };
    }
    if (r === "蓝方" || (!is5p && r.includes("蓝"))) {
      return {
        badge: "✦",
        title: "1v1 · 蓝方后手",
        kicker: "STAR RAIL DUEL · 1V1",
        goal: "巅峰单挑对决 · 见招拆招击败对手获胜！",
        grad: "linear-gradient(135deg, #38bdf8 0%, #6366f1 100%)",
        ink: "#1d4ed8",
        soft: "rgba(56, 189, 248, 0.14)",
        glow: "rgba(99, 102, 241, 0.34)",
        ring: "rgba(99, 102, 241, 0.30)",
      };
    }
    return {
      badge: "✦",
      title: is5p ? (r || "星穹牌手") : "星穹对决 · 1v1",
      kicker: is5p ? "IDENTITY REVEAL" : "STAR RAIL DUEL · 1V1",
      goal: is5p ? "洞察全场身份 · 带领己方阵营赢得胜利！" : "一对一星穹对决 · 击败对手赢得胜利！",
      grad: "linear-gradient(135deg, #6866c4 0%, #38bdf8 100%)",
      ink: "#393c74",
      soft: "rgba(104, 102, 196, 0.12)",
      glow: "rgba(104, 102, 196, 0.30)",
      ring: "rgba(104, 102, 196, 0.28)",
    };
  }

  function roleClassForEndgame(role) {
    const r = String(role || "").trim();
    if (r === "主公" || r === "主") return "lord";
    if (r === "忠臣" || r === "忠" || r === "蓝方") return "loyal";
    if (r === "反贼" || r === "反" || r === "红方") return "rebel";
    if (r === "内奸" || r === "内") return "renegade";
    if (r === "银狼BOSS" || r === "BOSS" || r === "王" || r.includes("银狼BOSS")) return "boss";
    if (r === "讨伐同盟" || r === "同盟" || r === "盟") return "alliance";
    return "other";
  }

  function extractBorrowedHeroName(heroId, heroName) {
    const id = String(heroId || "").trim().toLowerCase();
    const raw = String(heroName || "").trim();
    if (id === "trailblazer") return "";
    if (!raw || raw === "开拓者" || raw === "穹" || raw === "星") return "";
    const m = raw.match(/^开拓者\s*[·・(\uff08]?\s*借(?:技\s*[·・]?)?\s*([^)\uff09]+)[)\uff09]?$/);
    if (m && m[1]) return m[1].trim();
    if (raw.startsWith("借技·") || raw.startsWith("借技 · ")) {
      return raw.replace(/^借技\s*[·・]\s*/, "").trim();
    }
    if (raw.startsWith("开拓者")) return "";
    return raw;
  }

  function formatHumanDisplayName(heroId, heroName) {
    const borrowed = extractBorrowedHeroName(heroId, heroName);
    return borrowed ? `开拓者（借技·${borrowed}）` : "开拓者";
  }

  function resolveEndgameHighlightQuote(game, opts, players, humanSeat) {
    const findPlayer = (seatVal, heroIdVal) => {
      if (typeof seatVal === "number") {
        const bySeat = players.find((p, i) => (typeof p.seat === "number" ? p.seat : i) === seatVal);
        if (bySeat) return bySeat;
      }
      const hid = String(heroIdVal || "").trim().toLowerCase();
      if (hid) {
        const byId = players.find((p) => String(p.hero_id || "").trim().toLowerCase() === hid);
        if (byId) return byId;
      }
      return null;
    };

    const normalizeQuote = (raw) => {
      if (!raw || typeof raw !== "object") return null;
      const say = String(raw.say || raw.text || "").trim();
      if (!say) return null;
      const seatNum = typeof raw.seat === "number" ? raw.seat : null;
      const rawHeroId = String(raw.heroId || raw.hero_id || "").trim();
      const matched = findPlayer(seatNum, rawHeroId);
      const heroId = rawHeroId || String(matched?.hero_id || "").trim();
      const heroName = String(raw.heroName || raw.hero_name || matched?.hero_name || "").trim() || "星穹牌手";
      const voiceMode = String(
        raw.voiceMode !== undefined ? raw.voiceMode
          : (raw.voice_mode !== undefined ? raw.voice_mode
            : (matched && matched.hero_id === "firefly" ? (matched.firefly_buff ? "萨姆" : "平常") : ""))
      ).trim();

      let spriteKey = String(raw.spriteKey || raw.sprite_key || "").trim();
      if (!spriteKey) {
        const isSamLine = heroId === "firefly" && (voiceMode === "萨姆" || /焦土|萨姆|燃烧|清除|铁骑/.test(say));
        if (isSamLine) {
          spriteKey = "firefly_sam";
        } else if (heroId === "silverwolf" && game?.boss_mode_active) {
          spriteKey = "silverwolf_boss";
        } else if (matched) {
          spriteKey = resolveChibiKey(matched, game);
        } else {
          spriteKey = heroId || "trailblazer";
        }
      }

      return { heroId, heroName, spriteKey, say, voiceMode };
    };

    const explicit = opts?.highlightQuote || game?.highlightQuote || game?.highlight_quote;
    const normExplicit = normalizeQuote(explicit);
    if (normExplicit) return normExplicit;

    const chatList = Array.isArray(opts?.chatHistory) && opts.chatHistory.length
      ? opts.chatHistory
      : (Array.isArray(game?.chat_history) ? game.chat_history : []);
    if (!chatList.length) return null;

    const aiCandidates = [];
    for (let i = 0; i < chatList.length; i++) {
      const c = chatList[i];
      if (!c) continue;
      const say = String(c.say || c.text || "").trim();
      if (!say) continue;
      const hid = String(c.hero_id || c.heroId || "").trim().toLowerCase();
      const isHuman = Boolean(c.is_human || c.isHuman) ||
        (humanSeat >= 0 && typeof c.seat === "number" && c.seat === humanSeat) ||
        hid === "trailblazer";
      if (isHuman) continue;
      aiCandidates.push({ c, say });
    }
    if (!aiCandidates.length) return null;

    // Prefer the most recent substantial non-human AI line (>= 6 chars), falling back to last AI line
    let picked = aiCandidates[aiCandidates.length - 1];
    for (let i = aiCandidates.length - 1; i >= 0; i--) {
      if (aiCandidates[i].say.length >= 6) {
        picked = aiCandidates[i];
        break;
      }
    }
    return normalizeQuote(picked.c);
  }

  function isPlayerOnWinningFaction(role, winnerFaction) {
    if (!role || !winnerFaction) return false;
    if (winnerFaction === "主忠") return role === "主公" || role === "忠臣";
    return role === winnerFaction;
  }

  function resolveChibiKey(p, game) {
    if (!p) return "trailblazer";
    if (p.sprite_key) return p.sprite_key;
    const isMe = game && typeof game.human_seat === "number" && p.seat === game.human_seat;
    if (isMe) return "trailblazer";
    if (p.hero_id === "silverwolf" && (game?.boss_mode_active || p.role === "银狼BOSS")) {
      return "silverwolf_boss";
    }
    if (p.hero_id === "firefly" && p.firefly_buff) {
      return "firefly_sam";
    }
    return p.hero_id || "trailblazer";
  }

  /* ==================== MATCH AWARDS COMPUTATION ==================== */
  function computeMatchAwards(game, players) {
    const events = Array.isArray(game?.all_events) && game.all_events.length
      ? game.all_events
      : (Array.isArray(game?.events) ? game.events : []);
    const chats = Array.isArray(game?.chat_history) ? game.chat_history : [];
    const humanSeat = typeof game?.human_seat === "number" ? game.human_seat : -1;

    const nameBySeat = {};
    players.forEach((p, idx) => {
      const s = typeof p.seat === "number" ? p.seat : idx;
      const isMe = s === humanSeat;
      nameBySeat[s] = isMe
        ? formatHumanDisplayName(p.hero_id, p.hero_name)
        : (p.hero_name || `${s + 1}号位`);
    });

    const dmgBySeat = {};
    const slashHitsBySeat = {};
    const healBySeat = {};
    const savesBySeat = {};
    let maxRoundFromEv = 0;

    // Seed from optional structured stats if provided
    if (game?.stats && game.stats.damage_dealt_by_seat) {
      const dMap = game.stats.damage_dealt_by_seat;
      Object.keys(dMap).forEach((k) => {
        const s = parseInt(k, 10);
        if (!Number.isNaN(s)) dmgBySeat[s] = Number(dMap[k]) || 0;
      });
    }

    const parsedDamageFromEvents = {};
    for (const rawEv of events) {
      const ev = String(rawEv || "");
      const mR = ev.match(/^\[R(\d+)\]/);
      if (mR) {
        const rn = parseInt(mR[1], 10);
        if (rn > maxRoundFromEv) maxRoundFromEv = rn;
      }

      // Exact engine damage line: "因【杀】(2号位)受到1点伤害"
      const mDmg = ev.match(/因[^(]+\((\d+)号位\)受到(\d+)点伤害/);
      if (mDmg) {
        const src = parseInt(mDmg[1], 10) - 1;
        const amt = parseInt(mDmg[2], 10) || 1;
        parsedDamageFromEvents[src] = (parsedDamageFromEvents[src] || 0) + amt;
        if (ev.includes("【杀】")) {
          slashHitsBySeat[src] = (slashHitsBySeat[src] || 0) + 1;
        }
      } else {
        // Fallback pattern for custom logs
        const mAlt = ev.match(/(\d+)号位[^，。]*?造成(\d+)点伤害/);
        if (mAlt) {
          const src = parseInt(mAlt[1], 10) - 1;
          const amt = parseInt(mAlt[2], 10) || 1;
          parsedDamageFromEvents[src] = (parsedDamageFromEvents[src] || 0) + amt;
        }
      }

      // Peaches, dying rescues & heals
      const mSave = ev.match(/(\d+)号位\([^)]+\)\s*用\s*.+?\s*(?:救了|救回)\s*(\d+)号位/);
      if (mSave) {
        const saver = parseInt(mSave[1], 10) - 1;
        healBySeat[saver] = (healBySeat[saver] || 0) + 1;
        savesBySeat[saver] = (savesBySeat[saver] || 0) + 1;
        continue;
      }
      const mPeach = ev.match(/(\d+)号位\([^)]+\)\s*使用【桃】/);
      if (mPeach) {
        const s = parseInt(mPeach[1], 10) - 1;
        healBySeat[s] = (healBySeat[s] || 0) + 1;
        continue;
      }
      const mM7 = ev.match(/(\d+)号位\([^)]+\)\s*发动【冰晶照拂】/);
      if (mM7) {
        const s = parseInt(mM7[1], 10) - 1;
        healBySeat[s] = (healBySeat[s] || 0) + 1;
        continue;
      }
      const mTy = ev.match(/(\d+)号位\([^)]+\)\s*使用【桃园结义】/);
      if (mTy) {
        const s = parseInt(mTy[1], 10) - 1;
        healBySeat[s] = (healBySeat[s] || 0) + 1;
      }
    }

    // Use parsed event damage if structured stats weren't provided
    if (!Object.keys(dmgBySeat).length) {
      Object.assign(dmgBySeat, parsedDamageFromEvents);
    }

    // 1) Output Star (Most damage dealt)
    let topDmgSeat = -1, topDmg = 0;
    Object.keys(dmgBySeat).forEach((k) => {
      const s = parseInt(k, 10);
      const val = dmgBySeat[s] || 0;
      if (val > topDmg) {
        topDmg = val;
        topDmgSeat = s;
      }
    });
    const seatLabel = (s) => {
      if (nameBySeat[s]) return nameBySeat[s];
      return s === humanSeat ? "开拓者" : `${s + 1}号位`;
    };

    const outputAward = topDmg > 0
      ? {
          label: "⚔️ 输出之星",
          val: `${seatLabel(topDmgSeat)} · ${topDmg}点伤害`,
          sub: slashHitsBySeat[topDmgSeat] ? `命中 ${slashHitsBySeat[topDmgSeat]} 记【杀】` : "全场最高伤害输出",
        }
      : {
          label: "⚔️ 输出之星",
          val: "风平浪静",
          sub: "本局暂无有效伤害记录",
        };

    // 2) Chatterbox King (Most voice lines spoken — prefer AI characters over human quick-chat)
    const aiChatCountByKey = {};
    const humanChatCountByKey = {};
    const chatLabelByKey = {};
    let totalChats = 0;
    let aiUtterCount = 0;

    for (const c of chats) {
      if (!c || !String(c.say || "").trim()) continue;
      totalChats += 1;
      const isHumanChat = Boolean(c.is_human) || (humanSeat >= 0 && typeof c.seat === "number" && c.seat === humanSeat);
      const key = typeof c.seat === "number"
        ? `seat:${c.seat}`
        : (isHumanChat ? "human:self" : `hero:${c.hero_name || "牌手"}`);

      if (isHumanChat) {
        humanChatCountByKey[key] = (humanChatCountByKey[key] || 0) + 1;
      } else {
        aiUtterCount += 1;
        aiChatCountByKey[key] = (aiChatCountByKey[key] || 0) + 1;
      }

      if (!chatLabelByKey[key]) {
        if (typeof c.seat === "number" && nameBySeat[c.seat]) {
          chatLabelByKey[key] = nameBySeat[c.seat];
        } else if (isHumanChat) {
          chatLabelByKey[key] = formatHumanDisplayName(c.hero_id, c.hero_name);
        } else {
          chatLabelByKey[key] = c.hero_name || "牌手";
        }
      }
    }

    const pickTopChat = (bucket) => {
      let bestKey = null, bestCount = 0;
      Object.keys(bucket).forEach((k) => {
        if (bucket[k] > bestCount) {
          bestCount = bucket[k];
          bestKey = k;
        }
      });
      return { key: bestKey, count: bestCount };
    };

    const aiTopChat = pickTopChat(aiChatCountByKey);
    const chosenChat = aiTopChat.count > 0 ? aiTopChat : pickTopChat(humanChatCountByKey);
    const chatterSub = aiUtterCount > 0
      ? (totalChats > aiUtterCount ? `AI 共发言 ${aiUtterCount} 句（含玩家共 ${totalChats} 条）` : `全场共触发 ${aiUtterCount} 句角色语音`)
      : `全场共触发 ${totalChats} 条语音对话`;
    const chatterAward = chosenChat.count > 0
      ? {
          label: "🎙️ 话痨之王",
          val: `${chatLabelByKey[chosenChat.key]} · ${chosenChat.count}句`,
          sub: chatterSub,
        }
      : {
          label: "🎙️ 话痨之王",
          val: "沉默是金 · 0句",
          sub: "全员专注出牌中",
        };

    // 3) Rescue Star (Most peaches/heals) OR Rounds count fallback
    let topHealSeat = -1, topHeal = 0;
    Object.keys(healBySeat).forEach((k) => {
      const s = parseInt(k, 10);
      const val = healBySeat[s] || 0;
      if (val > topHeal) {
        topHeal = val;
        topHealSeat = s;
      }
    });
    const rounds = Number(game?.board?.round_num || game?.rounds || maxRoundFromEv || 1);
    const steps = Number(game?.total_steps || 0);
    const thirdAward = topHeal > 0
      ? {
          label: "🍑 救场之星",
          val: `${seatLabel(topHealSeat)} · ${topHeal}次`,
          sub: savesBySeat[topHealSeat]
            ? `含 ${savesBySeat[topHealSeat]} 次濒死力挽狂澜`
            : "稳健续航守护团队",
        }
      : {
          label: "⚡ 牌局轮数",
          val: `共 ${rounds} 轮`,
          sub: steps > 0 ? `累计 ${steps} 步回合决策` : "速战速决的星穹博弈",
        };

    return { awards: [outputAward, chatterAward, thirdAward], rounds };
  }

  /* ==================== COMMEMORATIVE MATCH POSTER HELPERS (100% PURE LOCAL) ==================== */
  const POSTER_FONT =
    '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Segoe UI", system-ui, -apple-system, sans-serif';

  function loadImageSafe(url, timeoutMs = 3000) {
    return new Promise((resolve) => {
      if (!url || typeof global.Image !== "function") {
        resolve(null);
        return;
      }
      let settled = false;
      const img = new global.Image();
      const finish = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        img.onload = null;
        img.onerror = null;
        resolve(val);
      };
      img.crossOrigin = "anonymous";
      const timer = setTimeout(() => finish(null), timeoutMs);
      if (timer && typeof timer.unref === "function") timer.unref();
      img.onload = () => {
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        finish(w > 0 && h > 0 ? img : null);
      };
      img.onerror = () => finish(null);
      try {
        img.src = url;
      } catch (_) {
        finish(null);
      }
    });
  }

  function loadChibiSpriteSafe(spKey, cache) {
    const cleanKey = String(spKey || "trailblazer").trim() || "trailblazer";
    const map = cache || new Map();
    const fetchUrl = (key) => {
      const url = `/assets/chibis/${encodeURIComponent(key)}/idle.png`;
      if (!map.has(url)) {
        map.set(url, loadImageSafe(url, 3000));
      }
      return map.get(url);
    };
    return fetchUrl(cleanKey).then((img) => {
      if (img || cleanKey === "trailblazer") return img;
      return fetchUrl("trailblazer");
    });
  }

  function computeMcAuditSummary(src, opts) {
    const audited = Boolean(opts?.mcAudited || src?.mc_audited);
    if (!audited) return null;

    const explicitGrade = opts?.mcGrade || src?.mc_grade;
    if (explicitGrade) {
      return {
        grade: String(explicitGrade).trim(),
        brilliant: Number(opts?.mcBrilliant ?? src?.mc_brilliant ?? 0) || 0,
        blunders: Number(opts?.mcBlunders ?? src?.mc_blunders ?? 0) || 0,
        avgGap: typeof (opts?.mcAvgGap ?? src?.mc_avg_gap) === "number"
          ? (opts?.mcAvgGap ?? src?.mc_avg_gap)
          : null,
      };
    }

    const tl = Array.isArray(src?.timeline) ? src.timeline : [];
    const pts = [];
    for (let i = 0; i < tl.length; i++) {
      const au = tl[i]?.mc_audit;
      if (au && au.human_wr != null) {
        pts.push({ gap: Number(au.mc_gap) || 0, edge: Number(au.edge_vs_sb) || 0 });
      }
    }
    if (!pts.length) {
      for (let i = 0; i < tl.length; i++) {
        const au = tl[i]?.mc_audit;
        if (au && (au.mc_gap != null || au.edge_vs_sb != null)) {
          pts.push({ gap: Number(au.mc_gap) || 0, edge: Number(au.edge_vs_sb) || 0 });
        }
      }
    }
    if (!pts.length) {
      return { grade: "A", brilliant: 0, blunders: 0, avgGap: null };
    }
    const brilliant = pts.filter((p) => p.edge >= 0.10).length;
    const blunders = pts.filter((p) => p.gap >= 0.12).length;
    const avgGap = pts.reduce((acc, p) => acc + p.gap, 0) / pts.length;
    const grade = (blunders === 0 && avgGap < 0.035)
      ? "S"
      : (avgGap < 0.06 ? "A+" : (avgGap < 0.10 ? "A" : "B"));
    return { grade, brilliant, blunders, avgGap };
  }

  function getPosterRolePalette(role, isBossTheme) {
    const cls = roleClassForEndgame(role);
    if (cls === "lord") {
      return isBossTheme
        ? { bg: "#d97706", bg2: "#f59e0b", text: "#fffbeb", border: "rgba(254, 240, 138, 0.65)" }
        : { bg: "#fef3c7", bg2: "#fde68a", text: "#92400e", border: "rgba(245, 158, 11, 0.35)" };
    }
    if (cls === "loyal") {
      return isBossTheme
        ? { bg: "#1d4ed8", bg2: "#0284c7", text: "#eff6ff", border: "rgba(186, 230, 253, 0.55)" }
        : { bg: "#dbeafe", bg2: "#e0f2fe", text: "#1d4ed8", border: "rgba(59, 130, 246, 0.28)" };
    }
    if (cls === "rebel") {
      return isBossTheme
        ? { bg: "#be123c", bg2: "#f43f5e", text: "#fff1f2", border: "rgba(253, 164, 175, 0.58)" }
        : { bg: "#ffe4e6", bg2: "#fecdd3", text: "#be123c", border: "rgba(244, 63, 94, 0.28)" };
    }
    if (cls === "renegade") {
      return isBossTheme
        ? { bg: "#6d28d9", bg2: "#a855f7", text: "#f5f3ff", border: "rgba(216, 180, 254, 0.58)" }
        : { bg: "#f3e8ff", bg2: "#e9d5ff", text: "#7e22ce", border: "rgba(168, 85, 247, 0.28)" };
    }
    if (cls === "boss") {
      return { bg: "#c026d3", bg2: "#e11d48", text: "#ffffff", border: "rgba(103, 232, 249, 0.82)" };
    }
    if (cls === "alliance") {
      return isBossTheme
        ? { bg: "#059669", bg2: "#0891b2", text: "#ecfdf5", border: "rgba(167, 243, 208, 0.62)" }
        : { bg: "#d1fae5", bg2: "#ccfbf1", text: "#065f46", border: "rgba(16, 185, 129, 0.30)" };
    }
    return isBossTheme
      ? { bg: "rgba(196, 181, 253, 0.22)", bg2: "rgba(165, 180, 252, 0.16)", text: "#e9d5ff", border: "rgba(196, 181, 253, 0.36)" }
      : { bg: "rgba(104, 108, 196, 0.14)", bg2: "rgba(129, 140, 248, 0.14)", text: "#4a4894", border: "rgba(104, 108, 196, 0.22)" };
  }

  function posterRoundRectPath(ctx, x, y, w, h, radius) {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function posterFillStar4(ctx, cx, cy, r) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + r * 0.16, cy - r * 0.16, cx + r, cy);
    ctx.quadraticCurveTo(cx + r * 0.16, cy + r * 0.16, cx, cy + r);
    ctx.quadraticCurveTo(cx - r * 0.16, cy + r * 0.16, cx - r, cy);
    ctx.quadraticCurveTo(cx - r * 0.16, cy - r * 0.16, cx, cy - r);
    ctx.closePath();
    ctx.fill();
  }

  function posterTruncateText(ctx, text, maxW) {
    const str = String(text == null ? "" : text);
    if (!str || maxW <= 0) return "";
    if (ctx.measureText(str).width <= maxW) return str;
    const ell = "…";
    const ellW = ctx.measureText(ell).width;
    if (ellW >= maxW) return ell;
    let lo = 0;
    let hi = str.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(str.slice(0, mid)).width + ellW <= maxW) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return str.slice(0, lo) + ell;
  }

  function posterDrawImageContain(ctx, img, x, y, w, h) {
    if (!img) return;
    const iw = img.naturalWidth || img.width || 0;
    const ih = img.naturalHeight || img.height || 0;
    if (iw <= 0 || ih <= 0) return;
    const scale = Math.min(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function posterDataUrlToBlob(dataUrl) {
    if (
      !dataUrl ||
      typeof global.Blob !== "function" ||
      typeof global.atob !== "function" ||
      typeof Uint8Array !== "function"
    ) {
      return null;
    }
    try {
      const commaIdx = dataUrl.indexOf(",");
      if (commaIdx < 0) return null;
      const header = dataUrl.slice(0, commaIdx);
      const b64 = dataUrl.slice(commaIdx + 1);
      const mimeMatch = header.match(/data:([^;]+);base64/i);
      const mime = mimeMatch ? mimeMatch[1] : "image/png";
      const bin = global.atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return new global.Blob([bytes], { type: mime });
    } catch (_) {
      return null;
    }
  }

  function posterDrawPill(ctx, x, y, text, opts) {
    const o = opts || {};
    const font = o.font || `800 12px ${POSTER_FONT}`;
    const padX = o.padX != null ? o.padX : 12;
    const h = o.h != null ? o.h : 24;
    const maxW = o.maxW || 9999;

    ctx.save();
    ctx.font = font;
    const label = posterTruncateText(ctx, text, Math.max(24, maxW - padX * 2));
    const tw = ctx.measureText(label).width;
    const w = Math.min(maxW, Math.ceil(tw + padX * 2));
    const drawX = o.align === "center" ? x - w / 2 : (o.align === "right" ? x - w : x);

    if (o.shadowColor && o.shadowBlur) {
      ctx.shadowColor = o.shadowColor;
      ctx.shadowBlur = o.shadowBlur;
      ctx.shadowOffsetY = o.shadowOffsetY || 0;
    }
    posterRoundRectPath(ctx, drawX, y, w, h, h / 2);
    if (o.bg2) {
      const grad = ctx.createLinearGradient(drawX, y, drawX + w, y + h);
      grad.addColorStop(0, o.bg || "#6366f1");
      grad.addColorStop(1, o.bg2);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = o.bg || "rgba(99, 102, 241, 0.14)";
    }
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    if (o.border) {
      ctx.lineWidth = o.borderWidth || 1;
      ctx.strokeStyle = o.border;
      ctx.stroke();
    }

    ctx.fillStyle = o.text || "#2c2f5e";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, drawX + w / 2, y + h / 2 + 0.5);
    ctx.restore();
    return { x: drawX, y, w, h };
  }

  function drawPosterBackdrop(ctx, W, H, isBossTheme, outcome) {
    ctx.save();
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (isBossTheme) {
      bgGrad.addColorStop(0, "#1e103d");
      bgGrad.addColorStop(0.52, "#2b0d54");
      bgGrad.addColorStop(1, "#3b0764");
    } else {
      bgGrad.addColorStop(0, "#d4d6fc");
      bgGrad.addColorStop(0.5, "#e2e1fe");
      bgGrad.addColorStop(1, "#ede9fe");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle thematic radial starlight / neon auras
    const rad1 = ctx.createRadialGradient(200, 110, 16, 200, 110, 460);
    if (isBossTheme) {
      rad1.addColorStop(0, "rgba(34, 211, 238, 0.28)");
      rad1.addColorStop(0.55, "rgba(168, 85, 247, 0.12)");
      rad1.addColorStop(1, "rgba(30, 16, 61, 0)");
    } else if (outcome === "win") {
      rad1.addColorStop(0, "rgba(253, 224, 71, 0.44)");
      rad1.addColorStop(0.55, "rgba(254, 240, 138, 0.18)");
      rad1.addColorStop(1, "rgba(237, 233, 254, 0)");
    } else if (outcome === "draw") {
      rad1.addColorStop(0, "rgba(125, 211, 252, 0.42)");
      rad1.addColorStop(1, "rgba(237, 233, 254, 0)");
    } else {
      rad1.addColorStop(0, "rgba(196, 181, 253, 0.46)");
      rad1.addColorStop(1, "rgba(237, 233, 254, 0)");
    }
    ctx.fillStyle = rad1;
    ctx.fillRect(0, 0, W, H);

    const rad2 = ctx.createRadialGradient(W - 180, H - 100, 20, W - 180, H - 100, 480);
    if (isBossTheme) {
      rad2.addColorStop(0, "rgba(232, 121, 249, 0.32)");
      rad2.addColorStop(0.55, "rgba(244, 63, 94, 0.12)");
      rad2.addColorStop(1, "rgba(59, 7, 100, 0)");
    } else {
      rad2.addColorStop(0, "rgba(165, 180, 252, 0.40)");
      rad2.addColorStop(0.55, "rgba(251, 207, 232, 0.22)");
      rad2.addColorStop(1, "rgba(237, 233, 254, 0)");
    }
    ctx.fillStyle = rad2;
    ctx.fillRect(0, 0, W, H);

    if (isBossTheme) {
      // Midnight Cyber-Violet neon grid + diagonal cyber laser bands
      ctx.strokeStyle = "rgba(192, 132, 252, 0.12)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= W; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy <= H; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Diagonal neon magenta-cyan slash streaks
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(W * 0.62, 0);
      ctx.lineTo(W * 0.84, 0);
      ctx.lineTo(W * 0.48, H);
      ctx.lineTo(W * 0.34, H);
      ctx.closePath();
      const slashGrad = ctx.createLinearGradient(W * 0.34, H, W * 0.84, 0);
      slashGrad.addColorStop(0, "rgba(34, 211, 238, 0.08)");
      slashGrad.addColorStop(0.5, "rgba(217, 70, 239, 0.14)");
      slashGrad.addColorStop(1, "rgba(34, 211, 238, 0.04)");
      ctx.fillStyle = slashGrad;
      ctx.fill();

      ctx.strokeStyle = "rgba(103, 232, 249, 0.32)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W * 0.66, 0);
      ctx.lineTo(W * 0.37, H);
      ctx.stroke();
      ctx.strokeStyle = "rgba(240, 171, 252, 0.28)";
      ctx.beginPath();
      ctx.moveTo(W * 0.86, 0);
      ctx.lineTo(W * 0.56, H);
      ctx.stroke();
      ctx.restore();
    } else {
      // Daylight Astral Express geometric diagonal starlight ribbons & orbital arcs
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(W * 0.66, 0);
      ctx.lineTo(W * 0.90, 0);
      ctx.lineTo(W * 0.56, H);
      ctx.lineTo(W * 0.36, H);
      ctx.closePath();
      const ribbonGrad = ctx.createLinearGradient(W * 0.36, H, W * 0.90, 0);
      ribbonGrad.addColorStop(0, "rgba(255, 255, 255, 0.08)");
      ribbonGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.32)");
      ribbonGrad.addColorStop(1, "rgba(254, 240, 138, 0.18)");
      ctx.fillStyle = ribbonGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(W * 0.04, 0);
      ctx.lineTo(W * 0.16, 0);
      ctx.lineTo(0, H * 0.42);
      ctx.lineTo(0, H * 0.18);
      ctx.closePath();
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      ctx.fill();

      // Delicate geometric celestial orbital arcs
      ctx.strokeStyle = "rgba(245, 158, 11, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(W - 85, 76, 172, 0.3, Math.PI * 1.15);
      ctx.stroke();

      ctx.strokeStyle = "rgba(99, 102, 241, 0.16)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(92, H - 56, 195, -Math.PI * 0.6, Math.PI * 0.15);
      ctx.stroke();
      ctx.restore();
    }

    // Curated twinkling 4-point HSR stars around outer margins
    const outerStars = [
      { x: 18, y: 42, r: 9, c: isBossTheme ? "#67e8f9" : "#f59e0b", a: 0.85 },
      { x: 54, y: 14, r: 6, c: isBossTheme ? "#f0abfc" : "#ffffff", a: 0.90 },
      { x: 245, y: 13, r: 5, c: isBossTheme ? "#fde047" : "#fbbf24", a: 0.72 },
      { x: 604, y: 12, r: 6.5, c: isBossTheme ? "#67e8f9" : "#ffffff", a: 0.85 },
      { x: 960, y: 14, r: 5.5, c: isBossTheme ? "#f0abfc" : "#f59e0b", a: 0.78 },
      { x: 1178, y: 58, r: 10, c: isBossTheme ? "#f0abfc" : "#fbbf24", a: 0.88 },
      { x: 1184, y: 242, r: 6, c: isBossTheme ? "#67e8f9" : "#ffffff", a: 0.76 },
      { x: 1182, y: 492, r: 8, c: isBossTheme ? "#fde047" : "#f59e0b", a: 0.80 },
      { x: 1152, y: 666, r: 6.5, c: isBossTheme ? "#67e8f9" : "#ffffff", a: 0.86 },
      { x: 816, y: 668, r: 5.5, c: isBossTheme ? "#f0abfc" : "#fbbf24", a: 0.74 },
      { x: 382, y: 667, r: 6, c: isBossTheme ? "#67e8f9" : "#ffffff", a: 0.84 },
      { x: 22, y: 634, r: 9.5, c: isBossTheme ? "#f0abfc" : "#f59e0b", a: 0.86 },
      { x: 17, y: 378, r: 6.5, c: isBossTheme ? "#67e8f9" : "#ffffff", a: 0.78 },
      { x: 19, y: 198, r: 5, c: isBossTheme ? "#fde047" : "#fbbf24", a: 0.72 },
    ];
    for (const st of outerStars) {
      ctx.save();
      ctx.globalAlpha = st.a;
      ctx.fillStyle = st.c;
      ctx.shadowColor = st.c;
      ctx.shadowBlur = isBossTheme ? 10 : 7;
      posterFillStar4(ctx, st.x, st.y, st.r);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPosterHighlightQuote(ctx, quote, spriteImg, isBossTheme, boxX, boxY, boxW, boxH) {
    ctx.save();
    posterRoundRectPath(ctx, boxX, boxY, boxW, boxH, 16);
    const qGrad = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + boxH);
    if (isBossTheme) {
      qGrad.addColorStop(0, "rgba(48, 22, 92, 0.90)");
      qGrad.addColorStop(1, "rgba(32, 16, 68, 0.86)");
    } else {
      qGrad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
      qGrad.addColorStop(1, "rgba(238, 240, 255, 0.88)");
    }
    ctx.fillStyle = qGrad;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = isBossTheme ? "rgba(103, 232, 249, 0.34)" : "rgba(114, 118, 212, 0.24)";
    ctx.stroke();

    // Subtle left accent stripe
    posterRoundRectPath(ctx, boxX + 8, boxY + 13, 4, boxH - 26, 2);
    ctx.fillStyle = isBossTheme ? "#38bdf8" : "#6366f1";
    ctx.fill();

    // Circular Q-chibi portrait
    const avaR = 24;
    const avaCx = boxX + 46;
    const avaCy = boxY + boxH / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(avaCx, avaCy, avaR, 0, TAU);
    ctx.closePath();
    const avaBg = ctx.createLinearGradient(avaCx - avaR, avaCy - avaR, avaCx + avaR, avaCy + avaR);
    if (isBossTheme) {
      avaBg.addColorStop(0, "#6d28d9");
      avaBg.addColorStop(1, "#db2777");
    } else {
      avaBg.addColorStop(0, "#6967bc");
      avaBg.addColorStop(1, "#8c88e0");
    }
    ctx.fillStyle = avaBg;
    ctx.fill();
    ctx.clip();
    if (spriteImg) {
      posterDrawImageContain(ctx, spriteImg, avaCx - avaR + 2, avaCy - avaR + 2, (avaR - 2) * 2, (avaR - 2) * 2);
    } else {
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      posterFillStar4(ctx, avaCx, avaCy, 11);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(avaCx, avaCy, avaR, 0, TAU);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = isBossTheme ? "rgba(240, 171, 252, 0.65)" : "rgba(255, 255, 255, 0.92)";
    ctx.stroke();

    // Text: "🎙️ 本局名场面 · heroName：「say」"
    const textX = boxX + 84;
    const textMaxW = boxW - 104;
    const prefix = `🎙️ 本局名场面 · ${quote.heroName}：`;
    const cleanSay = String(quote.say || "").replace(/\s+/g, " ").trim();
    const fullQuote = `「${cleanSay}」`;

    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = `800 14.5px ${POSTER_FONT}`;
    const prefixW = ctx.measureText(prefix).width;
    ctx.font = `700 14.5px ${POSTER_FONT}`;
    const quoteW = ctx.measureText(fullQuote).width;

    if (prefixW + quoteW <= textMaxW) {
      ctx.font = `800 14.5px ${POSTER_FONT}`;
      ctx.fillStyle = isBossTheme ? "#67e8f9" : "#5652c2";
      ctx.fillText(prefix, textX, boxY + boxH / 2);
      ctx.font = `700 14.5px ${POSTER_FONT}`;
      ctx.fillStyle = isBossTheme ? "#f8fafc" : "#2c2f5e";
      ctx.fillText(fullQuote, textX + prefixW, boxY + boxH / 2);
    } else {
      ctx.font = `800 12.5px ${POSTER_FONT}`;
      ctx.fillStyle = isBossTheme ? "#67e8f9" : "#5e58c8";
      ctx.fillText(posterTruncateText(ctx, `🎙️ 本局名场面 · ${quote.heroName}`, textMaxW), textX, boxY + 23);

      ctx.font = `700 14.5px ${POSTER_FONT}`;
      ctx.fillStyle = isBossTheme ? "#f8fafc" : "#2c2f5e";
      let displayQuote = fullQuote;
      if (ctx.measureText(displayQuote).width > textMaxW) {
        const closeW = ctx.measureText("」").width;
        const inner = posterTruncateText(ctx, `「${cleanSay}`, Math.max(40, textMaxW - closeW));
        displayQuote = inner.endsWith("…") ? `${inner}」` : `${inner}…」`;
      }
      ctx.fillText(displayQuote, textX, boxY + 47);
    }
    ctx.restore();
  }

  /* ==================== AMBIENT 14-STAR LAYOUT ==================== */
  const AMBIENT_STAR_SPECS = [
    { x: 6,  y: 12, s: 16, dx: 9,   dy: -11, fd: 11.5, td: 4.4, d: -1.2, lo: 0.15, hi: 0.30, c: "#ffffff" },
    { x: 18, y: 7,  s: 11, dx: -8,  dy: 9,   fd: 13.0, td: 5.2, d: -3.4, lo: 0.14, hi: 0.26, c: "#fef9c3" },
    { x: 34, y: 15, s: 13, dx: 11,  dy: 8,   fd: 10.2, td: 4.8, d: -0.7, lo: 0.14, hi: 0.28, c: "#ffffff" },
    { x: 65, y: 10, s: 15, dx: -10, dy: -9,  fd: 12.6, td: 5.5, d: -2.1, lo: 0.15, hi: 0.31, c: "#e0f2fe" },
    { x: 84, y: 14, s: 19, dx: 7,   dy: 12,  fd: 14.0, td: 4.6, d: -4.5, lo: 0.16, hi: 0.32, c: "#ffffff" },
    { x: 93, y: 27, s: 12, dx: -9,  dy: -7,  fd: 9.8,  td: 4.2, d: -1.8, lo: 0.14, hi: 0.27, c: "#fef9c3" },
    { x: 9,  y: 44, s: 18, dx: 12,  dy: -8,  fd: 13.4, td: 5.6, d: -2.9, lo: 0.15, hi: 0.30, c: "#ffffff" },
    { x: 25, y: 58, s: 11, dx: -7,  dy: -10, fd: 10.8, td: 4.3, d: -5.1, lo: 0.14, hi: 0.25, c: "#e0e7ff" },
    { x: 76, y: 48, s: 14, dx: -11, dy: 9,   fd: 12.0, td: 5.0, d: -0.4, lo: 0.15, hi: 0.29, c: "#ffffff" },
    { x: 91, y: 60, s: 17, dx: -8,  dy: -12, fd: 14.4, td: 4.9, d: -3.7, lo: 0.16, hi: 0.32, c: "#fef3c7" },
    { x: 14, y: 76, s: 14, dx: 10,  dy: 7,   fd: 11.2, td: 5.3, d: -2.3, lo: 0.14, hi: 0.28, c: "#e0f2fe" },
    { x: 37, y: 84, s: 12, dx: -9,  dy: -8,  fd: 12.8, td: 4.5, d: -4.1, lo: 0.14, hi: 0.26, c: "#ffffff" },
    { x: 63, y: 82, s: 16, dx: 8,   dy: -10, fd: 10.6, td: 5.1, d: -1.5, lo: 0.15, hi: 0.30, c: "#fef9c3" },
    { x: 86, y: 84, s: 13, dx: -10, dy: 8,   fd: 13.6, td: 4.7, d: -3.0, lo: 0.14, hi: 0.29, c: "#ffffff" },
  ];

  /* ==================== CEREMONY CONTROLLER ==================== */
  class CeremonyEngine {
    constructor() {
      this._roleRevealCleanup = null;
      this._turnBannerEl = null;
      this._turnBannerTimer = null;
      this._elimBannerEl = null;
      this._elimBannerTimer = null;
      this._lowHpEl = null;
      this._endgameEl = null;
      this._endgameRaf = null;
      this._endgameKeyHandler = null;
      this._endgameResizeHandler = null;
      this._endgameQuoteAudio = null;
      this._endgameQuoteBtn = null;
      this._endgamePosterTimer = null;
      this._savedBodyOverflow = null;
      this._bodyScrollLocked = false;
      this._launchLayerEl = null;
      this._bossWarnEl = null;
      this._bossWarnCleanup = null;
      this._bossRulesEl = null;
      this._bossRulesCleanup = null;
    }

    _lockBodyScroll() {
      if (
        typeof global.document === "undefined" ||
        !global.document.body ||
        !global.document.body.style
      ) {
        return;
      }
      if (!this._bodyScrollLocked) {
        this._savedBodyOverflow = global.document.body.style.overflow;
        this._bodyScrollLocked = true;
      }
      global.document.body.style.overflow = "hidden";
    }

    _unlockBodyScrollIfFree() {
      if (
        this._bodyScrollLocked &&
        !this._endgameEl &&
        !this._bossRulesEl &&
        typeof global.document !== "undefined" &&
        global.document.body &&
        global.document.body.style
      ) {
        global.document.body.style.overflow = this._savedBodyOverflow != null ? this._savedBodyOverflow : "";
        this._savedBodyOverflow = null;
        this._bodyScrollLocked = false;
      }
    }

    /* ---------- 1. Ambient Floating 4-Point HSR Stars ---------- */
    attachAmbientStars(tableEl) {
      if (typeof global.document === "undefined") return null;
      ensureStyles();
      const host = tableEl || global.document.getElementById("partyTable");
      if (!host) return null;

      // Idempotent reuse (safe across all browsers and lightweight DOM mocks)
      let layer = null;
      if (host.children) {
        for (let i = 0; i < host.children.length; i++) {
          const ch = host.children[i];
          if (ch && ch.classList && ch.classList.contains("hsr-ceremony-stars")) {
            layer = ch;
            break;
          }
        }
      }
      if (layer) return layer;

      layer = global.document.createElement("div");
      layer.className = "hsr-ceremony-stars";
      layer.setAttribute("aria-hidden", "true");

      layer.innerHTML = AMBIENT_STAR_SPECS.map((sp) => {
        const style = [
          `left:${sp.x}%`,
          `top:${sp.y}%`,
          `--dx:${sp.dx}px`,
          `--dy:${sp.dy}px`,
          `--float-dur:${sp.fd}s`,
          `--twinkle-dur:${sp.td}s`,
          `--delay:${sp.d}s`,
          `--op-lo:${sp.lo}`,
          `--op-hi:${sp.hi}`,
        ].join(";");
        return `<span class="hsr-amb-star" style="${style}">${makeStarSvg(sp.s, sp.c)}</span>`;
      }).join("");

      if (host.firstChild) {
        host.insertBefore(layer, host.firstChild);
      } else {
        host.appendChild(layer);
      }
      return layer;
    }

    /* ---------- 2. 3D Card-Flip Role Reveal Overlay (~2.55s) ---------- */
    playRoleReveal(role, heroName, skillName, is5p = true) {
      if (typeof global.document === "undefined") return Promise.resolve();
      ensureStyles();

      if (this._roleRevealCleanup) {
        this._roleRevealCleanup(true);
      }

      const theme = getRoleTheme(role, is5p !== false);
      const heroLabel = heroName ? esc(heroName) : "";
      const skillLabel = skillName ? `【${esc(skillName)}】` : "";
      const heroPillHtml = (heroLabel || skillLabel)
        ? `<div class="hsr-role-hero-pill">${makeStarSvg(11, theme.ink)}<span>${heroLabel}${heroLabel && skillLabel ? " · " : ""}${skillLabel}</span></div>`
        : "";

      const overlay = global.document.createElement("div");
      overlay.className = "hsr-role-overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-label", `身份揭示：${theme.title}`);
      overlay.style.setProperty("--role-grad", theme.grad);
      overlay.style.setProperty("--role-ink", theme.ink);
      overlay.style.setProperty("--role-soft", theme.soft);
      overlay.style.setProperty("--role-glow", theme.glow);
      overlay.style.setProperty("--role-ring", theme.ring);

      overlay.innerHTML = `
        <div class="hsr-role-stage">
          <div class="hsr-role-card3d">
            <div class="hsr-role-face hsr-role-back">
              <div class="hsr-role-back-ring">${makeStarSvg(52, "#ffffff")}</div>
              <div class="hsr-role-back-label">✦ 星穹身份牌 ✦</div>
            </div>
            <div class="hsr-role-face hsr-role-front">
              <div class="hsr-role-shimmer"></div>
              <div class="hsr-role-kicker">${esc(theme.kicker)}</div>
              <div class="hsr-role-medallion">${esc(theme.badge)}</div>
              <div class="hsr-role-title">${esc(theme.title)}</div>
              ${heroPillHtml}
              <div class="hsr-role-goal">${esc(theme.goal)}</div>
            </div>
          </div>
        </div>
        <div class="hsr-role-skip-hint">点击任意处立即跳过</div>
      `;

      global.document.body.appendChild(overlay);
      const card3d = overlay.querySelector(".hsr-role-card3d");

      return new Promise((resolve) => {
        let done = false;
        let tFlip = null, tLeave = null, tRemove = null;

        const dismiss = (immediate) => {
          if (done) return;
          done = true;
          clearTimeout(tFlip);
          clearTimeout(tLeave);
          clearTimeout(tRemove);
          global.document.removeEventListener("keydown", onKey);
          overlay.removeEventListener("click", onSkip);
          if (this._roleRevealCleanup === dismiss) this._roleRevealCleanup = null;

          if (immediate) {
            overlay.remove();
            resolve();
            return;
          }
          overlay.classList.add("leaving");
          tRemove = setTimeout(() => {
            overlay.remove();
            resolve();
          }, 270);
        };

        const onSkip = () => dismiss(false);
        const onKey = (ev) => {
          if (ev.key === "Escape" || ev.key === " " || ev.key === "Enter") {
            if (ev.key === " " && typeof ev.preventDefault === "function") ev.preventDefault();
            dismiss(false);
          }
        };

        this._roleRevealCleanup = dismiss;
        overlay.addEventListener("click", onSkip);
        global.document.addEventListener("keydown", onKey);

        // 0ms -> fade in; 145ms -> 3D flip (ends ~665ms); 2280ms -> exit (~2.55s total, ~1.6s reading window)
        const raf = global.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
        raf(() => {
          if (!done) overlay.classList.add("visible");
        });
        tFlip = setTimeout(() => {
          if (!done && card3d) card3d.classList.add("flipped");
        }, 145);
        tLeave = setTimeout(() => dismiss(false), 2280);
      });
    }

    /* ---------- 3. Whisper-Clean Turn Sweep Banner (~0.9s) ---------- */
    showTurnBanner(seatNum, heroName, isMe = false) {
      if (typeof global.document === "undefined") return null;
      ensureStyles();

      if (this._turnBannerTimer) {
        clearTimeout(this._turnBannerTimer);
        this._turnBannerTimer = null;
      }
      if (this._turnBannerEl) {
        this._turnBannerEl.remove();
        this._turnBannerEl = null;
      }

      const table = global.document.getElementById("partyTable");
      const banner = global.document.createElement("div");
      const meFlag = !!isMe;
      banner.className = `hsr-turn-banner ${meFlag ? "is-me" : "is-other"} ${table ? "" : "fixed-fallback"}`;
      banner.setAttribute("aria-live", "polite");

      const displayWho = heroName
        ? String(heroName)
        : (seatNum != null ? `${seatNum}号位` : "对手");
      banner.textContent = meFlag ? "✦ 你的回合" : `✦ ${displayWho}的回合`;

      (table || global.document.body).appendChild(banner);
      this._turnBannerEl = banner;

      this._turnBannerTimer = setTimeout(() => {
        if (this._turnBannerEl === banner) {
          banner.remove();
          this._turnBannerEl = null;
        }
        this._turnBannerTimer = null;
      }, 940);

      return banner;
    }

    /* ---------- 3B. Sleek HSR Elimination Banner (~1.65s) ---------- */
    showEliminationBanner(seatNum, heroName, roleStr, noteText = "") {
      if (typeof global.document === "undefined") return null;
      ensureStyles();

      if (this._elimBannerTimer) {
        clearTimeout(this._elimBannerTimer);
        this._elimBannerTimer = null;
      }
      if (this._elimBannerEl) {
        this._elimBannerEl.remove();
        this._elimBannerEl = null;
      }

      const table = global.document.getElementById("partyTable");
      const banner = global.document.createElement("div");
      banner.className = `hsr-elim-banner ${table ? "" : "fixed-fallback"}`;
      banner.setAttribute("role", "status");
      banner.setAttribute("aria-live", "polite");

      const seatRaw = seatNum != null && String(seatNum).trim() !== "" ? String(seatNum).trim() : "";
      const seatLabel = seatRaw ? (seatRaw.endsWith("号") ? seatRaw : `${seatRaw}号`) : "";
      const heroLabel = heroName ? String(heroName).trim() : "";
      const whoText = [seatLabel, heroLabel].filter(Boolean).join(" ") || "牌手";

      const roleClean = roleStr != null ? String(roleStr).trim() : "";
      const roleCls = roleClassForEndgame(roleClean);
      const roleHtml = roleClean
        ? `<span class="hsr-elim-role ${roleCls}">【${esc(roleClean)}】</span>`
        : "";

      const noteClean = noteText != null ? String(noteText).trim() : "";
      const noteHtml = noteClean
        ? `<div class="hsr-elim-note">${esc(noteClean)}</div>`
        : "";

      banner.innerHTML = `
        <div class="hsr-elim-main">
          <span class="hsr-elim-star">✦</span>
          <span>${esc(whoText)}</span>
          ${roleHtml}
          <span>退场</span>
        </div>
        ${noteHtml}
      `;

      (table || global.document.body).appendChild(banner);
      this._elimBannerEl = banner;

      this._elimBannerTimer = setTimeout(() => {
        if (this._elimBannerEl === banner) {
          banner.remove();
          this._elimBannerEl = null;
        }
        this._elimBannerTimer = null;
      }, 1650);

      return banner;
    }

    /* ---------- 4. Low-HP & Dying Heartbeat Edge Vignette ---------- */
    setLowHpPulse(active, isDying = false) {
      if (typeof global.document === "undefined") return;
      ensureStyles();

      if (!active) {
        if (this._lowHpEl) {
          this._lowHpEl.classList.remove("active", "dying");
        }
        return;
      }

      if (!this._lowHpEl || !global.document.body.contains(this._lowHpEl)) {
        const el = global.document.createElement("div");
        el.id = "hsrCeremonyLowHp";
        el.className = "hsr-lowhp-vignette";
        el.setAttribute("aria-hidden", "true");
        global.document.body.appendChild(el);
        this._lowHpEl = el;
      }

      this._lowHpEl.classList.add("active");
      this._lowHpEl.classList.toggle("dying", !!isDying);
    }

    /* ---------- 5. Quick Crisp 240ms Card-Flight Launch Streak ---------- */
    playCardLaunch(fromElOrRect, toEl, isRed = false) {
      if (typeof global.document === "undefined") return false;
      ensureStyles();

      const resolveViewportCenter = (src) => {
        if (!src || typeof src !== "object") return null;
        if (typeof src.getBoundingClientRect === "function") {
          const r = src.getBoundingClientRect();
          if (!r || (!r.width && !r.height)) return null;
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
        if (typeof src.left === "number" && typeof src.top === "number") {
          const w = typeof src.width === "number" ? src.width : 0;
          const h = typeof src.height === "number" ? src.height : 0;
          if (!Number.isFinite(src.left) || !Number.isFinite(src.top)) return null;
          if (src.left === 0 && src.top === 0 && w === 0 && h === 0) return null;
          return { x: src.left + w / 2, y: src.top + h / 2 };
        }
        if (typeof src.x === "number" && typeof src.y === "number") {
          if (!Number.isFinite(src.x) || !Number.isFinite(src.y)) return null;
          return { x: src.x, y: src.y };
        }
        return null;
      };

      const destTarget = toEl || global.document.getElementById("centerOval");
      const p1 = resolveViewportCenter(fromElOrRect);
      const p2 = resolveViewportCenter(destTarget);
      if (!p1 || !p2) return false;

      const x1 = p1.x;
      const y1 = p1.y;
      const x2 = p2.x;
      const y2 = p2.y;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

      if (!this._launchLayerEl || !global.document.body.contains(this._launchLayerEl)) {
        const layer = global.document.createElement("div");
        layer.className = "hsr-launch-layer";
        layer.setAttribute("aria-hidden", "true");
        global.document.body.appendChild(layer);
        this._launchLayerEl = layer;
      }
      const layer = this._launchLayerEl;

      // 1) Luminous comet light streak
      const streak = global.document.createElement("div");
      streak.className = "hsr-launch-streak";
      streak.style.left = `${x1.toFixed(1)}px`;
      streak.style.top = `${(y1 - 2).toFixed(1)}px`;
      streak.style.width = `${dist.toFixed(1)}px`;
      streak.style.background = isRed
        ? "linear-gradient(90deg, rgba(251,113,133,0) 0%, rgba(251,191,36,0.72) 55%, rgba(255,255,255,0.95) 100%)"
        : "linear-gradient(90deg, rgba(99,102,241,0) 0%, rgba(56,189,248,0.72) 55%, rgba(255,255,255,0.95) 100%)";
      streak.style.transform = `rotate(${angleDeg.toFixed(1)}deg) scaleX(0.08)`;
      streak.style.opacity = "0.95";
      streak.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out";
      layer.appendChild(streak);

      // 2) Crisp flying mini HSR card silhouette
      const card = global.document.createElement("div");
      card.className = `hsr-launch-card ${isRed ? "is-red" : "is-blue"}`;
      card.innerHTML = makeStarSvg(18, "#ffffff");
      card.style.left = `${x1.toFixed(1)}px`;
      card.style.top = `${y1.toFixed(1)}px`;
      const tilt = clamp(dx * 0.04, -18, 18);
      card.style.transform = `translate3d(0, 0, 0) rotate(${(-tilt).toFixed(1)}deg) scale(0.76)`;
      card.style.opacity = "0.96";
      card.style.transition = "transform 240ms cubic-bezier(0.2, 0.92, 0.3, 1), opacity 240ms ease-in";
      layer.appendChild(card);

      const raf = global.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
      raf(() => {
        streak.style.transform = `rotate(${angleDeg.toFixed(1)}deg) scaleX(1)`;
        streak.style.opacity = "0";
        card.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg) scale(1.04)`;
        card.style.opacity = "0.14";
      });

      // 3) Crisp arrival sparkle ring at center oval
      setTimeout(() => {
        if (!global.document.body.contains(layer)) return;
        const ring = global.document.createElement("div");
        ring.className = "hsr-launch-ring";
        ring.style.left = `${x2.toFixed(1)}px`;
        ring.style.top = `${y2.toFixed(1)}px`;
        ring.style.border = `2px solid ${isRed ? "rgba(251, 113, 133, 0.85)" : "rgba(96, 165, 250, 0.85)"}`;
        ring.style.boxShadow = isRed
          ? "0 0 14px rgba(251, 191, 36, 0.55)"
          : "0 0 14px rgba(56, 189, 248, 0.55)";
        layer.appendChild(ring);
        setTimeout(() => ring.remove(), 260);
      }, 165);

      setTimeout(() => {
        streak.remove();
        card.remove();
      }, 270);

      return true;
    }

    /* ---------- 5B. Silver Wolf Lv.999 Full-Screen Warning Banner (~2.15s) ---------- */
    hideBossFullWarningBanner(immediate = false) {
      if (this._bossWarnCleanup) {
        this._bossWarnCleanup(Boolean(immediate));
      } else if (this._bossWarnEl) {
        const el = this._bossWarnEl;
        this._bossWarnEl = null;
        if (typeof el.remove === "function") el.remove();
      }
    }

    playBossFullWarningBanner(opts = {}) {
      if (typeof global.document === "undefined") return Promise.resolve();
      ensureStyles();

      if (this._bossWarnCleanup) {
        this._bossWarnCleanup(true);
      }

      const o = opts && typeof opts === "object" ? opts : {};
      const durationMs = typeof o.durationMs === "number" && o.durationMs >= 800 ? o.durationMs : 2150;
      const skipDelayMs = typeof o.skipDelayMs === "number" && o.skipDelayMs >= 0 ? o.skipDelayMs : 650;
      const kickerText = o.kicker || "⚠ SYSTEM BREACH · 底层代码已被强行篡改 ⚠";
      const headlineText = o.headline || "⚡ 警告：银狼开挂 · 化身 LV.999 BOSS ⚡";
      const subRibbonText = o.subRibbon || "原身份局作废 · 全场转为 1 v N 讨伐副本";
      const tapePhrase = o.tapeText || "// WARNING // SYSTEM BREACH // ADMIN OVERRIDE // LV.999 //";
      const tapeSeg = `${tapePhrase}   ${tapePhrase}   ${tapePhrase}   ${tapePhrase}`;

      const overlay = global.document.createElement("div");
      overlay.id = "hsrBossFullWarning";
      overlay.className = "hsr-boss-warn-overlay";
      overlay.setAttribute("role", "alertdialog");
      overlay.setAttribute("aria-live", "assertive");
      overlay.setAttribute("aria-label", "警告：银狼开挂 · 化身 LV.999 BOSS");
      overlay.innerHTML = `
        <div class="hsr-boss-warn-scanlines" aria-hidden="true"></div>
        <div class="hsr-boss-warn-glitch-bar top" aria-hidden="true"></div>
        <div class="hsr-boss-warn-glitch-bar bot" aria-hidden="true"></div>

        <div class="hsr-boss-tape is-top" aria-hidden="true">
          <div class="hsr-boss-tape-track">
            <span class="hsr-boss-tape-seg">${esc(tapeSeg)}</span>
            <span class="hsr-boss-tape-seg">${esc(tapeSeg)}</span>
          </div>
        </div>

        <div class="hsr-boss-warn-stage">
          <div class="hsr-boss-warn-band">
            <div class="hsr-boss-warn-sweep" aria-hidden="true"></div>
            <div class="hsr-boss-warn-inner">
              <div class="hsr-boss-warn-kicker">${esc(kickerText)}</div>
              <div class="hsr-boss-warn-headline">${esc(headlineText)}</div>
              <div class="hsr-boss-warn-sub">${esc(subRibbonText)}</div>
            </div>
          </div>
        </div>

        <div class="hsr-boss-warn-skip" aria-hidden="true">点击任意处跳过</div>

        <div class="hsr-boss-tape is-bottom" aria-hidden="true">
          <div class="hsr-boss-tape-track">
            <span class="hsr-boss-tape-seg">${esc(tapeSeg)}</span>
            <span class="hsr-boss-tape-seg">${esc(tapeSeg)}</span>
          </div>
        </div>
      `;

      global.document.body.appendChild(overlay);
      this._bossWarnEl = overlay;

      // Audio punch (safe try/catch)
      if (!o.muteAudio) {
        try {
          if (global.HSR_SFX && typeof global.HSR_SFX.bossAwaken === "function") {
            global.HSR_SFX.bossAwaken();
          }
        } catch (_) {}
      }

      // Crisp 180ms micro screen-shake on the underlying table (paired with inner stage CSS shake)
      try {
        const shakeEl = global.document.getElementById("partyTable");
        if (shakeEl && typeof shakeEl.animate === "function") {
          shakeEl.animate(
            [
              { transform: "translate3d(0px, 0px, 0)" },
              { transform: "translate3d(-4px, 2.5px, 0)" },
              { transform: "translate3d(4px, -2.5px, 0)" },
              { transform: "translate3d(-2.5px, -1.5px, 0)" },
              { transform: "translate3d(2px, 1.5px, 0)" },
              { transform: "translate3d(0px, 0px, 0)" },
            ],
            { duration: 180, easing: "cubic-bezier(0.36, 0.07, 0.19, 0.97)" }
          );
        }
      } catch (_) {}

      return new Promise((resolve) => {
        let done = false;
        let canSkip = skipDelayMs === 0;
        let tSkip = null;
        let tAuto = null;
        let tRemove = null;

        const dismiss = (immediate) => {
          if (done) return;
          done = true;
          clearTimeout(tSkip);
          clearTimeout(tAuto);
          clearTimeout(tRemove);
          overlay.removeEventListener("click", onSkipClick);
          global.document.removeEventListener("keydown", onKey);
          if (this._bossWarnCleanup === dismiss) this._bossWarnCleanup = null;

          if (immediate) {
            if (this._bossWarnEl === overlay) this._bossWarnEl = null;
            overlay.remove();
            resolve();
            return;
          }

          overlay.classList.add("leaving");
          tRemove = setTimeout(() => {
            if (this._bossWarnEl === overlay) this._bossWarnEl = null;
            overlay.remove();
            resolve();
          }, 210);
        };

        const onSkipClick = () => {
          if (!canSkip) return;
          dismiss(false);
        };
        const onKey = (ev) => {
          if (!canSkip) return;
          if (ev.key === "Escape" || ev.key === " " || ev.key === "Enter") {
            if (typeof ev.preventDefault === "function") ev.preventDefault();
            dismiss(false);
          }
        };

        this._bossWarnCleanup = dismiss;
        overlay.addEventListener("click", onSkipClick);
        global.document.addEventListener("keydown", onKey);

        const raf = global.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
        raf(() => {
          if (!done) {
            overlay.classList.add("visible");
            if (canSkip) overlay.classList.add("can-skip");
          }
        });

        if (!canSkip) {
          tSkip = setTimeout(() => {
            if (!done) {
              canSkip = true;
              overlay.classList.add("can-skip");
            }
          }, skipDelayMs);
        }

        const autoLeaveAt = Math.max(skipDelayMs + 120, durationMs - 210);
        tAuto = setTimeout(() => dismiss(false), autoLeaveAt);
      });
    }

    /* ---------- 5C. Silver Wolf Lv.999 BOSS Rules Sub-Window Modal ---------- */
    hideBossRulesModal(immediate = false) {
      if (this._bossRulesCleanup) {
        this._bossRulesCleanup(Boolean(immediate));
      } else if (this._bossRulesEl) {
        const el = this._bossRulesEl;
        this._bossRulesEl = null;
        this._unlockBodyScrollIfFree();
        if (typeof el.remove === "function") el.remove();
      }
    }

    showBossRulesModal(opts = {}) {
      if (typeof global.document === "undefined") return Promise.resolve();
      ensureStyles();

      if (this._bossRulesCleanup) {
        this._bossRulesCleanup(true);
      }

      const o = opts && typeof opts === "object" ? opts : {};
      const reviewOnly = Boolean(o.reviewOnly);
      const ctaLabel = o.ctaLabel || (reviewOnly ? "知道了，返回牌桌" : "⚡ 集结讨伐，迎战银狼 Lv.999！");

      const backdrop = global.document.createElement("div");
      backdrop.id = "hsrBossRulesModal";
      backdrop.className = `hsr-boss-modal-backdrop${reviewOnly ? " is-review" : ""}`;
      backdrop.setAttribute("role", "dialog");
      backdrop.setAttribute("aria-modal", "true");
      backdrop.setAttribute("aria-label", "银狼 Lv.999 · 管理员模式规则说明");
      backdrop.innerHTML = `
        <div class="hsr-boss-modal-card">
          <div class="hsr-boss-modal-accent" aria-hidden="true"></div>
          ${reviewOnly ? `<button type="button" class="hsr-boss-modal-close" data-boss-close="1" aria-label="关闭规则说明">✕</button>` : ""}
          <div class="hsr-boss-modal-body">
            <div class="hsr-boss-modal-header">
              <div class="hsr-boss-modal-portrait">
                <img src="/assets/chibis/silverwolf_boss/idle.png" alt="银狼 Lv.999"
                     onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/assets/chibis/silverwolf/idle.png';}else{this.onerror=null;this.src='/assets/chibis/trailblazer/idle.png';}" />
              </div>
              <div class="hsr-boss-modal-headtext">
                <div class="hsr-boss-modal-badge">⚡ 隐藏彩蛋触发！</div>
                <div class="hsr-boss-modal-title">银狼 Lv.999 · 管理员模式降临</div>
                <div class="hsr-boss-modal-code">AETHER EDITING // OVERRIDE PROTOCOL · 1 v N RAID</div>
              </div>
            </div>

            <div class="hsr-boss-modal-story">
              银狼被众人针对逼入绝境，直接掏出以太编辑终端强行改写牌桌底层代码——<strong>原主忠反内身份即刻作废，其余所有存活角色自动结成【讨伐同盟】，合力 1 v N 击败银狼 Lv.999！</strong>
            </div>

            <div class="hsr-boss-rules-grid">
              <div class="hsr-boss-rule-card">
                <div class="hsr-boss-rule-head">💚 自动满血</div>
                <div class="hsr-boss-rule-desc">银狼每回合<strong>出牌阶段开始时</strong>，体力强制回复至满血。</div>
              </div>
              <div class="hsr-boss-rule-card">
                <div class="hsr-boss-rule-head">🃏 外挂摸牌</div>
                <div class="hsr-boss-rule-desc">银狼每回合<strong>摸牌阶段</strong>，额外多摸 <strong>3 张牌</strong>。</div>
              </div>
              <div class="hsr-boss-rule-card">
                <div class="hsr-boss-rule-head">📏 距离恒为 1</div>
                <div class="hsr-boss-rule-desc">全体【讨伐同盟】与银狼的基础距离恒为 <strong>1</strong>，无视座位远近直接集火！</div>
              </div>
              <div class="hsr-boss-rule-card">
                <div class="hsr-boss-rule-head">🤝 哀兵增援</div>
                <div class="hsr-boss-rule-desc">每当一名同盟队友出局，其余所有存活同盟立刻各摸 <strong>1 张牌</strong>。</div>
              </div>
              <div class="hsr-boss-rule-card is-featured">
                <div class="hsr-boss-rule-head">🔨 黑塔封号判定</div>
                <div class="hsr-boss-rule-desc">将银狼体力打至 <strong>0</strong> 且未被救回时触发判定——翻出 <strong class="hsr-boss-heart">红桃 ♥</strong> 即刻封号、同盟大胜！否则银狼体力上限 <strong>-1</strong> 并满血复活（至少保留 1 上限）。</div>
              </div>
            </div>

            <div class="hsr-boss-modal-tip">
              🤝 提示：所有【讨伐同盟】均为生死队友，请立刻停火一致集火银狼！
            </div>

            <div class="hsr-boss-modal-actions">
              <button type="button" class="hsr-boss-modal-cta${reviewOnly ? " is-review" : ""}" data-boss-confirm="1">${esc(ctaLabel)}</button>
            </div>
          </div>
        </div>
      `;

      const cardEl = backdrop.querySelector(".hsr-boss-modal-card");
      const confirmBtn = backdrop.querySelector("[data-boss-confirm]");
      const closeBtn = backdrop.querySelector("[data-boss-close]");

      if (cardEl) {
        cardEl.addEventListener("click", (ev) => ev.stopPropagation());
      }

      global.document.body.appendChild(backdrop);
      this._bossRulesEl = backdrop;
      this._lockBodyScroll();

      return new Promise((resolve) => {
        let done = false;
        let tRemove = null;

        const dismiss = (immediate) => {
          if (done) return;
          done = true;
          clearTimeout(tRemove);
          global.document.removeEventListener("keydown", onKey);
          backdrop.removeEventListener("click", onBackdropClick);
          if (confirmBtn) confirmBtn.removeEventListener("click", onConfirmClick);
          if (closeBtn) closeBtn.removeEventListener("click", onConfirmClick);
          if (this._bossRulesCleanup === dismiss) this._bossRulesCleanup = null;
          if (this._bossRulesEl === backdrop) this._bossRulesEl = null;
          this._unlockBodyScrollIfFree();

          if (immediate) {
            backdrop.remove();
            resolve();
            return;
          }

          backdrop.classList.add("leaving");
          tRemove = setTimeout(() => {
            backdrop.remove();
            resolve();
          }, 190);
        };

        const playClickSfx = () => {
          try {
            if (global.HSR_SFX && typeof global.HSR_SFX.cardSelect === "function") {
              global.HSR_SFX.cardSelect();
            }
          } catch (_) {}
        };

        const onConfirmClick = (ev) => {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          playClickSfx();
          dismiss(false);
        };
        const onBackdropClick = () => {
          if (!reviewOnly) return;
          playClickSfx();
          dismiss(false);
        };
        const onKey = (ev) => {
          if (ev.key === "Escape") {
            if (typeof ev.preventDefault === "function") ev.preventDefault();
            if (typeof ev.stopPropagation === "function") ev.stopPropagation();
            dismiss(false);
          }
        };

        this._bossRulesCleanup = dismiss;
        if (confirmBtn) confirmBtn.addEventListener("click", onConfirmClick);
        if (closeBtn) closeBtn.addEventListener("click", onConfirmClick);
        backdrop.addEventListener("click", onBackdropClick);
        global.document.addEventListener("keydown", onKey);

        const raf = global.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
        raf(() => {
          if (!done && this._bossRulesEl === backdrop) {
            backdrop.classList.add("visible");
          }
        });
      });
    }

    /* ---------- 6. Endgame Celebration Modal + Canvas Confetti/Rain ---------- */
    _stopEndgameQuoteAudio() {
      if (this._endgameQuoteAudio) {
        try {
          this._endgameQuoteAudio.onended = null;
          this._endgameQuoteAudio.onerror = null;
          this._endgameQuoteAudio.pause();
          this._endgameQuoteAudio.removeAttribute("src");
          this._endgameQuoteAudio.load();
        } catch (_) {}
        this._endgameQuoteAudio = null;
      }
      if (this._endgameQuoteBtn) {
        this._endgameQuoteBtn.classList.remove("is-playing");
        this._endgameQuoteBtn.textContent = "🔊 重听";
      }
      try {
        if (global.HSR_SFX && typeof global.HSR_SFX.setVoiceDuck === "function") {
          global.HSR_SFX.setVoiceDuck(false);
        }
      } catch (_) {}
    }

    showEndgameModal(game, callbacks = {}) {
      if (typeof global.document === "undefined") return null;
      ensureStyles();
      this.hideEndgameModal(true);

      const g = game || {};
      const opts = callbacks || {};
      const { onReplay, onNewGame, onClose } = opts;
      const players = Array.isArray(g.board?.players)
        ? g.board.players
        : (Array.isArray(g.players) ? g.players : []);
      const humanSeat = typeof g.human_seat === "number" ? g.human_seat : 0;
      const humanPlayer = players.find((p, i) => (typeof p.seat === "number" ? p.seat : i) === humanSeat);

      const isResigned = Boolean(
        g.resigned ||
        opts.resigned ||
        opts.outcome === "resigned" ||
        g.outcome === "resigned"
      );

      // Determine outcome: win / draw / loss
      let outcome = "loss";
      if (isResigned) {
        outcome = "loss";
      } else if (opts.outcome === "win" || opts.outcome === "draw" || opts.outcome === "loss") {
        outcome = opts.outcome;
      } else if (typeof g.human_score === "number") {
        if (g.human_score >= 0.99) outcome = "win";
        else if (g.human_score >= 0.49) outcome = "draw";
        else outcome = "loss";
      } else if (typeof g.human_won === "boolean") {
        outcome = g.human_won ? "win" : "loss";
      } else if (humanPlayer && g.winner_faction) {
        outcome = isPlayerOnWinningFaction(humanPlayer.role, g.winner_faction) ? "win" : "loss";
      }

      const isWin = outcome === "win";
      const themeCls = outcome === "win" ? "theme-win" : (outcome === "draw" ? "theme-draw" : "theme-loss");
      const badgeTxt = isResigned
        ? "MATCH ENDED · 提前终局"
        : (isWin ? "VICTORY · 星穹凯旋" : (outcome === "draw" ? "DRAW · 势均力敌" : "DEFEAT · 终局结算"));
      const titleTxt = isResigned
        ? "本局已结束"
        : (isWin ? "✦ 胜利 ✦" : (outcome === "draw" ? "✦ 平局 ✦" : "✦ 惜败 ✦"));
      const replayBtnLabel = isResigned ? "🎬 进入本局复盘" : "🎬 进入完赛复盘";

      const { awards, rounds } = computeMatchAwards(g, players);
      const modeLabel = g.boss_mode_active
        ? "银狼 Lv.999 彩蛋 BOSS 战"
        : (g.mode === "1v1" || players.length === 2 ? "1v1 星穹单挑" : "5人星穹身份局");

      const hasTts = typeof opts.hasTts === "boolean"
        ? opts.hasTts
        : (typeof g.has_tts === "boolean"
          ? g.has_tts
          : Boolean(global.STATE && global.STATE.meta && global.STATE.meta.has_tts));
      const highlightQuote = resolveEndgameHighlightQuote(g, opts, players, humanSeat);
      const canReplayQuoteAudio = Boolean(
        hasTts &&
        highlightQuote &&
        highlightQuote.heroId &&
        highlightQuote.heroId.toLowerCase() !== "trailblazer" &&
        highlightQuote.say
      );

      const rosterHtml = players.map((p, idx) => {
        const seat = typeof p.seat === "number" ? p.seat : idx;
        const seatNum = p.seat_num || (seat + 1);
        const isMe = seat === humanSeat;
        const spKey = resolveChibiKey(p, g);
        const roleStr = p.true_role || p.role || "身份未知";
        const roleCls = roleClassForEndgame(roleStr);
        const alive = p.alive !== false;
        const wonSeat = isPlayerOnWinningFaction(roleStr, g.winner_faction);
        const borrowedHero = isMe ? extractBorrowedHeroName(p.hero_id, p.hero_name) : "";
        const isBorrowedMe = isMe && Boolean(borrowedHero);
        const displayName = isMe ? "开拓者" : (p.hero_name || `${seatNum}号位`);
        const altName = isMe
          ? formatHumanDisplayName(p.hero_id, p.hero_name)
          : (p.hero_name || `${seatNum}号位`);
        const borrowHtml = isBorrowedMe
          ? `<div class="hsr-eg-borrow">借技·${esc(borrowedHero)}</div>`
          : "";
        const hpLabel = alive
          ? (typeof p.hp === "number" && typeof p.max_hp === "number" ? `存活 · ♥${p.hp}/${p.max_hp}` : "存活")
          : "阵亡";

        return `
          <div class="hsr-eg-seat ${wonSeat ? "is-winner" : ""} ${alive ? "" : "is-dead"}">
            ${isMe ? `<span class="hsr-eg-me-tag">你</span>` : ""}
            <div class="hsr-eg-ava">
              <img src="/assets/chibis/${esc(spKey)}/idle.png" alt="${esc(altName)}"
                   onerror="this.onerror=null;this.src='/assets/chibis/trailblazer/idle.png';" />
            </div>
            <div class="hsr-eg-name-block">
              <div class="hsr-eg-name">${seatNum}号 · ${esc(displayName)}</div>
              ${borrowHtml}
            </div>
            <span class="hsr-eg-role ${roleCls}">${esc(roleStr)}</span>
            <span class="hsr-eg-status ${alive ? "alive" : "dead"}">${esc(hpLabel)}</span>
          </div>
        `;
      }).join("");

      const awardsHtml = awards.map((aw) => `
        <div class="hsr-eg-award">
          <div class="hsr-eg-award-label">${esc(aw.label)}</div>
          <div class="hsr-eg-award-val" title="${esc(aw.val)}">${esc(aw.val)}</div>
          <div class="hsr-eg-award-sub">${esc(aw.sub)}</div>
        </div>
      `).join("");

      const quoteHtml = highlightQuote
        ? `
          <div class="hsr-eg-quote">
            <div class="hsr-eg-quote-ava">
              <img src="/assets/chibis/${esc(highlightQuote.spriteKey)}/idle.png" alt="${esc(highlightQuote.heroName)}"
                   onerror="this.onerror=null;this.src='/assets/chibis/trailblazer/idle.png';" />
            </div>
            <div class="hsr-eg-quote-body">
              <div class="hsr-eg-quote-kicker">🎙️ 本局名场面</div>
              <div class="hsr-eg-quote-text" title="${esc(highlightQuote.heroName)}：「${esc(highlightQuote.say)}」"><strong>${esc(highlightQuote.heroName)}</strong>：「${esc(highlightQuote.say)}」</div>
            </div>
            ${canReplayQuoteAudio ? `<button type="button" class="hsr-eg-quote-btn" data-quote-audio="1">🔊 重听</button>` : ""}
          </div>
        `
        : "";

      const backdrop = global.document.createElement("div");
      backdrop.id = "hsrCeremonyEndgame";
      backdrop.className = "hsr-endgame-backdrop";
      backdrop.setAttribute("role", "dialog");
      backdrop.setAttribute("aria-modal", "true");
      backdrop.innerHTML = `
        <canvas class="hsr-endgame-canvas" aria-hidden="true"></canvas>
        <div class="hsr-endgame-card ${themeCls}">
          <div class="hsr-endgame-accent"></div>
          <div class="hsr-endgame-header">
            <div class="hsr-endgame-badge">${makeStarSvg(11, isWin ? "#d97706" : "#6366f1")}<span>${esc(badgeTxt)}</span></div>
            <div class="hsr-endgame-title">${titleTxt}</div>
            <div class="hsr-endgame-sub">
              <span>胜方阵营：<strong>${esc(g.winner_faction || "无")}</strong></span>
              <span>·</span>
              <span>${esc(modeLabel)}</span>
              <span>·</span>
              <span>共 ${rounds} 轮</span>
            </div>
          </div>

          <div class="hsr-eg-section-title">${makeStarSvg(11, "#6d70a8")}<span>全员身份揭晓</span></div>
          <div class="hsr-eg-roster">${rosterHtml}</div>

          <div class="hsr-eg-section-title">${makeStarSvg(11, "#6d70a8")}<span>本局趣味荣誉</span></div>
          <div class="hsr-eg-awards">${awardsHtml}</div>

          ${quoteHtml}

          <div class="hsr-eg-actions">
            <button type="button" class="hsr-eg-btn primary" data-act="replay">${replayBtnLabel}</button>
            <button type="button" class="hsr-eg-btn" data-act="newgame">🔄 返回大厅</button>
            <button type="button" class="hsr-eg-btn" data-act="poster">📸 保存战绩卡</button>
            <button type="button" class="hsr-eg-btn subtle" data-act="close">查看终局牌桌</button>
          </div>
        </div>
      `;

      const cardEl = backdrop.querySelector(".hsr-endgame-card");
      cardEl.addEventListener("click", (ev) => ev.stopPropagation());

      const quoteAudioBtn = backdrop.querySelector("[data-quote-audio]");
      if (quoteAudioBtn && canReplayQuoteAudio) {
        quoteAudioBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (this._endgameQuoteAudio) {
            this._stopEndgameQuoteAudio();
            return;
          }
          try {
            const qs = new URLSearchParams({
              hero_id: highlightQuote.heroId,
              text: highlightQuote.say,
              voice_mode: highlightQuote.voiceMode || "",
            });
            const au = new global.Audio(`/api/tts/stream?${qs.toString()}`);
            this._endgameQuoteAudio = au;
            this._endgameQuoteBtn = quoteAudioBtn;
            quoteAudioBtn.classList.add("is-playing");
            quoteAudioBtn.textContent = "⏹ 停止";
            try {
              if (global.HSR_SFX && typeof global.HSR_SFX.setVoiceDuck === "function") {
                global.HSR_SFX.setVoiceDuck(true);
              }
            } catch (_) {}
            const done = () => {
              if (this._endgameQuoteAudio === au) {
                this._stopEndgameQuoteAudio();
              }
            };
            au.onended = done;
            au.onerror = done;
            const playRes = au.play();
            if (playRes && typeof playRes.catch === "function") {
              playRes.catch(done);
            }
          } catch (_) {
            this._stopEndgameQuoteAudio();
          }
        });
      }

      const triggerAction = (act) => {
        this.hideEndgameModal();
        try {
          if (act === "replay" && typeof onReplay === "function") onReplay();
          else if (act === "newgame" && typeof onNewGame === "function") onNewGame();
          else if (act === "close" && typeof onClose === "function") onClose();
        } catch (_) {}
      };

      let posterBusy = false;
      const handlePosterClick = async (btn) => {
        if (posterBusy || !btn) return;
        posterBusy = true;
        if (this._endgamePosterTimer) {
          clearTimeout(this._endgamePosterTimer);
          this._endgamePosterTimer = null;
        }
        try {
          if (global.HSR_SFX && typeof global.HSR_SFX.cardSelect === "function") {
            global.HSR_SFX.cardSelect();
          }
        } catch (_) {}
        btn.disabled = true;
        btn.classList.remove("is-saved");
        btn.textContent = "⏳ 生成中...";
        try {
          const res = await this.exportMatchPoster(g, {
            outcome,
            resigned: isResigned,
            chatHistory: opts.chatHistory || g.chat_history || [],
            highlightQuote,
          });
          if (res && res.ok) {
            btn.classList.add("is-saved");
            btn.textContent = "✓ 已保存 PNG";
          } else {
            btn.textContent = "⚠️ 保存失败";
          }
        } catch (_) {
          btn.textContent = "⚠️ 保存失败";
        } finally {
          btn.disabled = false;
          posterBusy = false;
          this._endgamePosterTimer = setTimeout(() => {
            btn.classList.remove("is-saved");
            btn.textContent = "📸 保存战绩卡";
            this._endgamePosterTimer = null;
          }, 2200);
        }
      };

      backdrop.querySelectorAll("[data-act]").forEach((btn) => {
        const act = btn.getAttribute("data-act");
        if (act === "poster") {
          btn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            handlePosterClick(btn);
          });
        } else {
          btn.addEventListener("click", () => triggerAction(act));
        }
      });
      backdrop.addEventListener("click", () => triggerAction("close"));

      this._endgameKeyHandler = (ev) => {
        if (ev.key === "Escape") triggerAction("close");
      };
      global.document.addEventListener("keydown", this._endgameKeyHandler);

      global.document.body.appendChild(backdrop);
      this._endgameEl = backdrop;
      this._lockBodyScroll();

      // Start celebration canvas (golden star confetti on Win, purple-blue pixel rain on Loss)
      const canvas = backdrop.querySelector(".hsr-endgame-canvas");
      this._startEndgameCanvas(canvas, isWin, !!g.boss_mode_active);

      const raf = global.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
      raf(() => {
        if (this._endgameEl === backdrop) backdrop.classList.add("visible");
      });

      return backdrop;
    }

    hideEndgameModal(immediate = false) {
      this.hideBossFullWarningBanner(true);
      this.hideBossRulesModal(true);
      this._stopEndgameQuoteAudio();
      this._endgameQuoteBtn = null;
      if (this._endgamePosterTimer) {
        clearTimeout(this._endgamePosterTimer);
        this._endgamePosterTimer = null;
      }
      if (this._endgameRaf) {
        const caf = global.cancelAnimationFrame || clearTimeout;
        caf(this._endgameRaf);
        this._endgameRaf = null;
      }
      if (this._endgameKeyHandler && typeof global.document !== "undefined") {
        global.document.removeEventListener("keydown", this._endgameKeyHandler);
        this._endgameKeyHandler = null;
      }
      if (this._endgameResizeHandler && typeof global.removeEventListener === "function") {
        global.removeEventListener("resize", this._endgameResizeHandler);
        this._endgameResizeHandler = null;
      }
      if (!this._endgameEl) {
        this._unlockBodyScrollIfFree();
        return;
      }

      const el = this._endgameEl;
      this._endgameEl = null;
      this._unlockBodyScrollIfFree();
      if (immediate) {
        el.remove();
        return;
      }
      el.classList.add("leaving");
      setTimeout(() => el.remove(), 230);
    }

    _startEndgameCanvas(canvas, isWin, isBoss) {
      if (!canvas || typeof canvas.getContext !== "function") return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      let w = 0, h = 0, dpr = 1;
      const resize = () => {
        dpr = Math.min(global.devicePixelRatio || 1, 2);
        w = global.innerWidth || 1280;
        h = global.innerHeight || 720;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize();
      this._endgameResizeHandler = resize;
      if (typeof global.addEventListener === "function") {
        global.addEventListener("resize", resize);
      }

      const particles = [];
      if (isWin) {
        // Golden 4-point HSR stars + soft festive confetti ribbons
        const colors = ["#fbbf24", "#fde047", "#ffffff", "#93c5fd", "#c4b5fd", "#fbcfe8"];
        for (let i = 0; i < 64; i++) {
          particles.push({
            kind: i % 3 === 0 ? "star" : "ribbon",
            x: rand(0, w),
            y: rand(-h * 0.4, h),
            vx: rand(-18, 18),
            vy: rand(42, 108),
            size: i % 3 === 0 ? rand(6, 13) : rand(5, 9),
            rot: rand(0, TAU),
            vrot: rand(-2.4, 2.4),
            phase: rand(0, TAU),
            color: colors[i % colors.length],
            alpha: rand(0.55, 0.94),
          });
        }
      } else {
        // Soft purple-blue pixel rain
        const colors = isBoss
          ? ["#e879f9", "#a855f7", "#38bdf8", "#c4b5fd"]
          : ["#818cf8", "#a5b4fc", "#c4b5fd", "#7dd3fc"];
        for (let i = 0; i < 60; i++) {
          particles.push({
            kind: i % 4 === 0 ? "pixel" : "drop",
            x: rand(0, w),
            y: rand(-h * 0.3, h),
            vy: rand(90, 210),
            len: rand(12, 26),
            size: rand(3, 6),
            color: colors[i % colors.length],
            alpha: rand(0.22, 0.56),
          });
        }
      }

      let lastTs = (global.performance && global.performance.now) ? global.performance.now() : Date.now();
      const raf = global.requestAnimationFrame || ((fn) => setTimeout(() => fn(Date.now()), 16));

      const drawStar4 = (cx, cy, r) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.quadraticCurveTo(cx + r * 0.16, cy - r * 0.16, cx + r, cy);
        ctx.quadraticCurveTo(cx + r * 0.16, cy + r * 0.16, cx, cy + r);
        ctx.quadraticCurveTo(cx - r * 0.16, cy + r * 0.16, cx - r, cy);
        ctx.quadraticCurveTo(cx - r * 0.16, cy - r * 0.16, cx, cy - r);
        ctx.closePath();
        ctx.fill();
      };

      const step = (now) => {
        if (!this._endgameEl) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        ctx.clearRect(0, 0, w, h);

        for (const p of particles) {
          if (isWin) {
            p.phase += dt * 2.2;
            p.x += (p.vx + Math.sin(p.phase) * 26) * dt;
            p.y += p.vy * dt;
            p.rot += p.vrot * dt;

            if (p.y > h + 24) {
              p.y = -20;
              p.x = rand(0, w);
            }
            if (p.x < -24) p.x = w + 20;
            if (p.x > w + 24) p.x = -20;

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.globalAlpha = p.alpha * (0.78 + 0.22 * Math.sin(p.phase * 1.6));
            ctx.fillStyle = p.color;
            if (p.kind === "star") {
              drawStar4(0, 0, p.size);
            } else {
              const flip = Math.cos(p.phase * 1.4);
              ctx.fillRect(-p.size * 0.65, -p.size * 0.35 * flip, p.size * 1.3, Math.max(2, Math.abs(p.size * 0.7 * flip)));
            }
            ctx.restore();
          } else {
            p.y += p.vy * dt;
            if (p.y > h + 30) {
              p.y = -30;
              p.x = rand(0, w);
            }
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            if (p.kind === "pixel") {
              ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
            } else {
              ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, p.len);
            }
            ctx.restore();
          }
        }

        this._endgameRaf = raf(step);
      };

      this._endgameRaf = raf(step);
    }

    /* ---------- 7. Pure-Local Canvas 2D Commemorative Match Poster Exporter ---------- */
    async exportMatchPoster(gameOrReplay, opts = {}) {
      if (typeof global.document === "undefined") {
        return { ok: false, width: 1200, height: 680, dataUrl: "", error: "document unavailable" };
      }

      const src = gameOrReplay && typeof gameOrReplay === "object" ? gameOrReplay : {};
      const o = opts && typeof opts === "object" ? opts : {};

      // Normalize BOTH live `game` objects and saved `replay` objects seamlessly
      const tl = Array.isArray(src.timeline) ? src.timeline : [];
      const lastStep = tl.length ? tl[tl.length - 1] : null;
      const lastStepBoard = lastStep ? (lastStep.board_after || lastStep.board_before) : null;
      const resolvedBoard =
        [src.board, lastStepBoard, src.initial_board].find(
          (b) => b && Array.isArray(b.players) && b.players.length > 0
        ) || src.board || lastStepBoard || src.initial_board || {};
      const rawPlayers = Array.isArray(resolvedBoard.players)
        ? resolvedBoard.players
        : (Array.isArray(src.players) ? src.players : []);
      const fallbackRoles = Array.isArray(src.roles) ? src.roles : [];

      const players = rawPlayers.map((p, idx) => {
        const seat = typeof p?.seat === "number" ? p.seat : idx;
        const role = p?.true_role || p?.role || fallbackRoles[seat] || fallbackRoles[idx] || "身份未知";
        return { ...p, seat, role };
      });

      const humanSeat = typeof src.human_seat === "number" ? src.human_seat : 0;
      const humanPlayer = players.find((p, i) => (typeof p.seat === "number" ? p.seat : i) === humanSeat);
      const isReplay = Boolean(
        o.isReplay || (!src.board && (tl.length > 0 || src.initial_board || src.replay_id))
      );
      const isBoss = Boolean(
        o.bossMode ||
        src.boss_mode_active ||
        players.some((p) => String(p.true_role || p.role || "").includes("银狼BOSS"))
      );
      const isResigned = Boolean(
        src.resigned || o.resigned || o.outcome === "resigned" || src.outcome === "resigned"
      );

      let outcome = "loss";
      let hasDefiniteOutcome = false;
      if (isResigned) {
        outcome = "loss";
        hasDefiniteOutcome = true;
      } else if (o.outcome === "win" || o.outcome === "draw" || o.outcome === "loss") {
        outcome = o.outcome;
        hasDefiniteOutcome = true;
      } else if (typeof src.human_score === "number") {
        hasDefiniteOutcome = true;
        if (src.human_score >= 0.99) outcome = "win";
        else if (src.human_score >= 0.49) outcome = "draw";
        else outcome = "loss";
      } else if (typeof src.human_won === "boolean") {
        hasDefiniteOutcome = true;
        outcome = src.human_won ? "win" : "loss";
      } else if (humanPlayer && src.winner_faction) {
        hasDefiniteOutcome = true;
        outcome = isPlayerOnWinningFaction(humanPlayer.role, src.winner_faction) ? "win" : "loss";
      }

      const normGame = {
        ...src,
        human_seat: humanSeat,
        boss_mode_active: isBoss,
        board: {
          ...resolvedBoard,
          round_num: Number(resolvedBoard.round_num || src.rounds || lastStep?.round || 0) || undefined,
          players,
        },
        all_events: Array.isArray(src.all_events) && src.all_events.length
          ? src.all_events
          : (Array.isArray(src.events) ? src.events : []),
        chat_history: Array.isArray(o.chatHistory) && o.chatHistory.length
          ? o.chatHistory
          : (Array.isArray(src.chat_history) ? src.chat_history : []),
      };

      const { awards, rounds } = computeMatchAwards(normGame, players);
      const highlightQuote = resolveEndgameHighlightQuote(normGame, o, players, humanSeat);
      const mcSummary = computeMcAuditSummary(src, o);

      // Preload all Q-chibi sprites in parallel (gracefully caught -> null on error, zero taint)
      const spriteCache = new Map();
      const playerSpriteKeys = players.map((p) => resolveChibiKey(p, normGame));
      const quoteSpriteKey = highlightQuote ? (highlightQuote.spriteKey || "trailblazer") : null;
      const [playerSprites, quoteSprite] = await Promise.all([
        Promise.all(playerSpriteKeys.map((k) => loadChibiSpriteSafe(k, spriteCache))),
        quoteSpriteKey ? loadChibiSpriteSafe(quoteSpriteKey, spriteCache) : Promise.resolve(null),
      ]);

      // Create crisp 1200x680 offscreen canvas
      const W = 1200;
      const H = 680;
      const canvas = global.document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
      if (!ctx) {
        return { ok: false, width: W, height: H, dataUrl: "", error: "2d context unavailable" };
      }

      // 1. Theme-aware backdrop (Daylight HSR Lavender-Gold vs Midnight Cyber-Violet BOSS)
      drawPosterBackdrop(ctx, W, H, isBoss, outcome);

      // 2. Main crisp frosted card inside poster
      const cardX = 34;
      const cardY = 26;
      const cardW = W - cardX * 2; // 1132
      const cardH = H - cardY * 2; // 628
      const cardR = 28;
      const padX = 32;
      const contentX = cardX + padX; // 66
      const contentW = cardW - padX * 2; // 1068

      ctx.save();
      ctx.shadowColor = isBoss ? "rgba(10, 4, 24, 0.56)" : "rgba(62, 66, 152, 0.20)";
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 12;
      posterRoundRectPath(ctx, cardX, cardY, cardW, cardH, cardR);
      const cardFill = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
      if (isBoss) {
        cardFill.addColorStop(0, "rgba(26, 13, 52, 0.90)");
        cardFill.addColorStop(1, "rgba(40, 14, 74, 0.88)");
      } else {
        cardFill.addColorStop(0, "rgba(255, 255, 255, 0.94)");
        cardFill.addColorStop(1, "rgba(244, 245, 255, 0.92)");
      }
      ctx.fillStyle = cardFill;
      ctx.fill();
      ctx.restore();

      // Clipped interior top accent bar + subtle geometric watermark arc
      ctx.save();
      posterRoundRectPath(ctx, cardX, cardY, cardW, cardH, cardR);
      ctx.clip();

      const accentGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
      if (isBoss) {
        accentGrad.addColorStop(0, "#22d3ee");
        accentGrad.addColorStop(0.5, "#d946ef");
        accentGrad.addColorStop(1, "#f43f5e");
      } else if (outcome === "win") {
        accentGrad.addColorStop(0, "#f59e0b");
        accentGrad.addColorStop(0.38, "#fde047");
        accentGrad.addColorStop(0.72, "#38bdf8");
        accentGrad.addColorStop(1, "#818cf8");
      } else if (outcome === "draw") {
        accentGrad.addColorStop(0, "#38bdf8");
        accentGrad.addColorStop(0.5, "#818cf8");
        accentGrad.addColorStop(1, "#34d399");
      } else {
        accentGrad.addColorStop(0, "#6366f1");
        accentGrad.addColorStop(0.52, "#a855f7");
        accentGrad.addColorStop(1, "#ec4899");
      }
      ctx.fillStyle = accentGrad;
      ctx.fillRect(cardX, cardY, cardW, 6);

      // Subtle decorative celestial arc in top-right interior of card
      ctx.strokeStyle = isBoss ? "rgba(232, 121, 249, 0.09)" : "rgba(99, 102, 241, 0.07)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cardX + cardW - 60, cardY + 30, 190, 0.25 * Math.PI, 0.95 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cardX + cardW - 60, cardY + 30, 148, 0.28 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();

      // Subtle interior starlight sparkles in header right region
      const innerSparkles = [
        { x: cardX + cardW - 290, y: cardY + 46, r: 5.5, c: isBoss ? "#67e8f9" : "#fbbf24", a: 0.55 },
        { x: cardX + cardW - 252, y: cardY + 72, r: 3.5, c: isBoss ? "#f0abfc" : "#818cf8", a: 0.45 },
        { x: cardX + cardW - 44, y: cardY + 128, r: 5, c: isBoss ? "#fde047" : "#f59e0b", a: 0.52 },
      ];
      for (const sp of innerSparkles) {
        ctx.save();
        ctx.globalAlpha = sp.a;
        ctx.fillStyle = sp.c;
        posterFillStar4(ctx, sp.x, sp.y, sp.r);
        ctx.restore();
      }
      ctx.restore();

      // Crisp card border
      ctx.save();
      posterRoundRectPath(ctx, cardX, cardY, cardW, cardH, cardR);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = isBoss ? "rgba(217, 70, 239, 0.42)" : "rgba(255, 255, 255, 0.95)";
      ctx.stroke();
      ctx.restore();

      // 3. Top Header Bar
      const headerTopY = cardY + 24; // 50
      let badgeX = contentX;

      // Brand pill: ✦ 星穹列车 · 三国杀派对
      const brandPill = posterDrawPill(ctx, badgeX, headerTopY, "✦ 星穹列车 · 三国杀派对", {
        font: `800 12.5px ${POSTER_FONT}`,
        h: 26,
        padX: 13,
        bg: isBoss ? "rgba(139, 92, 246, 0.26)" : "rgba(99, 102, 241, 0.11)",
        border: isBoss ? "rgba(196, 181, 253, 0.35)" : "rgba(99, 102, 241, 0.20)",
        text: isBoss ? "#f5d0fe" : "#4338ca",
      });
      badgeX += brandPill.w + 10;

      // Primary outcome badge pill (VICTORY / DEFEAT / DRAW / BOSS RAID / MATCH REPLAY)
      let primaryBadgeText = "DEFEAT";
      let primaryBadgeStyle = {
        bg: "rgba(109, 106, 214, 0.15)",
        border: "rgba(109, 106, 214, 0.30)",
        text: "#4f46e5",
      };
      if (isBoss) {
        primaryBadgeText = "BOSS RAID";
        primaryBadgeStyle = {
          bg: "#c026d3",
          bg2: "#e11d48",
          border: "rgba(103, 232, 249, 0.78)",
          text: "#ffffff",
          shadowColor: "rgba(217, 70, 239, 0.45)",
          shadowBlur: 12,
        };
      } else if (isReplay && !hasDefiniteOutcome) {
        primaryBadgeText = "MATCH REPLAY";
        primaryBadgeStyle = {
          bg: "rgba(56, 189, 248, 0.16)",
          border: "rgba(14, 165, 233, 0.34)",
          text: "#0369a1",
        };
      } else if (isResigned) {
        primaryBadgeText = "MATCH ENDED";
        primaryBadgeStyle = {
          bg: "rgba(100, 116, 139, 0.16)",
          border: "rgba(100, 116, 139, 0.28)",
          text: "#475569",
        };
      } else if (outcome === "win") {
        primaryBadgeText = "VICTORY";
        primaryBadgeStyle = {
          bg: "#f59e0b",
          bg2: "#fbbf24",
          border: "rgba(254, 240, 138, 0.85)",
          text: "#ffffff",
          shadowColor: "rgba(245, 158, 11, 0.35)",
          shadowBlur: 10,
        };
      } else if (outcome === "draw") {
        primaryBadgeText = "DRAW";
        primaryBadgeStyle = {
          bg: "rgba(14, 165, 233, 0.15)",
          border: "rgba(14, 165, 233, 0.32)",
          text: "#0369a1",
        };
      }

      const outPill = posterDrawPill(ctx, badgeX, headerTopY, primaryBadgeText, {
        font: `900 12px ${POSTER_FONT}`,
        h: 26,
        padX: 13,
        ...primaryBadgeStyle,
      });
      badgeX += outPill.w + 8;

      if (isBoss && hasDefiniteOutcome && !isResigned) {
        const subOut = outcome === "win" ? "VICTORY" : (outcome === "draw" ? "DRAW" : "DEFEAT");
        const subPill = posterDrawPill(ctx, badgeX, headerTopY, subOut, {
          font: `900 11.5px ${POSTER_FONT}`,
          h: 26,
          padX: 11,
          bg: outcome === "win" ? "rgba(250, 204, 21, 0.22)" : "rgba(148, 163, 184, 0.22)",
          border: outcome === "win" ? "rgba(253, 224, 71, 0.55)" : "rgba(203, 213, 225, 0.35)",
          text: outcome === "win" ? "#fde047" : "#e2e8f0",
        });
        badgeX += subPill.w + 8;
      }

      if (isReplay && primaryBadgeText !== "MATCH REPLAY") {
        posterDrawPill(ctx, badgeX, headerTopY, "MATCH REPLAY", {
          font: `800 11.5px ${POSTER_FONT}`,
          h: 26,
          padX: 11,
          bg: isBoss ? "rgba(34, 211, 238, 0.16)" : "rgba(14, 165, 233, 0.12)",
          border: isBoss ? "rgba(103, 232, 249, 0.42)" : "rgba(14, 165, 233, 0.28)",
          text: isBoss ? "#67e8f9" : "#0369a1",
        });
      }

      // Top-right MC-96 Rating Pill (if mc_audited) OR subtle commemorative date/seed stamp
      const rightEdge = contentX + contentW; // 1134
      let headerLeftMaxW = contentW - 220;
      if (mcSummary) {
        const mcText = `✦ MC-96 评级 ${mcSummary.grade}`;
        const mcPill = posterDrawPill(ctx, rightEdge, headerTopY + 2, mcText, {
          align: "right",
          font: `900 17px ${POSTER_FONT}`,
          h: 40,
          padX: 20,
          bg: "#d97706",
          bg2: "#fbbf24",
          border: "#fef08a",
          borderWidth: 1.6,
          text: "#ffffff",
          shadowColor: "rgba(245, 158, 11, 0.48)",
          shadowBlur: 18,
          shadowOffsetY: 3,
        });
        headerLeftMaxW = Math.max(460, mcPill.x - contentX - 20);

        if (mcSummary.avgGap != null) {
          ctx.save();
          ctx.font = `700 12px ${POSTER_FONT}`;
          ctx.fillStyle = isBoss ? "#fde68a" : "#92400e";
          ctx.textAlign = "right";
          ctx.textBaseline = "middle";
          ctx.fillText(
            `💎 神之一手 ${mcSummary.brilliant} · 均步误差 ${(mcSummary.avgGap * 100).toFixed(1)}%`,
            rightEdge - 4,
            headerTopY + 56
          );
          ctx.restore();
        }
      } else {
        const nowDate = new Date();
        const pad2 = (n) => String(n).padStart(2, "0");
        const dateStr = `${nowDate.getFullYear()}.${pad2(nowDate.getMonth() + 1)}.${pad2(nowDate.getDate())}`;
        const stampText = src.seed != null ? `SEED #${src.seed} · ${dateStr}` : dateStr;
        ctx.save();
        ctx.font = `700 12px ${POSTER_FONT}`;
        ctx.fillStyle = isBoss ? "rgba(216, 180, 254, 0.72)" : "rgba(100, 104, 162, 0.76)";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(stampText, rightEdge, headerTopY + 13);
        ctx.restore();
      }

      // Big crisp title
      const titleText = isBoss
        ? "银狼 Lv.999 讨伐战"
        : (isResigned
          ? "本局已结束"
          : (outcome === "win"
            ? "开拓大捷！"
            : (outcome === "draw" ? "势均力敌 · 平局" : "星穹惜败")));

      ctx.save();
      ctx.font = `900 36px ${POSTER_FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      const safeTitle = posterTruncateText(ctx, titleText, headerLeftMaxW);
      const titleW = Math.max(120, ctx.measureText(safeTitle).width);
      if (isBoss) {
        const tg = ctx.createLinearGradient(contentX, headerTopY + 34, contentX + titleW, headerTopY + 72);
        tg.addColorStop(0, "#67e8f9");
        tg.addColorStop(0.5, "#f0abfc");
        tg.addColorStop(1, "#fde047");
        ctx.fillStyle = tg;
        ctx.shadowColor = "rgba(217, 70, 239, 0.42)";
        ctx.shadowBlur = 14;
      } else if (outcome === "win" && !isResigned) {
        const tg = ctx.createLinearGradient(contentX, headerTopY + 34, contentX + titleW, headerTopY + 74);
        tg.addColorStop(0, "#d97706");
        tg.addColorStop(0.48, "#f59e0b");
        tg.addColorStop(1, "#5b58c8");
        ctx.fillStyle = tg;
      } else if (outcome === "draw") {
        ctx.fillStyle = "#1e4e79";
      } else {
        ctx.fillStyle = "#31346b";
      }
      ctx.fillText(safeTitle, contentX, headerTopY + 70);
      ctx.restore();

      // Subtitle: 胜方阵营：XXX · 5人星穹身份局 · 共 X 轮
      const is1v1 = src.mode === "1v1" || players.length === 2;
      const modeLabel = isBoss
        ? "5人星穹 BOSS 讨伐局"
        : (is1v1 ? "1v1 星穹单挑" : "5人星穹身份局");
      const winnerLabel = src.winner_faction || "无";
      const subtitleText = `胜方阵营：${winnerLabel}  ·  ${modeLabel}  ·  共 ${rounds} 轮`;
      ctx.save();
      ctx.font = `700 15px ${POSTER_FONT}`;
      ctx.fillStyle = isBoss ? "#e9d5ff" : "#5e629c";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(posterTruncateText(ctx, subtitleText, headerLeftMaxW), contentX, headerTopY + 95);
      ctx.restore();

      // Subtle header divider
      ctx.save();
      const divGrad = ctx.createLinearGradient(contentX, 0, rightEdge, 0);
      if (isBoss) {
        divGrad.addColorStop(0, "rgba(103, 232, 249, 0.35)");
        divGrad.addColorStop(0.5, "rgba(217, 70, 239, 0.30)");
        divGrad.addColorStop(1, "rgba(217, 70, 239, 0.04)");
      } else {
        divGrad.addColorStop(0, "rgba(114, 118, 212, 0.24)");
        divGrad.addColorStop(0.7, "rgba(114, 118, 212, 0.14)");
        divGrad.addColorStop(1, "rgba(114, 118, 212, 0.02)");
      }
      ctx.strokeStyle = divGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(contentX, 161);
      ctx.lineTo(rightEdge, 161);
      ctx.stroke();
      ctx.restore();

      // 4. Middle Revealed Roster Strip (5-card or 2-card for 1v1!)
      const drawSectionHeader = (yPos, label) => {
        ctx.save();
        ctx.fillStyle = isBoss ? "#67e8f9" : "#6d70a8";
        posterFillStar4(ctx, contentX + 6, yPos, 6);
        ctx.font = `800 13px ${POSTER_FONT}`;
        ctx.fillStyle = isBoss ? "#d8b4fe" : "#686ca6";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(label, contentX + 18, yPos + 0.5);
        ctx.restore();
      };

      drawSectionHeader(180, "全员身份揭晓");

      const rosterY = 197;
      const rosterH = 208;
      const nPlayers = players.length;

      if (nPlayers === 0) {
        ctx.save();
        posterRoundRectPath(ctx, contentX, rosterY, contentW, rosterH, 18);
        ctx.fillStyle = isBoss ? "rgba(255, 255, 255, 0.06)" : "rgba(255, 255, 255, 0.76)";
        ctx.fill();
        ctx.font = `700 15px ${POSTER_FONT}`;
        ctx.fillStyle = isBoss ? "#c4b5fd" : "#7c80b4";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("暂无牌手身份记录", contentX + contentW / 2, rosterY + rosterH / 2);
        ctx.restore();
      } else {
        const isTwoCard = nPlayers === 2;
        const cardGap = isTwoCard ? 84 : 16;
        const seatCardW = isTwoCard
          ? 416
          : (contentW - cardGap * (nPlayers - 1)) / nPlayers;
        const startX = isTwoCard
          ? contentX + (contentW - (seatCardW * 2 + cardGap)) / 2
          : contentX;

        if (isTwoCard) {
          // Sleek VS emblem between the two 1v1 hero cards
          const vsCx = contentX + contentW / 2;
          const vsCy = rosterY + rosterH / 2;
          ctx.save();
          ctx.beginPath();
          ctx.arc(vsCx, vsCy, 26, 0, TAU);
          const vsGrad = ctx.createLinearGradient(vsCx - 26, vsCy - 26, vsCx + 26, vsCy + 26);
          vsGrad.addColorStop(0, isBoss ? "#d946ef" : "#f59e0b");
          vsGrad.addColorStop(1, isBoss ? "#22d3ee" : "#6366f1");
          ctx.fillStyle = vsGrad;
          ctx.shadowColor = isBoss ? "rgba(217, 70, 239, 0.45)" : "rgba(99, 102, 241, 0.30)";
          ctx.shadowBlur = 14;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.font = `900 17px ${POSTER_FONT}`;
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("VS", vsCx, vsCy + 1);
          ctx.restore();
        }

        for (let idx = 0; idx < nPlayers; idx++) {
          const p = players[idx];
          const sx = startX + idx * (seatCardW + cardGap);
          const seat = typeof p.seat === "number" ? p.seat : idx;
          const seatNum = p.seat_num || (seat + 1);
          const isMe = seat === humanSeat;
          const roleStr = p.true_role || p.role || "身份未知";
          const alive = p.alive !== false;
          const wonSeat = isPlayerOnWinningFaction(roleStr, src.winner_faction);
          const borrowedHero = isMe ? extractBorrowedHeroName(p.hero_id, p.hero_name) : "";
          const displayName = isMe ? "开拓者" : (p.hero_name || `${seatNum}号位`);
          const hpLabel = alive
            ? (typeof p.hp === "number" && typeof p.max_hp === "number"
              ? `存活 · ♥${p.hp}/${p.max_hp}`
              : "存活")
            : "阵亡";

          // Seat frosted card container
          ctx.save();
          posterRoundRectPath(ctx, sx, rosterY, seatCardW, rosterH, 18);
          const sGrad = ctx.createLinearGradient(sx, rosterY, sx, rosterY + rosterH);
          if (isBoss) {
            if (wonSeat) {
              sGrad.addColorStop(0, "rgba(74, 34, 118, 0.90)");
              sGrad.addColorStop(1, "rgba(42, 18, 78, 0.88)");
            } else if (!alive) {
              sGrad.addColorStop(0, "rgba(32, 18, 56, 0.72)");
              sGrad.addColorStop(1, "rgba(24, 13, 44, 0.72)");
            } else {
              sGrad.addColorStop(0, "rgba(50, 24, 92, 0.85)");
              sGrad.addColorStop(1, "rgba(34, 16, 68, 0.85)");
            }
          } else {
            if (wonSeat) {
              sGrad.addColorStop(0, "rgba(255, 251, 232, 0.98)");
              sGrad.addColorStop(1, "rgba(255, 255, 255, 0.92)");
            } else if (!alive) {
              sGrad.addColorStop(0, "rgba(244, 245, 252, 0.80)");
              sGrad.addColorStop(1, "rgba(238, 240, 250, 0.78)");
            } else {
              sGrad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
              sGrad.addColorStop(1, "rgba(248, 249, 255, 0.88)");
            }
          }
          ctx.fillStyle = sGrad;
          ctx.shadowColor = wonSeat
            ? (isBoss ? "rgba(250, 204, 21, 0.22)" : "rgba(245, 158, 11, 0.16)")
            : (isBoss ? "rgba(0, 0, 0, 0.24)" : "rgba(64, 68, 148, 0.08)");
          ctx.shadowBlur = 14;
          ctx.shadowOffsetY = 4;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;

          ctx.lineWidth = wonSeat ? 1.6 : 1.1;
          ctx.strokeStyle = wonSeat
            ? (isBoss ? "rgba(250, 204, 21, 0.72)" : "rgba(245, 158, 11, 0.48)")
            : (isBoss ? "rgba(192, 132, 252, 0.28)" : "rgba(114, 118, 212, 0.18)");
          ctx.stroke();

          // Top-left "你" tag for human seat
          if (isMe) {
            posterDrawPill(ctx, sx + 10, rosterY + 9, "你", {
              font: `900 10.5px ${POSTER_FONT}`,
              h: 19,
              padX: 8,
              bg: isBoss ? "rgba(34, 211, 238, 0.24)" : "rgba(56, 189, 248, 0.18)",
              border: isBoss ? "rgba(103, 232, 249, 0.55)" : "rgba(14, 165, 233, 0.25)",
              text: isBoss ? "#67e8f9" : "#0369a1",
            });
          }

          // Top-right golden star pill for winning faction seats
          if (wonSeat) {
            posterDrawPill(ctx, sx + seatCardW - 10, rosterY + 9, "★ 胜", {
              align: "right",
              font: `900 10px ${POSTER_FONT}`,
              h: 19,
              padX: 7,
              bg: isBoss ? "rgba(250, 204, 21, 0.22)" : "rgba(245, 158, 11, 0.15)",
              border: isBoss ? "rgba(253, 224, 71, 0.52)" : "rgba(245, 158, 11, 0.34)",
              text: isBoss ? "#fde047" : "#b45309",
            });
          }

          // Avatar frame + Preloaded Q-Chibi Sprite
          const avaSize = 82;
          const avaX = sx + (seatCardW - avaSize) / 2;
          const avaY = rosterY + 14;
          const isSeatBoss = roleClassForEndgame(roleStr) === "boss";

          ctx.save();
          posterRoundRectPath(ctx, avaX, avaY, avaSize, avaSize, 18);
          const avaGrad = ctx.createLinearGradient(avaX, avaY, avaX, avaY + avaSize);
          if (isSeatBoss) {
            avaGrad.addColorStop(0, "#701a75");
            avaGrad.addColorStop(1, "#be123c");
          } else if (isBoss) {
            avaGrad.addColorStop(0, "#4c1d95");
            avaGrad.addColorStop(1, "#7c3aed");
          } else {
            avaGrad.addColorStop(0, "#6967bc");
            avaGrad.addColorStop(1, "#8985df");
          }
          ctx.fillStyle = avaGrad;
          ctx.fill();
          ctx.clip();

          const spImg = playerSprites[idx];
          if (spImg) {
            ctx.save();
            if (!alive) {
              ctx.globalAlpha = 0.72;
              try { ctx.filter = "grayscale(75%) brightness(0.92)"; } catch (_) {}
            }
            posterDrawImageContain(ctx, spImg, avaX + 3, avaY + 3, avaSize - 6, avaSize - 6);
            try { ctx.filter = "none"; } catch (_) {}
            ctx.restore();
          } else {
            // Graceful vector fallback when chibi PNG is unavailable
            ctx.fillStyle = "rgba(255, 255, 255, 0.26)";
            posterFillStar4(ctx, avaX + avaSize / 2, avaY + avaSize / 2, 24);
            ctx.font = `900 26px ${POSTER_FONT}`;
            ctx.fillStyle = "#ffffff";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(displayName || "星").slice(0, 1), avaX + avaSize / 2, avaY + avaSize / 2 + 1);
          }
          ctx.restore();

          // Subtle avatar rim
          posterRoundRectPath(ctx, avaX, avaY, avaSize, avaSize, 18);
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = isSeatBoss
            ? "rgba(103, 232, 249, 0.65)"
            : (isBoss ? "rgba(216, 180, 254, 0.40)" : "rgba(255, 255, 255, 0.75)");
          ctx.stroke();

          // Seat & Name line
          const centerX = sx + seatCardW / 2;
          const nameMaxW = seatCardW - 18;
          ctx.font = `800 14.5px ${POSTER_FONT}`;
          ctx.fillStyle = isBoss ? (alive ? "#f8fafc" : "#cbd5e1") : (alive ? "#2c2f5e" : "#64748b");
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(
            posterTruncateText(ctx, `${seatNum}号 · ${displayName}`, nameMaxW),
            centerX,
            rosterY + (borrowedHero ? 111 : 116)
          );

          // Optional Borrowed Skill line ("借技·XXX")
          if (borrowedHero) {
            ctx.font = `700 11.5px ${POSTER_FONT}`;
            ctx.fillStyle = isBoss ? "#c4b5fd" : "#6354dc";
            ctx.fillText(
              posterTruncateText(ctx, `借技·${borrowedHero}`, nameMaxW),
              centerX,
              rosterY + 129
            );
          }

          // Color-coded Role Pill
          const rolePal = getPosterRolePalette(roleStr, isBoss);
          posterDrawPill(ctx, centerX, rosterY + 143, roleStr, {
            align: "center",
            font: `800 12px ${POSTER_FONT}`,
            h: 24,
            padX: 12,
            maxW: seatCardW - 20,
            bg: rolePal.bg,
            bg2: rolePal.bg2,
            border: rolePal.border,
            text: rolePal.text,
          });

          // Alive/HP or 阵亡 Badge
          posterDrawPill(ctx, centerX, rosterY + 174, hpLabel, {
            align: "center",
            font: `700 11px ${POSTER_FONT}`,
            h: 21,
            padX: 10,
            maxW: seatCardW - 20,
            bg: alive
              ? (isBoss ? "rgba(16, 185, 129, 0.22)" : "rgba(16, 185, 129, 0.13)")
              : (isBoss ? "rgba(148, 163, 184, 0.18)" : "rgba(148, 163, 184, 0.20)"),
            border: alive
              ? (isBoss ? "rgba(52, 211, 153, 0.45)" : "rgba(16, 185, 129, 0.22)")
              : "rgba(148, 163, 184, 0.24)",
            text: alive
              ? (isBoss ? "#6ee7b7" : "#047857")
              : (isBoss ? "#94a3b8" : "#64748b"),
          });

          ctx.restore();
        }
      }

      // 5. Lower 3-Column Match Honors Strip (reuses computeMatchAwards)
      drawSectionHeader(424, "本局趣味荣誉");

      const honorY = 442;
      const honorH = 82;
      const honorGap = 16;
      const honorW = (contentW - honorGap * 2) / 3;
      const honorAccents = isBoss
        ? ["#f59e0b", "#38bdf8", "#34d399"]
        : ["#f59e0b", "#6366f1", "#10b981"];

      for (let i = 0; i < 3; i++) {
        const aw = awards[i] || { label: "✦ 荣誉", val: "—", sub: "" };
        const hx = contentX + i * (honorW + honorGap);

        ctx.save();
        posterRoundRectPath(ctx, hx, honorY, honorW, honorH, 15);
        ctx.fillStyle = isBoss ? "rgba(44, 21, 84, 0.84)" : "rgba(255, 255, 255, 0.86)";
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = isBoss ? "rgba(192, 132, 252, 0.28)" : "rgba(114, 118, 212, 0.17)";
        ctx.stroke();

        // Colored left accent stripe
        posterRoundRectPath(ctx, hx + 10, honorY + 14, 4, honorH - 28, 2);
        ctx.fillStyle = honorAccents[i % honorAccents.length];
        ctx.fill();

        const tx = hx + 24;
        const maxTw = honorW - 36;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";

        ctx.font = `800 12.5px ${POSTER_FONT}`;
        ctx.fillStyle = isBoss ? "#d8b4fe" : "#6a6da4";
        ctx.fillText(posterTruncateText(ctx, aw.label, maxTw), tx, honorY + 21);

        ctx.font = `900 16px ${POSTER_FONT}`;
        ctx.fillStyle = isBoss ? "#ffffff" : "#2c2f5e";
        ctx.fillText(posterTruncateText(ctx, aw.val, maxTw), tx, honorY + 45);

        ctx.font = `600 12px ${POSTER_FONT}`;
        ctx.fillStyle = isBoss ? "#c4b5fd" : "#7c80b4";
        ctx.fillText(posterTruncateText(ctx, aw.sub, maxTw), tx, honorY + 67);
        ctx.restore();
      }

      // 6. Bottom AI Highlight Quote Strip (or clean commemorative ribbon if none)
      const quoteY = 538;
      const quoteH = 70;
      if (highlightQuote) {
        drawPosterHighlightQuote(ctx, highlightQuote, quoteSprite, isBoss, contentX, quoteY, contentW, quoteH);
      } else {
        ctx.save();
        posterRoundRectPath(ctx, contentX, quoteY + 6, contentW, quoteH - 12, 15);
        ctx.fillStyle = isBoss ? "rgba(44, 21, 84, 0.72)" : "rgba(255, 255, 255, 0.76)";
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = isBoss ? "rgba(192, 132, 252, 0.25)" : "rgba(114, 118, 212, 0.16)";
        ctx.stroke();
        const stepsCount = Number(src.total_steps || tl.length || 0);
        const fallbackLine = `✦ 星穹列车纪念战报 · 胜方阵营：${winnerLabel} · 共 ${rounds} 轮${stepsCount > 0 ? ` · 累计 ${stepsCount} 步回合博弈` : ""}`;
        ctx.font = `700 14px ${POSTER_FONT}`;
        ctx.fillStyle = isBoss ? "#e9d5ff" : "#565a96";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(posterTruncateText(ctx, fallbackLine, contentW - 32), contentX + contentW / 2, quoteY + quoteH / 2);
        ctx.restore();
      }

      // 7. Tiny Footer Watermark
      ctx.save();
      ctx.font = `700 12px ${POSTER_FONT}`;
      ctx.fillStyle = isBoss ? "rgba(216, 180, 254, 0.68)" : "rgba(108, 112, 174, 0.74)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("✦ 星穹列车 · 三国杀派对 · 100% 纯本地 AI 语音桌游 ✦", W / 2, cardY + cardH - 22);
      ctx.restore();

      // Export PNG Data URL & trigger clean local browser download
      let dataUrl = "";
      try {
        dataUrl = canvas.toDataURL("image/png");
      } catch (err) {
        return { ok: false, width: W, height: H, dataUrl: "", error: String(err && err.message || err) };
      }

      const now = new Date();
      const pad2 = (n) => String(n).padStart(2, "0");
      const ts = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}_${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
      const filename = o.filename || `hsr_sgs_poster_${ts}.png`;

      if (o.download !== false && global.document && global.document.body) {
        const a = global.document.createElement("a");
        a.download = filename;
        if (a.style) a.style.display = "none";
        let revokeUrl = null;
        const blob = posterDataUrlToBlob(dataUrl);
        if (blob && global.URL && typeof global.URL.createObjectURL === "function") {
          try {
            revokeUrl = global.URL.createObjectURL(blob);
            a.href = revokeUrl;
          } catch (_) {
            revokeUrl = null;
            a.href = dataUrl;
          }
        } else {
          a.href = dataUrl;
        }
        global.document.body.appendChild(a);
        try {
          if (typeof a.click === "function") a.click();
        } catch (_) {}
        try {
          if (typeof a.remove === "function") a.remove();
          else if (a.parentNode) a.parentNode.removeChild(a);
        } catch (_) {}
        if (revokeUrl && global.URL && typeof global.URL.revokeObjectURL === "function") {
          const revTimer = setTimeout(() => {
            try {
              global.URL.revokeObjectURL(revokeUrl);
            } catch (_) {}
          }, 1500);
          if (revTimer && typeof revTimer.unref === "function") revTimer.unref();
        }
      }

      return { ok: true, width: W, height: H, dataUrl, filename };
    }
  }

  global.HSR_CEREMONY = new CeremonyEngine();
})(typeof window !== "undefined" ? window : globalThis);
