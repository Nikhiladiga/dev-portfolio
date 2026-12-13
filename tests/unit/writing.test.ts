import { expect, it } from "vitest";
import { mergeWriting } from "../../src/lib/writing";

const post = {
  id: "goodbye-docker",
  title: "Goodbye Docker*",
  description: "Apple containers on macOS.",
  pubDate: new Date("2026-07-03"),
  tags: ["Docker"],
  body: "word ".repeat(400),
  mediumUrl: "https://nikhiladigaz.medium.com/goodbye-docker-c70415a4b144",
};

it("lists posts on this site and drops their Medium copies", () => {
  const writing = mergeWriting(
    [post],
    [
      {
        id: "goodbye-docker",
        title: "Goodbye Docker*",
        url: "https://nikhiladigaz.medium.com/goodbye-docker-c70415a4b144?source=rss",
        pubDate: new Date("2026-07-03"),
        tags: [],
      },
      {
        id: "medium-only",
        title: "Only on Medium",
        url: "https://nikhiladigaz.medium.com/only-on-medium-0123456789ab",
        pubDate: new Date("2026-08-01"),
        tags: [],
        readingMinutes: 4,
      },
    ],
  );

  expect(writing.map(({ href, external }) => ({ href, external }))).toEqual([
    {
      href: "https://nikhiladigaz.medium.com/only-on-medium-0123456789ab",
      external: true,
    },
    { href: "/articles/goodbye-docker/", external: false },
  ]);
  expect(writing[1].readingMinutes).toBe(2);
  expect(writing[1].description).toBe("Apple containers on macOS.");
});
