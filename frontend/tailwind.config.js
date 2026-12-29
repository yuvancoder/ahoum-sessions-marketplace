/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#231E33", soft: "#3D3552", muted: "#6E6583" },
        sand: { 50: "#FCFAF6", 100: "#F6EFE4", 200: "#ECE0CD", 300: "#DCC9AC" },
        saffron: { 50: "#FDF4E6", 100: "#F9E3C3", 400: "#E5A44A", 500: "#D3862A", 600: "#B06A1B" },
        sage: { 50: "#F0F4EE", 100: "#E0E9DC", 500: "#6F8F6A", 700: "#4C6A48" },
        plum: { 100: "#EDE6F2", 500: "#7A5C8E", 700: "#553B66" },
      },
      fontFamily: {
        display: ["Fraunces", "Georgia", "serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(35,30,51,0.06), 0 8px 24px -12px rgba(35,30,51,0.18)",
        lift: "0 2px 4px rgba(35,30,51,0.06), 0 18px 40px -18px rgba(35,30,51,0.35)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        fadeUp: { "0%": { opacity: 0, transform: "translateY(8px)" }, "100%": { opacity: 1, transform: "translateY(0)" } },
      },
      animation: {
        fadeUp: "fadeUp .4s ease-out both",
      },
    },
  },
  plugins: [],
};
