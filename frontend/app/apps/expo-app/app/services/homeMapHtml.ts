import { cleanView } from './mapHtml';

export const homeMapDefault = { lat: 27.7154, lng: 85.3123, zoom: 15.8 };
export const homeMapShellReady = 'bachao-home-map-shell-ready';
const mapLibre = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl';

export type HomeMapState = {
  point: { lat: number; lng: number } | null;
  bottom: number;
  activity: boolean;
  recenter: number;
  reducedMotion: boolean;
};

export function homeMapUpdate(state: HomeMapState) {
  const point = cleanView(state.point ? { ...state.point, zoom: homeMapDefault.zoom } : null);
  return 'window.updateHomeMap && window.updateHomeMap(' +
    JSON.stringify({ ...state, point }) + '); true;';
}

export function buildHomeMapHtml(android: boolean) {
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link id="map-style" rel="stylesheet" href="${mapLibre}.css" media="print" onload="this.media='all'">
<style>
html,body,#map-scene,#map,.fallback{margin:0;position:absolute;inset:0;overflow:hidden}
body{background:#ECE9E2;overscroll-behavior:none}
#map{touch-action:none;opacity:0;pointer-events:none;transition:opacity 250ms ease-out}
#map.ready{opacity:1;pointer-events:auto}
body.reduced-motion #map{transition:none}
body.reduced-motion .location::before{animation:none;transform:scale(.8)}
body.activity #map-scene{filter:blur(6px);transform:scale(1.08);pointer-events:none}
body.activity .location{visibility:hidden}
body.activity .location::before{animation:none}
.fallback svg{width:100%;height:100%}
.location{width:18px;height:18px;box-sizing:border-box;border:3px solid #fff;border-radius:50%;background:#2d6cff}
.location::before{content:'';position:absolute;inset:-22px;border-radius:50%;background:rgba(45,108,255,.18);animation:pulse 2.4s infinite}
@keyframes pulse{from{transform:scale(.4);opacity:1}to{transform:scale(1.5);opacity:0}}
@media(prefers-reduced-motion:reduce){#map{transition:none}.location::before{animation:none;transform:scale(.8)}}
</style>
</head><body>
<div id="map-scene">
<div class="fallback" aria-hidden="true">
<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
<rect width="390" height="844" fill="#ECE9E2"/>
<path d="M-10 640C80 600 140 680 240 650S380 560 410 600V860H-10Z" fill="#C7DDEA"/>
<rect x="236" y="90" width="150" height="130" rx="30" fill="#D3E6C9"/>
<rect x="-20" y="380" width="110" height="90" rx="26" fill="#D3E6C9"/>
<g fill="#E2DACB"><rect x="96" y="136" width="90" height="100" rx="8"/><rect x="210" y="262" width="80" height="196" rx="8"/><rect x="10" y="262" width="62" height="96" rx="8"/><rect x="96" y="486" width="90" height="100" rx="8"/><rect x="316" y="262" width="70" height="196" rx="8"/></g>
<g stroke="#fff" fill="none" stroke-linecap="round"><path d="M-10 250H400M-10 470H400M-10 120H400M80-10V860M300-10V860M195-10V860" stroke-width="12"/><path d="M-10 350L400 300M130-10L260 860" stroke-width="7"/></g>
<path d="M-10 120H400" stroke="#FBE3A6" stroke-width="5" fill="none"/>
</svg></div>
<div id="map" aria-label="Map"></div>
</div>
<script>
const element = document.getElementById('map');
let updateCamera;
let latestState;
window.updateHomeMap = state => {
  latestState = state;
  document.body.classList.toggle('reduced-motion', state.reducedMotion);
  document.body.classList.toggle('activity', state.activity);
  updateCamera?.(state);
};
if (window.ReactNativeWebView) {
  window.ReactNativeWebView.postMessage('${homeMapShellReady}');
} else if (window.parent !== window) {
  window.parent.postMessage('${homeMapShellReady}', '*');
}
function initializeHomeMap() {
  if (!window.maplibregl) return;
  try {
    const base = ${JSON.stringify(homeMapDefault)};
    const map = new maplibregl.Map({
      container: element,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [base.lng, base.lat], zoom: base.zoom, attributionControl: false,
      pitchWithRotate: false, dragRotate: false, touchPitch: false,
      dragPan: true, doubleClickZoom: true, touchZoomRotate: true, cooperativeGestures: false,
      minZoom: 3, maxZoom: 20,
      ${android ? 'pixelRatio: Math.min(window.devicePixelRatio || 1, 1.75),' : ''}
    });
    map.touchZoomRotate.disableRotation();
    const markerElement = document.createElement('div');
    markerElement.className = 'location';
    const marker = new maplibregl.Marker({ element: markerElement });
    let manual = false;
    let lastRecenter = -1;
    let previousPoint = null;
    map.on('movestart', event => { if (event.originalEvent) manual = true; });
    map.once('load', () => {
      const stylesheet = document.getElementById('map-style');
      const reveal = () => requestAnimationFrame(() => element.classList.add('ready'));
      if (stylesheet.media === 'all') reveal();
      else stylesheet.addEventListener('load', reveal, { once: true });
    });
    map.on('error', event => {
      if (!element.classList.contains('ready')) console.warn('Base map:', event.error?.message);
    });

    updateCamera = ({ point, bottom, recenter, reducedMotion }) => {
      const center = point || base;
      const moved = point?.lat !== previousPoint?.lat || point?.lng !== previousPoint?.lng;
      if (moved) {
        if (point) {
          marker.setLngLat([point.lng, point.lat]);
          if (!previousPoint) marker.addTo(map);
        } else {
          marker.remove();
        }
        previousPoint = point;
      }
      const recentered = lastRecenter !== recenter;
      if (recentered) manual = false;
      lastRecenter = recenter;
      if (!manual && (moved || recentered)) {
        const offset = (175 - (Math.min(bottom, 560) + 30)) / 2;
        map.easeTo({
          center: [center.lng, center.lat], zoom: center.zoom, offset: [0, offset],
          duration: reducedMotion || !element.classList.contains('ready') ? 0 : 700,
        });
      }
    };
    if (latestState) updateCamera(latestState);
  } catch {}
}
</script>
<script async src="${mapLibre}.js" onload="initializeHomeMap()"></script>
</body></html>`;
}
