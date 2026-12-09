# DR-01 Application shape: React Router framework mode, server-rendered documents

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** yes (the operator approves it)

## Decision

The application is one Node server running React Router 8 in framework mode behind Express: every page is a route
module whose loader reads and whose action writes, rendered on the server as a whole HTML document. The pages send no
client-side script in the build scope: every link and form is an ordinary browser request.

## Summary

- **Chosen:** the organisation's shape for a web application whose only client is its pages (standard 1): React
  Router in framework mode. Pages are rendered by React on the server; forms post to the same address.
- **No client script:** the root layout leaves out React Router's script tags, so nothing hydrates. Each click loads a
  whole page, as in legacy. This keeps the content security policy simple (no script may run), needs no focus handling
  between pages, and makes the comparison tests see the same kind of page legacy serves.
- **Cost:** no instant page changes. Adding client script later is a new decision record (the spike showed the path:
  a nonce, `fetch` posts tested with and without script). React Router's data addresses (`.data`, the manifest) are
  closed while no page uses them.
- **Rejected:** an API with a single-page application (standard 1 keeps it for more than one client; there is one);
  hand-written Express routes rendering React (neither shape). **Revisit if** a second client needs the data.

## Read first in the briefing

`docs/domain-briefing.md`: §1 Roles (one client: the pages); §2.1 the member of staff's path.

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
Each address is one Express route that renders a React component tree to HTML on the server (`renderToString`) and
handles a plain HTML form `POST`; the browser receives no JavaScript and there is no router framework, as legacy has one
PHP file per page.

#### 2. How it works here
- `src/server/app.ts` creates the Express 5 app and mounts one module per page:
  `src/pages/seminars.tsx` (`GET /`), `src/pages/sign-in.tsx` (`GET|POST /sign-in`), `src/pages/sign-out.ts`
  (`POST /sign-out`), `src/pages/booking.tsx` (`GET|POST /seminars/:id/book`), `src/pages/cancel.tsx`
  (`GET|POST /cancel?...`, link form decided in DR-07).
- Each module exports `get(req, res)` and, where there is a form, `post(req, res)`: read input, call the rules, then either
  `res.redirect(303, …)` or `res.send('<!doctype html>' + renderToString(<Layout …><Page …/></Layout>))`.
- `src/components/Layout.tsx` is the page frame (site name, who is signed in, sign-out button, footer contact), the
  React equivalent of `includes/header.php` / `footer.php`.
- Forms are `<form method="post">` with `express.urlencoded()`; errors re-render the same page with the message, as
  `login.php:38-46` and `signup.php:81` do. Redirect-after-post (303) on success.
- React is used only as a typed template language (JSX escapes output by default, replacing `h()` in
  `includes/common.php:28-30`). Dependencies: `express`, `react`, `react-dom` (server entry only).

#### 3. Requirements it answers
- Every user-facing step of the build scope is a full-page request/response, exactly the shape legacy's pages have
  (S-01.01.01, S-02.01.01, S-02.02.01-08, S-03.01.01-04), so the parity driver performs the same clicks and reads the
  same kind of page on both applications.
- QR-24 (accessibility, keyboard): native links, buttons and forms are keyboard-operable without any script; there is
  no hydration state to get wrong.
- QR-18 (CSP): with no script at all, the policy can be `script-src 'none'`, the strictest possible, with no nonce
  machinery (if DR-16 chooses to add headers).
- QR-20 (cross-site forms) and S-01.02.01 #4 (sign-out by a protected form): ordinary forms carry a hidden token
  without any client code.
- Economy: two runtime libraries for pages; nothing built that no story asks for (no client bundle, no build step for
  the browser).

#### 4. Costs and risks
- **It does not meet the organisation's standard (1)** in the run brief ("React Router in framework mode, when the web
  pages are its only client; or an API with a single-page application"). The web pages are the only client here, so the
  standard names framework mode; this option is neither shape. Choosing it needs the organisation to grant an exception,
  which the brief says is "decided" and not to be reopened. This is the decisive cost.
- Routing, loading data per route, form-action handling, redirects, error boundaries and the HTML shell are written by
  hand in this repository; a framework provides them maintained. The brief's economy rule ("use the conventional choice
  for a job unless the design says why not") weighs against it.
- `renderToString` does not stream and does not wait for Suspense data
  (https://react.dev/reference/react-dom/server/renderToString); acceptable for five small pages, but a newcomer used to
  React will find no client interactivity and may add a bundle ad hoc later.
- No client-side validation or pending states; every error costs a round trip (as legacy).
- A newcomer must learn this repository's own conventions instead of a documented framework's.

#### 5. Cost of reversing it later
Medium. The JSX components and the rule modules carry over to a framework almost as they are; the per-page `get`/`post`
handlers must be rewritten as loaders/actions or API endpoints, and every route, redirect and error path re-tested. With
five pages that is a few days, but it touches every page and every E2E spec's assumptions about form posts.

#### 6. When it would be the right choice
When no organisational standard prescribes a framework, the pages are few and static, a strict no-script CSP is valued
above interactivity, and the team wants the smallest dependency surface. Not here, because standard (1) is fixed.

### Alternative B

#### 1. Option
React Router 8 in framework mode (server rendering, route modules with `loader` and `action`, forms that work
without JavaScript), served by Express 5 through `@react-router/express`; one deployable Node process.

#### 2. How it works here
- `apps/web/server.ts`: an Express app. In order: `helmet` (DR-16), the old-address redirects (DR-13), `/healthz`
  (QR-12), the test-only router when switched on (DR-15), static assets from `build/client`, then
  `createRequestHandler({ build, getLoadContext })`. `getLoadContext` returns a `RouterContextProvider` holding the
  client address, the CSP nonce and the services (DR-02) (https://reactrouter.com/how-to/middleware).
- `apps/web/app/routes.ts`: `/` (list), `/sign-in`, `/sign-out` (action only), `/seminars/:id/book`,
  `/bookings/:key/cancel`. No address has a file extension (brief, "Addresses").
- Each route module: `loader` reads through a service and returns plain strings already formatted (dates are
  formatted on the server, DR-11); `action` validates the form, calls one service, then redirects (post/redirect/get)
  or returns the refusal message. Pages use `<Form method="post">`, so every form is a real HTML form.
- A route `middleware` on the signed-in routes loads the session and the account (DR-06) and redirects to
  `/sign-in?next=…` when there is none.
- Build: `react-router build` (Vite 8) produces `build/server` and `build/client`; `node server.js` runs both.

#### 3. Requirements it answers
- Organisation standard 1: the web pages are the only client. Nothing else calls the application: the only other
  entry is the cancel link in the mail, which is a page (S-02.03.03 #4, S-03.01.01 #1). So the standard prescribes
  framework mode.
- Forms without JavaScript keep each step a real page with a real submit, as the `required` steps are: sign in
  (S-01.01.01 #1a), sign out (S-01.02.01 #1), book (S-02.02.08), confirm before cancelling (S-03.01.02 #1, #3).
  Parity specs then drive the same user actions on both applications without waiting on client code.
- Server rendering returns full HTML with the required wording ("Full", "<n> left", S-02.01.03 #2-#3; the refusal
  messages S-01.01.03 #1, S-02.02.04 #1a, S-02.02.05 #1a) in the first response.
- Floor: accessibility (QR-24): native forms, links and buttons are keyboard-usable by default; security headers
  (QR-18) and health (QR-12) are plain Express middleware in front of the router; CSP nonce is supported by
  `<ServerRouter nonce>` (https://reactrouter.com/how-to/security).
- B-05 fix (S-02.02.01 #4): the booking page is a GET address `/seminars/:id/book`, so `next` keeps the seminar.

#### 4. Costs and risks
- Two runtimes in one codebase (server loaders and client hydration); a newcomer must learn which module runs where
  (`*.server.ts` naming enforces it at build time).
- Express plus the React Router handler is one more layer than the framework's default `react-router-serve`; it is
  needed for helmet, the redirects, health and the test router, and the docs describe it as a supported adapter.
- Session reading in middleware and loaders runs on every navigation, also for client-side `.data` requests; one
  session query per request (DR-06).
- React Router's major versions move fast (6 → 7 → 8 within a few years; docs list 6.30, 7.18, 8.5); upgrades cost
  work. Not based on a measurement of this application.
- If a second client (a mobile app, a team tool) appears, an API must be added beside the pages; loaders call
  services (DR-02), so the rules are reusable, but the HTTP surface is new work.

#### 5. Cost of reversing it later
High. Routes, data loading, forms and the server entry are all written to framework mode; moving to an API plus a
single-page application rewrites every page's data path and adds an API layer. The domain and data packages (DR-02)
survive unchanged, which keeps it from being a rewrite of the whole.

#### 6. When it would be the right choice
When the web pages are the only client — the case here and the case the organisation's standard names for this
shape. Wrong when a second client is planned, e.g. if #119 / #120 (team pages) were to be a separate tool.

### Alternative C

#### Option
A JSON API (Express 5) and a separate React single-page application (Vite 8, React Router 8 in data mode) that calls
it: two deployables, built and versioned apart.

#### How it works here
- `api/` (Node, Express 5): `GET /api/seminars`, `GET /api/seminars/:id`, `POST /api/seminars/:id/bookings`,
  `POST /api/session` (sign in), `DELETE /api/session` (sign out), `GET /api/session` (who is signed in),
  `GET /api/cancel/:token`, `POST /api/cancel/:token`, `GET /api/site` (site name, contact address), `GET /health`.
  Every rule and every database or mail call lives behind these routes; responses are JSON with a stable error shape
  (`{ code, message }`, the message carrying the required wording, e.g. "Sorry, this seminar is full.").
- `web/` (React 19, Vite): `createBrowserRouter` with routes `/`, `/login`, `/seminars/:id`, `/cancel/:token`; each
  route's `loader` fetches from the API and each `action` posts to it, so the page code holds no rule.
- In production Express serves `web/dist` as static files beside `/api`, with an `index.html` fallback for page
  addresses; locally `vite dev` proxies `/api` to the API. Two build artefacts, one origin, so the session cookie stays
  same-site.

#### Requirements it answers
- The organisation's standard 1 names this shape for "more than one client" (run brief, constraints). The build scope
  has one client today; the case for this option rests on a second client arriving: the team's missing pages (#119
  accounts, #120 seminars, #114 bookings) could be a separate tool on the same API, and a mobile or calendar client
  could use it without touching the pages.
- Standard 2 (rules apart from page code) is held by the process boundary itself: the browser cannot import a rule.
- QR-16a (links from the configured site address): mail is built only in the API, which never sees a page `Host`
  it trusts.
- Every `required` criterion is served through API responses the pages render (e.g. S-02.02.08 #4 wording,
  S-02.02.03 #3 "Sign-up for this seminar has closed.").

#### Costs and risks
- **It departs from standard 1 as written:** the web pages are the only client in the build scope (requirements.md
  roles; no client but the browser in legacy), so the standard points to framework mode. Choosing this needs a stated
  second client, which no story asks for (economy rule, run brief).
- Nothing works without JavaScript; legacy's pages are plain forms (`login.php:48-53`). Not `required`, but a change
  a user could notice (`docs/not-carried-over.md`).
- An SPA must add what a server-rendered page has for free: page titles per route (S-01.03.01 #2, `leave`), focus
  moved and route changes announced for screen readers (QR-24), HTTP 404 for unknown pages (S-01.03.06 #1: the
  `index.html` fallback answers 200 unless the server knows the route list), and no flash of empty content.
- The content security policy nonce (DR-16) must be injected into `index.html` per request, or hashes used.
- Two builds, two test layers (API integration tests, page tests), an API contract to keep in step; about twice the
  scaffold of one deployable (not measured; an estimate).
- The return-to-page after sign-in (S-01.01.06, B-05) and the "open a booking page while signed out" flow become
  client-side redirects that must also be enforced in the API.

#### Cost of reversing it later
High. Moving to one framework-mode app means rewriting every page's data access (fetch to loader/action) and the
session handling; going the other way later is cheaper because an API can be added beside framework mode.

#### When it would be the right choice
When a second client is real and near: the team's administration tool built as a separate app, a mobile app, or
another system booking places. Not for a four-page site whose only client is the browser.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: Express routes, `renderToString`, no client script

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Organisation standard (1): framework mode when web pages are the only client; API + SPA when more than one | **fails** | The brief says it is "decided … do not reopen". A says so itself (§4). |
| Organisation standard (2) | holds only if DR-02 puts rules outside the page modules | A's DR-01 says nothing on it. |
| Economy: "use the conventional choice … unless the design says why not" | fails | A hand-writes routing, the error boundary and the HTML shell. The standard names the framework. |
| S-01.01.01 #1a, S-01.02.01 #1, S-02.02.08 #1/#4, S-03.01.02 #1/#3 (`required` steps as full-page form posts) | holds | Plain forms. |
| QR-18 (CSP) | holds, and is the strictest possible | `script-src 'none'` |
| QR-24 (keyboard, WCAG scan) | holds | Native controls, no client routing. |
| QR-20 / S-01.02.01 #4 (sign-out by a protected form) | holds only if DR-16 adds a token | A token is a hidden field, so it is easy. |
| QR-12 health | holds | Plain Express route. |
| Brief "Addresses": no file extension | holds | |

##### B: React Router 8 framework mode on Express

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Organisation standard (1) | **holds** | The only client is the browser. The mail's cancel link is a page (S-02.03.03 #4, S-03.01.01 #1). |
| Library facts (`@react-router/express`, `createRequestHandler`, `<ServerRouter nonce>`) | hold | Version 8.5.3 exists; the security docs confirm the nonce. |
| QR-18 CSP | holds only if the nonce goes in **both** places the docs name (`<ServerRouter nonce>` and the render call's `nonce` option) and the header is set per request | reactrouter.com/how-to/security |
| QR-24 accessibility | holds only if client-side navigation is handled | After hydration, links and `<Form>` navigate on the client. Focus stays where it was and no page load is announced. axe does not fail this, but the keyboard walk in QR-24 and WCAG 2.4.3 (focus order) are at stake. B does not mention it. C's DR-01 lists it as a cost of an SPA, and it applies equally to hydrated framework mode. |
| QR-20 forged forms | holds only if DR-16 supplies it | The framework provides no CSRF protection; its security docs do not cover it. |
| QR-16a links from the configured address | holds only if no loader or action builds a URL from `request.url` | `request.url` in React Router is built from the Host header by the Express adapter. That trap is easy to fall into, and a lint or design statement must forbid it. |
| `required` wording in the first response (S-02.01.03 #2-#3, S-01.01.03 #1, S-02.02.04 #1a, S-02.02.05 #1a) | holds | Server rendering. |
| Parity driving | holds only if specs do not act before hydration on paths whose behaviour differs with JS on and off | With progressive enhancement, a click before hydration is a native POST and after hydration a fetch. The result is the same page, so this is low risk, but a flaky-test risk the "no retries" rule makes costly. |
| B-05 fix (S-02.02.01 #4) | holds | The GET address keeps the seminar. |
| Reversal cost | high, as B says | |

##### C: JSON API + Vite SPA (data mode)

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Organisation standard (1) | **fails as written** | The build scope has one client. The second client C names (#119, #120, #114) is a `gap` backlog item, not something to build (economy: "Build only what a story … asks for"). |
| Organisation standard (2) | holds | Process boundary. |
| S-01.03.06 #1 (`convention`: unknown address → 404) | holds only if the server knows the route list | C says so. |
| S-01.03.01 #2 (`leave`: page titles) | holds only if built per route | Extra work. |
| QR-24 | holds only if focus management and route announcements are built | C says so. |
| QR-18 CSP | holds, and is **cheaper than C says** | A Vite production build emits external module scripts and no inline script, so `script-src 'self'` works without a nonce. C's "nonce must be injected per request, or hashes used" overstates the cost. |
| QR-20 | holds only if DR-16 is chosen to suit an API (Origin/Fetch-Metadata checks suit JSON better than a synchronizer token) | Interaction with DR-16. |
| S-01.01.06 / B-05 return-to-page, S-02.02.01 #1a "only signed-in staff book" (`required`) | holds only if enforced in the API as well as the client | C says so. |
| "Two deployables" | internally inconsistent | C then serves `web/dist` from the same Express process: two builds, one deployable. The claimed separation is not what is described. |
| Pages without JavaScript | fails a legacy behaviour no criterion requires (`convention`) | Would need a `not-carried-over` line. |

##### Findings, DR-01

1. A and C both fail standard (1), which the brief puts beyond reopening. A admits it. C makes its case from a second client that only exists as `gap` backlog. Under the brief, neither can be chosen without the operator changing a fixed constraint.
2. B omits a real cost that C names for SPAs and that applies to B as well: once hydrated, framework mode navigates on the client, so focus handling and route announcements are needed for QR-24. A cheap, conventional mitigation exists and none of the three names it. React Router framework mode can be run without `<Scripts/>` in the root layout, or with `reloadDocument` on links and forms. Every navigation is then a full document load, A's strengths are kept (strict CSP, no hydration state, parity specs without timing issues), and the standard is met. B should state which mode it uses.
3. B's QR-16a depends on a rule nobody wrote down: never build a link from `request.url`, which reflects the Host header. That should become a design statement.
4. Reversal cost: B and C are both high. A is medium but cannot be chosen.

**Survives the attack:** **B**, on two conditions: (a) the design states whether client-side navigation is on, and if so how focus is moved and the route change announced (QR-24); (b) a statement forbids building absolute URLs from the request (QR-16a). **A** and **C** survive only if the operator reopens standard (1). The brief says he will not. C would also need a named second client that is in scope.

## Change log

- Created with the design pull request.
- Revised after the reviewer's attack (docs/design-attack.md, F4, F11).
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
