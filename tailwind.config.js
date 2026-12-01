export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#07090b', 900: '#0b0d10', 850: '#11151a', 800: '#161b21', 700: '#222a33', 600: '#334050', 400: '#8696a8', 300: '#aab6c4', 100: '#e6ebf0' },
        amber: { 400: '#ffb547', 500: '#f59e0b', 600: '#d97f06' },
        danger: '#ff4d4f',
        ok: '#3ecf8e',
      },
      fontFamily: { mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'] },
    },
  },
  plugins: [],
};
