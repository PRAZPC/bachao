import type { CSSProperties } from 'react';

const backdrop = 'blur(22px) saturate(190%) brightness(1.08)';
const style: CSSProperties = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  background: 'linear-gradient(135deg, rgba(255, 255, 255, .82), rgba(255, 255, 255, .58))',
  backdropFilter: backdrop,
  WebkitBackdropFilter: backdrop,
  boxShadow: 'inset 0 1.5px 0 #fff',
};

export function BadgeGlass() {
  return <div className="onboarding-badge-glass" style={style} aria-hidden="true" />;
}
