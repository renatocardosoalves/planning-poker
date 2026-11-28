import react from "@vitejs/plugin-react";
import { defaultClientConditions, defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Consume packages/domain from its TypeScript source (the "source" export condition).
    conditions: ["source", ...defaultClientConditions],
  },
  server: {
    port: 5173,
    proxy: {
      "/socket.io": { target: "http://localhost:3000", ws: true },
    },
  },
});
