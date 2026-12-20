import type { CSSProperties } from 'react';
import { getGlassCss, type GlassVariant } from './glassMaterial';

const placement: CSSProperties = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  borderRadius: 'inherit',
};

export function GlassBackdrop({ variant }: { variant: GlassVariant; overMap?: boolean }) {
  return <div style={{ ...placement, ...getGlassCss(variant) }} aria-hidden="true" />;
}
