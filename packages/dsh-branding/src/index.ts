export const HANTON_BRAND_TITLE = '汉顿智能AI平台';
export const HANTON_BRAND_SUBTITLE = 'LEEHANTON AI';
export const HANTON_BRAND_CRIMSON = '#2B7CE9';

export const HANTON_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><defs><mask id="hanton-dsh-m"><rect width="100" height="100" fill="black"/><circle cx="50" cy="50" r="48" fill="white"/><rect x="20.5" y="0" width="9.5" height="100" fill="black"/><rect x="70" y="0" width="9.5" height="100" fill="black"/><path d="M 20.5 43.5 L 79.5 43.5 L 79.5 64 C 72 55 62 51.5 50 51.5 C 38 51.5 28 55 20.5 64 Z" fill="black"/><path d="M 22 2 C 44 10 61 24 75 45 L 62.5 45 C 50 28 36 16 20.5 10 Z" fill="black"/></mask></defs><rect width="100" height="100" fill="#2B7CE9" mask="url(#hanton-dsh-m)"/></svg>`;

/**
 * Full Apple WWDC Liquid Glass optical material theme (https://github.com/rdev/liquid-glass-react)
 * + LEEHANTON brand overhaul + native Liquid Glass 「插件中心」 (Skill 库 / MCP 库 / 本地 Skill 上传弹窗)
 * + Chinese `/` trigger labels & IME `/` support.
 */
export const BRANDING_OVERLAY_CSS = `
:root {
  --hanton-crimson: #2B7CE9;
  --hanton-crimson-deep: #1B5BB8;
  --hanton-crimson-soft: rgba(43, 124, 233, 0.12);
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
  --dsw-alias-border-l1: rgba(43, 124, 233, 0.08) !important;
  --dsw-alias-border-l2: rgba(43, 124, 233, 0.13) !important;
  --dsw-alias-border-l3: rgba(43, 124, 233, 0.17) !important;
  --dsw-alias-border-l4: rgba(43, 124, 233, 0.22) !important;
  --dsw-alias-brand-primary: #2B7CE9 !important;
  --dsw-alias-brand-primary-new-colorprimary-new-color: #2B7CE9 !important;
  --dsw-alias-button-info-fill: #2B7CE9 !important;
  --dsw-alias-button-info-hover: #3D96FF !important;
  --dsw-alias-button-primary-fill: #2B7CE9 !important;
  --dsw-alias-button-primary-hover: #3D96FF !important;
  --dsw-alias-state-business-primary: #2B7CE9 !important;
  --dsw-alias-state-business-tertiary: rgba(43, 124, 233, 0.12) !important;
  --dsw-alias-link: #2B7CE9 !important;
  --dsw-alias-interactive-bg-hover: rgba(43, 124, 233, 0.07) !important;
  --dsw-alias-interactive-bg-active: rgba(43, 124, 233, 0.12) !important;
  --dsw-alias-interactive-bg-hover-accent: rgba(43, 124, 233, 0.15) !important;
  --dsw-specific-sidebar-nav-item-active: rgba(43, 124, 233, 0.10) !important;
  --dsw-specific-sidebar-nav-item-active-accent: rgba(43, 124, 233, 0.16) !important;
  --dsw-specific-bubble: rgba(255, 255, 255, 0.66) !important;
  --dsw-specific-bubble-highlight: rgba(43, 124, 233, 0.15) !important;
  --dsw-menu-surface-fill: rgba(255, 255, 255, 0.78) !important;
  --dsw-specific-menu: rgba(255, 255, 255, 0.78) !important;
  --dsw-specific-selector: rgba(255, 255, 255, 0.64) !important;
  --dsw-alias-markdown-code-block: rgba(255, 255, 255, 0.62) !important;
  --dsw-alias-markdown-code-block-banner: rgba(43, 124, 233, 0.05) !important;
  --dsw-alias-label-primary: #0f1d33 !important;
  --dsw-alias-label-secondary: #3b506b !important;
  --dsw-alias-label-tertiary: #67809e !important;
  --dsw-focus-ring-color: rgba(43, 124, 233, 0.42) !important;
  background-color: transparent !important;
}

/* Dark Mode Liquid Glass */
html body[data-ds-dark-theme] {
  --dsw-alias-bg-base: transparent !important;
  --dsw-specific-sidebar-fill: transparent !important;
  --dsw-specific-input-major: transparent !important;
  --dsw-alias-bg-layer-1: rgba(16, 27, 46, 0.56) !important;
  --dsw-alias-bg-layer-2: rgba(21, 35, 58, 0.68) !important;
  --dsw-alias-bg-layer-3: rgba(27, 45, 74, 0.78) !important;
  --dsw-alias-brand-primary: #60A5FA !important;
  --dsw-alias-brand-primary-new-colorprimary-new-color: #60A5FA !important;
  --dsw-alias-button-info-fill: #2B7CE9 !important;
  --dsw-alias-button-info-hover: #3D96FF !important;
  --dsw-alias-state-business-primary: #93C5FD !important;
  --dsw-alias-state-business-tertiary: rgba(96, 165, 250, 0.18) !important;
  --dsw-specific-menu: rgba(18, 30, 50, 0.84) !important;
  --dsw-specific-bubble: rgba(255, 255, 255, 0.08) !important;
  background-color: transparent !important;
}

html, body { background: transparent !important; }

/* Structured architectural silk optical stage behind #root */
#hanton-lg-optical-stage {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  overflow: hidden;
  background:
    radial-gradient(ellipse 68% 58% at 12% 14%, rgba(43, 124, 233, 0.22) 0%, transparent 64%),
    radial-gradient(ellipse 56% 52% at 88% 18%, rgba(116, 194, 255, 0.28) 0%, transparent 62%),
    radial-gradient(ellipse 60% 56% at 74% 88%, rgba(43, 124, 233, 0.16) 0%, transparent 66%),
    radial-gradient(ellipse 46% 48% at 16% 84%, rgba(147, 197, 253, 0.20) 0%, transparent 60%),
    linear-gradient(148deg, #f2f8ff 0%, #e5f2ff 46%, #dceeff 74%, #eef6ff 100%);
}

body[data-ds-dark-theme] #hanton-lg-optical-stage {
  background:
    radial-gradient(ellipse 64% 56% at 14% 16%, rgba(37, 99, 235, 0.34) 0%, transparent 64%),
    radial-gradient(ellipse 54% 50% at 86% 20%, rgba(56, 130, 210, 0.28) 0%, transparent 62%),
    radial-gradient(ellipse 58% 54% at 72% 86%, rgba(43, 124, 233, 0.24) 0%, transparent 66%),
    linear-gradient(148deg, #0b1322 0%, #111d33 52%, #0a111e 100%);
}

#hanton-lg-optical-stage .hanton-ribbon-a {
  position: absolute; width: 680px; height: 240px; top: -38px; left: 6%;
  border-radius: 999px; filter: blur(42px); opacity: 0.62;
  background: linear-gradient(100deg, rgba(43, 124, 233, 0.42), rgba(96, 178, 255, 0.34), rgba(202, 234, 255, 0.20));
  transform: rotate(-10deg);
}

#hanton-lg-optical-stage .hanton-ribbon-b {
  position: absolute; width: 560px; height: 220px; bottom: 2%; right: 4%;
  border-radius: 999px; filter: blur(42px); opacity: 0.58;
  background: linear-gradient(115deg, rgba(56, 152, 255, 0.32), rgba(122, 192, 255, 0.26), rgba(206, 236, 255, 0.28));
  transform: rotate(12deg);
}

#hanton-lg-optical-stage .hanton-silk-grid {
  position: absolute; inset: 0;
  background-image:
    linear-gradient(rgba(43, 124, 233, 0.042) 1px, transparent 1px),
    linear-gradient(90deg, rgba(43, 124, 233, 0.042) 1px, transparent 1px);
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
  position: absolute; inset: 0; z-index: -3; border-radius: inherit; pointer-events: none; overflow: hidden;
  background: var(--hanton-lg-tint, rgba(255, 255, 255, 0.54));
  backdrop-filter: blur(var(--hanton-lg-blur, 22px)) saturate(170%);
  -webkit-backdrop-filter: blur(var(--hanton-lg-blur, 22px)) saturate(170%);
  filter: var(--hanton-lg-filter, url(#hanton-dsh-lg-card));
}

body[data-ds-dark-theme] [data-hanton-lg] > .hanton-lg-warp {
  background: var(--hanton-lg-dark-tint, rgba(15, 26, 44, 0.56));
}

[data-hanton-lg] > .hanton-lg-veil {
  position: absolute; inset: 0; z-index: -2; border-radius: inherit; pointer-events: none;
  background: linear-gradient(165deg, rgba(255, 255, 255, 0.48) 0%, rgba(245, 251, 255, 0.14) 56%, rgba(43, 124, 233, 0.03) 100%);
  mix-blend-mode: overlay;
}

[data-hanton-lg] > .hanton-lg-sheen {
  position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none; opacity: 0;
  transition: opacity 0.2s ease;
  background: radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.65) 0%, rgba(255, 255, 255, 0) 64%);
  mix-blend-mode: overlay;
}

[data-hanton-lg]:hover > .hanton-lg-sheen { opacity: 0.65; }

[data-hanton-lg] > .hanton-lg-rim-screen,
[data-hanton-lg] > .hanton-lg-rim-overlay {
  position: absolute; inset: 0; z-index: 20; border-radius: inherit; pointer-events: none; padding: 1.5px;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;
  box-shadow:
    0 0 0 0.5px rgba(255, 255, 255, 0.76) inset,
    0 1px 2px rgba(255, 255, 255, 0.58) inset,
    0 -1px 3px rgba(43, 124, 233, 0.10) inset;
}

[data-hanton-lg] > .hanton-lg-rim-screen {
  mix-blend-mode: screen; opacity: 0.44;
  background: linear-gradient(var(--lg-angle), rgba(255,255,255,0) 0%, rgba(255,255,255,var(--lg-glow-a)) var(--lg-stop-a), rgba(255,255,255,var(--lg-glow-b)) var(--lg-stop-b), rgba(255,255,255,0) 100%);
}

[data-hanton-lg] > .hanton-lg-rim-overlay {
  mix-blend-mode: overlay; opacity: 0.9;
  background: linear-gradient(var(--lg-angle), rgba(43,124,233,0.06) 0%, rgba(255,255,255,0.58) var(--lg-stop-a), rgba(255,255,255,0.88) var(--lg-stop-b), rgba(43,124,233,0.08) 100%);
}

/* Floating Liquid Glass Sidebar Rail */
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
  box-shadow: 0 18px 44px -16px rgba(18, 56, 114, 0.18), 0 2px 10px -2px rgba(18, 56, 114, 0.08) !important;
}

/* Hero Liquid Glass Chat Composer Capsule (zero SVG displacement jitter during dynamic typing/streaming) */
[data-composer-card] {
  --hanton-lg-tint: rgba(255, 255, 255, 0.68);
  --hanton-lg-blur: 22px;
  --hanton-lg-filter: none;
  border-radius: 26px !important;
  background: transparent !important;
  border: 1px solid rgba(255, 255, 255, 0.60) !important;
  box-shadow: 0 20px 48px -16px rgba(18, 56, 114, 0.20), 0 4px 14px -4px rgba(43, 124, 233, 0.10) !important;
  transition: box-shadow 0.22s ease !important;
}

[data-composer-card]:focus-within {
  box-shadow: 0 22px 54px -16px rgba(43, 124, 233, 0.26), 0 0 0 2px rgba(43, 124, 233, 0.24) !important;
}

[data-message-bubble] {
  --hanton-lg-tint: rgba(255, 255, 255, 0.70);
  --hanton-lg-blur: 16px;
  --hanton-lg-filter: none;
  border-radius: 18px !important;
  box-shadow: 0 10px 26px -12px rgba(18, 56, 114, 0.14) !important;
}

/* Clean Single-Layer Liquid Glass Popovers & Slash Menu */
[data-trigger-menu],
[data-menu-popup],
[role="dialog"],
[role="menu"] {
  border-radius: 20px !important;
  backdrop-filter: blur(28px) saturate(180%) !important;
  -webkit-backdrop-filter: blur(28px) saturate(180%) !important;
  border: 1px solid rgba(255, 255, 255, 0.68) !important;
  box-shadow: 0 24px 56px -16px rgba(18, 56, 114, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.72) !important;
}

.hanton-slash-zh {
  font-weight: 700;
  color: #0f1d33;
}
body[data-ds-dark-theme] .hanton-slash-zh { color: #f6eaea; }
.hanton-slash-slug {
  margin-left: 6px;
  font-size: 11px;
  font-weight: 500;
  color: #8b767b;
}

/* Tactile Liquid Glass Pills */
[class*="_newSession"] {
  border-radius: 999px !important;
  background: rgba(255, 255, 255, 0.72) !important;
  border: 1px solid rgba(43, 124, 233, 0.16) !important;
  box-shadow: 0 6px 18px -6px rgba(18, 56, 114, 0.16), inset 0 1px 1px rgba(255, 255, 255, 0.88) !important;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease, background 0.18s ease !important;
}
[class*="_newSession"]:hover {
  background: rgba(255, 255, 255, 0.94) !important;
  border-color: rgba(43, 124, 233, 0.30) !important;
}
[class*="_newSession"]:active { transform: scale(0.955) !important; }

[class*="_panelRow"],
[class*="_panelEntry"] {
  border-radius: 12px !important;
  transition: background-color 0.16s ease, transform 0.16s ease !important;
}

/* Hide native DeepSeek whale SVGs, wordmarks, and API key sections */
svg[viewBox="0 0 23.16 17.04"],
svg[viewBox="0 0 182 24"],
svg[viewBox="26 0 156 24"],
[data-home-whale],
[data-home-whale] canvas,
[data-testid="add-provider-button"],
[data-section="api-keys"],
a[href*="api-keys"] {
  display: none !important;
}

.hanton-injected-mark { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; line-height: 0; }
.hanton-injected-wordmark {
  display: inline-flex; align-items: center; gap: 6px;
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  line-height: 1; user-select: none;
}
.hanton-injected-wordmark__brand { font-size: 15px; font-weight: 800; letter-spacing: 0.06em; color: #2B7CE9; }
body[data-ds-dark-theme] .hanton-injected-wordmark__brand { color: #f4d8dc; }
.hanton-injected-wordmark__tag {
  font-size: 10px; font-weight: 800; letter-spacing: 0.08em; padding: 2.5px 7px; border-radius: 999px;
  background: linear-gradient(135deg, #3B93F7, #1E64C8); color: #fff;
  box-shadow: 0 3px 10px -3px rgba(43, 124, 233, 0.5), inset 0 1px 1px rgba(255, 255, 255, 0.35);
}
.hanton-enterprise-badge {
  background: rgba(43, 124, 233, 0.12) !important; color: #2B7CE9 !important;
  border: 1px solid rgba(43, 124, 233, 0.24) !important;
  backdrop-filter: blur(12px) saturate(160%) !important; font-weight: 700 !important; border-radius: 999px !important;
}

/* ==== Native Liquid Glass 「插件中心」 Panel ==== */
[class*="_centerCol"] { position: relative !important; }
#hanton-plugin-center {
  position: absolute;
  inset: 10px 10px 10px 10px;
  z-index: 60;
  border-radius: 22px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  color: #0f1d33;
  box-shadow: 0 22px 54px -16px rgba(18, 56, 114, 0.22);
}
#hanton-plugin-center .hpc-scroll {
  position: relative;
  z-index: 2;
  flex: 1;
  overflow-y: auto;
  padding: 24px 28px 36px;
}
.hpc-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}
.hpc-title { margin: 0; font-size: 22px; font-weight: 800; color: #2B7CE9; }
.hpc-sub { font-size: 12.5px; color: #556c88; margin-top: 3px; }
.hpc-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.hpc-btn {
  display: inline-flex; align-items: center; gap: 6px;
  border: 1px solid rgba(43, 124, 233, 0.16);
  background: rgba(255, 255, 255, 0.74);
  color: #0f1d33;
  padding: 7px 14px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
  box-shadow: 0 4px 14px -6px rgba(18, 56, 114, 0.15), inset 0 1px 1px rgba(255, 255, 255, 0.85);
}
.hpc-btn:hover { background: rgba(255, 255, 255, 0.96); }
.hpc-btn:active { transform: scale(0.96); }
.hpc-btn--primary {
  background: linear-gradient(135deg, #3B93F7, #1E64C8);
  color: #fff;
  border-color: transparent;
  box-shadow: 0 8px 20px -6px rgba(43, 124, 233, 0.52), inset 0 1px 1px rgba(255, 255, 255, 0.35);
}
.hpc-btn--primary:hover { background: linear-gradient(135deg, #ad202e, #881520); }

.hpc-guide {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
  padding: 16px 18px;
  border-radius: 18px;
  background: rgba(43, 124, 233, 0.055);
  border: 1px solid rgba(43, 124, 233, 0.14);
  margin-bottom: 18px;
}
.hpc-guide-item h4 { margin: 0 0 4px; font-size: 13px; font-weight: 800; color: #2B7CE9; }
.hpc-guide-item p { margin: 0; font-size: 12px; line-height: 1.55; color: #4d3b3f; }

.hpc-tabs { display: flex; gap: 8px; margin-bottom: 18px; flex-wrap: wrap; }
.hpc-sec-title { font-size: 14px; font-weight: 800; color: #2B7CE9; margin: 16px 0 10px; display: flex; align-items: center; gap: 8px; }
.hpc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
.hpc-card {
  position: relative;
  border-radius: 18px;
  padding: 16px 18px;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 12px 30px -14px rgba(18, 56, 114, 0.18), inset 0 1px 1px rgba(255, 255, 255, 0.85);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.hpc-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
.hpc-card-name { font-size: 15px; font-weight: 800; color: #0f1d33; }
.hpc-card-desc { font-size: 12.5px; line-height: 1.55; color: #3b506b; margin: 0; min-height: 36px; }
.hpc-badge {
  display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px;
  font-size: 11px; font-weight: 700; white-space: nowrap;
}
.hpc-badge--cloud { background: rgba(43, 124, 233, 0.11); color: #2B7CE9; }
.hpc-badge--local { background: rgba(15, 118, 110, 0.12); color: #0f766e; }
.hpc-badge--warn { background: rgba(217, 119, 6, 0.14); color: #b45309; }
.hpc-badge--ok { background: rgba(22, 163, 74, 0.13); color: #15803d; }
.hpc-code {
  font-family: Consolas, Menlo, monospace; font-size: 11.5px;
  background: rgba(15, 29, 51, 0.06); padding: 2px 7px; border-radius: 6px; color: #4d3b3f;
}
.hpc-usage {
  font-size: 11.5px; color: #6e595e; background: rgba(43, 124, 233, 0.045);
  padding: 6px 10px; border-radius: 10px; line-height: 1.45;
}
.hpc-card-foot { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-top: auto; padding-top: 8px; border-top: 1px solid rgba(43, 124, 233, 0.08); }

/* Liquid Glass Upload Modal */
#hanton-upload-backdrop {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(15, 29, 51, 0.34);
  backdrop-filter: blur(10px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.hpc-modal {
  width: 100%;
  max-width: 520px;
  border-radius: 24px;
  padding: 24px 26px;
  background: rgba(255, 252, 252, 0.90);
  backdrop-filter: blur(28px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 28px 64px -18px rgba(18, 56, 114, 0.34);
  color: #0f1d33;
}
.hpc-modal h3 { margin: 0 0 4px; font-size: 18px; font-weight: 800; color: #2B7CE9; }
.hpc-modal .hpc-m-sub { font-size: 12px; color: #556c88; margin-bottom: 16px; }
.hpc-field { margin-bottom: 12px; }
.hpc-field label { display: block; font-size: 12px; font-weight: 700; margin-bottom: 5px; color: #2b1d20; }
.hpc-input, .hpc-textarea, .hpc-select {
  width: 100%; padding: 9px 12px; border-radius: 12px;
  border: 1px solid rgba(43, 124, 233, 0.2); background: rgba(255, 255, 255, 0.88);
  font-size: 13px; color: #0f1d33; outline: none; font-family: inherit;
}
.hpc-input:focus, .hpc-textarea:focus, .hpc-select:focus {
  border-color: #2B7CE9; box-shadow: 0 0 0 3px rgba(43, 124, 233, 0.12);
}
.hpc-toast {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 300;
  padding: 10px 20px;
  border-radius: 999px;
  background: linear-gradient(135deg, #3B93F7, #1E64C8);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  box-shadow: 0 12px 28px -8px rgba(43, 124, 233, 0.55);
}

/* ==== Composer Dual Media Model Slots (一槽图片模型 + 一槽视频模型) ==== */
.hanton-media-slots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-right: 4px;
  flex-shrink: 0;
}
.hanton-media-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  max-width: 146px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(43, 124, 233, 0.16);
  background: rgba(255, 255, 255, 0.68);
  backdrop-filter: blur(16px) saturate(165%);
  -webkit-backdrop-filter: blur(16px) saturate(165%);
  color: #2b1d20;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.16s ease, border-color 0.16s ease, transform 0.14s ease, box-shadow 0.16s ease;
  box-shadow: 0 4px 12px -6px rgba(18, 56, 114, 0.18), inset 0 1px 1px rgba(255, 255, 255, 0.85);
}
.hanton-media-pill:hover {
  background: rgba(255, 255, 255, 0.94);
  border-color: rgba(43, 124, 233, 0.34);
  box-shadow: 0 6px 16px -6px rgba(43, 124, 233, 0.24), inset 0 1px 1px rgba(255, 255, 255, 0.95);
}
.hanton-media-pill:active { transform: scale(0.96); }
.hanton-media-pill__icon { color: #2B7CE9; display: inline-flex; flex-shrink: 0; }
.hanton-media-pill__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hanton-media-pill__caret { opacity: 0.55; flex-shrink: 0; font-size: 10px; }
body[data-ds-dark-theme] .hanton-media-pill {
  background: rgba(44, 30, 35, 0.72);
  color: #f6eaea;
  border-color: rgba(96, 165, 250, 0.28);
}
body[data-ds-dark-theme] .hanton-media-pill__icon { color: #93C5FD; }

#hanton-media-popover {
  position: fixed;
  z-index: 260;
  min-width: 230px;
  max-width: 310px;
  max-height: 290px;
  overflow-y: auto;
  padding: 6px;
  border-radius: 18px;
  background: rgba(255, 252, 252, 0.90);
  backdrop-filter: blur(28px) saturate(185%);
  -webkit-backdrop-filter: blur(28px) saturate(185%);
  border: 1px solid rgba(255, 255, 255, 0.82);
  box-shadow: 0 22px 54px -16px rgba(18, 56, 114, 0.32), inset 0 1px 1px rgba(255, 255, 255, 0.88);
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
}
body[data-ds-dark-theme] #hanton-media-popover {
  background: rgba(16, 27, 46, 0.92);
  border-color: rgba(255, 255, 255, 0.14);
  color: #f6eaea;
}
.hanton-media-pop-head {
  padding: 6px 10px 5px;
  font-size: 11px;
  font-weight: 800;
  color: #2B7CE9;
  border-bottom: 1px solid rgba(43, 124, 233, 0.09);
  margin-bottom: 4px;
}
.hanton-media-pop-opt {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border: none;
  border-radius: 11px;
  background: transparent;
  color: inherit;
  font-size: 12.5px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}
.hanton-media-pop-opt:hover { background: rgba(43, 124, 233, 0.08); }
.hanton-media-pop-opt.is-active {
  background: rgba(43, 124, 233, 0.12);
  color: #2B7CE9;
  font-weight: 700;
}
.hanton-media-pop-empty {
  padding: 12px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: #6e595e;
}

@media (prefers-reduced-transparency: reduce) {
  [data-hanton-lg] > .hanton-lg-warp {
    backdrop-filter: none !important; filter: none !important; background: rgba(255, 255, 255, 0.94) !important;
  }
}
@media (prefers-reduced-motion: reduce) {
  #hanton-lg-optical-stage .hanton-ribbon-a, #hanton-lg-optical-stage .hanton-ribbon-b { animation: none !important; }
}
`;

/**
 * React-safe DOM injector mounted inside the Electron WebContentsView:
 * 1. rdev/liquid-glass-react 5-layer optical engine + 60fps pointer specular bevel rims
 * 2. Complete LEEHANTON rebrand
 * 3. Chinese IME '/' support + Chinese skill labels in '/' slash trigger menu
 * 4. Replaces DSH's developer "插件" panel with our native Liquid Glass 「插件中心」
 *    (Skill 库 + MCP 库 + Usage Guide + Local Skill Scanner + Upload Modal with Title & Description)
 */
export const BRANDING_OVERLAY_JS = `
(function() {
  if (window.__hantonBrandingInstalled) return;
  window.__hantonBrandingInstalled = true;
  document.title = '${HANTON_BRAND_TITLE} · ${HANTON_BRAND_SUBTITLE}';

  window.__hantonSkillLabels = window.__hantonSkillLabels || {
    'dsh-doc': '系统使用指南',
    'office-docx': 'Word 文档处理',
    'office-xlsx': 'Excel 表格处理',
    'office-pptx': 'PPT 演示文稿',
    'office-pdf': 'PDF 文档处理',
    'docx': 'Word 文档处理',
    'xlsx': 'Excel 表格处理',
    'pptx': 'PPT 演示文稿',
    'pdf': 'PDF 文档处理',
    'skill-creator': '技能创建助手',
    'hanton-media-studio': '生图与生视频助手',
    'hanton-workplace-guide': '汉顿团队工作流规范',
    'hanton-env-check-cli-guide': '汉顿终端自检 CLI 规范'
  };

  window.__hantonMediaState = window.__hantonMediaState || {
    imageModel: '',
    videoModel: '',
    imageModels: [],
    videoModels: []
  };

  if (window.hantonBridge && window.hantonBridge.onMediaStateUpdated) {
    window.hantonBridge.onMediaStateUpdated(function(st) {
      window.__hantonMediaState = st || window.__hantonMediaState;
      renderMediaModelSlots();
    });
  }
  if (window.hantonBridge && window.hantonBridge.getMediaState) {
    window.hantonBridge.getMediaState().then(function(st) {
      if (st) {
        window.__hantonMediaState = st;
        renderMediaModelSlots();
      }
    }).catch(function() {});
  }

  if (window.hantonBridge && window.hantonBridge.onSkillLabelsUpdated) {
    window.hantonBridge.onSkillLabelsUpdated(function(labels) {
      window.__hantonSkillLabels = Object.assign({}, window.__hantonSkillLabels, labels || {});
      applySlashChineseLabels();
    });
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg, isErr) {
    const old = document.getElementById('hanton-pc-toast');
    if (old) old.remove();
    const div = document.createElement('div');
    div.id = 'hanton-pc-toast';
    div.className = 'hpc-toast';
    if (isErr) div.style.background = '#991b1b';
    div.textContent = msg;
    document.body.appendChild(div);
    setTimeout(function() { div.remove(); }, 3400);
  }

  function mountOpticalInfrastructure() {
    if (!document.body) return;
    if (!document.getElementById('hanton-lg-optical-stage')) {
      const stage = document.createElement('div');
      stage.id = 'hanton-lg-optical-stage';
      stage.setAttribute('aria-hidden', 'true');
      stage.innerHTML = '<div class="hanton-ribbon-a"></div><div class="hanton-ribbon-b"></div><div class="hanton-silk-grid"></div>';
      document.body.prepend(stage);
    }
    if (!document.getElementById('hanton-dsh-lg-pool')) {
      const w = 160, h = 96;
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const smoothStep = function(a, b, t) {
          const c = Math.max(0, Math.min(1, (t - a) / (b - a)));
          return c * c * (3 - 2 * c);
        };
        const roundedRectSDF = function(x, y, rw, rh, r) {
          const qx = Math.abs(x) - rw + r, qy = Math.abs(y) - rh + r;
          return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
        };
        const raw = new Float32Array(w * h * 2);
        let maxScale = 1, ptr = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const ix = x / w - 0.5, iy = y / h - 0.5;
            const sc = smoothStep(0, 1, smoothStep(0.8, 0, roundedRectSDF(ix, iy, 0.3, 0.2, 0.6) - 0.15));
            const dx = (ix * sc + 0.5) * w - x, dy = (iy * sc + 0.5) * h - y;
            maxScale = Math.max(maxScale, Math.abs(dx), Math.abs(dy));
            raw[ptr++] = dx; raw[ptr++] = dy;
          }
        }
        const img = ctx.createImageData(w, h), data = img.data;
        let idx = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = raw[idx++], dy = raw[idx++];
            const ef = Math.min(1, Math.min(x, y, w - x - 1, h - y - 1) / 2);
            const p = (y * w + x) * 4;
            data[p] = Math.max(0, Math.min(255, ((dx * ef) / maxScale + 0.5) * 255));
            data[p + 1] = data[p + 2] = Math.max(0, Math.min(255, ((dy * ef) / maxScale + 0.5) * 255));
            data[p + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        const mapHref = canvas.toDataURL('image/png');
        const buildFilter = function(id, scale, ab) {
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
            + '<feBlend in="GC" in2="BC" mode="screen" result="GB"/><feBlend in="RC" in2="GB" mode="screen" result="RGB"/>'
            + '<feGaussianBlur in="RGB" stdDeviation="' + std + '" result="AB"/>'
            + '<feComposite in="AB" in2="EM" operator="in" result="EA"/>'
            + '<feComponentTransfer in="EM" result="IM"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer>'
            + '<feComposite in="C0" in2="IM" operator="in" result="CC"/>'
            + '<feComposite in="EA" in2="CC" operator="over"/></filter>';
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

  function hydrateGlass(el, role) {
    if (!el || el.dataset.hantonLg === role) return;
    el.dataset.hantonLg = role;
    if (!el.querySelector(':scope > .hanton-lg-warp')) {
      const warp = document.createElement('span'); warp.className = 'hanton-lg-warp'; warp.setAttribute('aria-hidden', 'true');
      const veil = document.createElement('span'); veil.className = 'hanton-lg-veil'; veil.setAttribute('aria-hidden', 'true');
      const sheen = document.createElement('span'); sheen.className = 'hanton-lg-sheen'; sheen.setAttribute('aria-hidden', 'true');
      const rim1 = document.createElement('span'); rim1.className = 'hanton-lg-rim-screen'; rim1.setAttribute('aria-hidden', 'true');
      const rim2 = document.createElement('span'); rim2.className = 'hanton-lg-rim-overlay'; rim2.setAttribute('aria-hidden', 'true');
      el.prepend(sheen); el.prepend(veil); el.prepend(warp);
      el.append(rim1); el.append(rim2);
    }
  }

  // Keep specular bevel rims rock-steady on DSH workspace (avoiding 60fps :root CSS var invalidation jitter)

  // Chinese IME '/' helper: when composer is empty (or right after whitespace) and user presses
  // physical Slash in Chinese IME (producing '、' or '／'), auto-convert to ASCII '/' so slash menu opens!
  document.addEventListener('beforeinput', function(e) {
    const target = e.target;
    if (!target || !target.closest || !target.closest('[data-composer-card]')) return;
    if (e.data === '、' || e.data === '／') {
      const txt = (target.textContent || '').replace(/\\u200B/g, '');
      const trimmedEnd = txt.slice(-1);
      if (txt.trim() === '' || /\\s/.test(trimmedEnd)) {
        e.preventDefault();
        document.execCommand('insertText', false, '/');
      }
    }
  }, true);

  // Display Chinese skill titles inside DSH's '/' trigger menu without breaking onPick
  function applySlashChineseLabels() {
    const map = window.__hantonSkillLabels || {};
    document.querySelectorAll('[data-trigger-menu] [role="option"]').forEach(function(opt) {
      const nameSpan = opt.querySelector('[class*="_itemName"]');
      if (!nameSpan) return;
      const orig = nameSpan.dataset.hantonOrigSlug || (nameSpan.textContent || '').trim();
      if (!orig) return;
      const zh = map[orig];
      if (zh && zh !== orig) {
        nameSpan.dataset.hantonOrigSlug = orig;
        if (nameSpan.dataset.hantonZhApplied !== zh) {
          nameSpan.dataset.hantonZhApplied = zh;
          nameSpan.innerHTML = '<span class="hanton-slash-zh">' + escHtml(zh) + '</span>'
            + '<span class="hanton-slash-slug">/' + escHtml(orig) + '</span>';
        }
      }
    });
  }
  window.__hantonApplyLabels = applySlashChineseLabels;

  // ==== Composer Dual Media Model Slots (一槽图片模型 + 一槽视频模型) ====
  function closeMediaPopover() {
    const old = document.getElementById('hanton-media-popover');
    if (old) old.remove();
  }

  function shortModelLabel(id, fallback) {
    if (!id) return fallback;
    const parts = String(id).split('/');
    const base = parts[parts.length - 1] || id;
    return base.length > 16 ? base.slice(0, 15) + '…' : base;
  }

  function openMediaPopover(kind, anchorBtn) {
    const existing = document.getElementById('hanton-media-popover');
    if (existing && existing.dataset.kind === kind) {
      existing.remove();
      return;
    }
    closeMediaPopover();

    const st = window.__hantonMediaState || { imageModel: '', videoModel: '', imageModels: [], videoModels: [] };
    const list = kind === 'image' ? (st.imageModels || []) : (st.videoModels || []);
    const activeId = kind === 'image' ? st.imageModel : st.videoModel;
    const title = kind === 'image' ? '选择图片生成模型（生图槽）' : '选择视频生成模型（生视频槽）';

    const pop = document.createElement('div');
    pop.id = 'hanton-media-popover';
    pop.dataset.kind = kind;

    let html = '<div class="hanton-media-pop-head">' + escHtml(title) + '</div>';
    if (list.length === 0) {
      html += '<div class="hanton-media-pop-empty">管理员暂未为当前账号配置' + (kind === 'image' ? '图片' : '视频') + '模型。<br/>请在管理后台「账号与中转站 Key → 配置中转站 Key」中勾选对应模型，保存后自动同步。</div>';
    } else {
      html += list.map(function(m) {
        const isAct = m.id === activeId;
        return '<button type="button" class="hanton-media-pop-opt ' + (isAct ? 'is-active' : '') + '" data-model-id="' + escHtml(m.id) + '">'
          + '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escHtml(m.displayName || m.id) + '</span>'
          + (isAct ? '<span style="color:#2B7CE9;font-weight:800;">✓</span>' : '')
          + '</button>';
      }).join('');
    }
    pop.innerHTML = html;
    document.body.appendChild(pop);

    // Position cleanly above the anchor pill
    const rect = anchorBtn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const left = Math.max(12, Math.min(window.innerWidth - popRect.width - 12, rect.right - popRect.width));
    const top = Math.max(12, rect.top - popRect.height - 8);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';

    pop.querySelectorAll('[data-model-id]').forEach(function(opt) {
      opt.addEventListener('click', async function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const mid = opt.getAttribute('data-model-id');
        closeMediaPopover();
        if (!mid) return;
        const patch = kind === 'image' ? { imageModel: mid } : { videoModel: mid };
        window.__hantonMediaState = Object.assign({}, window.__hantonMediaState, patch);
        renderMediaModelSlots();
        if (window.hantonBridge && window.hantonBridge.setMediaSelection) {
          try {
            const updated = await window.hantonBridge.setMediaSelection(patch);
            if (updated) window.__hantonMediaState = updated;
          } catch {}
        }
        renderMediaModelSlots();
        showToast('已切换' + (kind === 'image' ? '图片' : '视频') + '模型：' + mid);
      });
    });
  }

  document.addEventListener('mousedown', function(ev) {
    const pop = document.getElementById('hanton-media-popover');
    if (!pop) return;
    const t = ev.target;
    if (t && t.closest && (t.closest('#hanton-media-popover') || t.closest('.hanton-media-pill'))) return;
    closeMediaPopover();
  }, true);

  function renderMediaModelSlots() {
    const st = window.__hantonMediaState || { imageModel: '', videoModel: '', imageModels: [], videoModels: [] };
    document.querySelectorAll('[data-composer-card] [class*="_standardControls"]').forEach(function(ctrl) {
      let wrap = ctrl.querySelector(':scope > .hanton-media-slots');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'hanton-media-slots';
        const imgBtn = document.createElement('button');
        imgBtn.type = 'button';
        imgBtn.className = 'hanton-media-pill';
        imgBtn.dataset.hantonMediaSlot = 'image';
        imgBtn.addEventListener('mousedown', function(ev) { ev.preventDefault(); });
        imgBtn.addEventListener('click', function(ev) {
          ev.preventDefault(); ev.stopPropagation();
          openMediaPopover('image', imgBtn);
        });

        const vidBtn = document.createElement('button');
        vidBtn.type = 'button';
        vidBtn.className = 'hanton-media-pill';
        vidBtn.dataset.hantonMediaSlot = 'video';
        vidBtn.addEventListener('mousedown', function(ev) { ev.preventDefault(); });
        vidBtn.addEventListener('click', function(ev) {
          ev.preventDefault(); ev.stopPropagation();
          openMediaPopover('video', vidBtn);
        });

        wrap.appendChild(imgBtn);
        wrap.appendChild(vidBtn);
        const modelDiv = ctrl.querySelector(':scope > [class*="_model"]');
        if (modelDiv) ctrl.insertBefore(wrap, modelDiv);
        else ctrl.prepend(wrap);
      }

      const imgBtn = wrap.querySelector('[data-hanton-media-slot="image"]');
      const vidBtn = wrap.querySelector('[data-hanton-media-slot="video"]');
      if (imgBtn) {
        const imgName = shortModelLabel(st.imageModel, (st.imageModels && st.imageModels.length > 0) ? st.imageModels[0].id : '图片模型');
        const imgTitle = st.imageModel ? ('当前生图模型：' + st.imageModel + '（点击切换）') : '点击选择图片模型';
        const imgKey = imgName + '|' + imgTitle;
        if (imgBtn.dataset.hantonRenderedKey !== imgKey) {
          imgBtn.dataset.hantonRenderedKey = imgKey;
          imgBtn.title = imgTitle;
          imgBtn.innerHTML = '<span class="hanton-media-pill__icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg></span>'
            + '<span class="hanton-media-pill__label">' + escHtml(imgName) + '</span>'
            + '<span class="hanton-media-pill__caret">▾</span>';
        }
      }
      if (vidBtn) {
        const vidName = shortModelLabel(st.videoModel, (st.videoModels && st.videoModels.length > 0) ? st.videoModels[0].id : '视频模型');
        const vidTitle = st.videoModel ? ('当前生视频模型：' + st.videoModel + '（点击切换）') : '点击选择视频模型';
        const vidKey = vidName + '|' + vidTitle;
        if (vidBtn.dataset.hantonRenderedKey !== vidKey) {
          vidBtn.dataset.hantonRenderedKey = vidKey;
          vidBtn.title = vidTitle;
          vidBtn.innerHTML = '<span class="hanton-media-pill__icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2.5"/></svg></span>'
            + '<span class="hanton-media-pill__label">' + escHtml(vidName) + '</span>'
            + '<span class="hanton-media-pill__caret">▾</span>';
        }
      }
    });
  }
  window.__hantonRenderMediaSlots = renderMediaModelSlots;

  // ==== Native Liquid Glass 「插件中心」 ====
  let pcOpen = false;
  let pcTab = 'skills';
  let pcData = null;
  let pcLoading = false;

  function closePluginCenter() {
    pcOpen = false;
    const panel = document.getElementById('hanton-plugin-center');
    if (panel) panel.remove();
    const modal = document.getElementById('hanton-upload-backdrop');
    if (modal) modal.remove();
  }

  function insertSkillInChat(dshSlug) {
    closePluginCenter();
    // Click New Session if needed, then focus composer and insert /slug
    const editor = document.querySelector('[data-composer-card] [contenteditable="true"]');
    if (editor) {
      editor.focus();
      document.execCommand('insertText', false, '/' + dshSlug + ' ');
      showToast('已在输入框插入 /' + dshSlug + '，补充你的需求直接发送即可');
    } else {
      navigator.clipboard && navigator.clipboard.writeText('/' + dshSlug + ' ');
      showToast('已复制 /' + dshSlug + ' ，请点「新会话」粘贴使用');
    }
  }

  function openSkillUploadModal(skill) {
    const existing = document.getElementById('hanton-upload-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'hanton-upload-backdrop';
    backdrop.innerHTML = ''
      + '<div class="hpc-modal">'
      + '  <h3>提交 Skill 给管理员审核上架</h3>'
      + '  <div class="hpc-m-sub">审核通过后，全员客户端将自动拉取安装并持续更新（来源：' + escHtml(skill.sourceLabel) + '，共 ' + skill.fileCount + ' 个文件）</div>'
      + '  <form id="hpc-skill-form">'
      + '    <div class="hpc-field">'
      + '      <label>中文标题 *（将显示在插件中心和 / 菜单中）</label>'
      + '      <input id="hpc-up-name" class="hpc-input" required placeholder="例如：周报自动生成助手" value="' + escHtml(skill.name) + '" />'
      + '    </div>'
      + '    <div class="hpc-field">'
      + '      <label>功能与调用说明 *（告诉同事它能做什么、怎么调用）</label>'
      + '      <textarea id="hpc-up-desc" class="hpc-textarea" rows="3" required placeholder="例如：根据本周工作记录自动生成汉顿规范周报，输入 /weekly-report 调用">' + escHtml(skill.description) + '</textarea>'
      + '    </div>'
      + '    <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;">'
      + '      <div class="hpc-field">'
      + '        <label>英文标识 (slug) *</label>'
      + '        <input id="hpc-up-slug" class="hpc-input" required value="' + escHtml(skill.slug) + '" />'
      + '      </div>'
      + '      <div class="hpc-field">'
      + '        <label>版本号</label>'
      + '        <input id="hpc-up-ver" class="hpc-input" value="1.0.0" />'
      + '      </div>'
      + '    </div>'
      + '    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">'
      + '      <button type="button" class="hpc-btn" id="hpc-up-cancel">取消</button>'
      + '      <button type="submit" class="hpc-btn hpc-btn--primary" id="hpc-up-submit">确认提交管理员审核</button>'
      + '    </div>'
      + '  </form>'
      + '</div>';

    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', function(ev) { if (ev.target === backdrop) backdrop.remove(); });
    backdrop.querySelector('#hpc-up-cancel').addEventListener('click', function() { backdrop.remove(); });
    backdrop.querySelector('#hpc-skill-form').addEventListener('submit', async function(ev) {
      ev.preventDefault();
      const btn = backdrop.querySelector('#hpc-up-submit');
      btn.disabled = true; btn.textContent = '正在上传...';
      try {
        const res = await window.hantonBridge.submitLocalSkill({
          dirPath: skill.dirPath,
          slug: backdrop.querySelector('#hpc-up-slug').value.trim(),
          name: backdrop.querySelector('#hpc-up-name').value.trim(),
          description: backdrop.querySelector('#hpc-up-desc').value.trim(),
          version: backdrop.querySelector('#hpc-up-ver').value.trim() || '1.0.0',
        });
        backdrop.remove();
        showToast(res.isAdmin ? '已直接上架云端，全员将自动安装！' : '已提交管理员审核，通过后全员自动安装！');
        await refreshPluginCenter();
      } catch (err) {
        showToast((err && err.message) || '上传失败', true);
        btn.disabled = false; btn.textContent = '确认提交管理员审核';
      }
    });
  }

  function openMcpUploadModal() {
    const existing = document.getElementById('hanton-upload-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'hanton-upload-backdrop';
    backdrop.innerHTML = ''
      + '<div class="hpc-modal">'
      + '  <h3>提交 MCP 给管理员审核上架</h3>'
      + '  <div class="hpc-m-sub">提交后你自己的电脑会立即自动安装；管理员审核通过后，全员将自动拉取安装</div>'
      + '  <form id="hpc-mcp-form">'
      + '    <div class="hpc-field">'
      + '      <label>MCP 类型</label>'
      + '      <select id="hpc-mcp-type" class="hpc-select">'
      + '        <option value="mcp_remote">云端远程 MCP (HTTP / SSE，密钥云端加密托管)</option>'
      + '        <option value="mcp_local">本地命令行 MCP (stdio，如 npx / uvx)</option>'
      + '      </select>'
      + '    </div>'
      + '    <div class="hpc-field">'
      + '      <label>中文标题 *</label>'
      + '      <input id="hpc-mcp-name" class="hpc-input" required placeholder="例如：企业库存查询 MCP" />'
      + '    </div>'
      + '    <div class="hpc-field">'
      + '      <label>功能与调用说明 *</label>'
      + '      <textarea id="hpc-mcp-desc" class="hpc-textarea" rows="3" required placeholder="说明这个 MCP 能查询或操作什么，以及同事在对话中应该怎么提问触发"></textarea>'
      + '    </div>'
      + '    <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;">'
      + '      <div class="hpc-field">'
      + '        <label>英文标识 (slug) *</label>'
      + '        <input id="hpc-mcp-slug" class="hpc-input" required placeholder="例如：inventory-mcp" />'
      + '      </div>'
      + '      <div class="hpc-field">'
      + '        <label>版本号</label>'
      + '        <input id="hpc-mcp-ver" class="hpc-input" value="1.0.0" />'
      + '      </div>'
      + '    </div>'
      + '    <div id="hpc-mcp-remote-box">'
      + '      <div class="hpc-field">'
      + '        <label>远程 MCP 地址 (URL) *</label>'
      + '        <input id="hpc-mcp-url" class="hpc-input" placeholder="https://mcp.example.com/mcp" />'
      + '      </div>'
      + '      <div class="hpc-field">'
      + '        <label>可选：公共认证 Token（仅存云端加密，不落员工电脑）</label>'
      + '        <input id="hpc-mcp-token" class="hpc-input" type="password" placeholder="Bearer xxx 或留空" />'
      + '      </div>'
      + '    </div>'
      + '    <div id="hpc-mcp-local-box" style="display:none;">'
      + '      <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px;">'
      + '        <div class="hpc-field">'
      + '          <label>启动命令 *</label>'
      + '          <input id="hpc-mcp-cmd" class="hpc-input" value="npx" />'
      + '        </div>'
      + '        <div class="hpc-field">'
      + '          <label>命令参数（空格分隔）</label>'
      + '          <input id="hpc-mcp-args" class="hpc-input" placeholder="-y @modelcontextprotocol/server-filesystem ." />'
      + '        </div>'
      + '      </div>'
      + '    </div>'
      + '    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">'
      + '      <button type="button" class="hpc-btn" id="hpc-mcp-cancel">取消</button>'
      + '      <button type="submit" class="hpc-btn hpc-btn--primary" id="hpc-mcp-submit">确认提交管理员审核</button>'
      + '    </div>'
      + '  </form>'
      + '</div>';

    document.body.appendChild(backdrop);
    const typeSel = backdrop.querySelector('#hpc-mcp-type');
    const remBox = backdrop.querySelector('#hpc-mcp-remote-box');
    const locBox = backdrop.querySelector('#hpc-mcp-local-box');
    typeSel.addEventListener('change', function() {
      const isRemote = typeSel.value === 'mcp_remote';
      remBox.style.display = isRemote ? 'block' : 'none';
      locBox.style.display = isRemote ? 'none' : 'block';
    });
    backdrop.addEventListener('click', function(ev) { if (ev.target === backdrop) backdrop.remove(); });
    backdrop.querySelector('#hpc-mcp-cancel').addEventListener('click', function() { backdrop.remove(); });
    backdrop.querySelector('#hpc-mcp-form').addEventListener('submit', async function(ev) {
      ev.preventDefault();
      const btn = backdrop.querySelector('#hpc-mcp-submit');
      btn.disabled = true; btn.textContent = '正在提交并安装...';
      try {
        const res = await window.hantonBridge.submitMcp({
          type: typeSel.value,
          name: backdrop.querySelector('#hpc-mcp-name').value.trim(),
          description: backdrop.querySelector('#hpc-mcp-desc').value.trim(),
          slug: backdrop.querySelector('#hpc-mcp-slug').value.trim(),
          version: backdrop.querySelector('#hpc-mcp-ver').value.trim() || '1.0.0',
          upstreamUrl: backdrop.querySelector('#hpc-mcp-url').value.trim(),
          authToken: backdrop.querySelector('#hpc-mcp-token').value.trim(),
          command: backdrop.querySelector('#hpc-mcp-cmd').value.trim(),
          args: backdrop.querySelector('#hpc-mcp-args').value.trim(),
        });
        backdrop.remove();
        showToast(res.isAdmin ? 'MCP 已上架云端并自动安装！' : 'MCP 已提交管理员审核并自动安装到你的电脑！');
        await refreshPluginCenter();
      } catch (err) {
        showToast((err && err.message) || '提交失败', true);
        btn.disabled = false; btn.textContent = '确认提交管理员审核';
      }
    });
  }

  function renderPluginCenter() {
    const center = document.querySelector('[class*="_centerCol"]');
    if (!center) return;
    let panel = document.getElementById('hanton-plugin-center');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'hanton-plugin-center';
      center.appendChild(panel);
      hydrateGlass(panel, 'card');
    }

    let scroll = panel.querySelector('.hpc-scroll');
    if (!scroll) {
      scroll = document.createElement('div');
      scroll.className = 'hpc-scroll';
      panel.appendChild(scroll);
    }

    if (pcLoading || !pcData) {
      scroll.innerHTML = '<div style="padding:60px 20px;text-align:center;color:#556c88;font-size:14px;">正在扫描本机与云端 Skill / MCP 库...</div>';
      return;
    }

    const cloudSkills = pcData.cloudSkills || [];
    const localSkills = pcData.localSkills || [];
    const mcps = pcData.mcps || [];
    const myUploads = pcData.myUploads || [];

    let bodyHtml = '';
    if (pcTab === 'skills') {
      bodyHtml += '<div class="hpc-sec-title">云端已自动安装 Skill（共 ' + cloudSkills.length + ' 项 · 后台有更新将自动同步）</div>';
      if (cloudSkills.length === 0) {
        bodyHtml += '<div class="hpc-card" style="color:#556c88;font-size:13px;">云端暂无已上架 Skill，管理员上架后将自动出现在这里。</div>';
      } else {
        bodyHtml += '<div class="hpc-grid">' + cloudSkills.map(function(s) {
          return '<div class="hpc-card">'
            + '<div class="hpc-card-top"><div class="hpc-card-name">' + escHtml(s.name) + '</div><span class="hpc-badge hpc-badge--cloud">云端已安装 v' + escHtml(s.version) + '</span></div>'
            + '<p class="hpc-card-desc">' + escHtml(s.description || '已自动安装到本机工作区') + '</p>'
            + '<div class="hpc-usage"><strong>调用方法：</strong>在对话输入框输入 <span class="hpc-code">/' + escHtml(s.dshSlug) + '</span>（菜单中显示中文名「' + escHtml(s.name) + '」），或直接描述需求让 AI 自动触发。</div>'
            + '<div class="hpc-card-foot">'
            + '  <span style="font-size:11.5px;color:#67809e;">作者：' + escHtml(s.ownerName) + '</span>'
            + '  <div style="display:flex;gap:6px;">'
            + '    <button class="hpc-btn" data-copy-slug="' + escHtml(s.dshSlug) + '">复制指令</button>'
            + '    <button class="hpc-btn hpc-btn--primary" data-use-slug="' + escHtml(s.dshSlug) + '">去对话调用</button>'
            + '  </div>'
            + '</div>'
            + '</div>';
        }).join('') + '</div>';
      }

      bodyHtml += '<div class="hpc-sec-title" style="margin-top:24px;">本机已安装 Skill（自动识别 AI 工具生成或外部下载的 Skill，共 ' + localSkills.length + ' 项）</div>';
      if (localSkills.length === 0) {
        bodyHtml += '<div class="hpc-card" style="color:#556c88;font-size:13px;">暂未检测到未上传的本机 Skill。你可以点击右上角「导入本地 Skill」安装你下载或用 AI 制作的 Skill，安装后即可在这里一键提交上传审核！</div>';
      } else {
        bodyHtml += '<div class="hpc-grid">' + localSkills.map(function(s, idx) {
          return '<div class="hpc-card">'
            + '<div class="hpc-card-top"><div class="hpc-card-name">' + escHtml(s.name) + '</div><span class="hpc-badge hpc-badge--local">' + escHtml(s.sourceLabel) + '</span></div>'
            + '<p class="hpc-card-desc">' + escHtml(s.description) + '</p>'
            + '<div class="hpc-usage"><strong>本机调用：</strong>输入 <span class="hpc-code">/' + escHtml(s.slug) + '</span> 即可使用；点右下角可填写标题与说明提交给管理员审核上架。</div>'
            + '<div class="hpc-card-foot">'
            + '  <span style="font-size:11.5px;color:#67809e;">含 ' + s.fileCount + ' 个文件</span>'
            + '  <div style="display:flex;gap:6px;">'
            + '    <button class="hpc-btn" data-use-slug="' + escHtml(s.slug) + '">立即调用</button>'
            + '    <button class="hpc-btn hpc-btn--primary" data-upload-local-idx="' + idx + '">提交上传审核</button>'
            + '  </div>'
            + '</div>'
            + '</div>';
        }).join('') + '</div>';
      }
    } else if (pcTab === 'mcps') {
      bodyHtml += '<div class="hpc-sec-title">已自动安装的 MCP 工具库（共 ' + mcps.length + ' 项 · 后台有更新自动生效）</div>';
      if (mcps.length === 0) {
        bodyHtml += '<div class="hpc-card" style="color:#556c88;font-size:13px;">当前暂未配置云端 MCP。管理员上架或你点击右上角「+ 提交新 MCP」后，将自动安装并直接连接使用。</div>';
      } else {
        bodyHtml += '<div class="hpc-grid">' + mcps.map(function(m) {
          return '<div class="hpc-card">'
            + '<div class="hpc-card-top"><div class="hpc-card-name">' + escHtml(m.name) + '</div><span class="hpc-badge hpc-badge--ok">已自动安装 · 已连接</span></div>'
            + '<p class="hpc-card-desc">' + escHtml(m.description || '云端 MCP 工具，已自动挂载到工作台') + '</p>'
            + '<div class="hpc-usage"><strong>调用方法：</strong>无需任何配置或命令，直接在对话里告诉 AI，例如：「请用「' + escHtml(m.name) + '」帮我查询/处理…」即可自动调用。</div>'
            + '<div class="hpc-card-foot">'
            + '  <span class="hpc-code">' + escHtml(m.type === 'mcp_remote' ? '云端安全代理 MCP' : '本地 MCP') + '</span>'
            + '  <span style="font-size:11.5px;color:#67809e;">作者：' + escHtml(m.ownerName) + '</span>'
            + '</div>'
            + '</div>';
        }).join('') + '</div>';
      }
    } else {
      bodyHtml += '<div class="hpc-sec-title">我提交上传的 Skill / MCP 审核进度（共 ' + myUploads.length + ' 项）</div>';
      if (myUploads.length === 0) {
        bodyHtml += '<div class="hpc-card" style="color:#556c88;font-size:13px;">你还没有提交过 Skill 或 MCP。在「Skill 库」点击本机 Skill 的「提交上传审核」或点右上角「+ 提交新 MCP」即可提交给管理员审核。</div>';
      } else {
        bodyHtml += '<div class="hpc-grid">' + myUploads.map(function(u) {
          const stHtml = u.reviewStatus === 'pending'
            ? '<span class="hpc-badge hpc-badge--warn">待管理员审核上架</span>'
            : u.reviewStatus === 'rejected'
              ? '<span class="hpc-badge hpc-badge--warn" style="color:#991b1b;background:rgba(185,28,28,0.12);">已驳回' + (u.reviewNote ? '：' + escHtml(u.reviewNote) : '') + '</span>'
              : (u.visibility === 'official' || u.visibility === 'team')
                ? '<span class="hpc-badge hpc-badge--ok">已通过 · 全员已自动同步</span>'
                : '<span class="hpc-badge hpc-badge--local">个人私有</span>';
          return '<div class="hpc-card">'
            + '<div class="hpc-card-top"><div class="hpc-card-name">' + escHtml(u.name) + '</div>' + stHtml + '</div>'
            + '<p class="hpc-card-desc">' + escHtml(u.description || '无说明') + '</p>'
            + '<div class="hpc-card-foot"><span class="hpc-code">' + escHtml(u.slug) + '</span><span style="font-size:11.5px;color:#67809e;">v' + escHtml(u.latestVersion) + '</span></div>'
            + '</div>';
        }).join('') + '</div>';
      }
    }

    scroll.innerHTML = ''
      + '<div class="hpc-head">'
      + '  <div>'
      + '    <h2 class="hpc-title">插件中心</h2>'
      + '    <div class="hpc-sub">云端 Skill 与 MCP 拉取即自动安装，管理员更新后全员自动静默同步</div>'
      + '  </div>'
      + '  <div class="hpc-actions">'
      + '    <button class="hpc-btn" id="hpc-act-import-file">+ 导入 Skill 文件 (.md/.zip)</button>'
      + '    <button class="hpc-btn" id="hpc-act-import-dir">+ 导入 Skill 文件夹</button>'
      + '    <button class="hpc-btn hpc-btn--primary" id="hpc-act-add-mcp">+ 提交新 MCP</button>'
      + '    <button class="hpc-btn" id="hpc-act-refresh">刷新</button>'
      + '  </div>'
      + '</div>'
      + '<div class="hpc-guide">'
      + '  <div class="hpc-guide-item"><h4>① 怎么调用 Skill</h4><p>在「新会话」输入框敲 <span class="hpc-code">/</span>（中英文输入法均可），从中文列表点选即可；也可直接提需求让 AI 自动匹配调用。</p></div>'
      + '  <div class="hpc-guide-item"><h4>② 怎么调用 MCP</h4><p>云端 MCP 已自动安装并安全连接，无需手工配置，在对话中直接向 AI 说明要查的数据或操作即可自动调用。</p></div>'
      + '  <div class="hpc-guide-item"><h4>③ 怎么分享自己的能力</h4><p>用 AI 生成或从别处下载安装的 Skill 会自动识别到「本机已安装」，点「提交上传审核」填写标题与说明，审核通过后全员自动安装。</p></div>'
      + '</div>'
      + '<div class="hpc-tabs">'
      + '  <button class="hpc-btn ' + (pcTab === 'skills' ? 'hpc-btn--primary' : '') + '" data-hpc-tab="skills">Skill 库 (' + (cloudSkills.length + localSkills.length) + ')</button>'
      + '  <button class="hpc-btn ' + (pcTab === 'mcps' ? 'hpc-btn--primary' : '') + '" data-hpc-tab="mcps">MCP 库 (' + mcps.length + ')</button>'
      + '  <button class="hpc-btn ' + (pcTab === 'mine' ? 'hpc-btn--primary' : '') + '" data-hpc-tab="mine">我的上传与审核 (' + myUploads.length + ')</button>'
      + '</div>'
      + bodyHtml;

    // Bind interactive actions
    scroll.querySelectorAll('[data-hpc-tab]').forEach(function(b) {
      b.addEventListener('click', function() { pcTab = b.getAttribute('data-hpc-tab'); renderPluginCenter(); });
    });
    scroll.querySelector('#hpc-act-refresh').addEventListener('click', function() { void refreshPluginCenter(); });
    scroll.querySelector('#hpc-act-add-mcp').addEventListener('click', function() { openMcpUploadModal(); });
    scroll.querySelector('#hpc-act-import-file').addEventListener('click', async function() {
      try {
        const res = await window.hantonBridge.importLocalSkill('file');
        if (res && !res.canceled) {
          showToast('已安装本地 Skill「' + res.skill.name + '」，现在可以直接 / 调用或提交上传审核！');
          await refreshPluginCenter();
        }
      } catch (err) { showToast((err && err.message) || '导入失败', true); }
    });
    scroll.querySelector('#hpc-act-import-dir').addEventListener('click', async function() {
      try {
        const res = await window.hantonBridge.importLocalSkill('folder');
        if (res && !res.canceled) {
          showToast('已安装本地 Skill 文件夹「' + res.skill.name + '」，现在可以直接 / 调用或提交上传审核！');
          await refreshPluginCenter();
        }
      } catch (err) { showToast((err && err.message) || '导入失败', true); }
    });
    scroll.querySelectorAll('[data-copy-slug]').forEach(function(b) {
      b.addEventListener('click', function() {
        const sl = b.getAttribute('data-copy-slug');
        navigator.clipboard && navigator.clipboard.writeText('/' + sl + ' ');
        showToast('已复制调用指令 /' + sl);
      });
    });
    scroll.querySelectorAll('[data-use-slug]').forEach(function(b) {
      b.addEventListener('click', function() { insertSkillInChat(b.getAttribute('data-use-slug')); });
    });
    scroll.querySelectorAll('[data-upload-local-idx]').forEach(function(b) {
      b.addEventListener('click', function() {
        const idx = Number(b.getAttribute('data-upload-local-idx'));
        const sk = localSkills[idx];
        if (sk) openSkillUploadModal(sk);
      });
    });
  }

  async function refreshPluginCenter() {
    if (!window.hantonBridge) return;
    pcLoading = true;
    renderPluginCenter();
    try {
      pcData = await window.hantonBridge.getPluginCenterData();
      if (pcData && pcData.skillLabels) {
        window.__hantonSkillLabels = Object.assign({}, window.__hantonSkillLabels, pcData.skillLabels);
      }
    } catch (err) {
      showToast((err && err.message) || '加载插件中心失败', true);
    } finally {
      pcLoading = false;
      if (pcOpen) renderPluginCenter();
    }
  }

  function openPluginCenter() {
    pcOpen = true;
    void refreshPluginCenter();
  }

  // Close Plugin Center automatically when user clicks any other sidebar nav / session item
  document.addEventListener('click', function(e) {
    if (!pcOpen) return;
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#hanton-plugin-center') || t.closest('#hanton-upload-backdrop')) return;
    const sidebar = t.closest('[class*="_sidebarCol"]');
    if (sidebar && !t.closest('[data-hanton-plugin-center-btn="1"]')) {
      closePluginCenter();
    }
  }, true);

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
      + '<rect width="100" height="100" fill="#2B7CE9" mask="url(#' + mid + ')"/>'
      + '</svg>';
  }

  function applyBrandingAndGlass() {
    mountOpticalInfrastructure();
    if (!document.body) return;

    document.querySelectorAll('[class*="_sidebarCol"] > div').forEach(function(el) { hydrateGlass(el, 'rail'); });
    document.querySelectorAll('[data-composer-card]').forEach(function(el) { hydrateGlass(el, 'card'); });
    document.querySelectorAll('[data-rightbar-col] > div').forEach(function(el) { hydrateGlass(el, 'rail'); });
    document.querySelectorAll('[data-message-bubble]').forEach(function(el) { hydrateGlass(el, 'pill'); });

    // Hijack sidebar 「插件」 button -> rename to 「插件中心」 & open our Liquid Glass Plugin Center
    document.querySelectorAll('[class*="_sidebarCol"] [class*="_panelRow"]').forEach(function(btn) {
      const txt = (btn.textContent || '').trim();
      if (txt === '插件' || txt === 'Plugins' || txt === '插件中心') {
        if (btn.dataset.hantonPluginCenterBtn !== '1') {
          btn.dataset.hantonPluginCenterBtn = '1';
          const titleEl = btn.querySelector('[class*="_panelTitle"]') || btn;
          const tw = document.createTreeWalker(titleEl, NodeFilter.SHOW_TEXT);
          let tn;
          while ((tn = tw.nextNode())) {
            if (tn.nodeValue && (tn.nodeValue.trim() === '插件' || tn.nodeValue.trim() === 'Plugins')) {
              tn.nodeValue = '插件中心';
            }
          }
          btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
            openPluginCenter();
          }, true);
        }
      }
    });

    // Replace DeepSeek whale icons
    document.querySelectorAll('svg[viewBox="0 0 23.16 17.04"]').forEach(function(svg) {
      if (svg.dataset.hantonSwapped === '1') return;
      svg.dataset.hantonSwapped = '1';
      const w = parseFloat(svg.getAttribute('width') || '24');
      const sz = w >= 30 ? 38 : 24;
      const span = document.createElement('span');
      span.className = 'hanton-injected-mark';
      span.innerHTML = makeHantonMarkSvg(sz);
      svg.insertAdjacentElement('afterend', span);
    });

    // Replace DeepSeek HARNESS wordmark
    document.querySelectorAll('svg[viewBox="0 0 182 24"], svg[viewBox="26 0 156 24"]').forEach(function(svg) {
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

    // Replace DSH's bottom-left sidebar footer ("… 更多" -> 设置/意见反馈/登录) with a clean direct 「退出登录」 button!
    document.querySelectorAll('[class*="_sidebarCol"] [class*="_footArea"]').forEach(function(foot) {
      if (foot.dataset.hantonFootReplaced === '1') return;
      foot.dataset.hantonFootReplaced = '1';
      Array.from(foot.children).forEach(function(ch) {
        if (!ch.classList || !ch.classList.contains('hanton-sidebar-logout-wrap')) {
          ch.style.display = 'none';
        }
      });
      const wrap = document.createElement('div');
      wrap.className = 'hanton-sidebar-logout-wrap';
      wrap.style.cssText = 'padding:6px 4px 2px;width:100%;box-sizing:border-box;';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = 'width:100%;display:flex;align-items:center;justify-content:center;gap:7px;padding:8px 12px;border-radius:12px;border:1px solid rgba(43,124,233,0.16);background:rgba(255,255,255,0.68);color:#2B7CE9;font-size:13px;font-weight:700;cursor:pointer;transition:background 0.15s ease,transform 0.15s ease;box-shadow:0 4px 12px -6px rgba(18,56,114,0.16),inset 0 1px 1px rgba(255,255,255,0.85);';
      btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg><span>退出登录</span>';
      btn.addEventListener('mouseenter', function() { btn.style.background = 'rgba(255,255,255,0.95)'; });
      btn.addEventListener('mouseleave', function() { btn.style.background = 'rgba(255,255,255,0.68)'; });
      btn.addEventListener('click', function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (window.hantonBridge && window.hantonBridge.logout) {
          if (confirm('确定退出当前汉顿智能AI平台账号吗？')) {
            void window.hantonBridge.logout();
          }
        }
      });
      wrap.appendChild(btn);
      foot.appendChild(wrap);
    });

    // Also hide DSH's useless "意见反馈" / "登录" items if any menu opens
    document.querySelectorAll('[role="menu"] button, [role="menu"] [role="menuitem"], [data-menu-popup] button, [data-menu-popup] [role="menuitem"]').forEach(function(item) {
      const txt = (item.textContent || '').trim();
      if (txt === '登录' || txt === 'Sign in' || txt === 'Log in' || txt === '意见反馈' || txt === 'Feedback') {
        item.style.display = 'none';
      }
    });

    applySlashChineseLabels();
    renderMediaModelSlots();
  }

  window.__hantonShowToast = showToast;
  window.__hantonRefreshPluginCenter = function() {
    if (pcOpen) void refreshPluginCenter();
  };

  let debounceTimer = null;
  let applying = false;
  const obsConfig = { childList: true, subtree: true };
  const obs = new MutationObserver(function(mutations) {
    if (applying) return;
    // Ignore mutations originating exclusively inside our own injected elements or pure text churn
    let relevant = false;
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (!m.addedNodes || m.addedNodes.length === 0) continue;
      const t = m.target;
      if (t && t.closest && (t.closest('#hanton-plugin-center') || t.closest('#hanton-media-popover') || t.closest('#hanton-upload-backdrop') || t.closest('.hanton-media-slots') || t.closest('#hanton-pc-toast'))) {
        continue;
      }
      for (let j = 0; j < m.addedNodes.length; j++) {
        if (m.addedNodes[j].nodeType === 1) {
          relevant = true;
          break;
        }
      }
      if (relevant) break;
    }
    if (!relevant) return;
    if (debounceTimer) return;
    debounceTimer = setTimeout(function() {
      debounceTimer = null;
      runSafeBranding();
    }, 120);
  });

  function runSafeBranding() {
    if (applying) return;
    applying = true;
    obs.disconnect();
    try {
      applyBrandingAndGlass();
    } finally {
      applying = false;
      if (document.documentElement) obs.observe(document.documentElement, obsConfig);
    }
  }

  runSafeBranding();
})();
`;

/** Cordis plugin entry (external-assembly compatible with @deepseek-ai/dsh) */
export const name = 'hanton-branding';

export function apply(ctx: { logger?: (name: string) => { info: (msg: string) => void } }): void {
  ctx.logger?.('hanton-branding').info(`${HANTON_BRAND_TITLE} (${HANTON_BRAND_SUBTITLE}) Liquid Glass branding plugin mounted`);
}
