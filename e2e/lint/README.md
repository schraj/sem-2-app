# The suite's lint check

`e2e/lint/rules.js` holds the rules of the parity contract (the `parity-e2e` skill's reference) that a lint can check;
`e2e/lint/eslint.config.js` applies them to the suite, and `npm run lint` runs it after the application's lint
(`npm run lint:e2e` alone). The fixtures in `fixtures/` break the rules on purpose and are not linted as suite files. `test/unit/e2e-lint.test.ts` lints each
fixture in `fixtures/` as the file it stands for and expects the rule to fail it, and lints a conforming spec and driver
and expects nothing.

## Checked here

| Id | Rule | Where |
|---|---|---|
| E2E-1 | No retries: no `retries` other than 0, no `toPass`, no `expect.poll` | every suite file and the Playwright configs |
| E2E-2 | No request interception (`route`, `unroute`, `routeFromHAR`, `routeWebSocket`) | every suite file |
| E2E-3 | Only setup actions (`given…`) name a test-only route (`/__test/`); readers read what a user would | drivers |
| E2E-4 | Naming: a describe is `[<story id>] <title>`; a test is `<story id> #<criterion>: …` or `QR-<n>: …` | specs |
| E2E-5 | No fixed waits (`waitForTimeout`), except the one shared quiet window in `settle.ts` | every suite file |
| E2E-6 | Drivers never assert (`expect`) | drivers |
| E2E-7 | Specs use only the driver: no `page`, `context`, `request` or `browser` | specs |
| E2E-8 | A spec never branches on the target (`project`) | specs |
| E2E-9 | No `test.skip`, `test.fixme`, `test.only` or `test.fail` in the suite | specs |

## Checked by review (stage 9.3), not by this lint

- A driver never translates one application's words or values into the other's; it may parse a display format.
- A spec asserts the `required` behaviour as the business would state it, not an accident of legacy.
- Setup never relies on behaviour another story's specs test; a setup action that cannot complete throws `setup: …`.
- A test creates what it asserts on and reads back only its own data (the `sem-2-` prefix from `uniq()`).
- A driver reads a page in one call, and waits for the page rather than the clock, with a bound.
- Driver methods are named for what the user is doing, not for a screen.
