/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#f0fdf4',
          100: '#dcfce7',
          500: '#16a34a',
          600: '#15803d',
          700: '#166534',
          900: '#14532d',
        },
        aqi: {
          good: '#16a34a',        // 0-50 Green
          moderate: '#d97706',    // 51-100 Yellow/Amber
          sensitive: '#ea580c',   // 101-150 Orange
          unhealthy: '#dc2626',   // 151-200 Red
          veryUnhealthy: '#9333ea', // 201-300 Purple
          hazardous: '#881337',   // 301+ Dark Maroon
        }
      }
    },
  },
  plugins: [],
}
