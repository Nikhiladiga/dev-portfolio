/**
 * Puts a solid backdrop behind a transparent image that only reads on one
 * theme, such as a diagram with black lines. Opt in per image with the title:
 *
 *   ![What the image shows](./diagram.png "backdrop-light")
 *
 * "backdrop-light" is for dark artwork and "backdrop-dark" for light artwork.
 * The title becomes a data-backdrop attribute, styled in global.css, so it
 * never shows as a tooltip. Any other title is left as it is.
 * A Sätteri HTML-tree (hast) plugin; see markdown.processor in astro.config.mjs.
 */
export const imageBackdrop = {
  name: "image-backdrop",
  element: {
    filter: ["img"],
    visit(node, ctx) {
      const backdrop = /^backdrop-(light|dark)$/.exec(node.properties?.title ?? "")?.[1];
      if (!backdrop) return;
      ctx.setProperty(node, "title", null);
      ctx.setProperty(node, "data-backdrop", backdrop);
    },
  },
};
