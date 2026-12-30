const path = require('node:path');
const resolveWorklets = require('react-native-worklets/jest/resolver.js');

module.exports = (request, options) => {
  if (/[\\/]react-native-reanimated[\\/](src|lib)[\\/]/.test(options.basedir + path.sep)) {
    options = {
      ...options,
      extensions: options.extensions?.filter(extension => !extension.includes('native')),
    };
  }

  return resolveWorklets(request, options);
};
