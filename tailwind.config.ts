import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1A1A1A',
        muted: '#6B6B6B',
        line: '#EDEDED',
        soft: '#F4F4F2',
        night: '#111111',
        brand: { DEFAULT: '#5B3FD0', dark: '#4630A8', tint: '#ECE6FF' },
        good: { DEFAULT: '#2C7A4B', dark: '#1F5135', tint: '#E1F4E7' },
        warn: { DEFAULT: '#9A4A00', tint: '#FFF1E0' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
