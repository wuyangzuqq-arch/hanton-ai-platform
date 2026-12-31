export const HANTON_BRAND_TITLE = '汉顿智能AI平台';
export const HANTON_BRAND_SUBTITLE = 'LEEHANTON AI';
export const HANTON_BRAND_CRIMSON = '#82151F';

export const HANTON_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><defs><mask id="hanton-dsh-m"><rect width="100" height="100" fill="black"/><circle cx="50" cy="50" r="48" fill="white"/><rect x="20.5" y="0" width="9.5" height="100" fill="black"/><rect x="70" y="0" width="9.5" height="100" fill="black"/><path d="M 20.5 43.5 L 79.5 43.5 L 79.5 64 C 72 55 62 51.5 50 51.5 C 38 51.5 28 55 20.5 64 Z" fill="black"/><path d="M 22 2 C 44 10 61 24 75 45 L 62.5 45 C 50 28 36 16 20.5 10 Z" fill="black"/></mask></defs><rect width="100" height="100" fill="#82151F" mask="url(#hanton-dsh-m)"/></svg>`;

/**
 * Non-invasive Liquid Glass + LEEHANTON Crimson theme & full brand replacement overlay
 * injected into the local DSH Web UI without modifying upstream @deepseek-ai/dsh source files.
 */
export const BRANDING_OVERLAY_CSS = `
:root {
  --hanton-crimson: #82151F;
  --hanton-crimson-soft: rgba(130, 21, 31, 0.12);
  --primary: #82151F !important;
  --accent: #82151F !important;
  --brand-color: #82151F !important;
}

body {
  background:
    radial-gradient(ellipse 65% 50% at 10% 10%, rgba(130, 21, 31, 0.06), transparent 60%),
    radial-gradient(ellipse 55% 50% at 92% 90%, rgba(210, 140, 130, 0.08), transparent 60%),
    #faf7f6 !important;
}

/* Liquid glass polish on sidebars and floating composers */
aside, nav, [data-slot="sidebar"], [class*="sidebar"] {
  backdrop-filter: blur(18px) saturate(160%) !important;
  -webkit-backdrop-filter: blur(18px) saturate(160%) !important;
}

/* Hide ALL native DeepSeek whale SVGs, wordmarks, and decorative PixelWhale canvases immediately (zero flash!) */
svg[viewBox="0 0 23.16 17.04"],
svg[viewBox="0 0 182 24"],
svg[viewBox="26 0 156 24"],
[class*="PixelWhale"] canvas,
[class*="whale"] canvas {
  display: none !important;
}

/* Style Hanton enterprise badge cleanly in LEEHANTON crimson */
[class*="previewBadge"] {
  background: rgba(130, 21, 31, 0.10) !important;
  color: #82151F !important;
  border: 1px solid rgba(130, 21, 31, 0.22) !important;
  font-weight: 700 !important;
}

/* Hide raw provider API-key management buttons to enforce Zero-Secret-On-Client */
[data-testid="add-provider-button"],
[data-section="api-keys"],
a[href*="api-keys"] {
  display: none !important;
}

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
  font-family: 'SF Pro Display', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  line-height: 1;
  user-select: none;
}

.hanton-injected-wordmark__brand {
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #82151F;
}

.hanton-injected-wordmark__tag {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  padding: 2.5px 6px;
  border-radius: 5px;
  background: #82151F;
  color: #FFFFFF;
}
`;

/**
 * React-safe DOM branding injector: hides native DeepSeek SVG elements via CSS and inserts
 * crisp sibling LEEHANTON SVG emblem + wordmark + headline without mutating React-owned SVG nodes.
 */
export const BRANDING_OVERLAY_JS = `
(function() {
  if (window.__hantonBrandingInstalled) return;
  window.__hantonBrandingInstalled = true;
  document.title = '${HANTON_BRAND_TITLE} · ${HANTON_BRAND_SUBTITLE}';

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

  function applyBranding() {
    // 1. Replace every DeepSeek whale icon (sidebar 24px, collapsed rail 24px, center hero 34px)
    document.querySelectorAll('svg[viewBox="0 0 23.16 17.04"]').forEach((svg) => {
      if (svg.dataset.hantonSwapped === '1') return;
      svg.dataset.hantonSwapped = '1';
      const w = parseFloat(svg.getAttribute('width') || '24');
      const sz = w >= 30 ? 34 : 24;
      const span = document.createElement('span');
      span.className = 'hanton-injected-mark';
      span.innerHTML = makeHantonMarkSvg(sz);
      svg.insertAdjacentElement('afterend', span);
    });

    // 2. Replace sidebar DeepSeek HARNESS wordmark SVG with LEEHANTON AI badge
    document.querySelectorAll('svg[viewBox="0 0 182 24"], svg[viewBox="26 0 156 24"]').forEach((svg) => {
      if (svg.dataset.hantonSwapped === '1') return;
      svg.dataset.hantonSwapped = '1';
      const span = document.createElement('span');
      span.className = 'hanton-injected-wordmark';
      span.innerHTML = '<span class="hanton-injected-wordmark__brand">LEEHANTON</span>'
        + '<span class="hanton-injected-wordmark__tag">AI</span>';
      svg.insertAdjacentElement('afterend', span);
    });

    // 3. Replace hero headline & preview badge text ("探索未至之境" / "Explore the unknown" / "预览版")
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
        const parentCls = node.parentElement ? String(node.parentElement.className || '') : '';
        if (parentCls.includes('previewBadge') || parentCls.includes('Badge')) {
          node.nodeValue = '企业版';
        }
      }
    }
  }

  applyBranding();
  let scheduled = false;
  const obs = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      applyBranding();
    });
  });
  obs.observe(document.body, { childList: true, subtree: true });
})();
`;

/** Cordis plugin entry (external-assembly compatible with @deepseek-ai/dsh) */
export const name = 'hanton-branding';

export function apply(ctx: { logger?: (name: string) => { info: (msg: string) => void } }): void {
  ctx.logger?.('hanton-branding').info(`${HANTON_BRAND_TITLE} (${HANTON_BRAND_SUBTITLE}) branding plugin mounted`);
}
