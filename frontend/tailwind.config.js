/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // "ink" = foreground text (light on the dark Ahoum canvas)
        ink: { DEFAULT: "#F4EEE4", soft: "#E3DACB", muted: "#A69C8C" },
        // "sand" = background / surface / borders (50 = page, 100 = card, 200/300 = borders)
        sand: { 50: "#0A0907", 100: "#14110D", 200: "#26201A", 300: "#3A3128" },
        // "saffron" = Ahoum gold
        saffron: { 50: "#1C160E", 100: "#2E2414", 400: "#E9C87F", 500: "#D9A95C", 600: "#C8954A" },
        sage: { 50: "#121A14", 100: "#1B271E", 500: "#7FA588", 700: "#A8C6AE" },
        plum: { 100: "#1F1826", 500: "#A98BC4", 700: "#CDB8E0" },
      },
      fontFamily: {
        display: ["Inter Tight", "Inter", "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
        script: ["Sacramento", "cursive"],
      },
      boxShadow: {
        soft: "0 1px 0 rgba(255,255,255,0.03) inset, 0 10px 30px -18px rgba(0,0,0,0.8)",
        lift: "0 1px 0 rgba(255,255,255,0.04) inset, 0 24px 50px -20px rgba(0,0,0,0.9)",
        glow: "0 10px 40px -8px rgba(217,169,92,0.45)",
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
