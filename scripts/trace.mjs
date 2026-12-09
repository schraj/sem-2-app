// Writes docs/trace.md: each numbered statement of docs/system-design.md (A1, A2, …) and each quality requirement of
// docs/quality-requirements.md (QR-01, …) against the tests whose titles carry its number, read from JUnit reports.
// A sub-requirement in a title (QR-08b) counts for its requirement (QR-08). The bite column is read from
// docs/bite-checks.tsv (id, result, how it was shown); a row with none reads "not shown to bite".
//
//   node scripts/trace.mjs [--run "<the run the reports come from>"] <junit.xml> [<junit.xml> …]
//
// Give it the reports of one whole run (unit, integration, routes, the new target's suite, the checks), so that the
// trace says what that run held. The commit is taken from git.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
// --run "<what run the reports come from>" names it in the heading.
const runAt = args.indexOf("--run");
const run = runAt >= 0 ? args.splice(runAt, 2)[1] : null;
const reports = args;
if (reports.length === 0) {
  console.error("usage: node scripts/trace.mjs <junit.xml> [<junit.xml> …]");
  process.exit(2);
}

const unescape = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

/** Every test case of the reports: its file, its title (parameters folded), whether it passed. */
function testCases() {
  const cases = new Map();
  for (const file of reports) {
    const xml = readFileSync(file, "utf8");
    for (const m of xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const attr = (name) => unescape(new RegExp(`\\b${name}="([^"]*)"`).exec(m[1])?.[1] ?? "");
      const where = attr("classname").replace(/^.*?(test\/|e2e\/)/, "$1");
      // Vitest joins describe and test with " > ", Playwright with " › "; the test's own title is the last part.
      const title = attr("name").split(/ > | › /).at(-1).replace(/\[[^\]]*\]$/, "");
      const body = m[3] ?? "";
      const failed = /<failure|<error/.test(body);
      const skipped = /<skipped/.test(body);
      const key = `${where} :: ${title}`;
      const seen = cases.get(key) ?? { where, title, runs: 0, failed: 0, skipped: 0 };
      seen.runs += 1;
      if (failed) seen.failed += 1;
      if (skipped) seen.skipped += 1;
      cases.set(key, seen);
    }
  }
  return [...cases.values()];
}

/** The numbered items of a document: id and short title. */
function items(file, pattern) {
  const out = new Map();
  for (const m of readFileSync(file, "utf8").matchAll(pattern)) {
    if (!out.has(m[1])) out.set(m[1], m[2].replace(/\*\*/g, "").replace(/\s*\(commitment\)\.?/, "").replace(/\.$/, "").trim());
  }
  return out;
}

const statements = items("docs/system-design.md", /^\*\*(A\d+)\. ([^*]+)\*\*/gm);
const requirements = items("docs/quality-requirements.md", /^- \*\*(QR-\d+) ([^*]+)\*\*/gm);
const commitments = new Set([...readFileSync("docs/system-design.md", "utf8").matchAll(/^\*\*(A\d+)\. [^*]+\*\* \(commitment\)/gm)].map((m) => m[1]));

// A quality requirement classed `gap` has no test by rule: no test may pin a behaviour whose fix is expected.
const gaps = new Set(
  readFileSync("docs/criteria-classes.tsv", "utf8")
    .split("\n")
    .map((line) => line.split("\t"))
    .filter((cols) => cols[0] === "QR" && cols[2] === "gap")
    .map((cols) => cols[1]),
);

const bites = new Map();
if (existsSync("docs/bite-checks.tsv")) {
  for (const line of readFileSync("docs/bite-checks.tsv", "utf8").split("\n").slice(1)) {
    const [id, result, how] = line.split("\t");
    if (!id) continue;
    const list = bites.get(id) ?? [];
    list.push({ result, how });
    bites.set(id, list);
  }
}

const cases = testCases();
const idsIn = (title) => {
  const ids = new Set();
  for (const m of title.matchAll(/\bA(\d+)\b/g)) ids.add(`A${m[1]}`);
  for (const m of title.matchAll(/\bQR-(\d+)[a-z]?\b/g)) ids.add(`QR-${m[1]}`);
  return ids;
};
const byId = new Map();
for (const c of cases) for (const id of idsIn(c.title)) byId.set(id, [...(byId.get(id) ?? []), c]);

const commit = execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim();
const cell = (s) => s.replace(/\|/g, "\\|");

function biteCell(id) {
  const list = bites.get(id);
  if (!list) return "not shown to bite";
  return list.map((b) => `${b.result}: ${cell(b.how)}`).join("<br>");
}

// Checks that hold an id but are not tests, so no JUnit report carries them.
const OTHER_CHECKS = new Map([
  ["A16", "Also held by the lint (`eslint.config.js`): dates are written by the domain's one date writer, which no test can show for every page."],
  ["A19", "Also held by the secret scan of the whole history in CI (`.github/workflows/ci.yml`, job `backend`, step \"secret scan of the repository\"), which is not a test and so has no row here."],
]);

function section(title, ids, names) {
  const lines = [`## ${title}`, "", "| Id | What | Tests carrying its number | Result | Bite check |", "|---|---|---|---|---|"];
  for (const id of ids) {
    const tests = byId.get(id) ?? [];
    const failed = tests.filter((t) => t.failed > 0).length;
    const ran = tests.filter((t) => t.skipped < t.runs).length;
    const result = tests.length === 0 ? (gaps.has(id) ? "gap: no test may pin it" : "**no test**") : failed > 0 ? `**${failed} failed**` : `${ran} passed`;
    const list = tests.length === 0 ? "" : tests.map((t) => `\`${cell(t.where)}\`: ${cell(t.title)}${t.runs > 1 ? ` (×${t.runs})` : ""}`).join("<br>");
    const other = OTHER_CHECKS.has(id) ? `<br>${cell(OTHER_CHECKS.get(id))}` : "";
    const what = `${cell(names.get(id))}${commitments.has(id) ? " (commitment)" : ""}${other}`;
    lines.push(`| ${id} | ${what} | ${list} | ${result} | ${biteCell(id)} |`);
  }
  return lines.join("\n");
}

const noTest = [...statements.keys(), ...requirements.keys()].filter((id) => !byId.has(id) && !gaps.has(id));
const unbitten = [...statements.keys(), ...requirements.keys()].filter((id) => !bites.has(id) && !gaps.has(id));
const out = [
  "# Trace: statements and quality requirements against their tests",
  "",
  `True at commit: ${commit}. Generated by \`node scripts/trace.mjs\` from the JUnit reports of one whole run${run ? ` (${run})` : ""}: ${reports.map((r) => `\`${r}\``).join(", ")}.`,
  "A test belongs to an id when its title carries the id (a sub-requirement such as QR-08b counts for QR-08). The bite",
  "column is read from `docs/bite-checks.tsv`: the rule broken in one place on a scratch branch, and the check seen to fail.",
  "",
  `Statements: ${statements.size}; quality requirements: ${requirements.size}; test cases read: ${cases.length}.`,
  `Without a test: ${noTest.length === 0 ? "none" : noTest.join(", ")}. Classed \`gap\`, so held by no test: ${[...gaps].join(", ") || "none"}.`,
  `Not shown to bite: ${unbitten.length === 0 ? "none" : unbitten.join(", ")}.`,
  "",
  section("Numbered statements (docs/system-design.md §17)", [...statements.keys()], statements),
  "",
  section("Quality requirements (docs/quality-requirements.md)", [...requirements.keys()], requirements),
  "",
].join("\n");
writeFileSync("docs/trace.md", out);
console.log(`docs/trace.md: ${statements.size} statements, ${requirements.size} quality requirements, ${cases.length} test cases; without a test: ${noTest.join(", ") || "none"}`);
