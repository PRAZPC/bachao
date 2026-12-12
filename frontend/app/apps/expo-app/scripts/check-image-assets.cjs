const { readFileSync, readdirSync } = require('node:fs');
const { extname, join, resolve } = require('node:path');

const { imageSize, types } = require('image-size');
const budgets = require('../assets/image-budgets.json');

const app = resolve(__dirname, '..');
const extensions = new Set([...types, 'jpeg', 'avif', 'heic', 'tif']);
let failures = 0;

function fail(message) {
  console.error(message);
  failures++;
}

for (const [directory, images] of Object.entries(budgets)) {
  const folder = join(app, directory);
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isFile() && extensions.has(extname(entry.name).toLowerCase().slice(1)) && !Object.hasOwn(images, entry.name)) {
      fail(`${directory}/${entry.name}: add an image budget before previewing this asset.`);
    }
  }

  for (const [name, budget] of Object.entries(images)) {
    const label = `${directory}/${name}`;

    try {
      const file = readFileSync(join(folder, name));
      const { type, width, height } = imageSize(file);
      if (type !== budget.format || width !== budget.width || height !== budget.height) {
        fail(`${label}: expected ${budget.format} at ${budget.width} × ${budget.height}, got ${type} at ${width} × ${height}.`);
      } else if (file.length > budget.maxBytes) {
        fail(`${label}: ${file.length} bytes exceeds its ${budget.maxBytes}-byte budget.`);
      } else {
        console.log(`${label}: ${width} × ${height}, ${file.length} / ${budget.maxBytes} bytes`);
      }
    } catch (error) {
      fail(`${label}: ${error.message}`);
    }
  }
}

if (failures) process.exitCode = 1;
