/**
 * Wraps every Markdown table in <div class="table-scroll"> so a wide table
 * scrolls sideways on small screens instead of breaking the page layout.
 * A Sätteri HTML-tree (hast) plugin; see markdown.processor in astro.config.mjs.
 */
export const tableScroll = {
  name: "table-scroll",
  element: {
    filter: ["table"],
    visit(node, ctx) {
      ctx.wrapNode(node, {
        type: "element",
        tagName: "div",
        properties: {
          className: ["table-scroll"],
          tabIndex: 0,
          role: "region",
          ariaLabel: "Scrollable table",
        },
        children: [],
      });
    },
  },
};
