export const HANTON_BRAND_TITLE = '汉顿智能AI平台';
export const HANTON_BRAND_SUBTITLE = 'LEEHANTON AI';
export const HANTON_BRAND_CRIMSON = '#82151F';

export const HANTON_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><defs><mask id="hanton-dsh-m"><rect width="100" height="100" fill="black"/><circle cx="50" cy="50" r="48" fill="white"/><rect x="20.5" y="0" width="9.5" height="100" fill="black"/><rect x="70" y="0" width="9.5" height="100" fill="black"/><path d="M 20.5 43.5 L 79.5 43.5 L 79.5 64 C 72 55 62 51.5 50 51.5 C 38 51.5 28 55 20.5 64 Z" fill="black"/><path d="M 22 2 C 44 10 61 24 75 45 L 62.5 45 C 50 28 36 16 20.5 10 Z" fill="black"/></mask></defs><rect width="100" height="100" fill="#82151F" mask="url(#hanton-dsh-m)"/></svg>`;

/**
 * Non-invasive Liquid Glass + LEEHANTON Crimson theme overlay injected into the local DSH Web UI
 * without modifying a single line of upstream @deepseek-ai/dsh source files.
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
    radial-gradient(ellipse 65% 50% at 10% 10%, rgba(130, 21, 31, 0.08), transparent 60%),
    radial-gradient(ellipse 55% 50% at 92% 90%, rgba(210, 140, 130, 0.10), transparent 60%),
    #faf6f5 !important;
}

/* Liquid glass polish on sidebars, floating toolbars, and cards */
aside, nav, [data-slot="sidebar"], [class*="sidebar"], [class*="composer"] {
  backdrop-filter: blur(18px) saturate(160%) !important;
  -webkit-backdrop-filter: blur(18px) saturate(160%) !important;
}

/* Hide raw provider API-key management buttons to enforce Zero-Secret-On-Client */
[data-testid="add-provider-button"],
[data-section="api-keys"],
a[href*="api-keys"] {
  display: none !important;
}
`;

/**
 * Client-side script injected by Electron WebContentsView after DSH Web UI finishes loading.
 * Rewrites visible "DeepSeek Harness" branding text to "汉顿智能AI平台" cleanly.
 */
export const BRANDING_OVERLAY_JS = `
(function() {
  if (window.__hantonBrandingInstalled) return;
  window.__hantonBrandingInstalled = true;
  document.title = '${HANTON_BRAND_TITLE} · ${HANTON_BRAND_SUBTITLE}';

  const replaceText = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && /DeepSeek\\s+Harness/i.test(node.nodeValue)) {
        node.nodeValue = node.nodeValue.replace(/DeepSeek\\s+Harness/gi, '${HANTON_BRAND_TITLE}');
      }
    }
  };
  replaceText(document.body);
  let scheduled = false;
  const obs = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      replaceText(document.body);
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
