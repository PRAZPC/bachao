'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const template = fs.readFileSync(path.join(__dirname, '../template/incident_replay.html'), 'utf8');
const script = template.match(/<script>\s*([\s\S]*?)<\/script>/)[1];

async function loadPage() {
  const nodes = new Map();
  const overview = {environment: 'isolated SQLite replay', incidents: [], guardians: [], history: []};
  const responses = [];
  const requests = [];
  const element = () => ({textContent: '', disabled: false, value: '', append() {}, replaceChildren() {}, add() {}});
  const select = id => {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  };
  const button = select('#cleanup');
  button.textContent = 'Clean up synthetic records';
  vm.runInNewContext(script, {
    document: {querySelector: select, createElement: element},
    Option: function Option() {},
    confirm: () => true,
    fetch: async (_, {method}) => {
      requests.push(method);
      const {status, data} = responses.shift() || {status: 200, data: overview};
      return {ok: status < 400, status, json: async () => data};
    },
  });
  await new Promise(resolve => setImmediate(resolve));
  return {button, requests, responses, error: select('#error')};
}

test('cleanup restores its label and disabled state after success', async () => {
  const {button, requests, error} = await loadPage();
  const completion = button.onclick({currentTarget: button});
  assert.equal(button.disabled, true);
  assert.equal(button.textContent, 'Cleaning…');
  await completion;
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, 'Clean up synthetic records');
  assert.deepEqual(requests, ['GET', 'DELETE', 'GET']);
  assert.match(error.textContent, /completed successfully/);
});

test('cleanup displays the structured conflict and can be retried', async () => {
  const {button, requests, responses, error} = await loadPage();
  responses.push({status: 409, data: {detail: {code: 'replay_running', message: 'Try again after replay completes.'}}});
  await button.onclick({currentTarget: button});
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, 'Clean up synthetic records');
  assert.match(error.textContent, /Try again after replay completes/);
  await button.onclick({currentTarget: button});
  assert.deepEqual(requests, ['GET', 'DELETE', 'DELETE', 'GET']);
  assert.match(error.textContent, /completed successfully/);
});

test('a refresh error after deletion is visible and restores cleanup controls', async () => {
  const {button, requests, responses, error} = await loadPage();
  responses.push({status: 200, data: {cleaned: true}}, {status: 503, data: {detail: 'Refresh unavailable'}});
  await button.onclick({currentTarget: button});
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, 'Clean up synthetic records');
  assert.deepEqual(requests, ['GET', 'DELETE', 'GET']);
  assert.match(error.textContent, /Fixtures were removed.*Refresh unavailable/);
});
