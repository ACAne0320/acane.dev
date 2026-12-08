import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  server: {
    host: "0.0.0.0",
    // `npm run dev:worker` serves the API (and D1) on 8787.
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
  build: {
    chunkSizeWarningLimit: 600,
  },
  plugins: [react()],
});
