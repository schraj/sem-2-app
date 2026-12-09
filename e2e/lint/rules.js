// @ts-check
// The lint check of the end-to-end suite: the rules of the parity contract that can be checked mechanically. Each rule
// is shown to fail on a fixture in e2e/lint/fixtures/ (test/unit/e2e-lint.test.ts). README.md lists which rules are
// checked here and which are checked by review.

/** @typedef {{ selector: string, message: string }} Rule */

/** Every file of the suite, the drivers and the checks included. @type {Rule[]} */
export const suiteRules = [
  {
    selector: "Property[key.name='retries'][value.value!=0]",
    message: "No retries on either target: a test that passes on a second try is flaky, not passing (E2E-1).",
  },
  {
    selector: "CallExpression[callee.property.name='toPass']",
    message: "No retried assertions (toPass): a test asserts once, after the driver has waited for the page (E2E-1).",
  },
  {
    selector: "MemberExpression[object.name='expect'][property.name='poll']",
    message: "No polled assertions (expect.poll): a test asserts once, after the driver has waited for the page (E2E-1).",
  },
  {
    selector: "CallExpression[callee.property.name=/^(route|unroute|unrouteAll|routeFromHAR|routeWebSocket)$/]",
    message: "No request interception: a driver or spec never answers a request on an application's behalf (E2E-2).",
  },
  {
    selector: "CallExpression[callee.property.name='waitForTimeout']",
    message: "No fixed waits: wait for the page with the shared helper in e2e/drivers/settle.ts (E2E-5).",
  },
];

/** Drivers: they navigate, fill in and read; they never assert, and read nothing from a test-only route. @type {Rule[]} */
export const driverRules = [
  {
    selector: "MethodDefinition[key.name!=/^given/] :matches(Literal[value=/\\/__test\\//], TemplateElement[value.raw=/\\/__test\\//])",
    message: "Only setup actions (given…) may use the test-only routes; a reader returns what a user would see (E2E-3).",
  },
  {
    selector: "ImportSpecifier[imported.name='expect'], CallExpression[callee.name='expect']",
    message: "Drivers never assert; they return what the page shows and the spec asserts (E2E-6).",
  },
];

/** Specs (e2e/specs, e2e/pending): one describe per story, tests named by criterion, the driver only. @type {Rule[]} */
export const specRules = [
  {
    selector:
      "CallExpression[callee.object.name='test'][callee.property.name='describe'][arguments.0.value!=/^\\[(S-\\d\\d\\.\\d\\d\\.\\d\\d|QR-\\d+[a-z]?)\\] /]",
    message: "A describe is titled '[<story id>] <story title>' (E2E-4).",
  },
  {
    selector: "CallExpression[callee.name='test'][arguments.0.value!=/^(S-\\d\\d\\.\\d\\d\\.\\d\\d #[0-9a-z]+|QR-\\d+[a-z]?)(, (S-\\d\\d\\.\\d\\d\\.\\d\\d )?#[0-9a-z]+)*: /]",
    message: "A test is titled '<story id> #<criterion>: <what it shows>' (or 'QR-<n>: …'), so results map to criteria (E2E-4).",
  },
  {
    selector: "MemberExpression[object.name=/^(page|context|request|browser)$/]",
    message: "Specs act and read only through the driver, never the page or browser (E2E-7).",
  },
  {
    selector: "ObjectPattern > Property[key.name=/^(page|context|request|browser)$/]",
    message: "Specs use the `driver` fixture, not the page or browser fixtures (E2E-7).",
  },
  {
    selector: "MemberExpression[property.name='project']",
    message: "A spec never branches on the target: same spec, same expectation, every target (E2E-8).",
  },
  {
    selector: "MemberExpression[object.name='test'][property.name=/^(skip|fixme|only|fail)$/]",
    message: "No skipped, focused or expected-to-fail tests in the suite: differences are exceptions, approved by the reviewer (E2E-9).",
  },
];

const restrict = (/** @type {Rule[]} */ rules) => ({ "no-restricted-syntax": ["error", ...rules] });

/** Flat-config entries for e2e/lint/eslint.config.js. Later entries replace the rule list of earlier ones, so each joins its lists. */
export const e2eLintConfig = [
  { files: ["e2e/**/*.ts", "playwright*.config.ts"], rules: restrict(suiteRules) },
  { files: ["e2e/drivers/**/*.ts"], rules: restrict([...suiteRules, ...driverRules]) },
  {
    // The one shared wait: its short quiet window is the only fixed pause the suite may have.
    files: ["e2e/drivers/settle.ts"],
    rules: restrict([...suiteRules.filter((r) => !r.selector.includes("waitForTimeout")), ...driverRules]),
  },
  { files: ["e2e/specs/**/*.ts", "e2e/pending/**/*.ts"], rules: restrict([...suiteRules, ...specRules]) },
];
