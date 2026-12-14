// The managed workflow uses the Expo Go manifest to identify this Metro instance.
module.exports = ({ config }) => {
  const instance = process.env.BACHAO_DEV_INSTANCE;
  return instance
    ? { ...config, extra: { ...config.extra, bachaoDevInstance: instance } }
    : config;
};
