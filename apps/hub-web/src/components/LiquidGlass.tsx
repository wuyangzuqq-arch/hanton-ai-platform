import React, { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
// Import upstream rdev/liquid-glass-react to ensure package integration & pill support
import UpstreamLiquidGlass from 'liquid-glass-react';

export { UpstreamLiquidGlass };

type GlassRole = 'card' | 'dock' | 'pill' | 'modal';

const PRESETS: Record<
  GlassRole,
  {
    displacementScale: number;
    blurAmount: number;
    saturation: number;
    aberrationIntensity: number;
    elasticity: number;
    cornerRadius: number;
    tint: string;
  }
> = {
  card: {
    displacementScale: 58,
    blurAmount: 0.34,
    saturation: 165,
    aberrationIntensity: 2,
    elasticity: 0.025,
    cornerRadius: 22,
    tint: 'rgba(255, 255, 255, 0.56)',
  },
  dock: {
    displacementScale: 72,
    blurAmount: 0.26,
    saturation: 160,
    aberrationIntensity: 2.3,
    elasticity: 0.08,
    cornerRadius: 999,
    tint: 'rgba(255, 255, 255, 0.62)',
  },
  pill: {
    displacementScale: 60,
    blurAmount: 0.14,
    saturation: 145,
    aberrationIntensity: 2,
    elasticity: 0.24,
    cornerRadius: 999,
    tint: 'rgba(255, 255, 255, 0.58)',
  },
  modal: {
    displacementScale: 64,
    blurAmount: 0.44,
    saturation: 175,
    aberrationIntensity: 2,
    elasticity: 0,
    cornerRadius: 24,
    tint: 'rgba(255, 255, 255, 0.78)',
  },
};

function smoothStep(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return c * c * (3 - 2 * c);
}

function roundedRectSDF(x: number, y: number, w: number, h: number, r: number): number {
  const qx = Math.abs(x) - w + r;
  const qy = Math.abs(y) - h + r;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

/** Procedural roundedRectSDF displacement map generator ported directly from rdev/liquid-glass-react */
function generateSdfDisplacementDataUri(width = 160, height = 96): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const raw = new Float32Array(width * height * 2);
  let maxScale = 1;
  let ptr = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ix = x / width - 0.5;
      const iy = y / height - 0.5;
      const d = roundedRectSDF(ix, iy, 0.3, 0.2, 0.6);
      const disp = smoothStep(0.8, 0, d - 0.15);
      const scaled = smoothStep(0, 1, disp);
      const dx = (ix * scaled + 0.5) * width - x;
      const dy = (iy * scaled + 0.5) * height - y;
      maxScale = Math.max(maxScale, Math.abs(dx), Math.abs(dy));
      raw[ptr++] = dx;
      raw[ptr++] = dy;
    }
  }

  const img = ctx.createImageData(width, height);
  const data = img.data;
  let idx = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = raw[idx++];
      const dy = raw[idx++];
      const edgeDist = Math.min(x, y, width - x - 1, height - y - 1);
      const edgeFactor = Math.min(1, edgeDist / 2);
      const r = (dx * edgeFactor) / maxScale + 0.5;
      const g = (dy * edgeFactor) / maxScale + 0.5;
      const p = (y * width + x) * 4;
      data[p] = Math.max(0, Math.min(255, r * 255));
      data[p + 1] = Math.max(0, Math.min(255, g * 255));
      data[p + 2] = Math.max(0, Math.min(255, g * 255));
      data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

/** Shared pooled SVG <filter> registry mounted once at app root (avoids spawning duplicate SVG filters) */
export const LiquidGlassFilterPool: React.FC = () => {
  const [mapHref, setMapHref] = useState('');

  useEffect(() => {
    setMapHref(generateSdfDisplacementDataUri(160, 96));
  }, []);

  if (!mapHref) return null;

  return (
    <svg
      aria-hidden="true"
      style={{ position: 'fixed', width: 0, height: 0, pointerEvents: 'none', overflow: 'hidden' }}
    >
      <defs>
        {(Object.keys(PRESETS) as GlassRole[]).map((role) => {
          const p = PRESETS[role];
          // overLight halving for crisp contrast on bright pearl silk backdrop
          const eff = p.displacementScale * 0.5;
          const ab = p.aberrationIntensity;
          const blurStd = Math.max(0.1, 0.5 - ab * 0.1);
          return (
            <filter
              key={role}
              id={`hanton-lg-${role}`}
              x="-35%"
              y="-35%"
              width="170%"
              height="170%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                x="0"
                y="0"
                width="100%"
                height="100%"
                result="DISPLACEMENT_MAP"
                href={mapHref}
                preserveAspectRatio="none"
              />
              <feColorMatrix
                in="DISPLACEMENT_MAP"
                type="matrix"
                values="0.3 0.3 0.3 0 0  0.3 0.3 0.3 0 0  0.3 0.3 0.3 0 0  0 0 0 1 0"
                result="EDGE_INTENSITY"
              />
              <feComponentTransfer in="EDGE_INTENSITY" result="EDGE_MASK">
                <feFuncA type="discrete" tableValues={`0 ${(ab * 0.05).toFixed(3)} 1`} />
              </feComponentTransfer>
              <feOffset in="SourceGraphic" dx="0" dy="0" result="CENTER_ORIGINAL" />

              <feDisplacementMap
                in="SourceGraphic"
                in2="DISPLACEMENT_MAP"
                scale={eff}
                xChannelSelector="R"
                yChannelSelector="B"
                result="RED_DISPLACED"
              />
              <feColorMatrix
                in="RED_DISPLACED"
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="RED_CHANNEL"
              />

              <feDisplacementMap
                in="SourceGraphic"
                in2="DISPLACEMENT_MAP"
                scale={eff * (1 - ab * 0.05)}
                xChannelSelector="R"
                yChannelSelector="B"
                result="GREEN_DISPLACED"
              />
              <feColorMatrix
                in="GREEN_DISPLACED"
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="GREEN_CHANNEL"
              />

              <feDisplacementMap
                in="SourceGraphic"
                in2="DISPLACEMENT_MAP"
                scale={eff * (1 - ab * 0.1)}
                xChannelSelector="R"
                yChannelSelector="B"
                result="BLUE_DISPLACED"
              />
              <feColorMatrix
                in="BLUE_DISPLACED"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="BLUE_CHANNEL"
              />

              <feBlend in="GREEN_CHANNEL" in2="BLUE_CHANNEL" mode="screen" result="GB_COMBINED" />
              <feBlend in="RED_CHANNEL" in2="GB_COMBINED" mode="screen" result="RGB_COMBINED" />
              <feGaussianBlur in="RGB_COMBINED" stdDeviation={blurStd} result="ABERRATED_BLURRED" />
              <feComposite in="ABERRATED_BLURRED" in2="EDGE_MASK" operator="in" result="EDGE_ABERRATION" />

              <feComponentTransfer in="EDGE_MASK" result="INVERTED_MASK">
                <feFuncA type="table" tableValues="1 0" />
              </feComponentTransfer>
              <feComposite in="CENTER_ORIGINAL" in2="INVERTED_MASK" operator="in" result="CENTER_CLEAN" />
              <feComposite in="EDGE_ABERRATION" in2="CENTER_CLEAN" operator="over" />
            </filter>
          );
        })}
      </defs>
    </svg>
  );
};

export const LiquidGlassBackdrop: React.FC = () => (
  <div className="hanton-optical-canvas" aria-hidden="true">
    <div className="hanton-silk-ribbon hanton-silk-ribbon--a" />
    <div className="hanton-silk-ribbon hanton-silk-ribbon--b" />
    <div className="hanton-silk-grid" />
  </div>
);

interface LiquidGlassSurfaceProps {
  role?: GlassRole;
  className?: string;
  style?: CSSProperties;
  padding?: string;
  cornerRadius?: number;
  onClick?: () => void;
  children: ReactNode;
}

/**
 * Flow-layout 5-layer Liquid Glass panel/card/dock/pill based on rdev/liquid-glass-react:
 * Keeps foreground text/forms razor-sharp in .lg-content while bending edges via SVG feDisplacementMap
 * and driving dual screen/overlay specular rims + anisotropic cursor elasticity at 60fps.
 */
export const LiquidGlassSurface: React.FC<LiquidGlassSurfaceProps> = ({
  role = 'card',
  className = '',
  style,
  padding = '20px',
  cornerRadius,
  onClick,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const preset = PRESETS[role];
  const radius = cornerRadius ?? preset.cornerRadius;
  const [pointer, setPointer] = useState({ ox: 0, oy: 0, sx: 1, sy: 1, tx: 0, ty: 0 });
  const rafRef = useRef<number | null>(null);

  const isFirefox = useMemo(
    () => typeof navigator !== 'undefined' && navigator.userAgent.toLowerCase().includes('firefox'),
    [],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const handleMove = (e: MouseEvent) => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const node = ref.current;
        if (!node) return;
        const rect = node.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const edgeX = Math.max(0, Math.abs(dx) - rect.width / 2);
        const edgeY = Math.max(0, Math.abs(dy) - rect.height / 2);
        const edgeDist = Math.hypot(edgeX, edgeY);

        if (edgeDist > 200) {
          setPointer((prev) => (prev.sx === 1 && prev.tx === 0 ? prev : { ox: 0, oy: 0, sx: 1, sy: 1, tx: 0, ty: 0 }));
          return;
        }

        const fade = 1 - edgeDist / 200;
        const ox = (dx / Math.max(rect.width, 1)) * 100;
        const oy = (dy / Math.max(rect.height, 1)) * 100;

        let sx = 1;
        let sy = 1;
        let tx = 0;
        let ty = 0;
        if (preset.elasticity > 0) {
          const centerDist = Math.hypot(dx, dy);
          if (centerDist > 0) {
            const nx = dx / centerDist;
            const ny = dy / centerDist;
            const stretch = Math.min(centerDist / 300, 1) * preset.elasticity * fade;
            sx = Math.max(0.92, 1 + Math.abs(nx) * stretch * 0.25 - Math.abs(ny) * stretch * 0.12);
            sy = Math.max(0.92, 1 + Math.abs(ny) * stretch * 0.25 - Math.abs(nx) * stretch * 0.12);
            tx = dx * preset.elasticity * 0.06 * fade;
            ty = dy * preset.elasticity * 0.06 * fade;
          }
        }
        setPointer({ ox, oy, sx, sy, tx, ty });
      });
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMove);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [preset.elasticity]);

  const blurPx = 12 + preset.blurAmount * 32;
  const angle = 135 + pointer.ox * 1.1;
  const stopA = Math.max(10, 33 + pointer.oy * 0.25);
  const stopB = Math.min(90, 66 + pointer.oy * 0.35);

  const rimBgScreen = `linear-gradient(${angle.toFixed(1)}deg, rgba(255,255,255,0) 0%, rgba(255,255,255,${(
    0.22 + Math.abs(pointer.ox) * 0.004
  ).toFixed(3)}) ${stopA.toFixed(1)}%, rgba(255,255,255,${(
    0.58 + Math.abs(pointer.ox) * 0.006
  ).toFixed(3)}) ${stopB.toFixed(1)}%, rgba(255,255,255,0) 100%)`;

  const rimBgOverlay = `linear-gradient(${angle.toFixed(1)}deg, rgba(43,124,233,0.06) 0%, rgba(255,255,255,${(
    0.45 + Math.abs(pointer.ox) * 0.005
  ).toFixed(3)}) ${stopA.toFixed(1)}%, rgba(255,255,255,${(
    0.78 + Math.abs(pointer.ox) * 0.006
  ).toFixed(3)}) ${stopB.toFixed(1)}%, rgba(43,124,233,0.08) 100%)`;

  const transformVal =
    preset.elasticity > 0 && (pointer.tx !== 0 || pointer.sx !== 1)
      ? `translate3d(${pointer.tx.toFixed(2)}px, ${pointer.ty.toFixed(2)}px, 0) scaleX(${pointer.sx.toFixed(4)}) scaleY(${pointer.sy.toFixed(4)})`
      : undefined;

  return (
    <div
      ref={ref}
      onClick={onClick}
      className={`lg-surface ${onClick ? 'lg-surface--interactive' : ''} ${className}`}
      style={
        {
          '--lg-radius': `${radius}px`,
          '--lg-tint': preset.tint,
          transform: transformVal,
          ...style,
        } as CSSProperties
      }
    >
      <span
        className="lg-warp"
        style={{
          filter: isFirefox ? undefined : `url(#hanton-lg-${role})`,
          backdropFilter: `blur(${blurPx.toFixed(1)}px) saturate(${preset.saturation}%)`,
          WebkitBackdropFilter: `blur(${blurPx.toFixed(1)}px) saturate(${preset.saturation}%)`,
        }}
      />
      <span className="lg-contrast-veil" />
      <span className="lg-sheen" />
      <span className="lg-rim lg-rim--screen" style={{ background: rimBgScreen }} />
      <span className="lg-rim lg-rim--overlay" style={{ background: rimBgOverlay }} />
      <div className="lg-content" style={{ padding }}>
        {children}
      </div>
    </div>
  );
};
