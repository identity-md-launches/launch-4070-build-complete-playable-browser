import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Browsers refuse module scripts on file://. Shipping one classic deferred
// script lets dist/index.html run when it is opened straight from a folder.
const classicScript = (): Plugin => ({
  name: "classic-script",
  enforce: "post",
  transformIndexHtml: (html) =>
    html
      .replace(/<script type="module" crossorigin/g, "<script defer")
      .replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"'),
});

export default defineConfig({
  base: "./",
  plugins: [react(), classicScript()],
  build: {
    modulePreload: false,
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    rollupOptions: { output: { format: "iife" } },
  },
});
