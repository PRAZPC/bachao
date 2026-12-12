export const splashTiming = {
  revealDelay: 300,
  revealDuration: 1100,
  riseDelay: 1900,
  riseDuration: 2100,
  statusBarChange: 3000,
  fadeStart: 4200,
  finish: 5100,
} as const;

export const tideLayers = [
  {
    startY: 60,
    firstCurve: [[100, 10], [200, 10], [300, 60]],
    rest: [[500, 110], [600, 60], [800, 10], [900, 60], [1100, 110], [1200, 60]],
    top: -46,
    duration: 2600,
    opacity: 0.4,
    reverse: false,
  },
  {
    startY: 64,
    firstCurve: [[90, 20], [210, 20], [300, 64]],
    rest: [[510, 108], [600, 64], [810, 20], [900, 64], [1110, 108], [1200, 64]],
    top: -42,
    duration: 1900,
    opacity: 0.7,
    reverse: true,
  },
] as const;

export function tidePath(layer: (typeof tideLayers)[number], width = 1200, x = 0, y = 0) {
  const point = ([px, py]: readonly [number, number]) => `${x + (px / 1200) * width} ${y + py}`;
  return `M${x} ${y + layer.startY}C${layer.firstCurve.map(point).join(' ')}S${layer.rest.map(point).join(' ')}V${y + 120}H${x}Z`;
}

export function paperWavePath(width: number, height: number, x: number, y: number) {
  let path = `M${x} ${y + 30}`;
  let end = x;
  for (; end < width; end += 390) {
    path += `Q${end + 48} ${y + 6} ${end + 97} ${y + 30}T${end + 195} ${y + 30}T${end + 292} ${y + 30}T${end + 390} ${y + 30}`;
  }
  return `${path}V${Math.max(height + 1, y + 60)}H${x}Z`;
}
