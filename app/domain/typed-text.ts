// How text typed into a form is read (A22): one rule for every form.

/** The characters legacy's trimming removes from both ends: space, tab, line feed, carriage return, vertical tab. */
const TRIMMED = " \t\n\r\u000b";

function trimEnds(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && TRIMMED.includes(text[start]!)) start++;
  while (end > start && TRIMMED.includes(text[end - 1]!)) end--;
  return text.slice(start, end);
}

/**
 * A form value as text: anything that is not text reads as empty; NUL characters are removed; with `trim`, the
 * characters of TRIMMED are removed from both ends (only where a requirement says the text is trimmed).
 */
export function readTyped(value: unknown, options: { trim: boolean }): string {
  if (typeof value !== "string") return "";
  const text = value.replaceAll("\u0000", "");
  return options.trim ? trimEnds(text) : text;
}

/** A typed email address as sign-in compares it with the stored one: read, trimmed and lower-cased (S-01.01.02 #1, #2). */
export function normaliseAddress(value: unknown): string {
  return readTyped(value, { trim: true }).toLowerCase();
}
