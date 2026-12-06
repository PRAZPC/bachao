import type React from 'react';

// Any icon component that takes size, color and strokeWidth (every lucide icon does).
export type IconComponent = React.ComponentType<{
  size?: number | string;
  color?: string;
  strokeWidth?: number | string;
}>;
