// The same frontmatter format is used by ZIP exports and the publishing snapshot.
export function markdown({ id, revision, body, ...meta }) {
  const header = Object.entries(meta)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => key + ": " + JSON.stringify(value));
  return ["---", ...header, "---", "", body, ""].join("\n");
}
