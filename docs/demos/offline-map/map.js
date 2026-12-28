/* Offline map research prototype. The build embeds this script and the starter data. */
'use strict';

const MAP_STYLE = Object.freeze({
  water: ['#639cae', 2.5],
  main: ['#c19461', 1.9],
  local: ['#a19886', 1],
  foot: ['#8c8e6b', 1],
});
const MAX_PACK_BYTES = 2 * 1024 * 1024;
const METERS_PER_DEGREE = 111_195;
const boundaryPadding = 20;

function isPoint(point) {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
    && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
}

function inBounds(bounds, point) {
  return isPoint(point) && point[0] >= bounds[0] && point[0] <= bounds[2]
    && point[1] >= bounds[1] && point[1] <= bounds[3];
}

function locationStatus(bounds, fix) {
  if (!fix || !isPoint(fix.point) || !Number.isFinite(fix.accuracy) || fix.accuracy < 0) {
    return 'unavailable';
  }
  if (!inBounds(bounds, fix.point)) return 'outside';

  const [longitude, latitude] = fix.point;
  const latitudeDelta = fix.accuracy / METERS_PER_DEGREE;
  const longitudeScale = METERS_PER_DEGREE * Math.cos(latitude * Math.PI / 180);
  const longitudeDelta = fix.accuracy / longitudeScale;
  const uncertaintyInside = fix.accuracy === 0
    || (inBounds(bounds, [longitude - longitudeDelta, latitude - latitudeDelta])
      && inBounds(bounds, [longitude + longitudeDelta, latitude + latitudeDelta]));
  return uncertaintyInside ? 'inside' : 'edge';
}

function landmarksIn(pack, query) {
  const text = query.normalize('NFKC').trim().toLowerCase();
  return pack.places.filter(({ name }) => name.normalize('NFKC').toLowerCase().includes(text));
}

function routeCoverage(bounds, coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2 || !coordinates.every(isPoint)) {
    return 'invalid';
  }
  if (!inBounds(bounds, coordinates.at(-1))) return 'destination-outside';
  if (!inBounds(bounds, coordinates[0])) return 'origin-outside';
  return coordinates.every((point) => inBounds(bounds, point)) ? 'inside' : 'route-outside';
}

function readPack(value) {
  if (!value || value.version !== 1 || typeof value.name !== 'string'
    || !Array.isArray(value.bounds) || value.bounds.length !== 4
    || !isPoint(value.bounds.slice(0, 2)) || !isPoint(value.bounds.slice(2))
    || value.bounds[2] - value.bounds[0] < 0.00001 || value.bounds[3] - value.bounds[1] < 0.00001
    || value.bounds[1] < -85 || value.bounds[3] > 85 || value.license !== 'ODbL-1.0'
    || !Array.isArray(value.lines) || value.lines.length > 4000
    || !Array.isArray(value.places) || value.places.length > 1000
    || !value.lines.every((line) => line && Object.hasOwn(MAP_STYLE, line.kind)
      && Array.isArray(line.points) && line.points.length >= 2
      && line.points.length <= 10_000 && line.points.every(isPoint))
    || !value.places.every((place) => place && typeof place.name === 'string'
      && place.name.length <= 200 && inBounds(value.bounds, place.point))) {
    throw new Error('This file is not a supported map pack.');
  }
  return value;
}

function makeProjection(bounds, width, height, zoom, focus) {
  const [west, south, east, north] = bounds;
  const latitude = (north + south) / 2;
  const longitudeRatio = Math.cos(latitude * Math.PI / 180);
  const center = focus || [(west + east) / 2, latitude];
  const scale = Math.min(
    (width - boundaryPadding * 2) / ((east - west) * longitudeRatio),
    (height - boundaryPadding * 2) / (north - south),
  ) * zoom;
  return {
    pixelsPerMeter: scale / METERS_PER_DEGREE,
    xy: ([x, y]) => [
      width / 2 + (x - center[0]) * longitudeRatio * scale,
      height / 2 - (y - center[1]) * scale,
    ],
  };
}

function drawMap(canvas, pack, zoom, selected, fix) {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  const status = locationStatus(pack.bounds, fix);
  const focus = zoom > 1 ? selected?.point || (status === 'inside' || status === 'edge' ? fix.point : null) : null;
  const { xy, pixelsPerMeter } = makeProjection(pack.bounds, width, height, zoom, focus);
  const start = xy([pack.bounds[0], pack.bounds[3]]);
  const end = xy([pack.bounds[2], pack.bounds[1]]);
  const rectangle = [start[0], start[1], end[0] - start[0], end[1] - start[1]];

  ctx.fillStyle = '#e4e0d6';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(...rectangle);
  ctx.clip();
  ctx.fillStyle = '#f5efe0';
  ctx.fillRect(...rectangle);
  for (const { kind, points } of pack.lines) {
    const [color, lineWidth] = MAP_STYLE[kind];
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    points.forEach((point, index) => {
      const coordinate = xy(point);
      if (index === 0) ctx.moveTo(...coordinate);
      else ctx.lineTo(...coordinate);
    });
    ctx.stroke();
  }
  if (status === 'edge' || status === 'inside') {
    const [x, y] = xy(fix.point);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(4, Math.min(fix.accuracy * pixelsPerMeter, width + height)), 0, Math.PI * 2);
    ctx.fillStyle = '#73a9cb55';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#205b82';
    ctx.fill();
  }
  for (const place of pack.places) {
    const [x, y] = xy(place.point);
    ctx.beginPath();
    ctx.arc(x, y, place === selected ? 5 : 2, 0, Math.PI * 2);
    ctx.fillStyle = '#954425';
    ctx.fill();
  }
  if (selected) {
    const [x, y] = xy(selected.point);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = '#432d22';
    ctx.fillText(selected.name, Math.max(8, Math.min(x + 8, width - ctx.measureText(selected.name).width - 8)), Math.max(16, y - 8));
  }
  ctx.restore();
  ctx.strokeStyle = '#5d593f';
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(...rectangle);
  ctx.setLineDash([]);
  ctx.fillStyle = '#333629';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('↑ N', width - 39, 20);
}

function mount() {
  const get = (id) => document.getElementById(id);
  const starter = readPack(JSON.parse(get('starter-data').textContent));
  const canvas = get('map');
  let pack = starter;
  let selected;
  let fix;
  let requesting = false;
  let locationFailure = false;
  let fixExpiry;

  function render() {
    const width = Math.max(150, Math.floor(canvas.getBoundingClientRect().width));
    canvas.width = width;
    canvas.height = Math.min(520, Math.max(295, Math.floor(width * 0.68)));
    drawMap(canvas, pack, Number(get('zoom').value), selected, fix);
    get('map').setAttribute('aria-label', 'North-up map of ' + pack.name + (selected ? '. Selected landmark: ' + selected.name : ''));
    const status = locationStatus(pack.bounds, fix);
    const radius = fix ? Math.round(fix.accuracy) : 0;
    get('location-status').textContent = {
      unavailable: requesting ? 'Waiting for location…'
        : locationFailure ? 'Location unavailable. Search landmarks to orient yourself.'
          : 'Location not requested. You can search landmarks.',
      outside: 'Estimated position is outside this map (accuracy about ' + radius + ' m).',
      inside: 'Estimated position shown (accuracy about ' + radius + ' m).',
      edge: 'Accuracy extends beyond coverage (about ' + radius + ' m).',
    }[status];
    get('coverage').textContent = pack.name + ' · '
      + pack.bounds.map((value) => value.toFixed(3)).join(', ') + ' (west, south, east, north)';
  }

  function showResults() {
    const found = landmarksIn(pack, get('search').value);
    const list = get('results');
    list.replaceChildren();
    get('search-status').textContent = found.length ? found.length + ' landmarks in this map' : 'No matching landmarks in this map';
    for (const place of found.slice(0, 10)) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = place.name;
      button.addEventListener('click', () => {
        selected = place;
        get('selection').textContent = place.name;
        render();
      });
      item.append(button);
      list.append(item);
    }
  }

  function selectPack(next) {
    pack = next;
    selected = undefined;
    get('selection').textContent = '';
    get('zoom').value = '1';
    get('starter').disabled = next === starter;
    showResults();
    render();
  }

  let importRequest = 0;
  get('pack').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    const request = ++importRequest;
    if (!file) return;
    get('pack-status').textContent = '';
    try {
      if (file.size > MAX_PACK_BYTES) throw new Error('This prototype accepts packs up to 2 MiB.');
      const next = readPack(JSON.parse(await file.text()));
      if (request !== importRequest) return;
      selectPack(next);
      get('pack-status').textContent = 'Opened a local pack for this session.';
    } catch (error) {
      if (request === importRequest) get('pack-status').textContent = error.message;
    } finally {
      if (request === importRequest) event.target.value = '';
    }
  });
  get('starter').addEventListener('click', () => {
    importRequest++;
    get('pack-status').textContent = '';
    get('pack').value = '';
    selectPack(starter);
  });
  get('search').addEventListener('input', showResults);
  get('zoom').addEventListener('change', render);
  get('locate').addEventListener('click', () => {
    clearTimeout(fixExpiry);
    fix = undefined;
    requesting = true;
    locationFailure = false;
    get('locate').disabled = true;
    render();
    const unavailable = () => {
      requesting = false;
      locationFailure = true;
      fix = undefined;
      get('locate').disabled = false;
      render();
    };
    if (!navigator.geolocation) {
      unavailable();
      return;
    }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      requesting = false;
      fix = { point: [coords.longitude, coords.latitude], accuracy: coords.accuracy };
      if (locationStatus(pack.bounds, fix) === 'unavailable') {
        unavailable();
        return;
      }
      get('locate').disabled = false;
      fixExpiry = setTimeout(unavailable, 60_000);
      render();
    }, unavailable, { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 });
  });
  window.addEventListener('resize', render);
  selectPack(starter);
}

if (typeof module === 'object') {
  module.exports = { inBounds, landmarksIn, locationStatus, makeProjection, readPack, routeCoverage };
} else {
  mount();
}
