import type { Config } from 'tailwindcss';

// The colors of Tailwind 3. The ones of Tailwind 4 are more vivid on screens that
// can display them, and GSAP can't animate their format.
const primitiveColors = {
  teal: {
    400: '#2dd4bf',
    500: '#14b8a6',
    700: '#0f766e',
    900: '#134e4a',
    950: '#0D3533',
  },
  slate: {
    300: '#cbd5e1',
  },
};

// TODO: Switch to ch units?
const widths = {
  'paragraph-md': '45rem',
  'paragraph-min': '37.5rem',
  'aside-md': '22.5rem',
  'aside-sm': '18.5rem',
  screen: '100vw',
  full: '100%',
  fit: 'fit-content',
};

export default {
  content: [
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './mdx-components.tsx',
  ],
  theme: {
    screens: {
      sm: '460px',
      md: '800px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '2000px',
    },
    textColor: {
      main: {
        DEFAULT: primitiveColors.slate[300],
        strong: primitiveColors.teal[400],
        subtle: primitiveColors.teal[700],
      },
    },
    backgroundColor: {
      main: {
        DEFAULT: primitiveColors.teal[950],
      },
      surface: {
        DEFAULT: primitiveColors.teal[900],
      },
      highlight: {
        DEFAULT: primitiveColors.teal[700],
      },
      action: {
        subtle: {
          DEFAULT: primitiveColors.teal[950],
          hover: '#0b2c2a', //TODO: Use primitive?
        },
      },
    },
    borderColor: {
      action: {
        DEFAULT: primitiveColors.teal[400],
        subtle: {
          DEFAULT: primitiveColors.teal[700],
          hover: primitiveColors.teal[500],
        },
      },
    },

    colors: {
      // Force ourselves to use semantic colors
      // ...primitiveColors,
    },
    borderRadius: {
      sm: '0.25rem', // 4px
      md: '0.5rem', // 8px
      full: '9999px',
    },
    padding: {
      '0': '0',
      '3xs': '0.25rem', // 4px
      '2xs': '0.5rem', // 8px
      sm: '1rem', // 16px
      md: '2rem', // 32px
      xl: '9.5rem', // 152px pour 1280px
      '2xl': '12.5rem', // 200px pour 1280px
      'main-y-xl': '6rem',
      'main-y-sm': '3rem',
    },
    // TODO: Revert to defaults for sizing?
    gap: {
      '0': '0',
      '3xs': '0.25rem', // 4px
      xs: '0.75rem', // 12px
      sm: '1rem', // 16px
      md: '1.25rem', // 20px
      lg: '1.75rem', // 28px
      '2xl': '5.5rem', // 88px
      '3xl': '7.5rem', // 120px
    },
    width: widths,
    maxWidth: widths,
    minWidth: widths,
    fontSize: {
      'heading-lg': [
        '3.125rem', // 50px
        { letterSpacing: '0.3125rem', lineHeight: 'normal' },
      ],
      'heading-md': ['2.375rem', { lineHeight: 'normal' }], // 38px
      'heading-sm': ['1.75rem', { lineHeight: 'normal' }], // 28px
      'heading-xs': ['1.25rem', { lineHeight: 'normal' }], // 20px
      'body-lg': ['1.25rem', { lineHeight: 'normal' }], // 20px
      'body-md': ['1rem', { lineHeight: 'normal' }], // 16px
      'body-sm': ['0.75rem', { lineHeight: 'normal' }], // 12px
      'body-xs': ['0.625rem', { lineHeight: 'normal' }], // 10px
      'details-xl': ['1.25rem', { lineHeight: 'normal' }], // 20px
      'details-lg': ['1rem', { lineHeight: 'normal' }], // 16px
      'details-md': ['0.75rem', { lineHeight: 'normal' }], // 12px
    },
    extend: {
      fontFamily: {
        mono: ['var(--font-space-mono)'],
      },
      fontWeight: {
        'details-light': '400',
        details: '700',
      },
      height: {
        'header-mobile': '4.5rem',
      },
    },
  },
} satisfies Config;
