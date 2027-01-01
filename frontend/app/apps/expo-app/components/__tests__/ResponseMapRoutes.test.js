import { homeMapPayload, homeMapUpdate } from '../../app/services/homeMapHtml';
import { incidentMapRoute, incidentPins, mapRouteStyles, responseMapRoute } from '../../app/services/mapHtml';

const reporter = { lat: 27.7, lng: 85.3 };
const responder = { lat: 27.71, lng: 85.32 };
const road = [[27.71, 85.32], [27.71, 85.3], [27.7, 85.3]];

test('only links valid, distinct participants and never treats the fallback as road geometry', () => {
  expect(responseMapRoute([], responder, reporter, 'incoming')).toEqual({
    tone: 'direction', points: [[27.71, 85.32], [27.7, 85.3]],
  });
  expect(responseMapRoute(road, null, reporter, 'incoming')).toBeNull();
  expect(responseMapRoute(road, responder, responder, 'incoming')).toBeNull();
  expect(responseMapRoute(road, { lat: 140, lng: 85.3 }, reporter, 'incoming')).toBeNull();
});

test('uses a subdued incoming path and distinct navigation styling', () => {
  expect(responseMapRoute(road, responder, reporter, 'incoming')).toEqual({ tone: 'incoming', points: road });
  expect(mapRouteStyles.incoming.weight).toBeLessThan(mapRouteStyles.navigation.weight);
  expect(mapRouteStyles.incoming.opacity).toBeLessThan(mapRouteStyles.navigation.opacity);
  const pins = incidentPins(reporter.lat, reporter.lng, 'Test report', responder);
  expect(incidentMapRoute(pins, road)?.tone).toBe('navigation');
  expect(incidentMapRoute(pins, [])?.tone).toBe('direction');
  expect(incidentMapRoute([pins[0]], road)).toBeNull();
});

test('reports overlay data to Home without putting a hint into the route used for map motion', () => {
  const state = { point: reporter, bottom: 300, activity: false, recenter: 0, reducedMotion: true };
  const tracking = { reference: 'test-report', guardian: responder, route: [] };
  expect(homeMapUpdate({ ...state, tracking })).toContain(
    '"route":[],"overlay":{"points":[[27.71,85.32],[27.7,85.3]],"tone":"direction"}',
  );
  expect(homeMapUpdate({ ...state, tracking: { ...tracking, route: road } })).toContain('"tone":"incoming"');
  expect(homeMapUpdate({ ...state, tracking: { ...tracking, guardian: null } })).toContain('"overlay":null');
});

test('web receives the same camera, route and marker data as the native map', () => {
  const state = {
    point: reporter, bottom: 300, activity: false, recenter: 0, reducedMotion: true,
    tracking: { reference: 'test-report', point: reporter, guardian: responder, route: road },
  };
  const payload = homeMapPayload(state);
  expect(payload.point.zoom).toBe(16);
  expect(payload.tracking.overlay).toEqual({ tone: 'incoming', points: road });
  expect(homeMapUpdate(state)).toContain(JSON.stringify(payload));
  const directions = { destination: responder, route: [...road].reverse() };
  expect(homeMapPayload({ ...state, tracking: null, directions }).directions).toMatchObject(directions);
});
