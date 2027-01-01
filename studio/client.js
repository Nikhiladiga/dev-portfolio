import {
  createIcons,
  ChevronsUpDown,
  SquarePen,
  PenLine,
  CodeXml,
  SlidersHorizontal,
  Eye,
  Send,
  Plus,
  X,
} from "lucide";
import { writingDesk } from "./editor.js";
import { publishing } from "./publishing.js";

const $ = (id) => document.getElementById(id);
const field = (id) => $(id).value.trim();
const studio = "/studio/";
createIcons({
  icons: { ChevronsUpDown, SquarePen, PenLine, CodeXml, SlidersHorizontal, Eye, Send, Plus, X },
});

async function api(route, value) {
  const response = await fetch(studio + "api/" + route, {
    method: value ? "POST" : "GET",
    headers: { "X-Studio": "1", "Content-Type": value instanceof File ? value.type : "application/json" },
    body: value instanceof File ? value : JSON.stringify(value),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function warn(message = "") {
  $("warning").textContent = message;
  $("warning").hidden = !message;
}
function resize(input) {
  input.style.height = "auto";
  input.style.height = input.scrollHeight + "px";
}
function fit() {
  resize($("title"));
  resize($("description"));
}

let post, desk, library, timer, pending;
let version = 0,
  saved = 0;
function status() {
  $("save").textContent = pending ? "Saving…" : saved === version ? "Saved" : "Save";
  $("save").disabled = !!pending || saved === version;
  $("preview").disabled = !post?.draft && saved !== version;
  $("preview").title = $("preview").disabled ? "Save your changes to preview" : "Open article preview";
}
function countWords() {
  const n = desk.text().match(/\S+/g)?.length ?? 0;
  $("count").textContent =
    n.toLocaleString() +
    (n === 1 ? " word" : " words") +
    "  ·  " +
    Math.max(1, Math.ceil(n / 200)) +
    " min read";
}
function changed() {
  version++;
  status();
  countWords();
  if (post.draft) {
    clearTimeout(timer);
    timer = setTimeout(() => save().catch(() => {}), 1100);
  }
}

async function save() {
  clearTimeout(timer);
  if (pending) await pending;
  if (!post || saved === version) return;
  const writing = version;
  const title = field("title"),
    description = field("description");
  const body = desk.text();
  pending = api("posts/" + post.id, { ...post, title, description, body })
    .then((result) => {
      Object.assign(post, { title, description, body, revision: result.revision });
      document.title = title + " · Studio";
      saved = writing;
      warn();
    })
    .catch((error) => {
      warn(error.message);
      throw error;
    })
    .finally(() => {
      pending = null;
      status();
    });
  status();
  await pending;
}

async function openPost(id) {
  if (id === post?.id) return $("articles").close();
  if (post?.draft) await save();
  location.assign(studio + "?post=" + id);
}

function list() {
  const container = $("list");
  container.replaceChildren();
  const query = field("search").toLowerCase();
  const results = library.posts.filter(
    (item) => item.title.toLowerCase().includes(query) || item.id.includes(query),
  );
  for (const item of results) {
    const button = document.createElement("button");
    button.textContent = item.title;
    button.onclick = () => openPost(item.id).catch(() => $("articles").close());
    const state = document.createElement("small");
    state.textContent = item.draft ? "Draft" : item.pubDate;
    if (item.id === post?.id) button.setAttribute("aria-current", "page");
    button.append(state);
    container.append(button);
  }
  if (!results.length)
    container.textContent =
      library.hosted && !query ? "No private drafts yet. Create your first draft." : "No matching articles.";
}

async function showLibrary() {
  library = await api("posts");
  $("search").value = "";
  list();
  $("download").hidden = !post;
  $("articles").showModal();
  $("search").focus();
}
$("download").onclick = () =>
  cloudAction(async () => {
    const { download } = await import("./cloud/reader.js");
    await download(post, await api("images/" + post.id), imageURL);
  });
$("logout").onclick = () =>
  cloudAction(async () => {
    await api("logout", {});
    location.replace(studio);
  });
async function cloudAction(action) {
  const message = $("cloud-message");
  message.hidden = true;
  try {
    await save();
    await action();
  } catch (error) {
    message.hidden = false;
    message.textContent = error.message;
  }
}
$("search").oninput = list;
$("library").onclick = () => showLibrary().catch((error) => warn(error.message));
$("new").onclick = $("compose").onclick = () => {
  $("articles").close();
  $("create").showModal();
};
document
  .querySelectorAll(".close")
  .forEach((button) => (button.onclick = () => button.closest("dialog").close()));

function submit(id, action) {
  const form = $(id);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const note = form.querySelector('[role="alert"]');
    note.textContent = "";
    event.submitter.disabled = true;
    try {
      await action(form.elements);
      form.closest("dialog").close();
    } catch (error) {
      note.textContent = error.message;
    } finally {
      event.submitter.disabled = false;
    }
  };
}
const inputs = $("new-form").elements;
let customSlug = false;
inputs.slug.oninput = () => (customSlug = !!inputs.slug.value);
inputs.title.oninput = () => {
  if (!customSlug)
    inputs.slug.value = inputs.title.value
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
};
submit("new-form", async ({ slug, title, description }) => {
  const result = await api("create", {
    id: slug.value,
    title: title.value,
    description: description.value,
    pubDate: new Date().toLocaleDateString("sv-SE"),
  });
  await openPost(result.id);
});

const upload = async (file) => (await api("image/" + post.id, file)).src;
const imageURL = (src) => studio + "api/image/" + post.id + "/" + src.replace(/^\.\//, "");
function renderCover() {
  const cover = $("article-cover");
  cover.hidden = !post.cover;
  if (!post.cover) return;
  cover.alt = post.coverAlt ?? "";
  cover.src = imageURL(post.cover);
}
function previewCover() {
  const preview = $("cover-preview");
  const file = $("cover").files[0];
  URL.revokeObjectURL(preview.src);
  preview.hidden = !file && !post.cover;
  if (file) preview.src = URL.createObjectURL(file);
  else if (post.cover) preview.src = imageURL(post.cover);
}
$("cover").onchange = previewCover;
$("settings").onclose = () => URL.revokeObjectURL($("cover-preview").src);
$("details").onclick = () => {
  $("settings-form").reset();
  $("path").textContent = "/articles/" + post.id + "/";
  $("tags").value = post.tags.join(", ");
  $("cover-alt").value = post.coverAlt ?? "";
  previewCover();
  $("topics").replaceChildren();
  for (const topic of library.topics) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = topic;
    input.checked = post.topics.includes(topic);
    label.append(input, topic);
    $("topics").append(label);
  }
  $("settings").showModal();
};
submit("settings-form", async () => {
  const tags = field("tags")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  if (tags.length > 6) throw new Error("Choose up to six tags.");
  const file = $("cover").files[0];
  if (file) post.cover = await upload(file);
  if (post.cover) post.coverAlt = field("cover-alt");
  renderCover();
  post.tags = tags;
  post.topics = Array.from($("topics").querySelectorAll(":checked"), (input) => input.value);
  changed();
});

function insert(kind, file) {
  const form = $("insert-form");
  form.reset();
  $("insert-title").textContent = { link: "Add link", code: "Code block", image: "Add image" }[kind];
  $("address").hidden = kind !== "link";
  $("language").hidden = kind !== "code";
  $("image-fields").hidden = kind !== "image";
  if (file) {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    form.elements.photo.files = transfer.files;
  }
  form.querySelector('[role="alert"]').textContent = "";
  $("insert").showModal();
  ({
    link: form.elements.url,
    code: form.elements.lang,
    image: file ? form.elements.alt : form.elements.photo,
  })[kind].focus();
  submit("insert-form", async ({ photo, alt, caption, url, lang }) => {
    if (kind === "link") {
      const address = url.value.trim();
      if (!/^(https?:\/\/|mailto:|\/|#)\S+$/i.test(address))
        throw new Error("Enter a web address, email link or local path.");
      desk.link(address);
    } else if (kind === "code") {
      desk.code(lang.value.trim());
    } else {
      if (!photo.files[0]) throw new Error("Choose an image first.");
      desk.image(await upload(photo.files[0]), alt.value, caption.value);
    }
  });
}

$("save").onclick = () => save().catch(() => {});
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    save().catch(() => {});
  }
});
window.addEventListener("beforeunload", (event) => {
  if (saved !== version) {
    event.preventDefault();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && post?.draft) save().catch(() => {});
});
$("preview").onclick = async () => {
  const preview = window.open("about:blank", "_blank");
  if (!preview) return warn("Allow pop-ups to preview this article.");
  preview.opener = null;
  try {
    await save();
    if (library.hosted) {
      preview.location.replace(studio + "?post=" + post.id + "&preview");
    } else {
      await api("preview", {});
      preview.location.replace("/articles/" + post.id + "/");
    }
  } catch (error) {
    preview.close();
    warn(error.message);
  }
};

async function init() {
  library = await api("posts");
  if (library.hosted) {
    $("library-title").textContent = "Private drafts";
    $("save").title = "Save private draft (⌘/Ctrl S)";
    $("cloud-actions").hidden = false;
  }
  const id = new URLSearchParams(location.search).get("post") || library.posts[0]?.id;
  if (!id || !library.posts.some((item) => item.id === id)) return showLibrary();
  post = await api("posts/" + id);
  document.title = post.title + " · Studio";
  if (library.hosted && new URLSearchParams(location.search).has("preview")) {
    const { preview } = await import("./cloud/reader.js");
    return preview(post, imageURL);
  }
  $("state").textContent = post.draft ? "Draft" : "Published";
  $("date").textContent = new Date(post.pubDate + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  for (const field of ["title", "description"]) {
    $(field).value = post[field];
    $(field).oninput = () => {
      resize($(field));
      changed();
    };
    $(field).onkeydown = (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (field === "title") $("description").focus();
      else desk.focus();
    };
  }
  renderCover();
  document.querySelector("main").hidden = false;
  desk = writingDesk(post.body, { changed, insert, imageURL });
  publishing(post, library.hosted, api, save, warn);
  fit();
  document.fonts.ready.then(fit);
  window.addEventListener("resize", fit);
  countWords();
  status();
}
init().catch((error) => warn(error.message));
