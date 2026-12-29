import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Optional: when running `npm run dev` on the host (outside Docker), proxy /api to Django
    proxy: {
      "/api": { target: process.env.VITE_DEV_API_URL || "http://localhost:8000", changeOrigin: true },
    },
  },
  build: { outDir: "dist", sourcemap: false },
});
