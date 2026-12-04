/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        fresh: {
          forest: '#0d3c0e',
          pine: '#13491b',
          emerald: '#1b7a22',
          leaf: '#2e8b34',
          lime: '#d2fb64',
          mint: '#f5fbf3',
          soft: '#eaf5e6',
        },
      },
      boxShadow: {
        card: '0 2px 12px -2px rgba(13, 60, 14, 0.06), 0 1px 4px -1px rgba(13, 60, 14, 0.04)',
      },
    },
  },
  plugins: [],
};
