/** @type {import('tailwindcss').Config} */
const tailwindConfig = require('@kit/tailwind-config');

module.exports = {
  ...tailwindConfig,
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
    '../../packages/**/*.{js,jsx,ts,tsx}',
    '!node_modules',
  ],
    theme: {
    extend: {
      colors: {
        primary: "#141414",
        "accent-red": "#FF4D4D",
        "background-light": "#FFFFFF",
        "background-dark": "#191919",
        "surface-light": "#F7F7F7", 
        "surface-dark": "#262626",
      },
    },
  },
  presets: [require('nativewind/preset')],

};
