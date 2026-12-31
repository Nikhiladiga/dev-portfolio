import { describe, expect, it } from "vitest";
import {
  articleSchema,
  githubSnapshotSchema,
  patentSchema,
  projectSchema,
} from "../../src/content.schema";

describe("content schemas", () => {
  it("accepts a project with a website and a repository", () => {
    const project = {
      title: "Subtly",
      description: "Style subtitles in Chrome.",
      repositoryUrl: "https://github.com/Nikhiladiga/subtly",
      websiteUrl: "https://getsubtly.pages.dev/",
      technologies: ["Chrome", "JavaScript"],
    };
    expect(projectSchema.parse(project)).toEqual(project);
  });

  it("rejects repository paths that could change a pull request URL", () => {
    expect(() => githubSnapshotSchema.parse({
      publicRepositories: 38,
      pullRequests: [{
        repository: "owner/repo?redirect=other",
        number: 5,
        title: "Improve search",
        status: "open",
        openedAt: "2026-12-20T00:00:00Z",
      }],
    })).toThrow();
  });

  it("rejects non-HTTPS article URLs", () => {
    expect(() =>
      articleSchema.parse({
        id: "unsafe",
        title: "Unsafe",
        url: "javascript:alert(1)",
        pubDate: "2026-09-06",
        tags: [],
      }),
    ).toThrow();
  });

  it("requires a patent source URL", () => {
    expect(() =>
      patentSchema.parse({
        title: "Port-to-port tunnel",
        number: "US12500864B2",
        granted: "2025-12-16",
        description: "Secure remote access.",
      }),
    ).toThrow();
  });
});
