import React from 'react';

export const LeehantonLogoMark: React.FC<{ size?: number; color?: string }> = ({
  size = 38,
  color = '#2B7CE9',
}) => {
  const maskId = React.useId();
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-label="LEEHANTON Logo">
      <defs>
        <mask id={maskId}>
          <rect width="100" height="100" fill="black" />
          <circle cx="50" cy="50" r="48" fill="white" />
          <rect x="20.5" y="0" width="9.5" height="100" fill="black" />
          <rect x="70" y="0" width="9.5" height="100" fill="black" />
          <path d="M 20.5 43.5 L 79.5 43.5 L 79.5 64 C 72 55 62 51.5 50 51.5 C 38 51.5 28 55 20.5 64 Z" fill="black" />
          <path d="M 22 2 C 44 10 61 24 75 45 L 62.5 45 C 50 28 36 16 20.5 10 Z" fill="black" />
        </mask>
      </defs>
      <rect width="100" height="100" fill={color} mask={`url(#${maskId})`} />
    </svg>
  );
};

export const HantonBrandLockup: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 10 : 14 }}>
    <LeehantonLogoMark size={compact ? 34 : 44} />
    <div style={{ lineHeight: 1.15 }}>
      <div
        style={{
          fontSize: compact ? 15 : 18,
          fontWeight: 800,
          letterSpacing: '0.04em',
          color: '#2B7CE9',
        }}
      >
        汉顿智能AI平台
      </div>
      <div
        style={{
          fontSize: 10.5,
          fontWeight: 700,
          letterSpacing: '0.18em',
          color: '#67809e',
          marginTop: 2,
        }}
      >
        LEEHANTON AI HUB
      </div>
    </div>
  </div>
);
