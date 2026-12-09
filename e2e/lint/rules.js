// @ts-check
// The lint check of the end-to-end suite: the rules of the parity contract that can be checked mechanically. Each rule
// is shown to fail on a fixture in e2e/lint/fixtures/ (test/unit/e2e-lint.test.ts). README.md lists which rules are
// checked here, which are checked by review, and the deliberate evasions a lint does not chase.

/** @typedef {{ selector: string, message: string }} Rule */

const E2E5 = "No fixed waits: wait for the page with the shared helper in e2e/drivers/settle.ts (E2E-5).";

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
    selector: "MemberExpression[property.name='poll']",
    message: "No polled assertions (expect.poll): a test asserts once, after the driver has waited for the page (E2E-1).",
  },
  {
    selector: "CallExpression[callee.property.name=/^(route|unroute|unrouteAll|routeFromHAR|routeWebSocket)$/]",
    message: "No request interception: a driver or spec never answers a request on an application's behalf (E2E-2).",
  },
  { selector: "CallExpression[callee.property.name='waitForTimeout']", message: E2E5 },
  { selector: ":matches(CallExpression, NewExpression)[callee.name=/^(setTimeout|setInterval)$/]", message: E2E5 },
  { selector: "MemberExpression[property.name=/^(setTimeout|setInterval)$/]", message: E2E5 },
  { selector: "ImportDeclaration[source.value=/^(node:)?timers(\\/promises)?$/]", message: E2E5 },
];

/** Drivers: they navigate, fill in and read; they never assert. @type {Rule[]} */
export const driverRules = [
  {
    selector:
      "ImportSpecifier[imported.name='expect'], CallExpression[callee.name='expect'], MemberExpression[property.name='expect'], ImportDeclaration[source.value=/^(node:)?assert(\\/strict)?$/]",
    message: "Drivers never assert; they return what the page shows and the spec asserts (E2E-6).",
  },
];

const ID = "S-\\d\\d\\.\\d\\d\\.\\d\\d";
const DESCRIBE_TITLE = `^\\[(${ID}|QR-\\d+[a-z]?)\\] `;
const TEST_TITLE = `^(${ID} #[0-9a-z]+|QR-\\d+[a-z]?)(, (${ID} )?#[0-9a-z]+)*: `;
const TEST_CALL = ":matches(CallExpression[callee.name='test'], CallExpression[callee.object.name='test'])";

/** Specs (e2e/specs, e2e/pending): one describe per story, tests named by criterion, the driver only. @type {Rule[]} */
export const specRules = [
  {
    selector: `CallExpression[callee.object.name='test'][callee.property.name='describe'][arguments.0.value!=/${DESCRIBE_TITLE}/]`,
    message: "A describe is titled '[<story id>] <story title>' (E2E-4).",
  },
  {
    selector: `CallExpression[callee.object.object.name='test'][callee.object.property.name='describe'][callee.property.name!='configure'][arguments.0.value!=/${DESCRIBE_TITLE}/]`,
    message: "A describe is titled '[<story id>] <story title>', serial and parallel ones too (E2E-4).",
  },
  {
    selector: `CallExpression[callee.name='test'][arguments.0.value!=/${TEST_TITLE}/]`,
    message: "A test is titled '<story id> #<criterion>: <what it shows>' (or 'QR-<n>: …'), so results map to criteria (E2E-4).",
  },
  {
    selector: "MemberExpression[object.name=/^(page|context|request|browser)$/]",
    message: "Specs act and read only through the driver, never the page or browser (E2E-7).",
  },
  {
    selector: "ObjectPattern > Property[key.name=/^(page|context|request|browser)$/], ObjectPattern > RestElement",
    message: "Specs use the `driver` fixture, not the page or browser fixtures (E2E-7).",
  },
  {
    selector: `${TEST_CALL} > :function[params.length>0][params.0.type!='ObjectPattern']`,
    message: "A test takes its fixtures by name ({ driver }), so nothing but the driver reaches the page (E2E-7).",
  },
  {
    selector: "ImportDeclaration[importKind!='type'][source.value!=/(^|\\/)fixtures(\\.ts)?$/]",
    message: "Specs import only the suite's fixtures (and types): the driver is their one way to the page (E2E-7).",
  },
  {
    selector: "MemberExpression[property.name='project'], ObjectPattern > Property[key.name='project'], Identifier[name='process']",
    message: "A spec never branches on the target or its settings: same spec, same expectation, every target (E2E-8).",
  },
  {
    selector: "MemberExpression[property.name=/^(skip|fixme|only|fail)$/]",
    message: "No skipped, focused or expected-to-fail tests in the suite: differences are exceptions, approved by the reviewer (E2E-9).",
  },
];

/** The string a node spells, when it is a string literal, a template without expressions, or a sum of them. */
function staticString(/** @type {any} */ node) {
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  if (node.type === "TemplateLiteral") return node.quasis.map((/** @type {any} */ q) => q.value.cooked ?? "").join("${}");
  if (node.type === "BinaryExpression" && node.operator === "+") {
    const l = staticString(node.left), r = staticString(node.right);
    return l === undefined && r === undefined ? undefined : (l ?? "${}") + (r ?? "${}");
  }
  return undefined;
}

/** The name a function is known by: a method, a class field, a function declaration or a variable holding it. */
function functionName(/** @type {any} */ fn) {
  const p = fn.parent;
  if (fn.id?.name) return fn.id.name;
  if (p && (p.type === "MethodDefinition" || p.type === "PropertyDefinition" || p.type === "Property")) return p.key?.name;
  if (p?.type === "VariableDeclarator") return p.id?.name;
  return undefined;
}

/** E2E-3: a string naming a test-only route appears only inside a setup action (a function named given…). */
const testRouteOnlyInGiven = {
  meta: { type: "problem", schema: [] },
  create(/** @type {any} */ context) {
    const check = (/** @type {any} */ node) => {
      if (node.parent?.type === "BinaryExpression" && node.parent.operator === "+") return; // judged as the whole sum
      const s = staticString(node);
      if (s === undefined || !/__test/.test(s)) return;
      const fns = context.sourceCode.getAncestors(node).filter((/** @type {any} */ a) => /Function/.test(a.type));
      if (fns.some((/** @type {any} */ f) => /^given/.test(functionName(f) ?? ""))) return;
      context.report({ node, message: "Only setup actions (given…) may name a test-only route; a reader returns what a user would see (E2E-3)." });
    };
    return { Literal: check, TemplateLiteral: check, BinaryExpression: check };
  },
};

export const plugin = { rules: { "test-route-only-in-given": testRouteOnlyInGiven } };

const restrict = (/** @type {Rule[]} */ rules) => ({ "no-restricted-syntax": ["error", ...rules] });
const notE2E5 = (/** @type {Rule[]} */ rules) => rules.filter((r) => r.message !== E2E5);

/** Flat-config entries for e2e/lint/eslint.config.js. Later entries replace the rule list of earlier ones, so each joins its lists. */
export const e2eLintConfig = [
  { plugins: { e2e: plugin } },
  { files: ["e2e/**/*.ts", "playwright*.config.ts"], rules: restrict(suiteRules) },
  {
    files: ["e2e/drivers/**/*.ts"],
    rules: { ...restrict([...suiteRules, ...driverRules]), "e2e/test-route-only-in-given": "error" },
  },
  {
    // The one shared wait: its short quiet window is the only fixed pause the suite may have.
    files: ["e2e/drivers/settle.ts"],
    rules: restrict([...notE2E5(suiteRules), ...driverRules]),
  },
  { files: ["e2e/specs/**/*.ts", "e2e/pending/**/*.ts"], rules: restrict([...suiteRules, ...specRules]) },
];
