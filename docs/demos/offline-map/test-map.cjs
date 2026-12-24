'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { inBounds, landmarksIn, locationStatus, makeProjection, readPack, routeCoverage } = require('./map.js');

const pack = (name) => readPack(JSON.parse(readFileSync(join(__dirname, 'data', name), 'utf8')));
const starter = pack('starter.json');
const region = pack('region.json');
const bounds = region.bounds;
const center = [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2];
const outside = [bounds[2] + 0.001, center[1]];
const nearEdge = [bounds[2] - 0.00002, center[1]];

test('the starter contains the regional pack and actual landmark/street data', () => {
  assert.ok(inBounds(starter.bounds, bounds.slice(0, 2)));
  assert.ok(inBounds(starter.bounds, bounds.slice(2)));
  assert.ok(starter.places.length && region.places.length);
  assert.ok(region.lines.some(({ kind }) => kind === 'foot' || kind === 'local'));
  assert.ok(!starter.lines.some(({ kind }) => kind === 'foot' || kind === 'local'));
});

test('no fix and invalid accuracy suppress the location marker', () => {
  assert.equal(locationStatus(bounds), 'unavailable');
  assert.equal(locationStatus(bounds, { point: center, accuracy: NaN }), 'unavailable');
  assert.equal(locationStatus(bounds, { point: center, accuracy: -10 }), 'unavailable');
});

test('position confidence distinguishes covered, near-edge and outside fixes', () => {
  assert.equal(locationStatus(bounds, { point: center, accuracy: 20 }), 'inside');
  assert.equal(locationStatus(bounds, { point: nearEdge, accuracy: 20 }), 'edge');
  assert.equal(locationStatus(bounds, { point: outside, accuracy: 20 }), 'outside');
  assert.equal(locationStatus(bounds, { point: bounds.slice(0, 2), accuracy: 0 }), 'inside');
});

test('landmark search runs against only the selected data', () => {
  const name = region.places[0].name;
  assert.ok(landmarksIn(region, ' ' + name.toUpperCase() + ' ').some((place) => place.name === name));
  assert.deepEqual(landmarksIn(region, 'absent landmark #130'), []);
});

test('independent candidate route checks distinguish endpoints and a mid-route exit', () => {
  assert.equal(routeCoverage(bounds, [center, nearEdge]), 'inside');
  assert.equal(routeCoverage(bounds, [center, outside]), 'destination-outside');
  assert.equal(routeCoverage(bounds, [outside, center]), 'origin-outside');
  assert.equal(routeCoverage(bounds, [center, outside, nearEdge]), 'route-outside');
  assert.equal(routeCoverage(bounds, [center, [null, null]]), 'invalid');
});

test('malformed packs and nonfinite geometry are rejected', () => {
  assert.throws(() => readPack({ ...region, bounds: [0, 0, -1, 1] }));
  assert.throws(() => readPack({ ...region, bounds: [0, 0, 1e-10, 1] }));
  assert.throws(() => readPack({ ...region, license: '' }));
  assert.throws(() => readPack({ ...region, places: [{ name: 'outside', point: outside }] }));
  assert.throws(() => readPack({ ...region, lines: [{ kind: 'foot', points: [center, [Infinity, 0]] }] }));
  assert.throws(() => readPack({ ...region, lines: [{ kind: '__proto__', points: [center, nearEdge] }] }));
});

test('map projection is north-up and keeps the overview boundary visible', () => {
  const { xy } = makeProjection(bounds, 360, 300, 1);
  const [west, south] = xy(bounds.slice(0, 2));
  const [east, north] = xy(bounds.slice(2));
  assert.ok(east > west && south > north);
  assert.ok(west >= 0 && east <= 360 && north >= 0 && south <= 300);
});
