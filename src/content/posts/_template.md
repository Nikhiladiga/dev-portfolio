---
# Copy this file to src/content/posts/<url-slug>/index.md and put the post's
# images in the same folder. Files starting with "_" are never published.
title: "Your article title"
# Shown under the title, in search results and on social cards (max 200).
description: "One or two sentences that say what the reader will get from this."
pubDate: 2026-12-13
# updatedDate: 2026-12-20
# Choose relevant filters from AI, Developer Tools, Infrastructure, Web, Mobile and Personal.
topics: ["Developer Tools"]
tags: ["Topic", "Another topic"]
# Optional cover. Without one the site generates a sharing card from the title.
# cover: "./cover.png"
# coverAlt: "What the image shows"
# For a transparent cover: "light" if its artwork is dark, "dark" if it is light.
# coverBackdrop: "light"
# Drafts render in `npm run dev` but are left out of the built site.
draft: true
# If the post is also on Medium, link the Medium copy here, and set that
# story's canonical link to this page's URL.
# mediumUrl: "https://nikhiladigaz.medium.com/..."
---

Write in Markdown. Use `##` and `###` for headings: the title is the page's
only top-level heading.

![What the image shows](./diagram.png)
_An italic line straight after an image becomes its caption._

A transparent image with dark artwork disappears on the dark theme. Give it a
light backdrop with the title "backdrop-light" (or "backdrop-dark" for light
artwork):

![What the image shows](./diagram.png "backdrop-light")

```ts
// Give fenced code blocks a language for syntax highlighting.
const answer = 42;
```
