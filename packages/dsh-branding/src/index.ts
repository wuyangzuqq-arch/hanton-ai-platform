export const HANTON_BRAND_TITLE = '汉顿智能AI平台';
export const HANTON_BRAND_SUBTITLE = 'LEEHANTON AI';
export const HANTON_BRAND_CRIMSON = '#82151F';

export const HANTON_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><defs><mask id="hanton-dsh-m"><rect width="100" height="100" fill="black"/><circle cx="50" cy="50" r="48" fill="white"/><rect x="20.5" y="0" width="9.5" height="100" fill="black"/><rect x="70" y="0" width="9.5" height="100" fill="black"/><path d="M 20.5 43.5 L 79.5 43.5 L 79.5 64 C 72 55 62 51.5 50 51.5 C 38 51.5 28 55 20.5 64 Z" fill="black"/><path d="M 22 2 C 44 10 61 24 75 45 L 62.5 45 C 50 28 36 16 20.5 10 Z" fill="black"/></mask></defs><rect width="100" height="100" fill="#82151F" mask="url(#hanton-dsh-m)"/></svg>`;

/**
 * Full Apple WWDC Liquid Glass optical material theme strictly implementing
 * https://github.com/rdev/liquid-glass-react + LEEHANTON brand overhaul,
 * injected non-invasively into the local DSH workbench kernel UI.
 *
 * Key architecture matched against compiled @deepseek-ai/dsh@0.4.0-rc.2:
 * 1. Overrides --dsw-* tokens directly on `html body` and `html body[data-ds-dark-theme]`
 *    (higher specificity than DSH's `body` declaration in design-platform.css)
 * 2. Mounts structured crimson-pearl architectural silk light-field behind transparent DSH roots
 * 3. Pools procedural roundedRectSDF SVG feDisplacementMap + 3-channel RGB chromatic aberration filters
 * 4. Hydrates real DSH surfaces (_sidebarCol, [data-composer-card], [data-rightbar-col], [data-message-bubble],
 *    [data-menu-popup], [role="dialog"], _newSession pills) with isolated 5-layer Liquid Glass planes
 *    + 60fps pointer-reactive dual screen/overlay specular bevel rims + anisotropic pill elasticity
 * 5. Complete DeepSeek -> LEEHANTON visual brand replacement (zero whale / DeepSeek logos anywhere)
 */
export const BRANDING_OVERLAY_CSS = `
:root {
  --hanton-crimson: #82151F;
  --hanton-crimson-deep: #5e0d15;
  --hanton-crimson-soft: rgba(130, 21, 31, 0.12);
  --lg-angle: 135deg;
  --lg-stop-a: 33%;
  --lg-stop-b: 66%;
  --lg-glow-a: 0.28;
  --lg-glow-b: 0.62;
  --dsh-boot-bg: transparent !important;
}

/* Override DSH design-platform.css tokens directly on html body (Light Mode Liquid Glass) */
html body:not([data-ds-dark-theme]) {
  --dsw-alias-bg-base: transparent !important;
  --dsw-specific-sidebar-fill: transparent !important;
  --dsw-specific-input-major: transparent !important;
  --dsw-alias-bg-layer-1: rgba(255, 255, 255, 0.56) !important;
  --dsw-alias-bg-layer-2: rgba(255, 255, 255, 0.68) !important;
  --dsw-alias-bg-layer-3: rgba(255, 255, 255, 0.80) !important;
  --dsw-alias-bg-module-platform: rgba(255, 255, 255, 0.48) !important;
  --dsw-alias-bg-overlay: rgba(255, 255, 255, 0.72) !important;
  --dsw-alias-card-fill: rgba(255, 255, 255, 0.58) !important;
  --dsw-alias-card-fill-hover: rgba(255, 255, 255, 0.80) !important;
  --dsw-alias-button-elevated-fill: rgba(255, 255, 255, 0.66) !important;
  --dsw-alias-button-floating-fill: rgba(255, 255, 255, 0.72) !important;
  --dsw-alias-button-floating-hover: rgba(255, 255, 255, 0.92) !important;
  --dsw-alias-border-l1: rgba(130, 21, 31, 0.08) !important;
  --dsw-alias-border-l2: rgba(130, 21, 31, 0.13) !important;
  --dsw-alias-border-l3: rgba(130, 21, 31, 0.17) !important;
  --dsw-alias-border-l4: rgba(130, 21, 31, 0.22) !important;
  --dsw-alias-brand-primary: #82151F !important;
  --dsw-alias-brand-primary-new-colorprimary-new-color: #82151F !important;
  --dsw-alias-button-info-fill: #82151F !important;
  --dsw-alias-button-info-hover: #9d1c29 !important;
  --dsw-alias-button-primary-fill: #82151F !important;
  --dsw-alias-button-primary-hover: #9d1c29 !important;
  --dsw-alias-state-business-primary: #82151F !important;
  --dsw-alias-state-business-tertiary: rgba(130, 21, 31, 0.12) !important;
  --dsw-alias-link: #82151F !important;
  --dsw-alias-interactive-bg-hover: rgba(130, 21, 31, 0.07) !important;
  --dsw-alias-interactive-bg-active: rgba(130, 21, 31, 0.12) !important;
  --dsw-alias-interactive-bg-hover-accent: rgba(130, 21, 31, 0.15) !important;
  --dsw-specific-sidebar-nav-item-active: rgba(130, 21, 31, 0.10) !important;
  --dsw-specific-sidebar-nav-item-active-accent: rgba(130, 21, 31, 0.16) !important;
  --dsw-specific-bubble: rgba(255, 255, 255, 0.66) !important;
  --dsw-specific-bubble-highlight: rgba(130, 21, 31, 0.15) !important;
  --dsw-menu-surface-fill: rgba(255, 255, 255, 0.72) !important;
  --dsw-specific-menu: rgba(255, 255, 255, 0.72) !important;
  --dsw-specific-selector: rgba(255, 255, 255, 0.64) !important;
  --dsw-alias-markdown-code-block: rgba(255, 255, 255, 0.62) !important;
  --dsw-alias-markdown-code-block-banner: rgba(130, 21, 31, 0.05) !important;
  --dsw-alias-label-primary: #1a1113 !important;
  --dsw-alias-label-secondary: #534246 !important;
  --dsw-alias-label-tertiary: #7f6d71 !important;
  --dsw-focus-ring-color: rgba(130, 21, 31, 0.42) !important;
  background-color: transparent !important;
}

/* Dark Mode Liquid Glass (Obsidian-Crimson refraction when user toggles Dark Mode) */
html body[data-ds-dark-theme] {
  --dsw-alias-bg-base: transparent !important;
  --dsw-specific-sidebar-fill: transparent !important;
  --dsw-specific-input-major: transparent !important;
  --dsw-alias-bg-layer-1: rgba(34, 24, 28, 0.56) !important;
  --dsw-alias-bg-layer-2: rgba(42, 30, 35, 0.68) !important;
  --dsw-alias-bg-layer-3: rgba(52, 37, 43, 0.78) !important;
  --dsw-alias-brand-primary: #e05260 !important;
  --dsw-alias-brand-primary-new-colorprimary-new-color: #e05260 !important;
  --dsw-alias-button-info-fill: #a81f2c !important;
  --dsw-alias-button-info-hover: #c12837 !important;
  --dsw-alias-state-business-primary: #eb6a76 !important;
  --dsw-alias-state-business-tertiary: rgba(224, 82, 96, 0.18) !important;
  --dsw-specific-menu: rgba(36, 26, 30, 0.78) !important;
  --dsw-specific-bubble: rgba(255, 255, 255, 0.08) !important;
  background-color: transparent !important;
}

html, body {
  background: transparent !important;
}

/* Structured architectural silk optical stage behind #root so glass edges visibly refract light */
#hanton-lg-optical-stage {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  overflow: hidden;
  background:
    radial-gradient(ellipse 68% 58% at 12% 14%, rgba(130, 21, 31, 0.22) 0%, transparent 64%),
    radial-gradient(ellipse 56% 52% at 88% 18%, rgba(212, 146, 128, 0.28) 0%, transparent 62%),
    radial-gradient(ellipse 60% 56% at 74% 88%, rgba(130, 21, 31, 0.16) 0%, transparent 66%),
    radial-gradient(ellipse 46% 48% at 16% 84%, rgba(176, 130, 152, 0.20) 0%, transparent 60%),
    linear-gradient(148deg, #faf5f4 0%, #f4ebe9 46%, #efe5e6 74%, #f8f2f0 100%);
}

body[data-ds-dark-theme] #hanton-lg-optical-stage {
  background:
    radial-gradient(ellipse 64% 56% at 14% 16%, rgba(168, 28, 42, 0.34) 0%, transparent 64%),
    radial-gradient(ellipse 54% 50% at 86% 20%, rgba(114, 48, 66, 0.28) 0%, transparent 62%),
    radial-gradient(ellipse 58% 54% at 72% 86%, rgba(130, 21, 31, 0.24) 0%, transparent 66%),
    linear-gradient(148deg, #161013 0%, #1d1418 52%, #150f12 100%);
}

#hanton-lg-optical-stage .hanton-ribbon-a {
  position: absolute;
  width: 680px;
  height: 240px;
  top: -38px;
  left: 6%;
  border-radius: 999px;
  filter: blur(42px);
  opacity: 0.62;
  background: linear-gradient(100deg, rgba(130, 21, 31, 0.42), rgba(226, 140, 128, 0.34), rgba(255, 224, 210, 0.20));
  transform: rotate(-10deg);
  animation: hantonSilkA 24s ease-in-out infinite alternate;
}

#hanton-lg-optical-stage .hanton-ribbon-b {
  position: absolute;
  width: 560px;
  height: 220px;
  bottom: 2%;
  right: 4%;
  border-radius: 999px;
  filter: blur(42px);
  opacity: 0.58;
  background: linear-gradient(115deg, rgba(154, 34, 48, 0.32), rgba(196, 120, 134, 0.26), rgba(244, 198, 178, 0.28));
  transform: rotate(12deg);
  animation: hantonSilkB 28s ease-in-out infinite alternate;
}

#hanton-lg-optical-stage .hanton-silk-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(130, 21, 31, 0.042) 1px, transparent 1px),
    linear-gradient(90deg, rgba(130, 21, 31, 0.042) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(circle at 50% 44%, rgba(0, 0, 0, 0.85) 0%, transparent 84%);
}

@keyframes hantonSilkA {
  from { transform: rotate(-10deg) translate3d(0, 0, 0); }
  to { transform: rotate(-6deg) translate3d(40px, 24px, 0); }
}

@keyframes hantonSilkB {
  from { transform: rotate(12deg) translate3d(0, 0, 0); }
  to { transform: rotate(8deg) translate3d(-36px, -22px, 0); }
}

/* Keep layout scaffolding transparent so optical stage flows cleanly beneath glass panels */
#root,
[class*="_frame"],
[class*="_centerCol"],
[class*="_mainPanel"],
[class*="_scrollFade"] {
  background: transparent !important;
  background-color: transparent !important;
}

/* 5-Layer Liquid Glass Optical Planes (rdev/liquid-glass-react) */
[data-hanton-lg] {
  position: relative !important;
  isolation: isolate;
}

[data-hanton-lg] > .hanton-lg-warp {
  position: absolute;
  inset: 0;
  z-index: -3;
  border-radius: inherit;
  pointer-events: none;
  overflow: hidden;
  background: var(--hanton-lg-tint, rgba(255, 255, 255, 0.54));
  backdrop-filter: blur(var(--hanton-lg-blur, 22px)) saturate(170%);
  -webkit-backdrop-filter: blur(var(--hanton-lg-blur, 22px)) saturate(170%);
  filter: var(--hanton-lg-filter, url(#hanton-dsh-lg-card));
}

body[data-ds-dark-theme] [data-hanton-lg] > .hanton-lg-warp {
  background: var(--hanton-lg-dark-tint, rgba(32, 22, 26, 0.56));
}

[data-hanton-lg] > .hanton-lg-veil {
  position: absolute;
  inset: 0;
  z-index: -2;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(165deg, rgba(255, 255, 255, 0.48) 0%, rgba(255, 250, 250, 0.14) 56%, rgba(130, 21, 31, 0.03) 100%);
  mix-blend-mode: overlay;
}

[data-hanton-lg] > .hanton-lg-sheen {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s ease;
  background: radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.65) 0%, rgba(255, 255, 255, 0) 64%);
  mix-blend-mode: overlay;
}

[data-hanton-lg]:hover > .hanton-lg-sheen {
  opacity: 0.65;
}

[data-hanton-lg] > .hanton-lg-rim-screen,
[data-hanton-lg] > .hanton-lg-rim-overlay {
  position: absolute;
  inset: 0;
  z-index: 20;
  border-radius: inherit;
  pointer-events: none;
  padding: 1.5px;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  box-shadow:
    0 0 0 0.5px rgba(255, 255, 255, 0.76) inset,
    0 1px 2px rgba(255, 255, 255, 0.58) inset,
    0 -1px 3px rgba(130, 21, 31, 0.10) inset;
}

[data-hanton-lg] > .hanton-lg-rim-screen {
  mix-blend-mode: screen;
  opacity: 0.44;
  background: linear-gradient(
    var(--lg-angle),
    rgba(255, 255, 255, 0) 0%,
    rgba(255, 255, 255, var(--lg-glow-a)) var(--lg-stop-a),
    rgba(255, 255, 255, var(--lg-glow-b)) var(--lg-stop-b),
    rgba(255, 255, 255, 0) 100%
  );
}

[data-hanton-lg] > .hanton-lg-rim-overlay {
  mix-blend-mode: overlay;
  opacity: 0.9;
  background: linear-gradient(
    var(--lg-angle),
    rgba(130, 21, 31, 0.06) 0%,
    rgba(255, 255, 255, 0.58) var(--lg-stop-a),
    rgba(255, 255, 255, 0.88) var(--lg-stop-b),
    rgba(130, 21, 31, 0.08) 100%
  );
}

/* Floating Liquid Glass Sidebar Rail (real compiled class: *_sidebarCol) */
[class*="_sidebarCol"] {
  background: transparent !important;
  border-right: none !important;
  padding: 10px 0 10px 10px !important;
  box-sizing: border-box !important;
}

[data-hanton-lg="rail"] {
  --hanton-lg-tint: rgba(255, 255, 255, 0.52);
  --hanton-lg-blur: 24px;
  --hanton-lg-filter: url(#hanton-dsh-lg-rail);
  border-radius: 22px !important;
  background: transparent !important;
  border: none !important;
  box-shadow:
    0 18px 44px -16px rgba(58, 14, 20, 0.18),
    0 2px 10px -2px rgba(58, 14, 20, 0.08) !important;
}

/* Hero Liquid Glass Chat Composer Capsule */
[data-composer-card] {
  --hanton-lg-tint: rgba(255, 255, 255, 0.62);
  --hanton-lg-blur: 24px;
  --hanton-lg-filter: url(#hanton-dsh-lg-card);
  border-radius: 26px !important;
  background: transparent !important;
  border: 1px solid rgba(255, 255, 255, 0.52) !important;
  box-shadow:
    0 22px 54px -16px rgba(58, 14, 20, 0.22),
    0 4px 14px -4px rgba(130, 21, 31, 0.10) !important;
  transition: box-shadow 0.22s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1) !important;
}

[data-composer-card]:focus-within {
  box-shadow:
    0 24px 60px -16px rgba(130, 21, 31, 0.28),
    0 0 0 2px rgba(130, 21, 31, 0.24) !important;
}

/* Chat Message Bubbles as crisp Liquid Glass pills */
[data-message-bubble] {
  --hanton-lg-tint: rgba(255, 255, 255, 0.66);
  --hanton-lg-blur: 18px;
  --hanton-lg-filter: url(#hanton-dsh-lg-pill);
  border-radius: 18px !important;
  box-shadow: 0 10px 28px -12px rgba(58, 14, 20, 0.16) !important;
}

/* Popovers, Model Picker Menus, Context Menus, Dialogs */
[data-menu-popup],
[data-menu-material],
[role="dialog"],
[role="menu"],
[role="listbox"] {
  border-radius: 20px !important;
  backdrop-filter: blur(28px) saturate(180%) !important;
  -webkit-backdrop-filter: blur(28px) saturate(180%) !important;
  border: 1px solid rgba(255, 255, 255, 0.65) !important;
  box-shadow:
    0 24px 56px -16px rgba(58, 14, 20, 0.28),
    inset 0 1px 1px rgba(255, 255, 255, 0.72) !important;
}

/* Tactile Liquid Glass Pills (New Session button, Composer primary send button) */
[class*="_newSession"] {
  border-radius: 999px !important;
  background: rgba(255, 255, 255, 0.72) !important;
  border: 1px solid rgba(130, 21, 31, 0.16) !important;
  box-shadow: 0 6px 18px -6px rgba(58, 14, 20, 0.16), inset 0 1px 1px rgba(255, 255, 255, 0.88) !important;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease, background 0.18s ease !important;
}

[class*="_newSession"]:hover {
  background: rgba(255, 255, 255, 0.94) !important;
  border-color: rgba(130, 21, 31, 0.30) !important;
  box-shadow: 0 10px 24px -8px rgba(130, 21, 31, 0.24), inset 0 1px 1px rgba(255, 255, 255, 0.95) !important;
}

[class*="_newSession"]:active {
  transform: scale(0.955) !important;
}

/* Active sidebar rows & hover pills */
[class*="_panelRow"],
[class*="_panelEntry"] {
  border-radius: 12px !important;
  transition: background-color 0.16s ease, transform 0.16s ease !important;
}

/* Hide ALL native DeepSeek whale SVGs, wordmarks, and home PixelWhale canvas immediately */
svg[viewBox="0 0 23.16 17.04"],
svg[viewBox="0 0 182 24"],
svg[viewBox="26 0 156 24"],
[data-home-whale],
[data-home-whale] canvas {
  display: none !important;
}

/* Hide raw provider API-key buttons to enforce Zero-Secret-On-Client */
[data-testid="add-provider-button"],
[data-section="api-keys"],
a[href*="api-keys"] {
  display: none !important;
}

/* LEEHANTON injected brand components */
.hanton-injected-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  line-height: 0;
}

.hanton-injected-wordmark {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  line-height: 1;
  user-select: none;
}

.hanton-injected-wordmark__brand {
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #82151F;
}

body[data-ds-dark-theme] .hanton-injected-wordmark__brand {
  color: #f4d8dc;
}

.hanton-injected-wordmark__tag {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  padding: 2.5px 7px;
  border-radius: 999px;
  background: linear-gradient(135deg, #981b27, #7a121c);
  color: #FFFFFF;
  box-shadow: 0 3px 10px -3px rgba(130, 21, 31, 0.5), inset 0 1px 1px rgba(255, 255, 255, 0.35);
}

.hanton-enterprise-badge {
  background: rgba(130, 21, 31, 0.12) !important;
  color: #82151F !important;
  border: 1px solid rgba(130, 21, 31, 0.24) !important;
  backdrop-filter: blur(12px) saturate(160%) !important;
  font-weight: 700 !important;
  border-radius: 999px !important;
}

@media (prefers-reduced-transparency: reduce) {
  [data-hanton-lg] > .hanton-lg-warp {
    backdrop-filter: none !important;
    filter: none !important;
    background: rgba(255, 255, 255, 0.94) !important;
  }
}

@media (prefers-reduced-motion: reduce) {
  #hanton-lg-optical-stage .hanton-ribbon-a,
  #hanton-lg-optical-stage .hanton-ribbon-b {
    animation: none !important;
  }
}
`;

/**
 * React-safe DOM injector mounted inside the Electron WebContentsView (dom-ready + did-finish-load):
 * 1. Generates procedural roundedRectSDF displacement map (ported directly from rdev/liquid-glass-react)
 * 2. Mounts pooled 3-channel RGB feDisplacementMap SVG filters (#hanton-dsh-lg-rail / card / pill)
 * 3. Mounts structured LEEHANTON crimson-pearl silk optical stage behind #root
 * 4. Hydrates DSH Sidebar, Composer Card, Rightbar & Chat Bubbles with 5-layer Liquid Glass planes
 *    + 60fps pointer specular bevel rotation + anisotropic cursor elasticity on primary pills
 * 5. Replaces all DeepSeek whale icons, wordmarks, and hero headline with LEEHANTON branding
 */
export const BRANDING_OVERLAY_JS = `
(function() {
  if (window.__hantonBrandingInstalled) return;
  window.__hantonBrandingInstalled = true;
  document.title = '${HANTON_BRAND_TITLE} · ${HANTON_BRAND_SUBTITLE}';

  function mountOpticalInfrastructure() {
    if (!document.body) return;

    // 1. Structured crimson-pearl architectural silk backdrop behind #root
    if (!document.getElementById('hanton-lg-optical-stage')) {
      const stage = document.createElement('div');
      stage.id = 'hanton-lg-optical-stage';
      stage.setAttribute('aria-hidden', 'true');
      stage.innerHTML = '<div class="hanton-ribbon-a"></div><div class="hanton-ribbon-b"></div><div class="hanton-silk-grid"></div>';
      document.body.prepend(stage);
    }

    // 2. Procedural roundedRectSDF displacement map generator (rdev/liquid-glass-react)
    if (!document.getElementById('hanton-dsh-lg-pool')) {
      const w = 160, h = 96;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const smoothStep = (a, b, t) => {
          const c = Math.max(0, Math.min(1, (t - a) / (b - a)));
          return c * c * (3 - 2 * c);
        };
        const roundedRectSDF = (x, y, rw, rh, r) => {
          const qx = Math.abs(x) - rw + r;
          const qy = Math.abs(y) - rh + r;
          return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
        };
        const raw = new Float32Array(w * h * 2);
        let maxScale = 1, ptr = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const ix = x / w - 0.5, iy = y / h - 0.5;
            const d = roundedRectSDF(ix, iy, 0.3, 0.2, 0.6);
            const disp = smoothStep(0.8, 0, d - 0.15);
            const sc = smoothStep(0, 1, disp);
            const dx = (ix * sc + 0.5) * w - x;
            const dy = (iy * sc + 0.5) * h - y;
            maxScale = Math.max(maxScale, Math.abs(dx), Math.abs(dy));
            raw[ptr++] = dx;
            raw[ptr++] = dy;
          }
        }
        const img = ctx.createImageData(w, h);
        const data = img.data;
        let idx = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = raw[idx++], dy = raw[idx++];
            const ef = Math.min(1, Math.min(x, y, w - x - 1, h - y - 1) / 2);
            const r = (dx * ef) / maxScale + 0.5;
            const g = (dy * ef) / maxScale + 0.5;
            const p = (y * w + x) * 4;
            data[p] = Math.max(0, Math.min(255, r * 255));
            data[p + 1] = Math.max(0, Math.min(255, g * 255));
            data[p + 2] = Math.max(0, Math.min(255, g * 255));
            data[p + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        const mapHref = canvas.toDataURL('image/png');

        const buildFilter = (id, scale, ab) => {
          const rS = scale.toFixed(2);
          const gS = (scale * (1 - ab * 0.05)).toFixed(2);
          const bS = (scale * (1 - ab * 0.1)).toFixed(2);
          const std = Math.max(0.1, 0.5 - ab * 0.1).toFixed(2);
          const mid = (ab * 0.05).toFixed(3);
          return '<filter id="' + id + '" x="-35%" y="-35%" width="170%" height="170%" color-interpolation-filters="sRGB">'
            + '<feImage x="0" y="0" width="100%" height="100%" result="DM" href="' + mapHref + '" preserveAspectRatio="none"/>'
            + '<feColorMatrix in="DM" type="matrix" values="0.3 0.3 0.3 0 0 0.3 0.3 0.3 0 0 0.3 0.3 0.3 0 0 0 0 0 1 0" result="EI"/>'
            + '<feComponentTransfer in="EI" result="EM"><feFuncA type="discrete" tableValues="0 ' + mid + ' 1"/></feComponentTransfer>'
            + '<feOffset in="SourceGraphic" dx="0" dy="0" result="C0"/>'
            + '<feDisplacementMap in="SourceGraphic" in2="DM" scale="' + rS + '" xChannelSelector="R" yChannelSelector="B" result="RD"/>'
            + '<feColorMatrix in="RD" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="RC"/>'
            + '<feDisplacementMap in="SourceGraphic" in2="DM" scale="' + gS + '" xChannelSelector="R" yChannelSelector="B" result="GD"/>'
            + '<feColorMatrix in="GD" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="GC"/>'
            + '<feDisplacementMap in="SourceGraphic" in2="DM" scale="' + bS + '" xChannelSelector="R" yChannelSelector="B" result="BD"/>'
            + '<feColorMatrix in="BD" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="BC"/>'
            + '<feBlend in="GC" in2="BC" mode="screen" result="GB"/>'
            + '<feBlend in="RC" in2="GB" mode="screen" result="RGB"/>'
            + '<feGaussianBlur in="RGB" stdDeviation="' + std + '" result="AB"/>'
            + '<feComposite in="AB" in2="EM" operator="in" result="EA"/>'
            + '<feComponentTransfer in="EM" result="IM"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer>'
            + '<feComposite in="C0" in2="IM" operator="in" result="CC"/>'
            + '<feComposite in="EA" in2="CC" operator="over"/>'
            + '</filter>';
        };

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.id = 'hanton-dsh-lg-pool';
        svg.setAttribute('aria-hidden', 'true');
        svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;overflow:hidden;';
        svg.innerHTML = '<defs>'
          + buildFilter('hanton-dsh-lg-rail', 28, 2.0)
          + buildFilter('hanton-dsh-lg-card', 34, 2.2)
          + buildFilter('hanton-dsh-lg-pill', 26, 2.0)
          + '</defs>';
        document.body.prepend(svg);
      }
    }
  }

  // 3. Hydrate key DSH surfaces with 5-layer Liquid Glass optical planes
  function hydrateGlass(el, role) {
    if (!el || el.dataset.hantonLg === role) return;
    el.dataset.hantonLg = role;
    if (!el.querySelector(':scope > .hanton-lg-warp')) {
      const warp = document.createElement('span');
      warp.className = 'hanton-lg-warp';
      warp.setAttribute('aria-hidden', 'true');
      const veil = document.createElement('span');
      veil.className = 'hanton-lg-veil';
      veil.setAttribute('aria-hidden', 'true');
      const sheen = document.createElement('span');
      sheen.className = 'hanton-lg-sheen';
      sheen.setAttribute('aria-hidden', 'true');
      const rim1 = document.createElement('span');
      rim1.className = 'hanton-lg-rim-screen';
      rim1.setAttribute('aria-hidden', 'true');
      const rim2 = document.createElement('span');
      rim2.className = 'hanton-lg-rim-overlay';
      rim2.setAttribute('aria-hidden', 'true');
      el.prepend(sheen);
      el.prepend(veil);
      el.prepend(warp);
      el.append(rim1);
      el.append(rim2);
    }
  }

  // 4. 60fps pointer tracker driving dual specular bevel rims + anisotropic pill elasticity
  let rafId = null;
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.addEventListener('mousemove', (e) => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const w = Math.max(window.innerWidth, 1);
        const h = Math.max(window.innerHeight, 1);
        const ox = ((e.clientX - w / 2) / w) * 100;
        const oy = ((e.clientY - h / 2) / h) * 100;
        const root = document.documentElement.style;
        root.setProperty('--lg-angle', (135 + ox * 1.05).toFixed(1) + 'deg');
        root.setProperty('--lg-stop-a', Math.max(12, 33 + oy * 0.25).toFixed(1) + '%');
        root.setProperty('--lg-stop-b', Math.min(88, 66 + oy * 0.35).toFixed(1) + '%');
        root.setProperty('--lg-glow-a', (0.24 + Math.abs(ox) * 0.004).toFixed(3));
        root.setProperty('--lg-glow-b', (0.58 + Math.abs(ox) * 0.006).toFixed(3));

        // Subtle anisotropic elasticity on primary interactive pills (200px activation zone)
        document.querySelectorAll('[class*="_newSession"]').forEach((btn) => {
          const rect = btn.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const dx = e.clientX - cx;
          const dy = e.clientY - cy;
          const ex = Math.max(0, Math.abs(dx) - rect.width / 2);
          const ey = Math.max(0, Math.abs(dy) - rect.height / 2);
          const dist = Math.hypot(ex, ey);
          if (dist > 140) {
            if (btn.dataset.hantonElastic === '1') {
              btn.style.transform = '';
              btn.dataset.hantonElastic = '0';
            }
            return;
          }
          const fade = 1 - dist / 140;
          const cd = Math.hypot(dx, dy) || 1;
          const nx = dx / cd, ny = dy / cd;
          const stretch = Math.min(cd / 260, 1) * 0.14 * fade;
          const sx = 1 + Math.abs(nx) * stretch * 0.22 - Math.abs(ny) * stretch * 0.1;
          const sy = 1 + Math.abs(ny) * stretch * 0.22 - Math.abs(nx) * stretch * 0.1;
          const tx = dx * 0.03 * fade;
          const ty = dy * 0.03 * fade;
          btn.style.transform = 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scaleX(' + sx.toFixed(4) + ') scaleY(' + sy.toFixed(4) + ')';
          btn.dataset.hantonElastic = '1';
        });
      });
    }, { passive: true });
  }

  let maskSeq = 0;
  function makeHantonMarkSvg(size) {
    const mid = 'hanton-mk-' + (++maskSeq);
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 100 100" fill="none" aria-hidden="true">'
      + '<defs><mask id="' + mid + '">'
      + '<rect width="100" height="100" fill="black"/>'
      + '<circle cx="50" cy="50" r="48" fill="white"/>'
      + '<rect x="20.5" y="0" width="9.5" height="100" fill="black"/>'
      + '<rect x="70" y="0" width="9.5" height="100" fill="black"/>'
      + '<path d="M 20.5 43.5 L 79.5 43.5 L 79.5 64 C 72 55 62 51.5 50 51.5 C 38 51.5 28 55 20.5 64 Z" fill="black"/>'
      + '<path d="M 22 2 C 44 10 61 24 75 45 L 62.5 45 C 50 28 36 16 20.5 10 Z" fill="black"/>'
      + '</mask></defs>'
      + '<rect width="100" height="100" fill="#82151F" mask="url(#' + mid + ')"/>'
      + '</svg>';
  }

  function applyBrandingAndGlass() {
    mountOpticalInfrastructure();
    if (!document.body) return;

    // Hydrate floating Sidebar root inside *_sidebarCol
    document.querySelectorAll('[class*="_sidebarCol"] > div').forEach((el) => hydrateGlass(el, 'rail'));
    // Hydrate hero Composer Card
    document.querySelectorAll('[data-composer-card]').forEach((el) => hydrateGlass(el, 'card'));
    // Hydrate Rightbar inspector panel when open
    document.querySelectorAll('[data-rightbar-col] > div').forEach((el) => hydrateGlass(el, 'rail'));
    // Hydrate Chat Message Bubbles
    document.querySelectorAll('[data-message-bubble]').forEach((el) => hydrateGlass(el, 'pill'));

    // Replace every DeepSeek whale icon (sidebar 24px, collapsed rail 24px, center hero 36px)
    document.querySelectorAll('svg[viewBox="0 0 23.16 17.04"]').forEach((svg) => {
      if (svg.dataset.hantonSwapped === '1') return;
      svg.dataset.hantonSwapped = '1';
      const w = parseFloat(svg.getAttribute('width') || '24');
      const sz = w >= 30 ? 38 : 24;
      const span = document.createElement('span');
      span.className = 'hanton-injected-mark';
      span.innerHTML = makeHantonMarkSvg(sz);
      svg.insertAdjacentElement('afterend', span);
    });

    // Replace sidebar DeepSeek HARNESS wordmark SVG with LEEHANTON AI badge
    document.querySelectorAll('svg[viewBox="0 0 182 24"], svg[viewBox="26 0 156 24"]').forEach((svg) => {
      if (svg.dataset.hantonSwapped === '1') return;
      svg.dataset.hantonSwapped = '1';
      const span = document.createElement('span');
      span.className = 'hanton-injected-wordmark';
      span.innerHTML = '<span class="hanton-injected-wordmark__brand">LEEHANTON</span>'
        + '<span class="hanton-injected-wordmark__tag">AI</span>';
      svg.insertAdjacentElement('afterend', span);
    });

    // Replace hero headline & preview badge text
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const val = node.nodeValue;
      if (!val) continue;
      if (val.includes('探索未至之境')) {
        node.nodeValue = val.replaceAll('探索未至之境', '${HANTON_BRAND_TITLE}');
      } else if (/Explore the unknown/i.test(val)) {
        node.nodeValue = val.replace(/Explore the unknown/gi, '${HANTON_BRAND_TITLE}');
      } else if (/DeepSeek\\s+Harness/i.test(val)) {
        node.nodeValue = val.replace(/DeepSeek\\s+Harness/gi, '${HANTON_BRAND_TITLE}');
      } else if (/^\\s*(预览版|Preview)\\s*$/i.test(val)) {
        const parent = node.parentElement;
        if (parent) {
          const parentCls = String(parent.className || '');
          if (/badge|tag|preview/i.test(parentCls) || parent.tagName === 'SPAN') {
            node.nodeValue = '企业版';
            parent.classList.add('hanton-enterprise-badge');
          }
        }
      }
    }
  }

  applyBrandingAndGlass();
  let scheduled = false;
  const obs = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      applyBrandingAndGlass();
    });
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
})();
`;

/** Cordis plugin entry (external-assembly compatible with @deepseek-ai/dsh) */
export const name = 'hanton-branding';

export function apply(ctx: { logger?: (name: string) => { info: (msg: string) => void } }): void {
  ctx.logger?.('hanton-branding').info(`${HANTON_BRAND_TITLE} (${HANTON_BRAND_SUBTITLE}) Liquid Glass branding plugin mounted`);
}
