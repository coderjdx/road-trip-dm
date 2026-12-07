/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#090B10',
        slatecard: '#121620',
        lantern: '#F59E0B',
        emeraldmic: '#10B981',
        arcane: '#8B5CF6',
        crimsonrx: '#EF4444',
      },
    },
  },
  plugins: [],
};
