import { pino, type Logger } from "pino";

// The log (A15, QR-09): one JSON line per event on standard output, with its time. What a line may say about a
// request is decided here, once: the method and the path, with the secret part of a path replaced, and never the
// query, the headers (cookies, Referer) or the body. So no line carries a password, a session identifier, a form token,
// a cancel key or a mail body.

export type { Logger };

export function createLogger(level: string): Logger {
  return pino({ level });
}

/** A cancel key in a path (the page's address is matched without regard to case), wherever the path is written. */
const CANCEL_KEY = /(\/bookings\/)[^/?#\s"']+(\/cancel)/gi;

/** `text` with every cancel key in an address replaced by `[key]`. */
export const withoutKeys = (text: string): string => text.replace(CANCEL_KEY, "$1[key]$2");

/** The path of `url` as it may be logged: no query, and a cancel key replaced by `[key]`. */
export function loggablePath(url: string): string {
  let path: string;
  try {
    path = new URL(url, "http://localhost").pathname;
  } catch {
    return "[unreadable]";
  }
  return withoutKeys(path);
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
