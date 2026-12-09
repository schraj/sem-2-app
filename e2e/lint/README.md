# The suite's lint check

`e2e/lint/rules.js` holds the rules of the parity contract (the `parity-e2e` skill's reference) that a lint can check;
`e2e/lint/eslint.config.js` applies them to the suite, and `npm run lint` runs it after the application's lint
(`npm run lint:e2e` alone). The fixtures in `fixtures/` break the rules on purpose and are not linted as suite files. `test/unit/e2e-lint.test.ts` lints each
fixture in `fixtures/` as the file it stands for and expects the rule to fail it, and lints a conforming spec and driver
and expects nothing.

## Checked here

| Id | Rule | Where |
|---|---|---|
| E2E-1 | No retries: no `retries` other than 0, no `toPass`, no `.poll`; no `--retries` flag in `package.json` or a workflow (a unit test) | every suite file and the Playwright configs |
| E2E-2 | No request interception (`route`, `unroute`, `routeFromHAR`, `routeWebSocket`) | every suite file |
| E2E-3 | A string naming a test-only route (`__test`), written whole, as a template or as a sum of strings, appears only inside a function named `given…` (method, class field, function or variable) | drivers |
| E2E-4 | Naming: a describe (plain, serial or parallel) is `[<story id>] <title>`; a test is `<story id> #<criterion>: …` or `QR-<n>: …` | specs |
| E2E-5 | No fixed waits: no `waitForTimeout`, `setTimeout`, `setInterval` or `timers` import, except the one shared quiet window in `settle.ts` | every suite file |
| E2E-6 | Drivers never assert: no `expect` (imported, called or as a member) and no `assert` import | drivers |
| E2E-7 | Specs use only the driver: no `page`, `context`, `request` or `browser`; fixtures taken by name with no rest element; imports from the suite's fixtures only (types apart) | specs |
| E2E-8 | A spec never branches on the target: no `project` (member or destructured), no `process` | specs |
| E2E-9 | No `skip`, `fixme`, `only` or `fail`, on `test`, `test.describe`, `testInfo` or `test.info()` | specs |

## Checked by review (stage 9.3), not by this lint

- A driver never translates one application's words or values into the other's; it may parse a display format.
- A spec asserts the `required` behaviour as the business would state it, not an accident of legacy.
- Setup never relies on behaviour another story's specs test; a setup action that cannot complete throws `setup: …`.
- A test creates what it asserts on and reads back only its own data (the `sem-2-` prefix from `uniq()`).
- A driver reads a page in one call, and waits for the page rather than the clock, with a bound.
- Driver methods are named for what the user is doing, not for a screen.
- A spec reads no target's settings and does not branch on the driver it was given (`driver.constructor.name`).
- The smoke set is tagged as specs are written: ` @smoke` at the end of the title of sign-in, and of one read and one
  write per area.
- A test that only one target can run carries `@legacy-only` or `@new-only` and has an entry in
  `e2e/parity-exceptions.yaml`, approved by the reviewer.
- Nothing global to the application is changed by a test (a clock, a setting every page reads); a file that must is
  marked serial, with its reason in a comment.
- No credentials in a spec: passwords come from the targets' accounts and the environment.
- A spec names no selector and no address; those are the driver's.
- A reader returns trimmed domain data (text, numbers, lists), never an element or a locator.
- Drivers prefer accessible locators (role and name, label) where the page offers them.

## Deliberate evasions this lint does not chase

A lint stops the variants an honest author would write. These need intent and are left to review: computed member
access (`page['route']`, `expect['poll']`, `x['toPass']`, `page['waitForTimeout']`); a quoted `'retries'` key; a
destructured `route`; casts that reach past the driver (`(driver as any).page`); a test-only route spelled through
variables or computed at run time.
