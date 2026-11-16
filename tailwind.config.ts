import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Refined direction: white ground, near-black type, one cobalt accent used sparingly.
        canvas: '#FFFFFF', // page background
        ink: '#111111', // primary text and solid buttons
        muted: '#6B6B6B', // secondary text (AA on white)
        line: '#E8E8E8', // hairline dividers
        soft: '#F3F3F1', // image placeholders and quiet surfaces
        taupe: '#A8A8A8', // decorative neutral
        night: '#111111', // dark band (video section)
        brand: { DEFAULT: '#2746D6', dark: '#1A34A8', tint: '#ECEFFC' }, // cobalt accent
        good: { DEFAULT: '#3E6E55', dark: '#2C4F3D', tint: '#E5EEE8' },
        warn: { DEFAULT: '#8A5A2B', tint: '#F6EBDD' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        // Bold grotesque for headings and key numbers.
        display: ['"Bricolage Grotesque"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
