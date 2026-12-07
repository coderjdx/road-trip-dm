/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Cinzel', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        obsidian: '#080A0F',
        slatecard: '#121723',
        lantern: '#F59E0B',
        emeraldmic: '#10B981',
        arcane: '#8B5CF6',
        crimsonrx: '#EF4444',
      },
    },
  },
  plugins: [],
};
