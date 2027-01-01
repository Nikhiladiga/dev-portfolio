import { build } from "vite";

// Only ship compiled assets. The Function serves the HTML after authentication.
await build({
  configFile: false,
  base: "/studio/",
  publicDir: false,
  build: {
    outDir: "dist/studio",
    emptyOutDir: true,
    rollupOptions: {
      input: { client: "studio/client.js", style: "studio/style.css" },
      output: {
        entryFileNames: "[name].js",
        assetFileNames: (asset) =>
          asset.names.includes("style.css") ? "style.css" : "assets/[name]-[hash][extname]",
      },
    },
  },
});
