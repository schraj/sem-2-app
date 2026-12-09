// @ts-check
// The suite's own lint configuration: `npm run lint` runs it over e2e/ and the Playwright configs, beside the
// application's eslint.config.js. The rules are in rules.js; README.md lists them.
import tseslint from "typescript-eslint";
import { e2eLintConfig } from "./rules.js";

export default tseslint.config(
  { ignores: ["e2e/lint/fixtures/**"] },
  { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
  ...e2eLintConfig,
);
