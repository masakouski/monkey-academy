/** Non-empty lines of a CMS text field → paragraphs. */
export const toParagraphs = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
