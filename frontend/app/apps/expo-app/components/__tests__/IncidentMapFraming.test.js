import { runInNewContext } from 'node:vm';
import { buildMapHtml, incidentPins, pinsUpdateScript, routeUpdateScript, viewUpdateScript } from '../../app/services/mapHtml';

const location = { lat: 27.71, lng: 85.32, zoom: 15, token: 1 };
const responder = { lat: 27.7, lng: 85.3 };
const pins = incidentPins(location.lat, location.lng, 'Test report', responder);
const route = { tone: 'navigation', points: [[27.68, 85.29], [27.69, 85.31], [27.71, 85.32]] };

function mapHarness() {
  const mapEvents = {};
  const map = {
    on(types, handler) {
      for (const type of types.split(' ')) mapEvents[type] = handler;
    },
    setView: jest.fn(),
    fitBounds: jest.fn(),
    getBounds: () => ({ contains: () => false }),
    removeLayer: jest.fn(),
  };
  const element = () => ({
    hidden: true,
    clientHeight: 700,
    events: {},
    addEventListener(type, handler) { this.events[type] = handler; },
  });
  const elements = { map: element(), recenter: element(), 'route-note': element() };
  const markers = [];
  const lines = [];
  const leaflet = {
    map: () => map,
    divIcon: options => options,
    latLngBounds: points => ({ points }),
    tileLayer: () => ({ addTo: jest.fn() }),
    polyline: points => {
      const line = {
        addTo: () => line,
        getBounds: () => ({ points }),
        setLatLngs: jest.fn(),
      };
      lines.push(line);
      return line;
    },
    marker: () => {
      let content;
      const marker = {
        addTo: () => marker,
        setLatLng: jest.fn(),
        bindPopup: label => { content = label; },
        unbindPopup: () => { content = null; },
        getPopup: () => content ? { getContent: () => content } : null,
        setPopupContent: label => { content = label; },
      };
      markers.push(marker);
      return marker;
    },
  };
  const context = {
    L: leaflet,
    document: { getElementById: id => elements[id], createElement: element },
    window: { addEventListener: jest.fn() },
    requestAnimationFrame: jest.fn(),
  };
  const html = buildMapHtml(pins, location);
  const runtime = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  runInNewContext(runtime, context);
  expect(markers).toHaveLength(2);
  map.setView.mockClear();
  map.fitBounds.mockClear();
  return { map, elements, mapEvents, markers, lines, run: script => runInNewContext(script, context) };
}

test.each(['pan', 'pinch', 'wheel'])('holds manual %s framing while positions and routes change', gesture => {
  const { map, mapEvents, elements, markers, lines, run } = mapHarness();
  if (gesture === 'pan') mapEvents.dragstart();
  if (gesture === 'pinch') elements.map.events.touchstart({ touches: [{}, {}] });
  if (gesture === 'wheel') elements.map.events.wheel();

  const latestResponder = { lat: 27.68, lng: 85.29 };
  run(pinsUpdateScript(incidentPins(location.lat, location.lng, 'Test report', latestResponder)));
  run(viewUpdateScript({ ...location, zoom: 14 }));
  run(routeUpdateScript(route));

  expect(elements.recenter.hidden).toBe(false);
  expect(markers[1].setLatLng).toHaveBeenLastCalledWith([27.68, 85.29]);
  expect(lines).toHaveLength(1);
  expect(map.setView).not.toHaveBeenCalled();
  expect(map.fitBounds).not.toHaveBeenCalled();

  elements.recenter.events.click();
  expect(elements.recenter.hidden).toBe(true);
  expect(map.fitBounds).toHaveBeenCalledWith({ points: route.points }, expect.any(Object));
  run(pinsUpdateScript(pins));
  expect(map.fitBounds).toHaveBeenCalledTimes(2);
});

test('an explicit view token resumes automatic framing for a different report', () => {
  const { map, mapEvents, elements, run } = mapHarness();
  mapEvents.dragstart();
  run(viewUpdateScript({ ...location, lat: 27.715, token: 2 }));
  expect(map.setView).toHaveBeenLastCalledWith([27.715, 85.32], 15);
  expect(elements.recenter.hidden).toBe(true);
});

test('a marker popup uses plain text and updates when the title changes', () => {
  const { markers, run } = mapHarness();
  const title = '<b>Updated report</b>';
  run(pinsUpdateScript(incidentPins(location.lat, location.lng, title, responder)));
  expect(markers[0].getPopup().getContent().textContent).toBe(title);
});
