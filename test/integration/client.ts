// A small browser for the integration tests: it keeps cookies, reads the form token from the page, and posts forms
// with the site's Origin as a browser would.

export type Reply = { status: number; location: string | null; setCookies: string[]; html: string };

export class Browser {
  readonly cookies = new Map<string, string>();
  readonly base: string;
  readonly origin: string;
  /** Headers sent with every request, as a proxy in front of the server would add them (X-Forwarded-For). */
  readonly headers: Record<string, string>;

  /** `origin` is what the browser sends as Origin on a post: the site address it was opened at. */
  constructor(base: string, origin = base, headers: Record<string, string> = {}) {
    this.base = base;
    this.origin = origin;
    this.headers = headers;
  }

  private cookieHeader(): string {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  private keep(res: Response): string[] {
    const set = res.headers.getSetCookie();
    for (const c of set) {
      const [pair, ...attrs] = c.split(";");
      const eq = pair!.indexOf("=");
      const name = pair!.slice(0, eq).trim();
      const value = pair!.slice(eq + 1).trim();
      const expired = attrs.some((a) => /^\s*expires=thu, 01 jan 1970/i.test(a));
      if (value === "" || expired) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return set;
  }

  async get(path: string): Promise<Reply> {
    const res = await fetch(new URL(path, this.base), { redirect: "manual", headers: { ...this.headers, Cookie: this.cookieHeader() } });
    const setCookies = this.keep(res);
    return { status: res.status, location: res.headers.get("location"), setCookies, html: await res.text() };
  }

  /** Posts `fields` to `path` as a form; the token is the one the last page showed unless `token` is given. */
  async post(
    path: string,
    fields: Record<string, string>,
    options: { token?: string | null; origin?: string | null } = {},
  ): Promise<Reply> {
    const body = new URLSearchParams(fields);
    const token = options.token === undefined ? this.lastToken : options.token;
    if (token !== null && token !== undefined) body.set("form_token", token);
    const headers: Record<string, string> = { ...this.headers, Cookie: this.cookieHeader(), "Content-Type": "application/x-www-form-urlencoded" };
    const origin = options.origin === undefined ? this.origin : options.origin;
    if (origin !== null) headers.Origin = origin;
    const res = await fetch(new URL(path, this.base), { method: "POST", redirect: "manual", headers, body });
    const setCookies = this.keep(res);
    return { status: res.status, location: res.headers.get("location"), setCookies, html: await res.text() };
  }

  lastToken: string | undefined;

  /** Opens a page and remembers the form token it carries. */
  async open(path: string): Promise<Reply> {
    const r = await this.get(path);
    this.lastToken = /name="form_token" value="([^"]+)"/.exec(r.html)?.[1];
    return r;
  }

  /** Signs in through the sign-in page; returns the reply to the post. */
  async signIn(address: string, password: string, next?: string): Promise<Reply> {
    const path = next === undefined ? "/sign-in" : `/sign-in?next=${encodeURIComponent(next)}`;
    await this.open(path);
    return this.post(path, { email: address, password });
  }

  /** The words the page frame shows about who is signed in, or null when it offers "Sign in". */
  async whoIsSignedIn(): Promise<string | null> {
    const r = await this.get("/");
    return /<li>(Signed in as [^<]*)<\/li>/.exec(r.html)?.[1] ?? null;
  }

  /** The session identifier the session cookie carries (the cookie is signed: "<base64 of the JSON id>.<signature>"). */
  sessionId(): string | null {
    const v = this.cookies.get("session");
    if (!v) return null;
    return JSON.parse(Buffer.from(decodeURIComponent(v).split(".")[0]!, "base64").toString("utf8")) as string;
  }
}

/** The session cookie's Set-Cookie value in a reply, if any. */
export const sessionCookie = (r: Reply) => r.setCookies.find((c) => c.startsWith("session="));

/** The messages a page shows through the shared message component (A17), as a person reads them. */
export const messageText = (html: string) => [...html.matchAll(/data-message-text="">([^<]*)</g)].map((m) => m[1]!.replaceAll("&#x27;", "'"));
