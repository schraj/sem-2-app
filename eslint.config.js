// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";

/** A1: the domain imports only domain code, does no input or output, and never reads the clock. */
export const domainRules = {
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        {
          regex: "^(?!\\./)",
          message: "The domain imports only other domain files (./…): no packages, no I/O, nothing outside app/domain (A1).",
        },
      ],
    },
  ],
  "no-restricted-globals": [
    "error",
    { name: "fetch", message: "The domain does no input or output (A1)." },
    { name: "process", message: "The domain does not read the environment: values are passed in (A1)." },
    { name: "console", message: "The domain does no output; return a value instead (A1)." },
    { name: "require", message: "The domain imports only other domain files (A1)." },
    { name: "globalThis", message: "The domain reaches nothing through the global object (A1)." },
    { name: "performance", message: "The domain never reads the clock (A1, A2)." },
  ],
  "no-restricted-syntax": [
    "error",
    {
      selector: "MemberExpression[object.name='Temporal'][property.name='Now']",
      message: "The domain never reads the clock: the moment is a parameter (A1, A2).",
    },
    { selector: "NewExpression[callee.name='Date']", message: "The domain never reads the clock or uses Date: use Temporal values passed in (A1, A2)." },
    { selector: "MemberExpression[object.name='Date']", message: "The domain never reads the clock or uses Date (A1, A2)." },
    { selector: "ImportExpression", message: "The domain imports only other domain files, and never at run time (A1)." },
  ],
};

/** A16: no date is written with the platform's locale data, anywhere in the application. */
export const dateWritingRules = {
  "no-restricted-syntax": [
    "error",
    {
      selector: "CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]",
      message: "Dates are written by the domain's one date writer, from fixed English names, never from locale data (A16).",
    },
    {
      selector: "MemberExpression[object.name='Intl'][property.name='DateTimeFormat']",
      message: "Dates are written by the domain's one date writer, never with Intl.DateTimeFormat (A16).",
    },
  ],
};

export default tseslint.config(
  { ignores: ["build/", ".react-router/", "node_modules/", "test-results/", "playwright-report/", "reports/", ".agentic/", "ci/", "test/fixtures/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  // The maintainers' scripts (trace, CI minutes) are plain Node modules.
  { files: ["scripts/**/*.mjs"], languageOptions: { globals: { process: "readonly", console: "readonly" } } },
  { files: ["app/**/*.{ts,tsx}"], rules: dateWritingRules },
  {
    files: ["app/domain/**/*.ts"],
    rules: {
      ...domainRules,
      // Both rule sets use no-restricted-syntax: in the domain the two lists are joined.
      "no-restricted-syntax": [
        "error",
        ...domainRules["no-restricted-syntax"].slice(1),
        ...dateWritingRules["no-restricted-syntax"].slice(1),
      ],
    },
  },
);
