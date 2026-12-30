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
  integrations: [sitemap()],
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
  vite: { plugins: [tailwindcss()] },
});
