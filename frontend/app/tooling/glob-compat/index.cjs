const { glob: find, globSync: findSync, hasMagic } = require('glob');

// Older Expo and Jest tools use the glob 7 callback and sync entry points.
function orderMatches(matches, pattern, options) {
  if (matches.length === 0 && options.nonull) {
    return Array.isArray(pattern) ? pattern : [pattern];
  }
  return options.nosort ? matches : matches.sort((left, right) => left.localeCompare(right, 'en'));
}

function glob(pattern, options = {}, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  const matches = find(pattern, options).then((paths) => orderMatches(paths, pattern, options));
  if (callback) {
    matches.then((paths) => callback(null, paths), callback);
    return;
  }
  return matches;
}

glob.glob = glob;
glob.sync = (pattern, options = {}) => orderMatches(findSync(pattern, options), pattern, options);
glob.hasMagic = hasMagic;

module.exports = glob;
