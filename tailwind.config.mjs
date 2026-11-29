/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Space Grotesk', 'Segoe UI', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Segoe UI', 'system-ui', 'sans-serif']
      },
      colors: {
        ink: {
          950: '#08080d',
          900: '#0c0c14',
          850: '#10101a',
          800: '#14141f',
          700: '#1d1d2b',
          600: '#2a2a3c',
          500: '#3d3d55'
        }
      },
      boxShadow: {
        glow: '0 0 40px -8px var(--accent)',
        card: '0 24px 60px -24px rgba(0,0,0,0.8)'
      },
      backgroundImage: {
        'grid-faint':
          'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)'
      },
      animation: {
        'fade-up': 'fadeUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fadeIn 0.3s ease both',
        'float-slow': 'floatSlow 14s ease-in-out infinite',
        'shimmer': 'shimmer 2.2s linear infinite',
        'spin-slow': 'spin 2.4s linear infinite'
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        floatSlow: {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '50%': { transform: 'translate3d(30px,-40px,0) scale(1.08)' }
        },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } }
      }
    }
  },
  plugins: []
}
