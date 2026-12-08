# Spike: React Router 8 framework mode + Express 5 + strict CSP + PostgreSQL sessions

Branch `spike/rr8-framework-csp` (never merged). Run 2026-12-08, 21:28–21:34 UTC.
Versions: react-router / @react-router/{dev,express,node} 8.5.3, react 19.3.1, express 5.3.0,
helmet 8.3.1, kysely 0.29.9, pg 8.23.1, vite 8.4.2, typescript 7.0.2, @playwright/test 1.65.2
(Chromium 1255), Node v26.13.0, PostgreSQL 17 (Docker).

**Answer: yes to all six**, with two traps found (helmet's default `Referrer-Policy` breaks
no-JS form posts under React Router 8; `pg` mis-reads `date` columns) and one cost (an
anonymous session row per visitor to the sign-in page).

Final evidence: `npx playwright test` against the production build, three runs in a row:
```
✓ JavaScript on  › sign in, read seminars, book, sign out, no CSP violation
✓ JavaScript off › sign in, read seminars, book, sign out, no CSP violation
✓ a POST without the CSRF token is refused with 403 (document and data requests)
✓ the CSP check bites: an inline script without the nonce is reported
4 passed (1.3s) / 4 passed (1.2s) / 4 passed (1.1s)
```
`tsc` (TS 7.0.2) after `react-router typegen`: exit 0.

## 1. Strict CSP with a per-request nonce: **yes**

- `server.js`: a middleware puts `randomBytes(16)` in `res.locals.cspNonce`; helmet 8 takes
  `script-src 'self' (req,res) => 'nonce-…'`, `style-src 'self'`, `frame-ancestors 'none'`,
  `form-action 'self'`. helmet's default `style-src` (`'self' https: 'unsafe-inline'`) is overridden.
- The nonce reaches React through the load context: `getLoadContext` returns a
  `RouterContextProvider` with `nonceContext` set; `app/entry.server.tsx` reads
  `loadContext.get(nonceContext)` and passes it to `<ServerRouter nonce>` and to
  `renderToPipeableStream({ nonce })`. In 8.x `<ServerRouter nonce>` is the default for
  `<Links>`, `<Scripts>`, `<ScrollRestoration>` (stated in its typings,
  `react-router/dist/development/lib/dom/ssr/server.d.ts:20-26`), so `root.tsx` passes no nonce.
  Observed: every `<script>` and `<link rel=modulepreload|stylesheet>` carries the nonce.
- React Router emits no inline `style` attribute and the stylesheet is a hashed file under
  `/assets`, so `style-src 'self'` holds.
- Evidence: the test checks the header (`script-src 'self' 'nonce-…'`, no `unsafe-inline`,
  `style-src 'self'`), that the page hydrated (`data-hydrated="yes"`, set in `useEffect`),
  and fails on any `securitypolicyviolation` event, console message mentioning CSP, console
  error, page error or non-localhost request. The fixture is shown to bite: the fourth test
  inserts a nonce-less inline script and sees the violation and that it did not run.
- Problem: the nonce context key must be the same object the bundle uses, so the server
  cannot import `app/context.ts`; `entry.server.tsx` re-exports `nonceContext` and
  `server.js` takes it from `build.entry.module`.
- Not covered: `react-router dev` runs Vite's server, not `server.js`, so there is no CSP in
  development (and Vite injects inline styles there). CSP is only proven on the production
  build; CI must run E2E against the built server.

## 2. Server-side sessions in PostgreSQL via `createSessionStorage`: **yes**

- `app/session.server.ts`: `createSessionStorage({ cookie, createData, readData, updateData,
  deleteData })` over a `sessions(id text pk, data jsonb, expires_at timestamptz)` table
  (`db/schema.sql`) with Kysely. Id = 32 random bytes, base64url. Cookie: `__session`,
  `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` 8 h, `Secure` by setting; signed with a
  secret (React Router warns if unsigned; the signature is redundant with a 256-bit id but costs nothing).
- Sign-in (`app/routes/login.tsx`) deletes the anonymous session row and commits a new
  session (new id, no fixation). Sign-out (`app/routes/logout.tsx`) is a POST-only action
  that calls `destroySession` (row deleted; GET just redirects).
- Evidence: the test reads the cookie (asserts HttpOnly and SameSite Lax), decodes the id,
  sees the row exist after sign-in and gone after sign-out, with JS on and off.
- Cost found: a CSRF token on the sign-in form needs a session before sign-in, so every
  visit to `/login` without a cookie writes a row (23 rows were left after the runs).
  The real app needs expiry purging (`expires_at` is stored) and should decide whether the
  sign-in form uses a session token or a cookie-only (double-submit) token.

## 3. Synchronizer CSRF token checked in the action: **yes**

- `ensureCsrfToken` / `assertCsrf` in `app/session.server.ts` (token in the session; constant-time
  compare; `throw new Response(…, { status: 403 })`). Each action calls `assertCsrf` first;
  the root `ErrorBoundary` renders the 403.
- Evidence: test 3 posts with the session cookie and no/wrong token to the document URL
  (`/?index`), the data URL (`/_.data?index`), `/logout`, and `/login` (fresh context):
  all 403.
- Found: React Router 8 also has its own **origin check on every action**
  (`throwIfPotentialCSRFAttack`, `react-router/dist/production/lib/actions.js`; config
  `allowedActionOrigins`): if `Origin` is present and does not match the request URL's
  origin, the action is refused with 400. It compares against a URL the Express adapter
  builds from the `Host` header (and `X-Forwarded-Host` only with `trust proxy`).

## 4. Same forms with JavaScript off and on: **yes, after one fix**

- Forms are `<Form method="post">` with a hidden `csrf` input. JS on: they go through React
  Router's fetch (`POST /login.data`, `POST /_.data?index`, `POST /logout.data`, observed);
  JS off: plain HTML posts and redirects (no `.data` request, observed).
- **Problem:** with helmet's default `Referrer-Policy: no-referrer`, Chromium sends
  `Origin: null` on a no-JS form POST (Fetch spec: non-CORS, non-GET request under
  `no-referrer`). React Router 8's built-in origin check treats `null` as a mismatch and
  refuses every no-JS action with 400 ("The `request.url` origin does not match `origin`
  header…"). JS-on posts are unaffected (fetch sends the real origin), so a JS-only test
  suite would never see it. **Workaround:** `referrerPolicy: { policy: "same-origin" }` in
  helmet. Shown to bite: with helmet's default restored, the JS-off test fails with that error.

## 5. Kysely read of a `date` column, formatted in Europe/London with Temporal: **yes**

- `app/db.server.ts` (Kysely 0.29 `PostgresDialect` + `pg.Pool`), `app/routes/seminars.tsx`
  loader (join + `count` + `groupBy`). `Temporal` is global in Node 26 and typed by TS 7's
  `ESNext` lib; no polyfill.
- **Problem:** `pg` parses `date` (OID 1082) into a JS `Date` at server-local midnight, which
  shifts the day in some zones. Workaround: `pg.types.setTypeParser(1082, v => v)` and
  `Temporal.PlainDate.from(str)`. A calendar date has no zone, so "in Europe/London" only
  matters for instants; the spike also formats a `timestamptz` with
  `Instant → toZonedDateTimeISO("Europe/London")`.
- **Problem:** `toLocaleString("en-GB", { dateStyle, timeStyle, timeZoneName })` throws
  `TypeError: Invalid option` (Intl does not combine style options with field options);
  name the fields instead.
- Evidence: `2026-03-29` shows "Sunday, 29 March 2026"; `2026-07-01T00:30Z` shows
  "1 Jul 2026, 01:30 BST"; `2026-12-31T23:30Z` shows "31 Dec 2026, 23:30 GMT".

## 6. Playwright test (Chromium), JS on/off, sign in, post, fail on CSP violation: **yes**

- `tests/spike.spec.ts`, `playwright.config.ts` (retries 0; Chromium launched with
  `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost`; the fixture also fails on any
  non-localhost request). Output above; three clean runs; the CSP and referrer checks shown to bite.

## Production build and start

```
npm run build        # react-router build -> build/client (static) + build/server/index.js
npm start            # NODE_ENV=production node server.js  (Express 5 imports build/server/index.js)
```
Express 5 needs the catch-all written `app.all("/{*splat}", …)` (path-to-regexp 8). Static
assets: `/assets` immutable, the rest of `build/client` short-cached, then the React Router handler.

## React Router 8 versus v7, in what was used

- `getLoadContext` must return a `RouterContextProvider` (typed so in `@react-router/express`);
  values are set/read with `createContext` + `context.set/get` (v7's plain-object
  `AppLoadContext` is gone; middleware is always on). `handleRequest` in `entry.server` gets
  that provider as its fifth argument.
- `<ServerRouter nonce>` is the default nonce for `<Links>`, `<Scripts>`, `<ScrollRestoration>`.
- Data URLs are trailing-slash aware: the root's data URL is `/_.data` (v7: `/_root.data`).
- Built-in action origin check (`allowedActionOrigins`); see points 3 and 4.
- `meta`'s `data` is gone (use `loaderData`); `react-router-dom` is gone. Minimums: Node 22.22,
  React 19.2.7, Vite 7. `future.v8_*` flags must be removed from config. `splitRouteModules` defaults on.
- The default `entry.server` (`npx react-router reveal`, or
  `@react-router/dev/dist/config/defaults/entry.server.node.tsx`) answers HEAD with no body.
- Sources: reactrouter.com "Upgrading from v7", "Sessions and Cookies", "Middleware",
  "entry.server.tsx" (8.5.3 docs), and the installed packages' code and typings.

## Time per answer (UTC timestamps of this run)

| Point | Time | Note |
|---|---|---|
| Setup: docs, install, scaffold, schema | ~3 min (21:28–21:31) | |
| 1 CSP nonce | ~1 min | worked first time (curl at 21:31) |
| 2 PG sessions | ~2 min | 1 min lost: host port 55432 reached another PostgreSQL (see below) |
| 3 CSRF | ~1 min | |
| 4 JS off | ~1 min | Origin: null trap, diagnosed from server log + adapter code |
| 5 Kysely + Temporal | ~1 min | Intl option error |
| 6 Playwright, bite checks, 3 runs | ~1 min | |
Total wall clock about 6 minutes of a 2-hour box.

## Environment notes

- Host port 55432 was already forwarded by Colima to a different PostgreSQL (password
  refused; no failure in this container's log; the password worked inside the container).
  The spike container was recreated on **55433** (`db/schema.sql` loaded via `docker exec`).
  Both spike containers (`8ca3be32585b`, then `560f02a1959f`, name `sem2-spike-pg`) were
  stopped and removed by id; the legacy containers were not touched.
- The server was started with its PID recorded and stopped by that PID each time.

## What this changes in the design

1. React Router 8 framework mode on Express 5 is viable for the strict-CSP floor item;
   no `unsafe-inline` is needed. The nonce travels by a `createContext` key exported from
   `entry.server` and set in `getLoadContext`; the design should name that path.
2. **Set `Referrer-Policy` explicitly** (`same-origin` or `strict-origin-when-cross-origin`),
   never helmet's default `no-referrer`, and make "a form works with JS off" an E2E test:
   the failure is invisible to JS-on tests. Add a statement that every form works without JS.
3. Keep our own synchronizer token **and** React Router's origin check (defence in depth);
   behind a proxy, `trust proxy` and `allowedActionOrigins` must be set deliberately. The
   request URL is built from `Host`; links in mail must use a configured base URL, never
   `request.url` (floor item).
4. Sessions: the custom `createSessionStorage` over PostgreSQL is about 50 lines; the design
   must add an expiry purge and decide the anonymous-session cost of a CSRF token on the
   sign-in form (session row per visitor versus a double-submit cookie for that one form).
5. Dates: register the `pg` `date` parser (keep strings) and use `Temporal.PlainDate` for
   calendar dates, `Temporal.Instant` → Europe/London for instants; no date library needed.
6. CSP is only enforced by the production server; local `react-router dev` has none. The
   E2E/accessibility suites in CI must run against `react-router build` + `server.js`.
