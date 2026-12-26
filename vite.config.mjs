import electronPreview from './electron-preview-plugin.mjs';
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [electronPreview()],
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 5184,
    strictPort: true
  },
  build: {
    target: "esnext",
    outDir: "dist",
    emptyOutDir: true
  }
});
