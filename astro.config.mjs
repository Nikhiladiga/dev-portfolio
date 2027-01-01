import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { satteri } from "@astrojs/markdown-satteri";
import { codeBlock } from "./src/lib/markdown/code-block.mjs";
import { accessibleCodeColors } from "./src/lib/markdown/code-colors.mjs";
import { imageBackdrop } from "./src/lib/markdown/image-backdrop.mjs";
import { tableScroll } from "./src/lib/markdown/table-scroll.mjs";

const site = process.env.SITE_URL || "https://nikhiladiga.in";

export default defineConfig({
  site,
  output: "static",
  integrations: [
    sitemap(),
    {
      name: "local-writing-studio",
      hooks: {
        "astro:server:setup": async ({ server, refreshContent }) => {
          const { tsImport } = await import("tsx/esm/api");
          const { studio } = await tsImport("./studio/server.ts", import.meta.url);
          server.middlewares.use(studio({ refreshContent }));
        },
      },
    },
  ],
  markdown: {
    // Astro caches rendered Markdown in node_modules/.astro: after editing these
    // plugins, delete that folder so posts are rendered again.
    processor: satteri({ hastPlugins: [tableScroll, codeBlock, imageBackdrop] }),
    // Both palettes are emitted; global.css picks one from the site theme.
    shikiConfig: {
      themes: { light: "github-light", dark: "github-dark" },
      wrap: false,
      transformers: [accessibleCodeColors],
    },
  },
  vite: {
    plugins: [tailwindcss()],
    // The studio HTML is served by dev middleware, outside Vite's entry scan.
    optimizeDeps: {
      include: [
        "@codemirror/commands", "@codemirror/lang-markdown", "@codemirror/language",
        "@codemirror/language-data", "@codemirror/state", "@codemirror/view", "@lezer/highlight", "lucide",
      ],
    },
  },
});
