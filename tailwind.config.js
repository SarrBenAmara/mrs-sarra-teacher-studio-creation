/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        plum: { 50: '#FBF4FB', 100: '#F4E6F4', 200: '#E7CBE8', 300: '#D3A6D6', 400: '#B477BA', 500: '#94519B', 600: '#7A3A80', 700: '#632D69', 800: '#4A1D4F', 900: '#36133A', 950: '#220A25' },
        blush: { 50: '#FFF5F8', 100: '#FDE7EF', 200: '#FAD0DF', 300: '#F5A9C4', 400: '#EC7AA3' },
        lavender: { 50: '#F7F5FD', 100: '#EEEAFB', 200: '#DED5F6', 300: '#C5B6EE' },
        warm: { 50: '#FBF8F6', 100: '#F5F0EC', 200: '#EAE2DB' }
      },
      fontFamily: {
        sans: ['Nunito', 'system-ui', 'sans-serif'],
        display: ['Fredoka', 'Nunito', 'sans-serif']
      },
      boxShadow: { card: '0 1px 2px rgba(54,19,58,.06), 0 4px 16px rgba(54,19,58,.06)' }
    }
  },
  plugins: []
};
