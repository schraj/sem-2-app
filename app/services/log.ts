import { pino, type Logger } from "pino";

// The log (A15, QR-09): one JSON line per event on standard output, with its time. What a line may say about a
// request is decided here, once: the method and the path, with the secret part of a path replaced, and never the
// query, the headers (cookies, Referer) or the body. So no line carries a password, a session identifier, a form token,
// a cancel key or a mail body.

export type { Logger };

export function createLogger(level: string): Logger {
  return pino({ level });
}

/**
 * The word "bookings" as an address may write it: in any case, any letter written as a percent-escape (React Router
 * decodes escapes and ignores case, so all of these reach the cancel page).
 */
const BOOKINGS = [..."bookings"]
  .map((c) => `(?:${c}|%${c.charCodeAt(0).toString(16)}|%${c.toUpperCase().charCodeAt(0).toString(16)})`)
  .join("");

/** A cancel key after the "bookings" segment of an address in a message or a stack, ending where the address ends. */
const KEY_IN_TEXT = new RegExp(`(\\/${BOOKINGS}\\/+)[^/?#\\s"']+`, "gi");

/** `text` with every cancel key in an address replaced by `[key]`. */
export const withoutKeys = (text: string): string => text.replace(KEY_IN_TEXT, "$1[key]");

/**
 * The path of `url` as it may be logged: no query; each segment decoded and split again, and empty segments dropped,
 * so that a key cannot hide behind an escape or a doubled slash; and everything after a "bookings" segment (any case)
 * replaced by `[key]`, but for a last segment "cancel".
 */
export function loggablePath(url: string): string {
  let segments: string[];
  try {
    // A path is read as a path, never as an address: "//bookings/…" would otherwise name a host "bookings".
    const pathname = new URL(url.startsWith("/") ? `http://localhost${url}` : url, "http://localhost").pathname;
    // Split again after decoding, so that an escaped slash ("bookings%2F<key>") cannot join two segments into one.
    segments = pathname.split("/").map(decodeURIComponent).join("/").split("/").filter(Boolean);
  } catch {
    return "[unreadable]";
  }
  const trailing = url.split(/[?#]/)[0]!.endsWith("/") && segments.length > 0 ? "/" : "";
  const at = segments.findIndex((s) => s.toLowerCase() === "bookings");
  if (at >= 0 && at < segments.length - 1) {
    // Everything after "bookings" may hold the key, however it is cut up: only a last segment "cancel" is kept, so
    // that the line still says which page was asked for.
    const last = segments.at(-1)!;
    const rest = at < segments.length - 2 && last.toLowerCase() === "cancel" ? ["[key]", last] : ["[key]"];
    segments = [...segments.slice(0, at + 1), ...rest];
  }
  return "/" + segments.join("/") + trailing;
}

/** What a log line says about a request: its method and its loggable path. */
export function requestFields(request: { method: string; url: string }): { method: string; path: string } {
  return { method: request.method, path: loggablePath(request.url) };
}

/** What a log line says about an error: its kind, code, message and where it was thrown; none of its other fields. */
export function errorFields(error: unknown): { type: string; code?: string; message: string; stack?: string } {
  if (!(error instanceof Error)) return { type: typeof error, message: "a value that is not an Error was thrown" };
  const code = (error as { code?: unknown }).code;
  return {
    type: error.name,
    ...(typeof code === "string" ? { code } : {}),
    message: withoutKeys(error.message),
    ...(error.stack ? { stack: withoutKeys(error.stack) } : {}),
  };
}
