export const TOPICS = ["AI", "Developer Tools", "Infrastructure", "Web", "Mobile", "Personal"] as const;
export type Topic = (typeof TOPICS)[number];

export function words(text: string): string[] {
  return text.toLowerCase().replaceAll("artificial intelligence", "ai").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

// Match prefixes, but keep short terms like AI and CI as whole words.
export function matchesSearch(index: string, terms: string[]): boolean {
  const padded = ` ${index} `;
  return terms.every((term) => padded.includes(term.length <= 2 ? ` ${term} ` : ` ${term}`));
}
