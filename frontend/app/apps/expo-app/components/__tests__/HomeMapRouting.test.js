import { runInNewContext } from 'node:vm';
import { buildHomeMapHtml, homeMapUpdate } from '../../app/services/homeMapHtml';
import { mapUserPoseScript } from '../../app/services/mapUserMarker';
import { SOS_STATUS_POLL_INTERVAL_MS } from '../../app/services/sosStatusPoller';

function makeElement() {
  const attributes = new Map();
  const classes = new Set();
  const children = [];
  return {
    attributes, classes, children, style: { setProperty: jest.fn() },
    appendChild: child => children.push(child),
    classList: { toggle: (name, visible) => visible ? classes.add(name) : classes.delete(name) },
    getAttribute: name => attributes.get(name),
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: name => attributes.delete(name),
  };
}

function mapHarness() {
  const markers = [];
  const frames = new Map();
  let frameId = 0;
  const events = {};
  const layers = [];
  const element = { classList: { add: jest.fn(), contains: () => true }, clientHeight: 844, clientWidth: 390 };
  let source;
  const map = {
    touchZoomRotate: { disableRotation: jest.fn() },
    once(type, callback) {
      (events[type] ||= []).push(callback);
    },
    on(type, callback) {
      (events[type] ||= []).push(callback);
    },
    getSource: () => source,
    getLayer: id => ['water', 'road_trunk_primary', 'building'].includes(id),
    setPaintProperty: jest.fn(),
    addSource: () => { source = { setData: jest.fn() }; },
    addLayer: layer => layers.push(layer),
    // Even after the style's load event, individual map tiles can be busy.
    isStyleLoaded: () => false,
    resize: jest.fn(),
    easeTo: jest.fn(),
    fitBounds: jest.fn(),
    project: jest.fn(() => ({ x: 195, y: 195 })),
  };
  class Marker {
    constructor({ element }) {
      this.element = element;
      this.setLngLat = jest.fn();
      this.setPopup = jest.fn();
      this.remove = jest.fn();
      markers.push(this);
    }
    addTo() {}
  }
  class Popup {
    setText(text) {
      this.text = text;
      return this;
    }
  }
  class Bounds {
    constructor(start, end) { this.points = [start, end]; }
    extend(point) { this.points.push(point); }
  }
  const window = { maplibregl: { Map: function () { return map; }, Marker, Popup, LngLatBounds: Bounds } };
  window.parent = window;
  const document = {
    getElementById: id => id === 'map' ? element : { media: 'all' },
    createElement: makeElement,
    body: { classList: { toggle: jest.fn() } },
  };
  const context = {
    window, document, maplibregl: window.maplibregl,
    requestAnimationFrame(callback) {
      frames.set(++frameId, callback);
      return frameId;
    },
    cancelAnimationFrame: id => frames.delete(id),
  };
  const scripts = [...buildHomeMapHtml(true).matchAll(/<script>([\s\S]*?)<\/script>/g)];
  runInNewContext(scripts[0][1] + '\ninitializeHomeMap();', context);
  return {
    map, layers, markers, body: document.body,
    resize: (width, height) => {
      element.clientWidth = width;
      element.clientHeight = height;
      window.resizeHomeMap();
    },
    frame(now) {
      for (const [id, callback] of [...frames]) {
        if (frames.delete(id)) callback(now);
      }
    },
    styleLoad: () => events['style.load'].forEach(callback => callback()),
    load: () => events.load.forEach(callback => callback()),
    drag: () => events.movestart.forEach(callback => callback({ originalEvent: {} })),
    update: state => runInNewContext(homeMapUpdate(state), context),
    updatePose: pose => runInNewContext(mapUserPoseScript(pose), context),
    data: () => JSON.parse(JSON.stringify(source.setData.mock.calls.at(-1)[0])),
  };
}

const report = { lat: 52.52, lng: 13.42 };
const guardian = { lat: 52.53, lng: 13.39 };
const route = [[52.53, 13.39], [52.55, 13.41], [52.52, 13.42]];
const state = {
  point: report, bottom: 420, activity: false, recenter: 0, reducedMotion: true,
  tracking: { reference: 'sample', point: report, guardian, route },
};

test('tracking labels the two report markers while the regular Home location stays passive', () => {
  const harness = mapHarness();
  harness.load();
  harness.update(state);
  const [reportMarker, guardianMarker] = harness.markers;
  expect(reportMarker.setPopup).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'Reported location' }));
  expect(guardianMarker.setPopup).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'Responder' }));
  expect(reportMarker.element.getAttribute('role')).toBe('button');

  harness.update({ ...state, tracking: null });
  expect(reportMarker.setPopup).toHaveBeenLastCalledWith(null);
  expect(reportMarker.element.getAttribute('role')).toBeUndefined();
});

test('draws the queued road geometry on load and replaces it while tiles are busy', () => {
  const harness = mapHarness();
  harness.update(state);
  expect(harness.layers).toHaveLength(0);
  harness.load();
  expect(harness.layers.map(layer => layer.id)).toEqual([
    'reporter-tracking-route-casing',
    'reporter-tracking-route-navigation',
    'reporter-tracking-route-incoming',
    'reporter-tracking-route-direction',
  ]);
  expect(harness.data().features[0].properties.tone).toBe('incoming');
  expect(harness.data().features[0].geometry.coordinates).toEqual([
    [13.39, 52.53], [13.41, 52.55], [13.42, 52.52],
  ]);
  expect(harness.map.fitBounds.mock.calls[0][0].points).toContainEqual([13.41, 52.55]);

  harness.drag();
  harness.update({ ...state, tracking: { ...state.tracking, route: [[52.54, 13.4], [52.52, 13.42]] } });
  expect(harness.data().features[0].geometry.coordinates).toEqual([[13.4, 52.54], [13.42, 52.52]]);
  expect(harness.map.fitBounds).toHaveBeenCalledTimes(1);

  harness.update({ ...state, tracking: null });
  expect(harness.data().features).toEqual([]);
});

test('draws a direction hint while both participants are visible and clears it when one disappears', () => {
  const harness = mapHarness();
  harness.load();
  const tracking = { ...state.tracking, route: [] };
  harness.update({ ...state, tracking });
  expect(harness.data().features[0]).toMatchObject({
    properties: { tone: 'direction' },
    geometry: { coordinates: [[13.39, 52.53], [13.42, 52.52]] },
  });
  harness.update({ ...state, tracking: { ...tracking, guardian: null } });
  expect(harness.data().features).toEqual([]);
});

test('frames the whole road the first time a route arrives after the guardian marker', () => {
  const harness = mapHarness();
  harness.load();
  harness.update({ ...state, tracking: { ...state.tracking, route: [] } });
  harness.update(state);
  expect(harness.map.fitBounds).toHaveBeenCalledTimes(2);
  expect(harness.map.fitBounds.mock.calls[1][0].points).toContainEqual([13.41, 52.55]);
});

test('moves the ambulance along the road between confirmed positions and stops at the latest update', () => {
  const harness = mapHarness();
  const ambulanceImage = 'data:image/webp;base64,test';
  const ambulanceState = {
    ...state, reducedMotion: false,
    tracking: { ...state.tracking, ambulanceImage },
  };
  harness.load();
  harness.update(ambulanceState);
  const marker = harness.markers[1];
  const image = marker.element.children[0];
  expect(marker.element.classes.has('ambulance-pin')).toBe(true);
  expect(image.getAttribute('src')).toBe(ambulanceImage);
  expect(marker.setLngLat).toHaveBeenLastCalledWith([13.39, 52.53]);

  harness.update({
    ...ambulanceState,
    tracking: { ...ambulanceState.tracking, guardian: { lat: 52.55, lng: 13.41 }, route: route.slice(1) },
  });
  expect(marker.setLngLat).toHaveBeenCalledTimes(1);
  harness.frame(0);
  harness.frame(SOS_STATUS_POLL_INTERVAL_MS / 2);
  const [lng, lat] = marker.setLngLat.mock.calls.at(-1)[0];
  expect(lng).toBeCloseTo(13.4, 5);
  expect(lat).toBeCloseTo(52.54, 5);
  expect(image.style.transform).toMatch(/^rotate\(/);
  expect(harness.data().features[0].geometry.coordinates[0]).toEqual([13.39, 52.53]);

  harness.frame(SOS_STATUS_POLL_INTERVAL_MS);
  expect(marker.setLngLat).toHaveBeenLastCalledWith([13.41, 52.55]);
  expect(harness.data().features[0].geometry.coordinates).toEqual([[13.41, 52.55], [13.42, 52.52]]);
  const lastUpdate = marker.setLngLat.mock.calls.length;
  harness.frame(SOS_STATUS_POLL_INTERVAL_MS * 2);
  expect(marker.setLngLat).toHaveBeenCalledTimes(lastUpdate);

  harness.update({ ...state, tracking: null });
  expect(marker.remove).toHaveBeenCalledTimes(1);
  expect(harness.data().features).toEqual([]);
});

test('keeps a moving guardian above the measured sheet until the user pans', () => {
  const harness = mapHarness();
  harness.load();
  harness.update(state);
  const tallerSheet = { ...state, bottom: 480 };
  harness.map.project.mockReturnValue({ x: 195, y: 420 });
  harness.update(tallerSheet);
  expect(harness.map.fitBounds).toHaveBeenCalledTimes(2);
  expect(harness.map.fitBounds.mock.calls[1][1].padding.bottom).toBe(515);

  harness.drag();
  harness.update({
    ...tallerSheet,
    tracking: { ...state.tracking, guardian: { lat: 52.55, lng: 13.41 }, route: route.slice(1) },
  });
  expect(harness.map.fitBounds).toHaveBeenCalledTimes(2);
});

test('shows a service destination without a location fix and draws only the returned route', () => {
  const harness = mapHarness();
  const destination = { lat: 27.7154, lng: 85.3123 };
  const origin = { lat: 27.714, lng: 85.31 };
  const directions = { destination, route: [] };
  const view = { point: null, bottom: 320, activity: false, recenter: 0, reducedMotion: true, directions };

  harness.update(view);
  harness.load();
  expect(harness.markers[2].setLngLat).toHaveBeenLastCalledWith([85.3123, 27.7154]);
  expect(harness.data().features).toEqual([]);

  harness.update({
    ...view, point: origin,
    directions: { destination, route: [[27.714, 85.31], [27.715, 85.311], [27.7154, 85.3123]] },
  });
  expect(harness.markers[0].setLngLat).toHaveBeenLastCalledWith([85.31, 27.714]);
  expect(harness.data().features[0].geometry.coordinates).toEqual([
    [85.31, 27.714], [85.311, 27.715], [85.3123, 27.7154],
  ]);
});

test('leaving Directions clears its pin and route and returning reframes the same destination', () => {
  const harness = mapHarness();
  harness.load();
  const home = { ...state, tracking: null };
  const directions = { ...home, directions: { destination: guardian, route } };
  harness.update(directions);
  const endPin = harness.markers[2];
  expect(endPin.setLngLat).toHaveBeenCalledWith([guardian.lng, guardian.lat]);
  harness.drag();
  harness.update(home);
  expect(endPin.remove).toHaveBeenCalledTimes(1);
  expect(harness.data().features).toEqual([]);
  expect(harness.map.easeTo).toHaveBeenCalledWith(expect.objectContaining({ center: [report.lng, report.lat] }));
  harness.update(directions);
  expect(harness.map.fitBounds).toHaveBeenCalledTimes(2);
});


test('compass wraps across north and updates the device marker without moving the camera or route', () => {
  const harness = mapHarness();
  harness.update(state);
  harness.load();
  const originalRoute = harness.data();
  const device = { lat: 52.522, lng: 13.421 };

  harness.updatePose({ point: device, heading: 359 });
  const cameraCalls = harness.map.fitBounds.mock.calls.length + harness.map.easeTo.mock.calls.length;
  const marker = harness.markers.at(-1);
  expect(marker).not.toBe(harness.markers[0]);
  expect(marker.setLngLat).toHaveBeenCalledWith([device.lng, device.lat]);
  expect(marker.element.classes.has('has-heading')).toBe(true);
  harness.updatePose({ point: device, heading: 1 });
  expect(marker.element.style.setProperty).toHaveBeenLastCalledWith('--heading', '361deg');
  expect(marker.setLngLat).toHaveBeenCalledTimes(1);

  harness.updatePose({ point: device, heading: null });
  expect(marker.element.classes.has('has-heading')).toBe(false);
  harness.updatePose(null);
  expect(marker.remove).toHaveBeenCalledTimes(1);
  expect(harness.data()).toEqual(originalRoute);
  expect(harness.map.fitBounds.mock.calls.length + harness.map.easeTo.mock.calls.length).toBe(cameraCalls);
});

test('the warm palette updates existing basemap layers and leaves the active route distinct', () => {
  const harness = mapHarness();
  harness.update(state);
  harness.styleLoad();
  expect(harness.map.setPaintProperty).toHaveBeenCalledWith('water', 'fill-color', '#A7CFD2');
  expect(harness.map.setPaintProperty).toHaveBeenCalledWith('road_trunk_primary', 'line-color', '#F5DDB6');
  expect(harness.map.setPaintProperty).toHaveBeenCalledWith('building', 'fill-color', '#DDD5C9');
  expect(harness.layers).toHaveLength(0);
  harness.load();
  const navigation = harness.layers.find(layer => layer.id.endsWith('-navigation'));
  const incoming = harness.layers.find(layer => layer.id.endsWith('-incoming'));
  expect(navigation.paint['line-color']).toBe('#1F5FE0');
  expect(incoming.paint['line-width']).toBeLessThan(navigation.paint['line-width']);
  expect(harness.layers.find(layer => layer.id.endsWith('-direction')).paint['line-dasharray']).toEqual([2, 2.5]);
});


test('opening Directions keeps a live heading and frames the device clear of the toolbar', () => {
  const harness = mapHarness();
  harness.load();
  const location = { lat: 27.716, lng: 85.314 };
  const origin = { lat: 27.715, lng: 85.313 };
  const destination = { lat: 27.717, lng: 85.312 };
  const view = { point: origin, bottom: 320, activity: false, recenter: 0, reducedMotion: true };

  harness.update({ ...view, activity: true });
  harness.updatePose({ point: location, heading: 116 });
  const marker = harness.markers.at(-1);

  harness.update({ ...view, directions: { destination, route: [] } });
  const [bounds, options] = harness.map.fitBounds.mock.calls.at(-1);
  expect(bounds.points).toContainEqual([location.lng, location.lat]);
  expect(options.padding.top).toBe(148);
  expect(marker.remove).not.toHaveBeenCalled();
  expect(marker.element.classes.has('has-heading')).toBe(true);
});


test('tracking frames the device with the report and responder and respects manual panning', () => {
  const harness = mapHarness();
  harness.load();
  harness.update(state);
  const device = { lat: 52.514, lng: 13.431 };
  const later = { lat: 52.51, lng: 13.44 };
  harness.updatePose({ point: device, heading: 24 });
  expect(harness.map.fitBounds.mock.calls.at(-1)[0].points)
    .toContainEqual([device.lng, device.lat]);

  harness.drag();
  const before = harness.map.fitBounds.mock.calls.length;
  harness.updatePose({ point: later, heading: 35 });
  harness.update({ ...state, bottom: 460 });
  expect(harness.map.fitBounds).toHaveBeenCalledTimes(before);

  harness.update({ ...state, bottom: 460, recenter: 1 });
  expect(harness.map.fitBounds.mock.calls.at(-1)[0].points)
    .toContainEqual([later.lng, later.lat]);
});


test('the live map hides its fallback and resizes without moving the camera', () => {
  const harness = mapHarness();
  harness.update(state);
  harness.load();
  harness.frame(0);
  expect(harness.body.classList.toggle).toHaveBeenCalledWith('map-ready', true);
  const before = harness.map.fitBounds.mock.calls.length;
  harness.resize(390, 500);
  harness.frame(16);
  harness.resize(390, 844);
  harness.frame(32);
  harness.resize(390, 844);
  harness.frame(48);
  expect(harness.map.resize).toHaveBeenCalledTimes(3);
  expect(harness.map.fitBounds).toHaveBeenCalledTimes(before);
});


test('keeps the map camera steady as the device moves or loses a fix', () => {
  const harness = mapHarness();
  harness.load();
  const home = { ...state, tracking: null };
  harness.update(home);
  harness.update({ ...home, point: { ...report, lat: report.lat + 0.0001 } });
  harness.update({ ...home, point: null });
  expect(harness.map.easeTo).toHaveBeenCalledTimes(1);
  expect(harness.map.easeTo.mock.calls[0][0].center).toEqual([report.lng, report.lat]);
});

test('does not reframe directions when only the origin jitters inside the viewport', () => {
  const harness = mapHarness();
  harness.load();
  const directions = { ...state, tracking: null, directions: { destination: guardian, route } };
  harness.update(directions);
  harness.update({ ...directions, point: { ...report, lat: report.lat + 0.00005 } });
  expect(harness.map.fitBounds).toHaveBeenCalledTimes(1);
});
