import { runInNewContext } from 'node:vm';
import { buildHomeMapHtml, homeMapUpdate } from '../../app/services/homeMapHtml';

function mapHarness() {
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
    addSource: () => { source = { setData: jest.fn() }; },
    addLayer: layer => layers.push(layer),
    // Even after the style's load event, individual map tiles can be busy.
    isStyleLoaded: () => false,
    easeTo: jest.fn(),
    fitBounds: jest.fn(),
  };
  class Marker {
    setLngLat() { return this; }
    addTo() {}
    remove() {}
  }
  class Bounds {
    constructor(start, end) { this.points = [start, end]; }
    extend(point) { this.points.push(point); }
  }
  const window = { maplibregl: { Map: function () { return map; }, Marker, LngLatBounds: Bounds } };
  window.parent = window;
  const document = {
    getElementById: id => id === 'map' ? element : { media: 'all' },
    createElement: () => ({}),
    body: { classList: { toggle: jest.fn() } },
  };
  const context = { window, document, maplibregl: window.maplibregl, requestAnimationFrame: callback => callback() };
  const scripts = [...buildHomeMapHtml(true).matchAll(/<script>([\s\S]*?)<\/script>/g)];
  runInNewContext(scripts[0][1] + '\ninitializeHomeMap();', context);
  return {
    map, layers,
    load: () => events.load.forEach(callback => callback()),
    drag: () => events.movestart.forEach(callback => callback({ originalEvent: {} })),
    update: state => runInNewContext(homeMapUpdate(state), context),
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

test('draws the queued road geometry on load and replaces it while tiles are busy', () => {
  const harness = mapHarness();
  harness.update(state);
  expect(harness.layers).toHaveLength(0);
  harness.load();
  expect(harness.layers).toHaveLength(2);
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

test('frames the whole road the first time a route arrives after the guardian marker', () => {
  const harness = mapHarness();
  harness.load();
  harness.update({ ...state, tracking: { ...state.tracking, route: [] } });
  harness.update(state);
  expect(harness.map.fitBounds).toHaveBeenCalledTimes(2);
  expect(harness.map.fitBounds.mock.calls[1][0].points).toContainEqual([13.41, 52.55]);
});
