import { markdown } from "../article.js";

export async function download(post, images, imageURL) {
  const { zipSync, strToU8 } = await import("fflate");
  const { id } = post;
  const files = { "index.md": strToU8(markdown(post)) };
  for (const name of images) {
    const response = await fetch(imageURL(name));
    if (!response.ok) throw new Error("Couldn’t download an image. Please retry.");
    files[name] = new Uint8Array(await response.arrayBuffer());
  }
  const zip = zipSync({ [id]: files }, { level: 0 });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
  link.download = id + ".zip";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export async function preview(post, imageURL) {
  const { default: MarkdownIt } = await import("markdown-it");
  const md = new MarkdownIt({ html: false });
  const image = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, i, ...args) => {
    const src = tokens[i].attrGet("src");
    if (!/^\.\/[\w.-]+$/.test(src)) return md.utils.escapeHtml(tokens[i].content);
    tokens[i].attrSet("src", imageURL(src));
    return image(tokens, i, ...args);
  };
  const back = document.createElement("a");
  back.href = "/studio/?post=" + post.id;
  back.textContent = "← Back to Studio";
  const title = document.createElement("h1");
  title.textContent = post.title;
  const description = document.createElement("p");
  description.textContent = post.description;
  const article = document.createElement("article");
  article.className = "draft-preview";
  article.innerHTML = md.render(post.body);
  if (post.cover) {
    const cover = new Image();
    cover.src = imageURL(post.cover);
    cover.alt = post.coverAlt;
    article.prepend(cover);
  }
  document.querySelector("header").replaceChildren(back, "Private preview");
  const main = document.querySelector("main");
  main.replaceChildren(title, description, article);
  main.hidden = false;
}
