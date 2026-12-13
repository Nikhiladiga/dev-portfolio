/**
 * Gives every highlighted code block a header bar with its language and a
 * Copy button:
 *
 *   <div class="code-block">
 *     <div class="code-block-bar"><span>Shell</span><button data-copy-code hidden>…</button></div>
 *     <pre class="astro-code" data-language="bash">…</pre>
 *   </div>
 *
 * The bar is built here so it takes up its space from first paint; the button
 * stays hidden until src/components/ui/CodeCopy.astro wires it up.
 * A Sätteri HTML-tree (hast) plugin; see markdown.processor in astro.config.mjs.
 */

const LANGUAGE_NAMES = {
  bash: "Shell",
  sh: "Shell",
  shell: "Shell",
  zsh: "Shell",
  console: "Shell",
  javascript: "JavaScript",
  js: "JavaScript",
  jsx: "JSX",
  typescript: "TypeScript",
  ts: "TypeScript",
  tsx: "TSX",
  json: "JSON",
  yaml: "YAML",
  yml: "YAML",
  html: "HTML",
  xml: "XML",
  css: "CSS",
  sql: "SQL",
  python: "Python",
  py: "Python",
  swift: "Swift",
  java: "Java",
  kotlin: "Kotlin",
  go: "Go",
  rust: "Rust",
  dockerfile: "Dockerfile",
  markdown: "Markdown",
  md: "Markdown",
  toml: "TOML",
  ini: "INI",
  graphql: "GraphQL",
  plaintext: "Code",
  text: "Code",
  txt: "Code",
};

export function languageName(language) {
  if (!language) return "Code";
  return LANGUAGE_NAMES[language.toLowerCase()] ?? language.charAt(0).toUpperCase() + language.slice(1);
}

const copyIcon = {
  type: "element",
  tagName: "svg",
  properties: {
    viewBox: "0 0 24 24",
    width: 14,
    height: 14,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.5,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    ariaHidden: "true",
  },
  children: [
    { type: "element", tagName: "rect", properties: { x: 9, y: 9, width: 12, height: 12 }, children: [] },
    { type: "element", tagName: "path", properties: { d: "M5 15V5a2 2 0 0 1 2-2h8" }, children: [] },
  ],
};

export const codeBlock = {
  name: "code-block",
  element: {
    filter: ["pre"],
    visit(node, ctx) {
      const language = node.properties?.dataLanguage;
      const bar = {
        type: "element",
        tagName: "div",
        properties: { className: ["code-block-bar"] },
        children: [
          {
            type: "element",
            tagName: "span",
            properties: { className: ["code-block-language"] },
            children: [{ type: "text", value: languageName(language) }],
          },
          {
            type: "element",
            tagName: "button",
            properties: {
              type: "button",
              className: ["code-copy"],
              dataCopyCode: "",
              hidden: true,
              ariaLabel: "Copy code to clipboard",
            },
            children: [
              copyIcon,
              {
                type: "element",
                tagName: "span",
                properties: { dataCopyLabel: "" },
                children: [{ type: "text", value: "Copy" }],
              },
            ],
          },
        ],
      };
      ctx.replaceNode(node, {
        type: "element",
        tagName: "div",
        properties: { className: ["code-block"] },
        children: [bar, node],
      });
    },
  },
};
