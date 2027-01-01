import { Compartment, EditorState, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, keymap, placeholder } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import {
  createElement,
  Bold,
  Italic,
  Link,
  Code,
  Heading2,
  Heading3,
  Quote,
  List,
  ListOrdered,
  Image,
  SquareCode,
  Minus,
} from "lucide";

const $ = (id) => document.getElementById(id);
const highlights = HighlightStyle.define([
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.link, class: "link" },
  { tag: [tags.keyword, tags.bool, tags.null], color: "#8a3597" },
  { tag: [tags.string, tags.attributeValue], color: "#0b7057" },
  { tag: [tags.number, tags.function(tags.variableName)], color: "#245ab1" },
  { tag: [tags.comment, tags.meta, tags.processingInstruction], color: "#697780" },
]);

class Photo extends WidgetType {
  constructor(src, alt) {
    super();
    this.src = src;
    this.alt = alt;
  }
  eq(other) {
    return other.src === this.src && other.alt === this.alt;
  }
  toDOM(view) {
    const img = document.createElement("img");
    img.src = this.src;
    img.alt = this.alt;
    img.title = "Click to edit the image reference";
    img.onload = () => view.requestMeasure();
    img.onclick = () => {
      view.dispatch({ selection: { anchor: view.posAtDOM(img) } });
      view.focus();
    };
    return img;
  }
}

function codeBounds(doc, node) {
  if (node.name !== "FencedCode" || node.lastChild.name !== "CodeMark") return;
  const start = doc.lineAt(node.from).to + 1;
  const end = doc.lineAt(node.to).from - 1;
  if (start <= end) return { start, end };
}

// Only decorate the view. The document itself always holds the original Markdown.
function writingMode(imageURL) {
  function decorate(state) {
    const { doc, selection } = state;
    const ranges = [];
    const fences = [];
    const hide = (a, b) => {
      if (a < b) ranges.push(Decoration.replace({}).range(a, b));
    };
    const lineStyle = (pos, name) =>
      ranges.push(Decoration.line({ class: name }).range(doc.lineAt(pos).from));
    syntaxTree(state).iterate({
      enter({ name, from, to, node }) {
        const editing = selection.main.empty && selection.main.head >= from && selection.main.head <= to;
        if (name === "FencedCode") {
          const code = codeBounds(doc, node);
          if (code) {
            fences.push(
              Decoration.replace({ opening: true }).range(from, code.start),
              Decoration.replace({}).range(code.end, to),
            );
          }
          const first = doc.lineAt(code?.start ?? from).number;
          const last = doc.lineAt(code?.end ?? to).number;
          for (let i = first; i <= last; i++) {
            const classes =
              "code-line" + (i === first ? " code-first" : "") + (i === last ? " code-last" : "");
            lineStyle(i === first ? from : doc.line(i).from, classes);
          }
          return false;
        }
        if (/^ATXHeading/.test(name)) {
          lineStyle(from, "heading h" + name.at(-1));
          if (!editing) hide(from, node.firstChild.to + (node.firstChild.to < to ? 1 : 0));
        }
        if (name === "Blockquote") {
          for (let i = doc.lineAt(from).number; i <= doc.lineAt(to).number; i++)
            lineStyle(doc.line(i).from, "quote");
        }
        if (name === "Image" && !editing && doc.lineAt(from).from === from && doc.lineAt(to).to === to) {
          const match = doc.sliceString(from, to).match(/^!\[(.*)\]\(\.\/([\w.-]+)(?: ".*")?\)$/);
          if (match) {
            const widget = new Photo(imageURL(match[2]), match[1]);
            ranges.push(Decoration.replace({ widget, block: true }).range(from, to));
            if (to < doc.length && doc.lineAt(to + 1).text.startsWith("_")) lineStyle(to + 1, "caption");
            return false;
          }
        }
        if (name === "InlineCode") ranges.push(Decoration.mark({ class: "inline-code" }).range(from, to));
        if (editing) return;
        if (["Emphasis", "StrongEmphasis", "InlineCode", "Strikethrough"].includes(name)) {
          hide(from, node.firstChild.to);
          hide(node.lastChild.from, to);
        }
        if (name === "Link" && node.getChild("URL")) {
          const marks = node.getChildren("LinkMark");
          hide(from, marks[0].to);
          hide(marks[1].from, to);
        }
      },
    });
    return { decorations: Decoration.set(ranges.concat(fences), true), fences: Decoration.set(fences) };
  }
  return StateField.define({
    create: decorate,
    update: (old, tr) =>
      tr.docChanged || tr.selection || syntaxTree(tr.startState) !== syntaxTree(tr.state)
        ? decorate(tr.state)
        : old,
    provide: (field) => [
      EditorView.decorations.from(field, (value) => value.decorations),
      EditorView.atomicRanges.of((view) => view.state.field(field).fences),
    ],
  });
}

export function writingDesk(body, { changed, insert, imageURL }) {
  const mode = new Compartment();
  const visual = writingMode(imageURL);
  const toolbar = $("toolbar"),
    plus = $("plus"),
    blocks = $("blocks");
  const narrow = matchMedia("(max-width:640px)");
  function placeInsertButton() {
    (narrow.matches ? document.querySelector(".actions") : $("page")).prepend(plus);
    closeMenu();
  }
  narrow.addEventListener("change", placeInsertButton);
  placeInsertButton();
  const selection = () => view.state.selection.main;
  const selected = () => view.state.sliceDoc(selection().from, selection().to);

  function replace(text, start, end = start, from = selection().from, to = selection().to) {
    view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + start, head: from + end },
      scrollIntoView: true,
    });
    view.focus();
    return true;
  }
  function wrap(mark) {
    const { from, to } = selection();
    const length = mark.length;
    const text = selected();
    if (text.length >= 2 * length && text.startsWith(mark) && text.endsWith(mark)) {
      return replace(text.slice(length, -length), 0, text.length - 2 * length);
    }
    if (
      from >= length &&
      view.state.sliceDoc(from - length, from) === mark &&
      view.state.sliceDoc(to, to + length) === mark
    ) {
      return replace(text, 0, text.length, from - length, to + length);
    }
    const content = text.trim();
    if (!content) return replace(mark + mark, length);
    const start = text.indexOf(content);
    return replace(
      text.slice(0, start) + mark + content + mark + text.slice(start + content.length),
      start + length,
      start + length + content.length,
    );
  }
  function prefix(mark) {
    const doc = view.state.doc;
    const from = doc.lineAt(selection().from).from,
      to = doc.lineAt(selection().to).to;
    const lines = doc.sliceString(from, to).split("\n");
    const remove = lines[0].startsWith(mark);
    const text = lines
      .map((line, i) => {
        const clean = line.replace(/^(?:#{1,6}|>|[-*+]|\d+\.) /, "");
        return (remove ? "" : mark === "1. " ? i + 1 + ". " : mark) + clean;
      })
      .join("\n");
    return replace(text, text.length, text.length, from, to);
  }
  function currentBlock() {
    let node = syntaxTree(view.state).resolve(selection().head, -1);
    while (node.parent && node.parent.name !== "Document") node = node.parent;
    return node;
  }
  function block(text, offset = text.length + 2, from = selection().from) {
    let { to } = selection();
    const { doc } = view.state;
    const current = currentBlock();
    if (current.name === "FencedCode") from = to = current.to;
    const before =
      from === 0 ? "" : doc.lineAt(from).from < from ? "\n\n" : doc.lineAt(from - 1).length ? "\n" : "";
    const after = doc.sliceString(to, to + 2).startsWith("\n\n")
      ? ""
      : doc.sliceString(to, to + 1) === "\n"
        ? "\n"
        : "\n\n";
    replace(before + text + after, before.length + offset, before.length + offset, from, to);
  }

  function code(lang, from) {
    const fence = selected().includes("```") ? "~~~~" : "```";
    const start = fence + lang + "\n";
    block(start + selected() + "\n" + fence, start.length + selected().length, from);
  }
  function startCode(view, from, to, text) {
    if (!view.state.field(visual, false) || from !== to || !text.endsWith("`")) return false;
    const line = view.state.doc.lineAt(from);
    if (from !== line.to || line.text + text !== "```" || currentBlock().name === "FencedCode") return false;
    code("", line.from);
    return true;
  }
  // Atomic ranges skip the inside of a fence, but still allow a caret on its outer edge.
  function keepCaretInCode(tr) {
    if (tr.docChanged || (!tr.selection && !tr.reconfigured) || !tr.newSelection.main.empty) return tr;
    const state = tr.reconfigured ? tr.state : tr.startState;
    const { head } = tr.newSelection.main;
    const previous = tr.startState.selection.main.head;
    let anchor = head;
    state.field(visual, false)?.fences.between(head, head, (from, to, deco) => {
      if (deco.spec.opening && head < to)
        anchor = previous === to && head === from && from > 0 ? from - 1 : to;
      if (!deco.spec.opening && head > from)
        anchor = previous === from && head === to && to < state.doc.length ? to + 1 : from;
    });
    return anchor === head ? tr : [tr, { selection: { anchor } }];
  }
  function codeKey(key) {
    const { head, empty } = selection();
    if (!empty || !view.state.field(visual, false)) return false;
    const { doc } = view.state;
    const node = currentBlock();
    const bounds = codeBounds(doc, node);
    if (!bounds) return false;
    const { start, end } = bounds;
    if (key === "Backspace") {
      if (head !== start) return false;
      return replace(doc.sliceString(start, end), 0, 0, node.from, node.to);
    }
    if (key === "Delete") return head === end;
    const blank = head === end && start < end && !doc.lineAt(end).text.trim();
    if (key === "Enter" && !blank) return false;
    const tail = doc.sliceString(node.to, node.to + 4);
    const gap = tail.match(/^\n*/)[0].length;
    const closing = doc.sliceString(end, node.to);
    const offset = closing.length + 2;
    return replace(
      closing + (gap === tail.length ? "\n\n" : "\n\n\n\n"),
      offset,
      offset,
      blank ? doc.lineAt(end).from - 1 : end,
      node.to + gap,
    );
  }

  function closeMenu() {
    blocks.hidden = true;
    plus.setAttribute("aria-expanded", "false");
  }
  function position() {
    toolbar.hidden = true;
    if (!view.hasFocus && blocks.hidden) return;
    const { from, to, head, empty } = selection();
    const pos = view.coordsAtPos(head);
    if (!pos) return;
    plus.style.top = pos.top - $("page").getBoundingClientRect().top + (pos.bottom - pos.top) / 2 + "px";
    if (!empty) {
      const a = view.coordsAtPos(from),
        b = view.coordsAtPos(to);
      if (!a || !b) return;
      toolbar.hidden = false;
      const center = (a.left + b.right) / 2;
      toolbar.style.left =
        Math.max(6, Math.min(innerWidth - toolbar.offsetWidth - 6, center - toolbar.offsetWidth / 2)) + "px";
      toolbar.style.top = (a.top > 128 ? a.top - toolbar.offsetHeight - 9 : b.bottom + 9) + "px";
    }
  }
  function pasteImage(event, view) {
    const file = (event.clipboardData ?? event.dataTransfer)?.files[0];
    if (!file) return false;
    event.preventDefault();
    if (event.type === "drop") {
      const at = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (at != null) view.dispatch({ selection: { anchor: at } });
    }
    insert("image", file);
    return true;
  }

  const view = new EditorView({
    parent: $("editor"),
    state: EditorState.create({
      doc: body,
      extensions: [
        history(),
        markdown({ base: markdownLanguage, codeLanguages: languages }),
        syntaxHighlighting(highlights),
        mode.of(visual),
        EditorView.lineWrapping,
        placeholder("Start writing…"),
        EditorView.contentAttributes.of({ "aria-label": "Article text", spellcheck: "true" }),
        EditorView.domEventHandlers({ drop: pasteImage, paste: pasteImage }),
        EditorView.inputHandler.of(startCode),
        EditorState.transactionFilter.of(keepCaretInCode),
        keymap.of([
          { key: "Mod-Enter", run: () => codeKey("Mod-Enter") },
          { key: "Backspace", run: () => codeKey("Backspace") },
          { key: "Delete", run: () => codeKey("Delete") },
          {
            key: "Enter",
            run: () => {
              if (codeKey("Enter")) return true;
              const { head, empty } = selection();
              if (!empty || !view.state.field(visual, false) || !view.state.doc.lineAt(head).length)
                return false;
              const block = currentBlock();
              if (block.name !== "Paragraph" && !block.name.startsWith("ATXHeading")) return false;
              return replace("\n\n", 2);
            },
          },
          { key: "Mod-b", run: () => wrap("**") },
          { key: "Mod-i", run: () => wrap("_") },
          {
            key: "Mod-k",
            run: () => {
              insert("link");
              return true;
            },
          },
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changed();
          if (update.docChanged || update.selectionSet || update.focusChanged || update.geometryChanged)
            requestAnimationFrame(position);
        }),
      ],
    }),
  });
  if (view.state.field(visual).fences.size) view.dispatch({ selection: { anchor: 0 } });
  const actions = [
    ["Bold", Bold, () => wrap("**")],
    ["Italic", Italic, () => wrap("_")],
    ["Link", Link, () => insert("link")],
    ["Inline code", Code, () => wrap("`")],
    ["Heading", Heading2, () => prefix("## ")],
    ["Subheading", Heading3, () => prefix("### ")],
    ["Quote", Quote, () => prefix("> ")],
    ["Image", Image, () => insert("image")],
    ["Code block", SquareCode, () => insert("code")],
    ["Bullet list", List, () => prefix("- ")],
    ["Numbered list", ListOrdered, () => prefix("1. ")],
    ["Divider", Minus, () => block("---")],
  ];
  for (const [label, icon, run] of actions) {
    for (const menu of [blocks, toolbar]) {
      if (menu === toolbar && ["Image", "Divider", "Bullet list", "Numbered list"].includes(label)) continue;
      const button = document.createElement("button");
      button.title = label;
      button.setAttribute("aria-label", label);
      button.append(createElement(icon));
      if (menu === blocks) button.append(label);
      button.onmousedown = (e) => e.preventDefault();
      button.onclick = () => {
        closeMenu();
        toolbar.hidden = true;
        run();
      };
      menu.append(button);
    }
  }
  plus.onmousedown = (e) => e.preventDefault();
  plus.onclick = () => {
    if (!blocks.hidden) return closeMenu();
    toolbar.hidden = true;
    plus.setAttribute("aria-expanded", "true");
    const box = plus.getBoundingClientRect();
    blocks.hidden = false;
    blocks.style.left = Math.max(8, box.left) + "px";
    blocks.style.top = Math.max(8, Math.min(innerHeight - blocks.offsetHeight - 10, box.bottom + 6)) + "px";
  };
  document.addEventListener("pointerdown", (e) => {
    if (!blocks.contains(e.target) && !plus.contains(e.target)) closeMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeMenu();
      toolbar.hidden = true;
    }
  });
  window.addEventListener(
    "scroll",
    () => {
      closeMenu();
      position();
    },
    { passive: true },
  );
  window.addEventListener("resize", position);
  function setMode(raw) {
    $("source").setAttribute("aria-pressed", String(raw));
    $("write").setAttribute("aria-pressed", String(!raw));
    $("editor").classList.toggle("raw", raw);
    view.dispatch({ effects: mode.reconfigure(raw ? [] : visual) });
    view.focus();
  }
  $("write").onclick = () => setMode(false);
  $("source").onclick = () => setMode(true);

  return {
    text: () => view.state.doc.toString(),
    focus: () => view.focus(),
    link(url) {
      const label = selected() || "Link text";
      replace(
        "[" + label + "](" + url.replaceAll(")", "%29").replaceAll("(", "%28") + ")",
        1,
        label.length + 1,
      );
    },
    code,
    image(src, alt, caption) {
      const text =
        "![" + alt.replaceAll("]", "\\]") + "](" + src + ")" + (caption ? "\n_" + caption + "_" : "");
      block(text);
    },
  };
}
