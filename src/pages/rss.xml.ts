import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { PROFILE } from "../data/profile";
import { getWriting } from "../lib/posts";

export const GET = (async ({ site }) => {
  if (!site) throw new Error("Astro site is required");
  const writing = await getWriting();

  return rss({
    title: `${PROFILE.name} — Articles`,
    description: PROFILE.statement,
    site,
    items: writing.map((item) => ({
      title: item.title,
      description: item.description,
      pubDate: item.pubDate,
      link: item.external ? item.href : new URL(item.href, site).href,
      categories: item.tags,
    })),
  });
}) satisfies APIRoute;
