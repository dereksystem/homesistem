/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // Paleta da marca HomeCare (tons de teal/saúde).
        brand: {
          50: "#e6f7f2",
          100: "#c0ebe0",
          500: "#1d9e75",
          600: "#168a64",
          700: "#0f6e56",
        },
      },
    },
  },
  plugins: [],
};
