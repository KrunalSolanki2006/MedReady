import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F6F5F1',
        surface: '#FFFFFF',
        subtle: '#EFECE5',
        border: '#E2DFD7',
        navy: {
          950: '#0A1626',
          900: '#0F1F33',
          800: '#1A304D',
          700: '#2B4566',
          600: '#476180',
        },
        teal: {
          700: '#0F766E',
          600: '#0D9488',
          100: '#CCFBF1',
          50: '#F0FDFA',
        },
        risk: {
          critical: '#B91C1C',
          criticalBg: '#FEF2F2',
          high: '#C2410C',
          highBg: '#FFF7ED',
          moderate: '#B45309',
          moderateBg: '#FFFBEB',
          healthy: '#15803D',
          healthyBg: '#F0FDF4',
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
