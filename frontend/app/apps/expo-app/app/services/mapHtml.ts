import { mapMarkerColors } from './mapTheme';
import { mapUserMarkerCss, mapUserMarkerRuntime } from './mapUserMarker';
// Builds the page that draws the incident map (Leaflet) and the small helpers around it.
// No React Native imports, so it can be tested on its own.

export type MapPinKind = 'incident' | 'me' | 'guardian';

export interface MapPin {
  id: string;
  lat: number;
  lng: number;
  kind: MapPinKind;
  title?: string;
}

const KINDS: readonly string[] = ['incident', 'me', 'guardian'];
const LEAFLET_CSS_HASH = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
const LEAFLET_JS_HASH = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

/** Keeps only pins with a usable id, kind and position, so a bad value never reaches the page. */
export function cleanPins(pins: readonly MapPin[] | null | undefined): MapPin[] {
  const out: MapPin[] = [];
  for (const p of pins ?? []) {
    if (!p || typeof p.id !== 'string' || p.id === '') continue;
    if (!KINDS.includes(p.kind)) continue;
    if (typeof p.lat !== 'number' || typeof p.lng !== 'number') continue;
    if (!isFinite(p.lat) || !isFinite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) continue;
    out.push({ id: p.id, lat: p.lat, lng: p.lng, kind: p.kind, title: typeof p.title === 'string' ? p.title.slice(0, 80) : '' });
  }
  return out;
}

/** The incident pin, plus the viewer's own pin when their position is known. */
export function incidentPins(
  latitude: number,
  longitude: number,
  title: string,
  me: { lat: number; lng: number } | null,
): MapPin[] {
  const pins: MapPin[] = [{ id: 'incident', kind: 'incident', lat: latitude, lng: longitude, title }];
  if (me) pins.push({ id: 'me', kind: 'me', lat: me.lat, lng: me.lng, title: 'You' });
  return pins;
}

function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** Script to run inside the page to move the pins (the page already holds the first set). */
export function pinsUpdateScript(pins: readonly MapPin[] | null | undefined): string {
  return 'if (window.__setPins) { window.__setPins(' + safeJson(cleanPins(pins)) + '); } true;';
}

export interface MapView {
  lat: number;
  lng: number;
  zoom: number;
  token?: number; // change it to move the map to the same place again
}

/** A usable centre and a whole-number zoom (1 to 19), or null. */
export function cleanView(view: MapView | null | undefined): MapView | null {
  if (!view || typeof view.lat !== 'number' || typeof view.lng !== 'number' || typeof view.zoom !== 'number') return null;
  if (!isFinite(view.lat) || !isFinite(view.lng) || !isFinite(view.zoom)) return null;
  if (Math.abs(view.lat) > 90 || Math.abs(view.lng) > 180) return null;
  const zoom = Math.max(1, Math.min(19, Math.round(view.zoom)));
  return { lat: view.lat, lng: view.lng, zoom, ...(Number.isFinite(view.token) ? { token: view.token } : {}) };
}

/** Script to run inside the page to move the map centre and zoom. */
export function viewUpdateScript(view: MapView | null | undefined): string {
  const v = cleanView(view);
  if (!v) return 'true;';
  return 'if (window.__setView) { window.__setView(' + v.lat + ',' + v.lng + ',' + v.zoom + ',' + (v.token ?? 'undefined') + '); } true;';
}

/** A road path as [lat, lng] pairs: bad points are dropped and a long path is thinned to at most 300 points. */
export function cleanRoute(points: unknown): [number, number][] {
  if (!Array.isArray(points)) return [];
  const out: [number, number][] = [];
  for (const p of points) {
    if (!Array.isArray(p) || p.length < 2) continue;
    const lat = p[0];
    const lng = p[1];
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    out.push([lat, lng]);
  }
  if (out.length <= 300) return out;
  const step = Math.ceil(out.length / 299);
  const thin = out.filter((_, i) => i % step === 0);
  if (thin[thin.length - 1] !== out[out.length - 1]) thin.push(out[out.length - 1]);
  return thin;
}

export type MapRoute = { points: [number, number][]; tone: 'navigation' | 'incoming' | 'direction' };

export const mapRouteStyles = {
  navigation: { color: '#1F5FE0', weight: 5, opacity: 0.9 },
  incoming: { color: '#41679F', weight: 3, opacity: 0.65 },
  direction: { color: '#59677B', weight: 2.5, opacity: 0.7 },
} as const;

type RouteEndpoint = { lat: number; lng: number };

export function responseMapRoute(points: unknown, from: RouteEndpoint | null | undefined,
  to: RouteEndpoint | null | undefined, tone: 'navigation' | 'incoming'): MapRoute | null {
  if (!from || !to) return null;
  const endpoints = cleanRoute([[from.lat, from.lng], [to.lat, to.lng]]);
  if (endpoints.length < 2 || (from.lat === to.lat && from.lng === to.lng)) return null;
  const road = cleanRoute(points);
  return road.length >= 2 ? { points: road, tone } : { points: endpoints, tone: 'direction' };
}

export function incidentMapRoute(pins: MapPin[], points: unknown): MapRoute | null {
  const valid = cleanPins(pins);
  const incident = valid.find(pin => pin.kind === 'incident');
  const responder = valid.find(pin => pin.kind === 'guardian');
  const viewer = valid.find(pin => pin.kind === 'me');
  return responseMapRoute(points, responder ?? viewer, incident, responder ? 'incoming' : 'navigation');
}

export function routeUpdateScript(route: MapRoute | null): string {
  return 'if (window.__setRoute) { window.__setRoute(' + safeJson(route) + '); } true;';
}

const PAGE_SCRIPT = `// MAP-BEGIN
var map = null;
var markers = {};
var manualFraming = false;
var currentPins = [];
var currentView = INITIAL_VIEW;
var recenter = document.getElementById('recenter');
function pauseFollowing() {
  manualFraming = true;
  recenter.hidden = !currentView && currentPins.length === 0;
}
function resumeFollowing() {
  manualFraming = false;
  recenter.hidden = true;
}
function fitRoute(bounds) {
  map.fitBounds(bounds, { paddingTopLeft: [32, 40], paddingBottomRight: [32, Math.min(250, box.clientHeight * 0.35)], maxZoom: 16 });
}
function showCurrentArea() {
  resumeFollowing();
  if (routeLine) {
    fitRoute(routeLine.getBounds());
  } else if (currentPins.length > 1) {
    map.fitBounds(L.latLngBounds(currentPins), { padding: [40, 40], maxZoom: 16 });
  } else if (currentView) {
    map.setView([currentView.lat, currentView.lng], currentView.zoom);
  } else if (currentPins.length === 1) {
    map.setView(currentPins[0], 15);
  }
}
function updateMarkerTitle(marker, title) {
  var popup = marker.getPopup();
  if (!title) {
    if (popup) marker.unbindPopup();
    return;
  }
  if (popup && popup.getContent().textContent === title) return;
  var label = document.createElement('span');
  label.textContent = title;
  if (popup) marker.setPopupContent(label);
  else marker.bindPopup(label, { autoPan: false });
}
${mapUserMarkerRuntime}
var COLORS = { incident: '${mapMarkerColors.reporter}', me: '${mapMarkerColors.responder}', guardian: '${mapMarkerColors.responder}' };
function pinIcon(kind) {
  var c = COLORS[kind] || COLORS.incident;
  return L.divIcon({ className: '', html: '<div class="pin-' + kind + '" style="width:18px;height:18px;border-radius:50%;background:' + c + ';border:3px solid #fff;box-shadow:0 0 6px rgba(0,0,0,0.5)"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
}
window.__setPins = function (pins) {
  if (!map) { return; }
  try {
    var seen = {};
    var pts = [];
    var changed = false;
    pins.forEach(function (p) {
      seen[p.id] = true;
      pts.push([p.lat, p.lng]);
      var m = markers[p.id];
      if (m) {
        m.setLatLng([p.lat, p.lng]);
      } else {
        m = markers[p.id] = L.marker([p.lat, p.lng], { icon: pinIcon(p.kind), title: p.title || '' }).addTo(map);
        changed = true;
      }
      updateMarkerTitle(m, p.title);
    });
    Object.keys(markers).forEach(function (id) {
      if (!seen[id]) { map.removeLayer(markers[id]); delete markers[id]; changed = true; }
    });
    currentPins = pts;
    if (manualFraming) {
      recenter.hidden = !currentView && pts.length === 0;
      return;
    }
    if (pts.length === 1) {
      if (changed) { map.setView(pts[0], 15); }
    } else if (pts.length > 1) {
      var b = L.latLngBounds(pts);
      if (changed || !map.getBounds().contains(b)) { map.fitBounds(b, { padding: [40, 40], maxZoom: 16 }); }
    }
  } catch (e) { }
};
window.__setView = function (lat, lng, zoom, token) {
  if (!map) { return; }
  if (token !== currentView?.token) resumeFollowing();
  currentView = { lat: lat, lng: lng, zoom: zoom, token: token };
  if (!manualFraming) map.setView([lat, lng], zoom);
};
var routeLine = null;
var routeTone = null;
var routeStyles = ${safeJson(mapRouteStyles)};
var routeNote = document.getElementById('route-note');
window.__setRoute = function (route) {
  if (!map) { return; }
  try {
    routeNote.hidden = route?.tone !== 'direction';
    if (routeLine && (!route || route.tone !== routeTone)) {
      map.removeLayer(routeLine);
      routeLine = null;
    }
    if (!route) { routeTone = null; return; }
    if (routeLine) routeLine.setLatLngs(route.points);
    else {
      routeLine = L.polyline(route.points, {
        ...routeStyles[route.tone], interactive: false,
        dashArray: route.tone === 'direction' ? '5 7' : null,
      }).addTo(map);
      var bounds = routeLine.getBounds();
      if (!manualFraming && !map.getBounds().contains(bounds)) fitRoute(bounds);
    }
    routeTone = route.tone;
  } catch (e) { }
};
var box = document.getElementById('map');
if (typeof L === 'undefined') {
  if (box) { box.textContent = 'The map could not load (no internet?).'; }
} else {
  try {
    map = L.map('map', { zoomControl: !INITIAL_VIEW });
    map.setView(INITIAL.length ? [INITIAL[0].lat, INITIAL[0].lng] : [27.7172, 85.324], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    var userMarker;
    installMapUserMarker(function (point, node) {
      if (!userMarker) {
        userMarker = L.marker([point.lat, point.lng], {interactive: false, keyboard: false, zIndexOffset: 500,
          icon: L.divIcon({ className: '', html: node, iconSize: [32, 32], iconAnchor: [16, 16] })}).addTo(map);
      } else {
        userMarker.setLatLng([point.lat, point.lng]);
      }
    }, function () {
      if (userMarker) map.removeLayer(userMarker);
      userMarker = null;
    }, function (showFallback) {
      document.body.classList.toggle('has-user-pose', !showFallback);
    });
    window.__setPins(INITIAL);
    if (INITIAL_VIEW) { map.setView([INITIAL_VIEW.lat, INITIAL_VIEW.lng], INITIAL_VIEW.zoom); }
    map.on('dragstart boxzoomstart', pauseFollowing);
    box.addEventListener('wheel', pauseFollowing, { passive: true });
    box.addEventListener('touchstart', function (event) {
      if (event.touches.length > 1) pauseFollowing();
    }, { passive: true });
    box.addEventListener('dblclick', pauseFollowing);
    box.addEventListener('click', function (event) {
      if (event.target.closest?.('.leaflet-control-zoom')) pauseFollowing();
    });
    box.addEventListener('keydown', function (event) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', '+', '-', '='].includes(event.key)) pauseFollowing();
    });
    recenter.addEventListener('click', showCurrentArea);
    var resizeFrame;
    function scheduleResize() {
      if (resizeFrame !== undefined) return;
      resizeFrame = requestAnimationFrame(function () {
        resizeFrame = undefined;
        map.invalidateSize({ pan: false, debounceMoveend: true });
      });
    }
    if (typeof ResizeObserver === 'function') new ResizeObserver(scheduleResize).observe(box);
    window.addEventListener('resize', scheduleResize);
    scheduleResize();
  } catch (e) {
    map = null;
    if (box) { box.textContent = 'The map could not be shown.'; }
  }
}
// MAP-END`;

/** The whole page. Built once from the first pins; later changes go in through pinsUpdateScript. */
export function buildMapHtml(pins: readonly MapPin[] | null | undefined, view?: MapView | null): string {
  return [
    '<!DOCTYPE html>',
    '<html><head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="' + LEAFLET_CSS_HASH + '" crossorigin=""/>',
    '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="' + LEAFLET_JS_HASH + '" crossorigin=""></script>',
    '<style>html,body,#map{margin:0;padding:0;width:100%;height:100%}body{font:13px sans-serif;color:#555}#map{background:#F6F2EB}.leaflet-tile-pane{filter:saturate(.8) sepia(.08)}.leaflet-control-attribution{font-size:10px}#route-note{position:absolute;z-index:600;top:42px;left:12px;padding:5px 8px;border-radius:12px;background:#fff;color:#414958;pointer-events:none}#recenter{position:absolute;right:10px;top:10px;z-index:650;min-height:44px;padding:0 12px;border:1px solid #ddd;border-radius:22px;background:#fff;color:#131316;font:600 13px sans-serif}.has-user-pose .pin-me{visibility:hidden}body{--map-user-color:' + mapMarkerColors.responder + '}' + mapUserMarkerCss + '</style>',
    '</head><body><div id="map"></div><button id="recenter" type="button" hidden>Recenter map</button><div id="route-note" role="status" hidden>Direction only · no road route</div>',
    '<script>',
    'var INITIAL = ' + safeJson(cleanPins(pins)) + ';',
    'var INITIAL_VIEW = ' + safeJson(cleanView(view)) + ';',
    PAGE_SCRIPT,
    '</script></body></html>',
  ].join('\n');
}
