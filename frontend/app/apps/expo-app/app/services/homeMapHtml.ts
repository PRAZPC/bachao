import { mapMarkerColors, mapTheme } from './mapTheme';
import { mapUserMarkerCss, mapUserMarkerRuntime } from './mapUserMarker';
import { cleanRoute, cleanView, mapRouteStyles, responseMapRoute } from './mapHtml';
import { guardianMapMotion } from './guardianMapMotion';
import { SOS_STATUS_POLL_INTERVAL_MS } from './sosStatusPoller';

export const homeMapDefault = { lat: 27.7154, lng: 85.3123, zoom: 15.8 };
export const homeMapShellReady = 'bachao-home-map-shell-ready';
const mapLibre = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl';

export type TrackingMapState = {
  reference: string;
  point: { lat: number; lng: number } | null;
  guardian: { lat: number; lng: number } | null;
  route: [number, number][];
  vehicle?: 'ambulance';
  stale?: boolean;
  ambulanceImage?: string;
};

export type HomeMapState = {
  point: { lat: number; lng: number } | null;
  bottom: number;
  activity: boolean;
  tracking?: TrackingMapState | null;
  directions?: {
    destination: { lat: number; lng: number };
    route: [number, number][];
  };
  recenter: number;
  reducedMotion: boolean;
};

export function homeMapUpdate(state: HomeMapState) {
  const point = cleanView(state.point ? { ...state.point, zoom: homeMapDefault.zoom } : null);
  const tracking = state.tracking && {
    reference: state.tracking.reference,
    guardian: state.tracking.guardian && cleanView({ ...state.tracking.guardian, zoom: homeMapDefault.zoom }),
    route: cleanRoute(state.tracking.route),
    overlay: responseMapRoute(state.tracking.route, state.tracking.guardian, point, 'incoming'),
    ambulanceImage: state.tracking.ambulanceImage,
    stale: state.tracking.stale,
  };
  const destination = state.directions && cleanView({ ...state.directions.destination, zoom: homeMapDefault.zoom });
  const directions = destination && state.directions
    ? { destination, route: cleanRoute(state.directions.route) }
    : undefined;
  return 'window.updateHomeMap && window.updateHomeMap(' +
    JSON.stringify({ ...state, point, tracking, directions }) + '); true;';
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
#map.ready{opacity:1;pointer-events:auto;background:#F6F2EB}
body.map-ready .fallback{display:none}
body.reduced-motion #map{transition:none}
body.reduced-motion .location::before{animation:none;transform:scale(.8)}
body.activity #map-scene{filter:blur(6px);transform:scale(1.08);pointer-events:none}
body.activity .location,body.activity .map-user{visibility:hidden}
body.has-user-pose:not(.tracking) .location{visibility:hidden}
${mapUserMarkerCss}
body.activity .location::before{animation:none}
.fallback svg{width:100%;height:100%}
body.directions .fallback svg{display:none}
body.directions .fallback::after{content:'Map unavailable';position:absolute;inset:0;display:grid;place-items:center;padding-bottom:30vh;color:#555;font:600 14px system-ui}
.guardian-pin{width:20px;height:20px;border-radius:50%;background:${mapMarkerColors.responder};border:3px solid #fff;box-shadow:0 2px 6px #0003}
.guardian-pin img{display:none}
.guardian-pin[role=button],.location[role=button]{cursor:pointer}
.maplibregl-popup-content{padding:6px 10px;border-radius:16px;color:#131316;font:600 13px system-ui}
.guardian-pin.stale-pin{filter:grayscale(1);opacity:.72}
.guardian-pin.ambulance-pin{width:62px;height:62px;border:0;border-radius:0;background:transparent;box-shadow:none}
.guardian-pin.ambulance-pin img{position:relative;display:block;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 4px 4px #0005)}
.location{width:18px;height:18px;box-sizing:border-box;border:3px solid #fff;border-radius:50%;background:${mapMarkerColors.reporter}}
.location::before{content:'';position:absolute;inset:-22px;border-radius:50%;background:rgba(45,108,255,.18);animation:pulse 2.4s infinite}
@keyframes pulse{from{transform:scale(.4);opacity:1}to{transform:scale(1.5);opacity:0}}
@media(prefers-reduced-motion:reduce){#map{transition:none}.location::before{animation:none;transform:scale(.8)}}
</style>
</head><body>
<div id="map-scene">
<div class="fallback" aria-hidden="true">
<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
<rect width="390" height="844" fill="#F6F2EB"/>
<path d="M-10 640C80 600 140 680 240 650S380 560 410 600V860H-10Z" fill="#A7CFD2"/>
<rect x="236" y="90" width="150" height="130" rx="30" fill="#D8E5D7"/>
<rect x="-20" y="380" width="110" height="90" rx="26" fill="#D8E5D7"/>
<g fill="#E2DACB"><rect x="96" y="136" width="90" height="100" rx="8"/><rect x="210" y="262" width="80" height="196" rx="8"/><rect x="10" y="262" width="62" height="96" rx="8"/><rect x="96" y="486" width="90" height="100" rx="8"/><rect x="316" y="262" width="70" height="196" rx="8"/></g>
<g stroke="#fff" fill="none" stroke-linecap="round"><path d="M-10 250H400M-10 470H400M-10 120H400M80-10V860M300-10V860M195-10V860" stroke-width="12"/><path d="M-10 350L400 300M130-10L260 860" stroke-width="7"/></g>
<path d="M-10 120H400" stroke="#FBE3A6" stroke-width="5" fill="none"/>
</svg></div>
<div id="map" aria-label="Map"></div>
</div>
<script>
${guardianMapMotion}
const element = document.getElementById('map');
let updateCamera;
${mapUserMarkerRuntime}
let latestPose = null;
window.updateUserPose = pose => { latestPose = pose; };
let latestState;
window.updateHomeMap = state => {
  latestState = state;
  document.body.classList.toggle('reduced-motion', state.reducedMotion);
  document.body.classList.toggle('activity', state.activity);
  document.body.classList.toggle('directions', !!state.directions);
  document.body.classList.toggle('tracking', !!state.tracking);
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
    let mapWidth = 0;
    let mapHeight = 0;
    let resizeFrame;
    function resizeMap() {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height || (width === mapWidth && height === mapHeight)) return;
      mapWidth = width;
      mapHeight = height;
      map.resize();
      if (latestState?.directions || latestState?.tracking) updateCamera?.(latestState);
    }
    window.resizeHomeMap = () => {
      if (resizeFrame !== undefined) return;
      resizeFrame = requestAnimationFrame(() => { resizeFrame = undefined; resizeMap(); });
    };
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(window.resizeHomeMap).observe(element);
    }
    window.addEventListener?.('resize', window.resizeHomeMap);
    window.visualViewport?.addEventListener('resize', window.resizeHomeMap);
    const markerElement = document.createElement('div');
    markerElement.className = 'location';
    const marker = new maplibregl.Marker({ element: markerElement });
    let userMarker;
    let liveUserPoint;
    installMapUserMarker((point, node) => {
      const firstFix = !liveUserPoint;
      liveUserPoint = point;
      if (!userMarker) {
        userMarker = new maplibregl.Marker({ element: node });
        userMarker.setLngLat([point.lng, point.lat]);
        userMarker.addTo(map);
      } else {
        userMarker.setLngLat([point.lng, point.lat]);
      }
      if (firstFix && latestState?.tracking) updateCamera?.(latestState);
    }, () => {
      userMarker?.remove();
      userMarker = undefined;
      liveUserPoint = undefined;
      framedLiveUser = false;
    }, showFallback => document.body.classList.toggle('has-user-pose', !showFallback));
    if (latestPose) window.updateUserPose(latestPose);

    const guardianElement = document.createElement('div');
    guardianElement.className = 'guardian-pin';
    guardianElement.setAttribute('aria-label', 'Responder');
    const guardianImage = document.createElement('img');
    guardianImage.alt = '';
    guardianImage.draggable = false;
    guardianElement.appendChild(guardianImage);
    const guardianMarker = new maplibregl.Marker({ element: guardianElement });
    function markerLabel(text, offset) {
      return new maplibregl.Popup({ offset, closeButton: false, focusAfterOpen: false }).setText(text);
    }
    const reportLabel = markerLabel('Reported location', 13);
    guardianMarker.setPopup(markerLabel('Responder', 28));
    guardianElement.setAttribute('role', 'button');
    function setReportMarkerSelectable(selectable) {
      marker.setPopup(selectable ? reportLabel : null);
      if (selectable) {
        markerElement.setAttribute('role', 'button');
        markerElement.setAttribute('aria-label', 'Reported location');
      } else {
        markerElement.removeAttribute('role');
        markerElement.removeAttribute('aria-label');
      }
    }
    let destinationMarker;
    let lastDirectionsFit = '';
    let lastDirectionsRoute;
    let guardianVisible = false;
    let previousGuardian = null;
    let renderedGuardian = null;
    let guardianFrame = null;
    let guardianHeading = null;
    let routeSource;
    let drawnRoute = [];
    let lastRoute = '';
    let lastReport = null;
    let framedTracking = false;
    let framedLiveUser = false;
    let framedRoute = false;
    let previousBottom;
    let manual = false;
    let lastRecenter = -1;
    let previousPoint = null;
    map.on('movestart', event => { if (event.originalEvent) manual = true; });
    map.on('style.load', () => {
      const theme = ${JSON.stringify(mapTheme)};
      for (const [id, [property, color]] of Object.entries(theme)) {
        if (map.getLayer?.(id)) map.setPaintProperty(id, property, color);
      }
    });
    map.once('load', () => {
      const stylesheet = document.getElementById('map-style');
      const reveal = () => requestAnimationFrame(() => {
        resizeMap();
        document.body.classList.toggle('map-ready', true);
        element.classList.add('ready');
      });
      if (stylesheet.media === 'all') reveal();
      else stylesheet.addEventListener('load', reveal, { once: true });
    });
    map.on('error', event => {
      if (!element.classList.contains('ready')) console.warn('Base map:', event.error?.message);
    });

    const routeStyles = ${JSON.stringify(mapRouteStyles)};
    function drawRoute(overlay) {
      if (!routeSource) return;
      const serialized = JSON.stringify(overlay);
      if (serialized === lastRoute) return;
      const data = { type: 'FeatureCollection', features: !overlay || overlay.points.length < 2 ? [] : [{
        type: 'Feature', properties: { tone: overlay.tone },
        geometry: { type: 'LineString', coordinates: overlay.points.map(([lat, lng]) => [lng, lat]) },
      }] };
      routeSource.setData(data);
      lastRoute = serialized;
      drawnRoute = overlay?.tone === 'direction' ? [] : data.features[0]?.geometry.coordinates || [];
    }
    function navigationRoute(points) { return { points, tone: 'navigation' }; }

    map.once('load', () => {
      const id = 'reporter-tracking-route';
      map.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: id + '-casing', source: id, type: 'line', filter: ['==', ['get', 'tone'], 'navigation'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#fff', 'line-width': 9 },
      });
      for (const [tone, style] of Object.entries(routeStyles)) {
        map.addLayer({
          id: id + '-' + tone, source: id, type: 'line', filter: ['==', ['get', 'tone'], tone],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': style.color, 'line-width': style.weight, 'line-opacity': style.opacity,
            ...(tone === 'direction' ? { 'line-dasharray': [2, 2.5] } : {}) },
        });
      }
      routeSource = map.getSource(id);
      drawRoute(latestState?.directions ? navigationRoute(latestState.directions.route) : latestState?.tracking?.overlay);
    });

    function cancelGuardianMotion() {
      if (guardianFrame !== null) cancelAnimationFrame(guardianFrame);
      guardianFrame = null;
    }

    function placeGuardian(point, bearing, smooth = false) {
      renderedGuardian = point;
      guardianMarker.setLngLat(point);
      if (bearing === null) return;
      if (!smooth || guardianHeading === null) guardianHeading = bearing;
      else guardianHeading += (((bearing - guardianHeading) % 360 + 540) % 360 - 180) * 0.36;
      guardianImage.style.transform = 'rotate(' + guardianHeading + 'deg)';
    }

    function moveGuardian(guardian, route, reduce) {
      cancelGuardianMotion();
      const next = [guardian.lng, guardian.lat];
      const heading = route.length >= 2 && mapDistance(route[0], route[1]) > 0.5
        ? markerHeading(route[0], route[1]) : null;
      const journey = !reduce && renderedGuardian ? markerJourney(renderedGuardian, next, drawnRoute) : [next];
      const segments = [];
      let total = 0;
      for (let index = 1; index < journey.length; index++) {
        const start = journey[index - 1];
        const end = journey[index];
        const length = mapDistance(start, end);
        if (length < 0.05) continue;
        segments.push({ start, end, length, offset: total });
        total += length;
      }
      if (!segments.length) {
        placeGuardian(next, heading);
        return;
      }
      let started;
      // Use the time until the next position check. Small corrections can settle sooner.
      const duration = Math.min(${SOS_STATUS_POLL_INTERVAL_MS}, Math.max(300, total * 500));
      function frame(now) {
        started ??= now;
        const progress = Math.min(1, (now - started) / duration);
        const distance = total * progress;
        const segment = segments.find(part => distance <= part.offset + part.length) || segments[segments.length - 1];
        const fraction = Math.max(0, Math.min(1, (distance - segment.offset) / segment.length));
        const bearing = progress === 1 && heading !== null ? heading : markerHeading(segment.start, segment.end);
        placeGuardian(progress === 1 ? next : mapInterpolate(segment.start, segment.end, fraction), bearing, true);
        if (progress === 1) {
          guardianFrame = null;
          drawRoute(latestState?.tracking?.overlay);
        } else {
          guardianFrame = requestAnimationFrame(frame);
        }
      }
      guardianFrame = requestAnimationFrame(frame);
    }

    function updateDirectionsCamera(point, bottom, recenter, reducedMotion, directions) {
      const { destination, route } = directions;
      const end = [destination.lng, destination.lat];
      if (!destinationMarker) {
        manual = false;
        destinationMarker = new maplibregl.Marker({ color: '#D8381E' });
        destinationMarker.setLngLat(end);
        destinationMarker.addTo(map);
      } else {
        destinationMarker.setLngLat(end);
      }
      if (point) {
        marker.setLngLat([point.lng, point.lat]);
        if (!previousPoint) marker.addTo(map);
      } else if (previousPoint) {
        marker.remove();
      }
      previousPoint = point;
      drawRoute(navigationRoute(route));

      if (lastRecenter !== recenter) manual = false;
      lastRecenter = recenter;
      const height = element.clientHeight || 700;
      const width = element.clientWidth || 390;
      const top = Math.min(148, height * 0.24);
      const paddedBottom = Math.min(bottom + 24, height - top - 72);
      const start = route[0];
      const fitKey = JSON.stringify([end, !!point, start, route.length, bottom, width, height, recenter]);
      const projected = point && map.project([point.lng, point.lat]);
      const outside = projected && (projected.x < 36 || projected.x > width - 36 ||
        projected.y < top || projected.y > height - paddedBottom);
      if (manual || (fitKey === lastDirectionsFit && (!outside || (lastDirectionsRoute?.lat === point?.lat && lastDirectionsRoute?.lng === point?.lng)))) return;
      lastDirectionsFit = fitKey;
      lastDirectionsRoute = point;
      const bounds = new maplibregl.LngLatBounds(end, end);
      if (point) bounds.extend([point.lng, point.lat]);
      if (liveUserPoint) bounds.extend([liveUserPoint.lng, liveUserPoint.lat]);
      for (const [lat, lng] of route) bounds.extend([lng, lat]);
      map.fitBounds(bounds, {
        padding: { top, left: 36, right: 36, bottom: paddedBottom },
        maxZoom: 16.8, duration: reducedMotion || !element.classList.contains('ready') ? 0 : 550,
      });
    }

    updateCamera = ({ point, bottom, recenter, reducedMotion, tracking, directions }) => {
      if (directions) {
        if (lastReport !== null) {
          setReportMarkerSelectable(false);
          lastReport = null;
        }
        updateDirectionsCamera(point, bottom, recenter, reducedMotion, directions);
        return;
      }
      const directionsEnded = !!destinationMarker;
      if (destinationMarker) {
        destinationMarker.remove();
        destinationMarker = undefined;
        lastDirectionsFit = '';
        manual = false;
      }
      const report = tracking?.reference ?? null;
      const trackingChanged = report !== lastReport;
      if (trackingChanged) {
        setReportMarkerSelectable(!!report);
        framedTracking = false;
        framedLiveUser = false;
        framedRoute = false;
        cancelGuardianMotion();
        previousGuardian = null;
        renderedGuardian = null;
        guardianHeading = null;
      }
      lastReport = report;
      const guardian = tracking?.guardian ?? null;
      const stale = !!tracking?.stale;
      const route = tracking?.route || [];
      const image = tracking?.ambulanceImage;
      if (image && guardianImage.getAttribute('src') !== image) guardianImage.setAttribute('src', image);
      guardianElement.classList.toggle('ambulance-pin', !!image);
      guardianElement.classList.toggle('stale-pin', stale);
      const guardianMoved = guardian?.lat !== previousGuardian?.lat || guardian?.lng !== previousGuardian?.lng;
      if (guardian && (guardianMoved || ((reducedMotion || stale) && guardianFrame !== null))) {
        moveGuardian(guardian, route.map(([lat, lng]) => [lng, lat]), reducedMotion || stale);
        if (!guardianVisible) guardianMarker.addTo(map);
        guardianVisible = true;
      } else if (!guardian && guardianVisible) {
        cancelGuardianMotion();
        guardianMarker.remove();
        guardianVisible = false;
        renderedGuardian = null;
        guardianHeading = null;
      }
      previousGuardian = guardian;
      if (guardianFrame === null || !tracking?.overlay || tracking.overlay.tone === 'direction') drawRoute(tracking?.overlay);
      const firstPoint = !!point && !previousPoint;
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
      if (recentered || trackingChanged) manual = false;
      lastRecenter = recenter;
      const hasRoute = route.length >= 2;
      const device = tracking && liveUserPoint;
      const distinctDevice = device && point &&
        (Math.abs(device.lat - point.lat) > 0.00005 || Math.abs(device.lng - point.lng) > 0.00005);
      const secondPoint = guardian || (distinctDevice ? device : null);
      if (!manual && point && secondPoint) {
        const availableHeight = element.clientHeight || 700;
        const availableWidth = element.clientWidth || 390;
        const sides = Math.min(48, availableWidth * 0.16);
        const top = Math.min(148, availableHeight * 0.24);
        const paddedBottom = Math.min(bottom + 35, availableHeight - top - 72);
        const outside = framedTracking && (guardianMoved || bottom !== previousBottom) &&
          [guardian, device].filter(Boolean).some(marker => {
            const projected = map.project([marker.lng, marker.lat]);
            return projected.x < sides || projected.x > availableWidth - sides
              || projected.y < top || projected.y > availableHeight - paddedBottom;
          });
        if (!framedTracking || (hasRoute && !framedRoute) || (distinctDevice && !framedLiveUser) ||
          recentered || outside) {
          framedTracking = true;
          framedRoute = hasRoute;
          framedLiveUser = !!device;
          const bounds = new maplibregl.LngLatBounds([point.lng, point.lat], [secondPoint.lng, secondPoint.lat]);
          if (device) bounds.extend([device.lng, device.lat]);
          for (const [lat, lng] of route) bounds.extend([lng, lat]);
          map.fitBounds(bounds, {
            padding: { top, left: sides, right: sides, bottom: paddedBottom },
            maxZoom: 16.5, duration: reducedMotion || !element.classList.contains('ready') ? 0 : 550,
          });
        }
      } else if (!manual && point && (firstPoint || recentered || trackingChanged || directionsEnded)) {
        const offset = (175 - (Math.min(bottom, 560) + 30)) / 2;
        map.easeTo({
          center: [point.lng, point.lat], zoom: point.zoom, offset: [0, offset],
          duration: reducedMotion || !element.classList.contains('ready') ? 0 : 700,
        });
      }
      previousBottom = bottom;
    };
    if (latestState) updateCamera(latestState);
  } catch {}
}
</script>
<script async src="${mapLibre}.js" onload="initializeHomeMap()"></script>
</body></html>`;
}
