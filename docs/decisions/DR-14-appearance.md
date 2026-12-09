# DR-14 Appearance: Pico CSS, unthemed

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

Every page is styled by Pico CSS 2 (classless), a maintained stylesheet used with its default theme and no custom styles beyond
what a statement needs; legacy's look and images are not reused.

## Summary

- **Chosen:** the "component library's default theme" form the constraints allow: semantic HTML gets a clean, accessible
  look (its default contrast passes WCAG AA, checked by the attack) with no design work.
- **Served as a file** (Pico's classless build, light scheme forced) from the application's own address; its icons are
  `data:` images, which the content security policy allows for images only.
- **Condition:** pages keep the structure Pico expects (`header`, `main`, `footer` directly in `body`).
- **Meaning is said in text**, never by colour alone (QR-25): messages carry words and a role.
- **Cost:** little control over the look; Pico's last release was March 2025 (it is stable, not abandoned).
- **Rejected:** a hand-written stylesheet (accessibility details become our work); MUI (heavy for five pages, and its
  inline styles fight a strict content security policy).
- **Revisit if** the organisation adopts a house style.

## Read first in the briefing

`docs/domain-briefing.md`: §2.1 screenshots (legacy's look, which is not kept).

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
Every page links one stylesheet written for this application (about 100-150 lines), served from the application itself;
legacy has one `style.css` (15 lines), but its look (Verdana 13px, navy bar: `style.css:1-15`) and images are not reused.

#### 2. How it works here
- `public/site.css`, served at `/assets/site.css` by `express.static` with a long cache and a content hash in the name
  (or a version query), linked once from `src/components/Layout.tsx`.
- System font stack, 1rem base size, one accent colour, a readable measure; styles for the frame (header with site name
  and who is signed in, main, footer), a table, form fields, buttons, and two message boxes.
- Colours chosen and recorded with their contrast ratios (text at least 4.5:1, WCAG 2.1 SC 1.4.3,
  https://www.w3.org/TR/WCAG21/#contrast-minimum); a visible `:focus-visible` outline on every control (SC 2.4.7).
- Messages carry text and role, not only colour: "Error:" / "Done:" prefixes or headings, `role="alert"`/`"status"`
  (QR-25, S-01.03.05 #3); "Full" is a word already.
- No images.

#### 3. Requirements it answers
- Run brief "Appearance": "choose one default styling approach … a component library's default theme or one small
  stylesheet … and use it on every page": this is the second named form, on every page.
- QR-26: one same-origin stylesheet and no images; the "no failed stylesheet or image request" test has one request to
  watch per page.
- QR-18: a strict content security policy (`style-src 'self'`) with no inline styles or third-party origin.
- QR-24, QR-25: contrast, focus and text labels are chosen deliberately and scanned by the shipped accessibility spec.
- Economy: no dependency; the whole look is one file a newcomer can read in minutes.
- The new look is listed once as an `approved-change` in `docs/differences.md` (S-01.03.05 #1, #2).

#### 4. Costs and risks
- Accessibility details are this application's responsibility: contrast, focus rings, error states, reduced motion,
  zoom to 200% (SC 1.4.4) and reflow at 320 px (SC 1.4.10) are not given by a tested library; a mistake shows in the
  automated scan only partly (axe checks contrast, not reflow).
- Every new element (a future team page, #119, #120) needs its style written; over time a hand-written sheet grows
  inconsistent without a component vocabulary.
- Looks plainer than a maintained theme unless someone spends design time.
- "Do not hand-write what a maintained library does when the design names that library" does not apply, since no
  library is named; but the design must say why hand-writing is the conventional choice here (size: five pages).

#### 5. Cost of reversing it later
Low. Pages use semantic HTML with few classes; swapping to a classless library or a component theme touches the layout
and the class names, not the rules or the routes.

#### 6. When it would be the right choice
A handful of server-rendered pages of tables and forms, a strict CSP, no design system to follow, and a wish for zero
dependencies: this application's situation.

### Alternative B

#### 1. Option
Pico CSS (v2.1.1, a maintained classless stylesheet) with no custom theme.

#### 2. How it works here
- `apps/web/app/root.tsx` imports `@picocss/pico/css/pico.classless.min.css`
  (https://picocss.com/docs/classless); Vite bundles it into one hashed file served from the same origin.
- The layout is semantic HTML that the stylesheet styles without classes: `<header>` (site name as a link to `/`,
  "Signed in as <name>" and a sign-out button, or "Sign in"), `<main>`, `<footer>` (the contact line). The list is a
  `<table>` with `<th scope="col">`; forms use `<label>` wrapping inputs; buttons are `<button>`.
- Messages: an `<article role="alert">` for refusals and `<article role="status">` for success, each starting with a
  word ("Error:" / "Done:" — wording set in the design) so the meaning is in text, not colour.
- "Full" is the word itself (S-02.01.03 #3); no colour carries meaning.
- `<html lang="en" data-theme="light">` fixes one colour scheme (Pico otherwise follows the system's light/dark
  preference — from memory of Pico's documentation, not re-checked here), so the accessibility scan and screenshots
  see one scheme.
- No images, no web fonts (Pico uses the system font stack), no inline styles.

#### 3. Requirements it answers
- Brief "Appearance": one default approach on every page, legacy's look and images not reused; listed once as an
  `approved-change` in `docs/differences.md`.
- QR-25, S-01.03.05 #3: meaning said in text; colour never the only signal (legacy's red/green boxes, `style.css:12-14`).
- QR-24 (floor): semantic elements give the scan and keyboard users native focus, labels and table headers; Pico
  styles a visible focus ring on form controls and buttons. That it passes WCAG 2.1 AA contrast is checked by the
  shipped `e2e/checks/accessibility.spec.ts`, not assumed.
- QR-26: one same-origin stylesheet and no image or font requests, so "no stylesheet or image request fails" is easy
  to hold.
- QR-18: no inline styles means `style-src 'self'` without `'unsafe-inline'` (DR-16).
- Economy: no class names to invent, no component library, no theme to maintain.

#### 4. Costs and risks
- Little control: Pico's defaults decide spacing, widths and colours; a requirement for a branded look would need a
  custom theme or another approach.
- Classless styling depends on the markup; a `<div>` where a `<header>` belongs looks unstyled, which newcomers must
  learn (the conventions file names it).
- Release cadence: v2.1.1 is the current version; how actively it is maintained was not checked.
- Messages styled as `<article>` cards may not look like alerts; acceptable because the words carry the meaning.
- About 70 KB minified (from memory, not measured); one file, cached.

#### 5. Cost of reversing it later
Low. One import and semantic markup; any other stylesheet or component library can be added page by page, since no
Pico classes are written in the pages.

#### 6. When it would be the right choice
For a handful of form and table pages whose look is not a requirement, where the owner will polish later (the run's
polishing backlog) and accessible defaults matter more than design.

### Alternative C

#### Option
MUI (Material UI 9.6, `@mui/material` with Emotion) with its default theme, unchanged, used on every page.

#### How it works here
- `app/root.tsx` wraps the site in `ThemeProvider theme={createTheme()}` and `CssBaseline`; pages use `AppBar`
  (site name, "Signed in as …", Sign out button), `Container`, `Table` (the list), `TextField` (email, password,
  dietary needs), `Button`, `Alert` (error and success messages, with `severity` and visible text), `Link`.
- No custom colours, no images; the font is the system font stack (Roboto is not loaded from any other host, so no
  external request and nothing for QR-26 to fail on). One rule: no `sx` styling beyond spacing.
- Emotion's style tags carry the request's CSP nonce through `createCache({ key: 'css', nonce })`
  (https://mui.com/material-ui/guides/content-security-policy/); with server rendering, Emotion's server extraction
  is wired into the HTML stream.

#### Requirements it answers
- The appearance constraint: one default styling approach on every page, not legacy's look (`style.css` not reused),
  listed as one `approved-change` difference.
- QR-24 (WCAG 2.1 AA, keyboard): MUI's components follow the WAI-ARIA patterns, give visible focus, label text fields
  through `label` + `id`, and the default palette's primary text colour meets AA contrast on white (not measured here;
  the automated scan in `e2e/checks/accessibility.spec.ts` is the check).
- QR-25, S-01.03.05 #3: `Alert` puts the meaning in words and an ARIA role (`role="alert"`), not colour alone; "Full"
  stays a word.
- QR-26: everything is bundled; no stylesheet or image is fetched from elsewhere.
- Economy: the components needed (table, form fields, alerts, app bar) exist; nothing is hand-styled.

#### Costs and risks
- **Weight:** MUI plus Emotion is the largest of the usual choices (hundreds of kilobytes before tree-shaking; not
  measured for this app) for five pages of forms and one table. A classless stylesheet is a few kilobytes.
- **CSS-in-JS and the CSP:** Emotion injects `<style>` tags at run time, so the content security policy must allow
  them by nonce (DR-16); a missed cache setting breaks styling under the policy. With server rendering, styles must be
  extracted into the HTML or the page flashes unstyled.
- Pages become MUI component trees rather than plain HTML; a newcomer must learn MUI's API, and the parity drivers
  select by role and label (they should anyway), not by HTML tags.
- MUI's `TextField` renders its own markup; legacy's plain `<input>` fields and labels (`login.php:50-51`) keep their
  wording but not their structure (`convention`).
- Major versions arrive about yearly with migration guides; staying on the default theme keeps upgrades cheaper.

#### Cost of reversing it later
Medium to high. Every page's markup is MUI components; changing approach rewrites every page's JSX, though not its data
or rules.

#### When it would be the right choice
When the application will grow into many screens (the team's missing pages #119, #120, #114: tables, dialogs, forms)
and a consistent, accessible component set is worth its weight.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: one small hand-written stylesheet

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Brief "Appearance" ("one small stylesheet … on every page") | holds | |
| QR-25 (meaning in text) | holds | |
| QR-26 (no stylesheet or image fails) | holds, and the check bites | one same-origin request per page |
| QR-18 (`style-src 'self'`) | holds | |
| QR-24 (WCAG 2.1 AA, keyboard) | holds only if contrast, focus, 200% zoom and 320 px reflow are designed and checked | axe checks contrast; it does not check reflow or whether focus is visible. A admits it |
| DR-01 interaction | redundant work under DR-01 B | Vite already fingerprints a stylesheet imported from `root.tsx`. A's `express.static` with a hand-made content hash fits DR-01 A only |
| Economy | holds | no dependency; the design must say why hand-writing is the conventional choice here |

##### B: Pico CSS 2.1.1, classless, no custom theme

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Brief "Appearance" | holds only if the design names which of the brief's two forms this is | Pico is a third-party stylesheet of 71,040 bytes (verified for `pico.classless.min.css`, so B's "about 70 KB" is right), not "one small stylesheet". It fits "a … library's default theme" |
| QR-24 contrast | likely holds; to be shown by the scan | verified light-theme values in the CSS: muted `#646b79` and primary `#0172ad` on `#fff` give 5.36:1 and 5.23:1 (computed), both above 4.5:1 |
| QR-24 focus | holds | the CSS has `:focus-visible` for links and `:focus` styling for controls |
| `data-theme="light"` (B's from-memory claim) | holds | verified: the classless CSS has `[data-theme=light]` rules and a `prefers-color-scheme: dark` block |
| Layout | holds only if `header`, `main` and `footer` are direct children of `body` | verified: the classless container rules are `body>header`, `body>main`, `body>footer`. Any wrapper `div` in `root.tsx` (a provider, for example) removes the layout |
| "Maintained" | weaker than claimed | `@picocss/pico` was last published on 2025-03-15 (npm), about 21 months ago. That is low risk for a CSS file, but B did not check |
| QR-26, QR-18, QR-25 | holds | |
| Reversal | low | no Pico classes in pages |

##### C: MUI 9.6 default theme, with Emotion

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Brief "Appearance" | holds | a component library's default theme. 9.6.0 is current (npm) |
| QR-18 (CSP without `unsafe-inline`) | holds only if a spike shows it | (1) Emotion's style tags need the nonce, both on the server stream and at client insertion. C names the cache option. (2) Some MUI components render inline `style` attributes in server markup, for example the hidden shadow textarea of a multiline `TextField`, which would be the dietary-needs field of S-02.02.02 #4. Nonces do not apply to style attributes, so a `style-src` without `'unsafe-inline'` blocks them and the shadow textarea shows. (2) is from memory of MUI's source, not verified here |
| QR-26 and the brief's "add a test that no stylesheet … request fails" | the test exists but cannot bite | with CSS-in-JS there are no stylesheet requests to fail. Stage 9.3 ("break it and see it fail") would find the check vacuous, so another check (the page is styled) would be needed |
| QR-24 | likely holds | the default theme meets AA on its primary colour (not measured) |
| C's "system font stack" | inaccurate | the default theme's font family is Roboto, Helvetica, Arial. Without loading Roboto it falls back to Helvetica or Arial; that is "default theme unchanged", not a system stack |
| Economy | weak | the heaviest choice for five pages, and every page's markup is tied to MUI (medium-to-high reversal, as C states) |

##### Findings

- A and B are both legitimate readings of the brief. B needs the design to say which form it is and to keep the
  document structure classless Pico relies on. A needs deliberate accessibility work that a scan only partly holds.
- C's CSP interaction is the costly unknown. It also makes the appearance test that the brief demands vacuous.

**Survives the attack:** A, with accessibility designed in and the stylesheet imported through the build under DR-01 B.
B, with the form named and the body structure kept. C only after a spike shows a strict CSP with server streaming and
no blocked style attributes on the build scope's pages, plus a replacement for the vacuous QR-26 check.

## Change log

- Created with the design pull request.
- Revised after the reviewer's attack (docs/design-attack.md, F17).
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
