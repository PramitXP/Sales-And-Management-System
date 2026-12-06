/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f3fbf4",
          100: "#e3f6e6",
          200: "#c6ecca",
          300: "#9cdca4",
          400: "#6cc478",
          500: "#47a855",
          600: "#358a42",
          700: "#2c6d37",
          800: "#26572f",
          900: "#204829",
        },
        lime: {
          50: "#f7fce8",
          100: "#eef9c9",
          200: "#ddf39a",
          300: "#c6e85f",
          400: "#aed636",
          500: "#8fbb1f",
          600: "#6f9515",
          700: "#547114",
          800: "#445a16",
          900: "#3a4c18",
        },
      },
      fontFamily: {
        sans: ["Segoe UI", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};