/** @type {import('tailwindcss').Config} */

// Theme-aware colors. The values live in CSS variables (see App.css), so existing
// classes like text-white/60, bg-black and text-green-400 adapt to light and dark mode.
const themed = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'Helvetica', 'Arial', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      fontWeight: {
        bold: '600', // Plex reads heavy at 700; 600 keeps headings firm but calm
      },
      // Tighter corners read as professional software rather than bubbly UI
      borderRadius: {
        lg: '4px',
        xl: '6px',
        '2xl': '8px',
      },
      colors: {
        white: themed('fg'),          // main text color, and tints of it
        black: themed('surface'),     // card / panel background
        page: themed('page'),         // app background
        chrome: themed('chrome'),     // sidebar and header background
        onaccent: '#ffffff',          // text on filled green/red buttons, always white
        green: { 300: themed('gain-soft'), 400: themed('gain') },
        red: { 300: themed('loss-soft'), 400: themed('loss') },
        yellow: { 400: themed('warn') },
        emerald: {
          400: themed('brand'),       // links and highlights
          600: themed('accent-line'), // focus and selected borders
          700: themed('accent'),      // primary buttons
          800: themed('accent-hover'),
          950: '#021008',
          960: '#010805',
        },
      },
    },
  },
  plugins: [],
}
