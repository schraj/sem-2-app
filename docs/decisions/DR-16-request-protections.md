# DR-16 Request protections: headers, a strict content security policy, form tokens

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

Every response carries a content security policy, a framing ban and a no-sniffing header set explicitly with helmet; every
form carries a token that must match a signed token cookie, checked in one place for every post, besides React Router's
own check of the request's origin (set to the configured site address).

## Summary

- **Chosen:** helmet with every header stated (not its defaults): `default-src 'self'`, `script-src 'none'` (no
  script runs, DR-01), `style-src 'self'`, `frame-ancestors 'none'`, `form-action 'self'`, `X-Content-Type-Options:
  nosniff`, `Referrer-Policy: same-origin` (helmet's default `no-referrer` makes browsers send `Origin: null` on form
  posts, which React Router refuses, as the spike found). HTTPS upgrade and HSTS only when the site address is HTTPS.
- **Forms:** a token in a hidden field and the same token in a signed cookie, compared in constant time for every post
  (QR-20, B-07); a mismatch shows the page again, changing nothing. React Router also refuses a foreign `Origin`.
- **Sign-out** is a form, not a link.
- **Cost:** a development server has no policy, so tests run against the built server; images may be `data:` (DR-14).
- **Rejected:** nothing, as legacy (fails QR-18 and QR-20); the origin check alone (browsers that send no origin pass).

## Read first in the briefing

`docs/domain-briefing.md`: §4 Legacy defects (B-06, B-07).

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
No protection against forms submitted from another site, no security headers and no content security policy, as legacy
(S-01.01.09 #1, #2, #4; OBS #8; `login.php:48-53`, `includes/header.php:1-8`).

#### 2. How it works here
- Forms post without a token; the server accepts any well-formed submission with a valid session cookie.
- Express's default `X-Powered-By: Express` header is switched off (`app.disable('x-powered-by')`), the one step taken
  (S-01.01.09 #3 is `convention`).
- The session cookie is SameSite=Lax under DR-06, which modern browsers would also apply by default to a cookie that
  states nothing (Chrome since version 80; https://www.chromium.org/updates/same-site/ — browser behaviour
  differs and is not a guarantee).

#### 3. Requirements it answers
- None of the floor items it concerns. It keeps legacy's behaviour where the requirements class it `convention`
  (S-01.01.09 #1, #2, #4), which the brief says to do "the stack's way", not legacy's.
- Nothing to build, configure or test; no nonce plumbing, no token in forms, no risk of a policy blocking the
  application's own stylesheet (QR-26).

#### 4. Costs and risks
- **QR-18 (floor) is not met**: the brief requires every response to carry a content security policy, a framing
  restriction and a content-sniffing restriction ("responses carry the usual security headers"). Its test would fail.
- **QR-20 is not met**: forms are not protected against submission from another site, and sign-out is not protected
  (S-01.02.01 #4, B-07). SameSite=Lax blocks a cross-site `POST` carrying the cookie in browsers that honour it, which
  covers the booking and sign-out forms in practice; it does nothing for the cancel form, which needs no session
  (QR-23a), and nothing against a same-site attacker (another application on a sibling subdomain).
- Without a framing restriction, a page can be framed for click-jacking (the "Yes, cancel my place" and "Sign up"
  buttons are single-click actions).
- Without a CSP, any future escaping mistake becomes script execution; with React's escaping it is unlikely, not
  impossible (`dangerouslySetInnerHTML` for the description's line breaks, S-02.02.02 #2, would be the obvious risk).
- The briefing told the owner B-06 and B-07 would be fixed (domain briefing §4); this option leaves them.

#### 5. Cost of reversing it later
Low. `helmet` and a form-token middleware are added in one place; the only work is giving every form a hidden field and
checking that the policy allows the application's own assets.

#### 6. When it would be the right choice
None for an application reachable by browsers: the floor makes these protections requirements. At most, a purely
internal prototype behind a gateway that adds the headers and checks origin for every application.

### Alternative B

#### 1. Option
`helmet` with a per-request nonce in the content security policy; a synchronizer token kept in the session and
checked by every form action; a `SameSite=Lax` session cookie.

#### 2. How it works here
- `apps/web/server.ts`: per request `res.locals.cspNonce = crypto.randomBytes(16).toString('base64')`; then
  `helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", (req, res) =>
  "'nonce-" + res.locals.cspNonce + "'"], styleSrc: ["'self'"], imgSrc: ["'self'"], formAction: ["'self'"],
  frameAncestors: ["'none'"], baseUri: ["'self'"], objectSrc: ["'none'"] } }, referrerPolicy: { policy: 'no-referrer' },
  strictTransportSecurity: https only })`; helmet also sets `X-Content-Type-Options: nosniff` and `X-Frame-Options`
  (https://helmetjs.github.io/). `app.disable('x-powered-by')`.
- The nonce reaches `entry.server.tsx` through the load context and is given to `<ServerRouter nonce>` and
  `renderToPipeableStream({ nonce })`, so React Router's inline scripts run (https://reactrouter.com/how-to/security).
- Form token: on first need the session (DR-06) gets `csrf = randomBytes(32).base64url`; a shared `<FormToken/>`
  renders it as a hidden input inside every `<Form method="post">`; a root route `middleware` rejects every non-GET
  request whose `csrf` field is missing or differs (`crypto.timingSafeEqual`) with 403, before any action runs.
  Exception: a POST with no session to a signed-in route redirects to sign-in (no state changes), so B-05's fix
  still returns the person to the booking page.
- The token is rotated with the session at sign-in; sign-out is a POST button carrying it.
- Cookie `SameSite=Lax` (DR-06): browsers do not send it on cross-site POSTs; Lax rather than Strict so a signed-in
  person who follows a link from mail or another site arrives signed in.

#### 3. Requirements it answers
- QR-18 (floor): CSP, no framing, no sniffing on every response, including error pages and the old-address router,
  because helmet runs first. `S-01.01.09 #2-#3`: headers added, versions not disclosed.
- QR-20, B-07, S-01.01.09 #4, S-01.02.01 #4, S-02.02.08 #5, S-03.01.01 #5: every form (sign-in, sign-out, booking,
  cancel) refuses a submission from another site; sign-out cannot be triggered by a link.
- QR-21: SameSite=Lax.
- DR-07: `no-referrer` keeps the cancel key out of `Referer`.
- QR-24 is unaffected: tokens are hidden inputs, invisible to the scan and keyboard.

#### 4. Costs and risks
- Anonymous forms (sign-in, cancel) need a session row per visitor to hold the token (DR-06's cost). A stateless
  check (Origin header, or a double-submit cookie) would avoid rows; this option accepts them for one mechanism
  everywhere.
- An expired session at submit gives 403 on the anonymous forms; the person reloads. Message wording to be set.
- Vite's development server injects scripts and styles that a strict CSP blocks; development needs a relaxed policy
  (only when `NODE_ENV=development`), which must never ship. A test asserts the production policy.
- Any third-party script or inline style added later must carry the nonce or be refused — intended, but it surprises.
- Three mechanisms (headers, token, cookie attribute) to explain to a newcomer; each is one module.

#### 5. Cost of reversing it later
Low. Helmet configuration, one middleware and one component; changing the CSRF mechanism touches no page logic.

#### 6. When it would be the right choice
When forms are posted by browsers with a server-side session already in place, a strict CSP without `unsafe-inline`
is wanted, and the framework supports a nonce — all true here.

### Alternative C

#### Option
helmet sets the security headers, with a per-request nonce in the content security policy. Forms carry no token:
every state-changing request (POST) is refused when its `Sec-Fetch-Site` header says `cross-site`/`same-site`, or, when
that header is absent, its `Origin` is not the configured site address. The session cookie is SameSite=Lax.

#### How it works here
- `app/server/security.ts`:
  - a middleware puts `res.locals.cspNonce = randomBytes(16).toString('base64')`;
  - `helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'",
    (req, res) => "'nonce-" + res.locals.cspNonce + "'"], styleSrc: [… same nonce …], frameAncestors: ["'none'"],
    formAction: ["'self'"], objectSrc: ["'none'"], baseUri: ["'self'"] } } })` — also sends
    `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN` (set to `DENY`), and removes `X-Powered-By`
    (https://helmetjs.github.io/);
  - `crossSiteGuard`: for every non-GET/HEAD request, allow if `Sec-Fetch-Site` is `same-origin` or `none`; refuse
    with 403 if it is anything else; if the header is missing, allow only if `Origin` equals `SITE_URL`'s origin;
    if both are missing (not a browser), allow. This is the algorithm Go's standard library adopted in
    `net/http.CrossOriginProtection` (https://pkg.go.dev/net/http#CrossOriginProtection).
- Session cookie `SameSite=Lax`, `HttpOnly`, `Secure` under HTTPS (DR-06). Sign-out is a POST form (B-07).
- GET handlers never change state (the cancel link opens a question; only its POST cancels: S-03.01.02 #1, #3).

#### Requirements it answers
- QR-18, S-01.01.09 #2 (floor): CSP, no framing, no sniffing on every response, error pages included.
- QR-20, S-01.01.09 #4, S-02.02.08 #5, S-03.01.01 #5 (B-07): sign-in, sign-out, booking and cancelling refuse a
  submission from another site; sign-out is not a link. The guard also covers sign-in (login cross-site request
  forgery), where no session yet exists for a token to live in.
- QR-21: cookie attributes. S-01.01.09 #3: no server/runtime banner.
- Economy: no token to generate, store, render in every form and check; no hidden field in any page.

#### Costs and risks
- **QR-20's test text names a token** ("each form refuses a submission without the session's token"); with this
  option the test becomes "each form refuses a submission sent from another site", and the quality requirement's
  wording needs that amendment (QR-20 is `convention`).
- Relies on browsers sending `Sec-Fetch-Site` (all current major browsers since 2023 per MDN) or `Origin` on POST;
  a very old browser sending neither is let through, with SameSite=Lax as the remaining layer. Not a concern for a
  staff site on managed machines (an assumption, not a fact).
- `same-site` requests (another subdomain of the organisation) are refused; if the organisation ever posts to this site
  from a sibling subdomain, the rule needs a list of trusted origins.
- The nonce must reach every inline script and style the framework emits (React Router's hydration scripts, Emotion's
  styles if MUI is chosen); a missed one is a blank or unstyled page, caught by the stylesheet test (QR-26) and the
  accessibility scan.
- Fewer accepted ways to test it with plain HTTP clients: tests must send the headers a browser would.

#### Cost of reversing it later
Low. Adding a synchronizer token later is a middleware plus a hidden field per form (four forms); the guard can stay
beside it.

#### When it would be the right choice
When every client is a current browser and the forms are few, so the platform's fetch metadata gives the same
protection as a token with nothing to render or store.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: none (only `x-powered-by` off)

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-18 (floor) | **fails** | no headers |
| QR-20, B-07 (promised in the briefing's table of fixes) | **fails** | |
| QR-21 | depends on DR-06 | |

##### B: helmet with a per-request nonce; a synchronizer token in the session checked on every form action; SameSite=Lax

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-18 | holds only if helmet's defaults are reviewed | verified with helmet 8.3.1: merging B's directives keeps the defaults, so the policy also carries **`upgrade-insecure-requests`**, and `Strict-Transport-Security: max-age=31536000; includeSubDomains` is sent always. On a plain-HTTP deployment (legacy's `site_url` is `http://`, `config.php:10`) browsers upgrade the page's own script and stylesheet requests to https and they fail. WebKit is reported to do this for `localhost` too (from memory, not verified). That would make QR-26 fail. The fix is `upgradeInsecureRequests: null` when `SITE_URL` is http |
| B's `referrerPolicy: no-referrer` | holds | helmet's default already (verified) |
| "No framing" | holds | `frame-ancestors 'none'` plus helmet's `X-Frame-Options: SAMEORIGIN`. Inconsistent but harmless; set `DENY` for clarity |
| `style-src 'self'` with no nonce | holds with DR-14 A or B; **fails** with DR-14 C | Emotion's style tags need the nonce. Every `style` attribute is blocked, so the design needs a "no style attributes" rule |
| Nonce plumbing in React Router | holds only if every inline script gets it | B names `<ServerRouter nonce>` and `renderToPipeableStream({nonce})`. The root's `<Scripts>` and `<ScrollRestoration>` also render inline scripts. A test that collects `securitypolicyviolation` events on each page would hold it |
| QR-20 (every form, including sign-in and cancel) | holds | |
| B-05 path (a POST with no session redirects to sign-in) | holds | |
| QR-21 | holds | |
| DR-06 interaction: anonymous forms need a session | hidden cost under DR-06 B | each GET of the sign-in or cancel page by any client creates a session row, so expired sessions need cleanup. Under DR-06 C (cookie sessions) there is no row cost |
| QR-24 | holds | hidden inputs |

##### C: helmet with a per-request nonce; POSTs refused by `Sec-Fetch-Site` / `Origin`; SameSite=Lax

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-18 | holds only with the same helmet review as B | `upgrade-insecure-requests` and HSTS defaults. C's claim that helmet removes `X-Powered-By` is right |
| QR-20 (behaviour) | holds | covers sign-in (login CSRF) without a session |
| QR-20 (text of its test: "refuses a submission without the session's token") | holds only if the QR is amended | C says so. QR-20 is `convention`, so amending it is allowed but must happen before the design gate |
| Go's `CrossOriginProtection` as the model | holds | C's summary of the algorithm is right. C compares `Origin` with `SITE_URL` instead of `Host`, a deliberate and consistent change (QR-16a's spirit) |
| Fail-open when both headers are absent | holds | the cookie's SameSite=Lax remains for signed-in forms. The anonymous cancel form needs the booking's secret key under DR-07 B or C, so a forged cancel needs the key anyway. A proxy that strips both headers removes only the CSRF layer |
| `same-site` refused | holds | stricter than a token |
| `style-src` with the nonce | holds with DR-14 C's style tags; style attributes are still blocked | as B |
| Economy | holds | nothing to render or store |

##### Findings

- Both B and C inherit helmet defaults their texts do not mention. `upgrade-insecure-requests` can break the site on
  plain HTTP, and that should be decided against the deployment's scheme. B's and C's directive lists read as complete,
  but they are not what is sent.
- B's token costs a session for every anonymous visitor under DR-06 B. C's header check costs an amendment to QR-20's
  wording. Under DR-07 B or C, the cancel form, the only anonymous state-changing form, is already protected by its
  secret key.
- The pairing matters: B's strict `style-src` without a nonce excludes DR-14 C.

**Survives the attack:** B, with helmet's `upgrade-insecure-requests` handled, every inline script nonced (with a
test), and session cleanup if DR-06 B is chosen. C, with the same helmet conditions and QR-20's test wording amended
before the gate. A does not survive.

## Change log

- Created with the design pull request.
- Revised after the reviewer's attack (docs/design-attack.md, F8, F10, F13, F17, F21).
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
