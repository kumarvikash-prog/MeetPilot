import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        serif: ['"Instrument Serif"', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        ink: { DEFAULT: '#0B0B0F', 2: '#43434D' },
        muted: '#5E5E69',
        subtle: '#6E6E7A',
        line: { DEFAULT: '#E4E4EA', 2: '#ECECF1', 3: '#F0F0F3' },
        'pill-line': '#D9D9E0',
        dash: '#C9C9D3',
        ground: '#F2F2F4',
        surface: { DEFAULT: '#FFFFFF', 2: '#F7F7F9' },
        night: { DEFAULT: '#0F0F14', text: '#C9C9D3', muted: '#A9A9B6', label: '#8E8EA0' },
        // Spread default Tailwind scales so existing app badges (e.g. bg-violet-100) stay intact
        violet: {
          ...colors.violet,
          DEFAULT: '#5B3FD9',
          ink: '#3A22A6',
          soft: '#ECE8FD',
          mist: '#E2DCFF',
        },
        lavender: { DEFAULT: '#DDD7FB', ink: '#2A1A80' },
        lime: {
          ...colors.lime,
          DEFAULT: '#D4F47A',
          soft: '#E9F8C8',
          line: '#D2EAA0',
          ink: '#2F4200',
          'ink-2': '#3B5200',
        },
        peach: { DEFAULT: '#FFE2CC', line: '#F8CFAE', ink: '#6B3300' },
        pink: { ...colors.pink, DEFAULT: '#F9D5E5' },
        sky: { ...colors.sky, DEFAULT: '#D4E5FB', ink: '#123E7A' },
      },
      boxShadow: {
        tile: '0 20px 40px -32px rgb(11 11 15 / 0.3)',
        panel: '0 30px 60px -40px rgb(11 11 15 / 0.35)',
        violet: '0 30px 50px -30px rgb(58 34 166 / 0.7)',
      },
      transitionTimingFunction: {
        'out-soft': 'cubic-bezier(.2,.8,.2,1)',
      },
    },
  },
  plugins: [],
};
