/**
 * Swaps the few GitHub theme colors that fall under WCAG AA (4.5:1) on their
 * own code background, leaving the rest of both palettes alone. A Shiki
 * transformer; see markdown.shikiConfig in astro.config.mjs.
 *
 * With two themes Shiki puts the light color in `color` and the dark one in
 * `--shiki-dark`, so each palette is corrected separately.
 */
const REPLACEMENTS = {
  // On #ffffff. Variables, list markers and changed lines: 3.5:1 to 5.5:1.
  color: { "#e36209": "#b04a00" },
  // On #24292e. Comments: 3.0:1 to 6.0:1.
  "--shiki-dark": { "#6a737d": "#9da7b3" },
};

export const accessibleCodeColors = {
  name: "accessible-code-colors",
  tokens(lines) {
    for (const token of lines.flat()) {
      const style = token.htmlStyle;
      if (!style || typeof style !== "object") continue;
      for (const [property, colors] of Object.entries(REPLACEMENTS)) {
        const replacement = colors[style[property]?.toLowerCase()];
        if (replacement) style[property] = replacement;
      }
    }
  },
};
