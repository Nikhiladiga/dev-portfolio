import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { APIRoute } from "astro";
import { create, type Font } from "fontkitten";
import sharp from "sharp";
import { PROFILE } from "../../data/profile";
import { getPublishedPosts } from "../../lib/posts";

export async function getStaticPaths() {
  const posts = await getPublishedPosts();
  return posts.filter(({ data }) => !data.cover).map(({ id, data }) => ({
    params: { slug: id },
    props: { title: data.title, topic: data.topics[0] ?? "Writing" },
  }));
}

// Use the site's font outlines directly so CI needs no system fonts.
const require = createRequire(import.meta.url);
function loadFont(name: string): Font {
  const font = create(readFileSync(require.resolve(name)));
  if (font.isCollection) throw new Error(`Expected a single font in ${name}`);
  return font;
}
const display = loadFont("@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff");
const mono = loadFont("@fontsource/space-mono/files/space-mono-latin-700-normal.woff");

function width(text: string, size: number, font = display) {
  return font.glyphsForString(text).reduce((sum, glyph) => sum + glyph.advanceWidth, 0) * size / font.unitsPerEm;
}

function line(text: string, x: number, y: number, size: number, font = display) {
  const scale = size / font.unitsPerEm;
  let offset = 0;
  const paths = font.glyphsForString(text).map((glyph) => {
    const path = `<path transform="translate(${offset} 0)" d="${glyph.path.toSVG()}"/>`;
    offset += glyph.advanceWidth;
    return path;
  });
  return `<g transform="translate(${x} ${y}) scale(${scale} ${-scale})">${paths.join("")}</g>`;
}

function headline(title: string) {
  const words = title.trim().split(/\s+/);
  let size = Math.min(78, ...words.map((word) => 1030 / width(word, 1)));
  let lines: string[];
  do {
    lines = [""];
    for (const word of words) {
      const next = (lines.at(-1) + " " + word).trim();
      if (width(next, size) > 1031) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    if (lines.length * size <= 278) break;
    size -= 4;
  } while (size > 0);
  const first = 305 + size * 0.3 - (lines.length - 1) * size * 0.54;
  return lines.map((text, i) => line(text, 82, first + i * size * 1.08, size)).join("");
}

export const GET: APIRoute = async ({ props, site }) => {
  const domain = site!.hostname;
  const svg = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
    <circle cx="5" cy="5" r="1.5" fill="#0095b0"/>
  </pattern></defs>
  <rect width="1200" height="630" fill="#04d9ff"/>
  <rect width="1200" height="630" fill="url(#dots)"/>
  <rect x="51" y="51" width="1110" height="540" fill="#000"/>
  <g stroke="#000" stroke-width="5">
    <rect x="40" y="40" width="1110" height="540" fill="#f2fafc"/>
    <path d="M40 473H1150"/>
    <rect x="82" y="80" width="86" height="58" fill="#04d9ff"/>
    <path fill="#04d9ff" d="M1066 60Q1070 104 1117 109Q1070 113 1066 158Q1061 113 1015 109Q1061 104 1066 60Z"/>
  </g>
  ${line("NA", 125 - width("NA", 34) / 2, 121, 34)}
  ${line(props.topic.toUpperCase(), 193, 118, 25, mono)}
  ${headline(props.title)}
  ${line(PROFILE.name, 82, 539, 38)}
  ${line(domain, 1106 - width(domain, 26, mono), 536, 26, mono)}
</svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
