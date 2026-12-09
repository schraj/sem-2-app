// Writes docs/parity-final.md: how many `required` criteria of docs/criteria-classes.tsv are preserved, at three levels,
// from the JUnit reports of one whole run.
//   1. shown on both applications: a comparison spec (e2e/specs) that cites the criterion passed on legacy and on the
//      new application, or failed on legacy only where an approved exception names that test;
//   2. held on the new side only: no such spec, but a passing test of the new application cites it;
//   3. not tested.
// A test cites a criterion when its title names the story and the criterion: "S-02.01.02 #1a, #2", a range "#1-#4",
// or a bare number "#1", which also covers the criterion's parts (1a, 1b); "#3a" names 3 when the criterion is not split.
// A quality requirement is cited by its id (QR-03, or QR-03a for a part).
//
//   node scripts/parity-final.mjs --run <url> --legacy <junit> --new <junit> [--new <junit> …] --exceptions <yaml>
//                                 --comparison <markdown from parity.py compare>
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const args = { new: [] };
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i].replace(/^--/, "");
  if (key === "new") args.new.push(process.argv[i + 1]);
  else args[key] = process.argv[i + 1];
}
if (!args.run || !args.legacy || args.new.length === 0 || !args.exceptions || !args.comparison) {
  console.error("usage: node scripts/parity-final.mjs --run <url> --legacy <junit> --new <junit> … --exceptions <yaml> --comparison <md>");
  process.exit(2);
}

const unescape = (s) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

/** Every test case of a report: its file, its full title, its own title, whether it passed. */
function cases(file) {
  const out = [];
  for (const m of readFileSync(file, "utf8").matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const attr = (name) => unescape(new RegExp(`\\b${name}="([^"]*)"`).exec(m[1])?.[1] ?? "");
    const body = m[3] ?? "";
    const name = attr("name");
    out.push({
      where: attr("classname").replace(/^.*?(test\/|e2e\/|specs\/|checks\/)/, "$1"),
      name,
      title: name.split(/ > | › /).at(-1),
      passed: !/<failure|<error|<skipped/.test(body),
    });
  }
  return out;
}

/** The criteria a title cites, as "S-xx.xx.xx#crit" keys, matched against the criteria that exist. */
function cited(title, known) {
  const out = new Set();
  for (const m of title.matchAll(/(S-\d{2}\.\d{2}\.\d{2})((?:,?\s*#\d+[a-z]?(?:-#?\d+[a-z]?)?)+)/g)) {
    const story = m[1];
    const ofStory = known.get(story) ?? [];
    for (const t of m[2].matchAll(/#(\d+)([a-z]?)(?:-#?(\d+)[a-z]?)?/g)) {
      const from = Number(t[1]);
      const to = t[3] ? Number(t[3]) : from;
      for (const c of ofStory) {
        const n = Number(/^\d+/.exec(c)[0]);
        if (n < from || n > to) continue;
        // "#1a" names only 1a, or 1 when the criterion is not split; "#1" names 1 and its parts.
        if (t[2] && !t[3] && c !== `${t[1]}${t[2]}` && !(c === t[1] && !ofStory.includes(`${t[1]}${t[2]}`))) continue;
        out.add(`${story}#${c}`);
      }
    }
  }
  // A quality requirement: "QR-03" names QR-03 and its parts (QR-03a); "QR-03a" names QR-03a, or QR-03 when not split.
  const qrs = known.get("QR") ?? [];
  for (const m of title.matchAll(/\bQR-(\d{2})([a-z]?)\b/g)) {
    for (const c of qrs) {
      const base = `QR-${m[1]}`;
      if (m[2] ? c === `${base}${m[2]}` || (c === base && !qrs.includes(`${base}${m[2]}`)) : c === base || new RegExp(`^${base}[a-z]$`).test(c)) out.add(`QR#${c}`);
    }
  }
  return out;
}

const rows = readFileSync("docs/criteria-classes.tsv", "utf8").trim().split("\n").slice(1).map((l) => l.split("\t"));
const known = new Map();
for (const [story, crit] of rows) known.set(story, [...(known.get(story) ?? []), crit]);
const required = rows.filter((r) => r[2] === "required").map(([story, crit, , reason]) => ({ story, crit, reason, key: `${story}#${crit}` }));

// Why a criterion is held on the new side only: the rows of docs/differences.md that name it (a story named without a
// criterion stands for all of its criteria).
const allOf = (text) => {
  const keys = cited(text, known);
  for (const m of text.matchAll(/(S-\d{2}\.\d{2}\.\d{2})(?!\s*#)/g)) for (const c of known.get(m[1]) ?? []) keys.add(`${m[1]}#${c}`);
  return keys;
};
const why = new Map();
for (const line of readFileSync("docs/differences.md", "utf8").split("\n")) {
  const cols = line.split("|").map((c) => c.trim());
  if (!/^\d+$/.test(cols[1] ?? "")) continue;
  for (const key of allOf(cols[4])) if (!why.has(key)) why.set(key, `differences row ${cols[1]} (${cols[3].replace(/`/g, "").split(" ")[0]})`);
}

const excepted = new Set([...readFileSync(args.exceptions, "utf8").matchAll(/^\s*-?\s*test:\s*["']?(.+?)["']?\s*$/gm)].map((m) => m[1].trim()));
const legacy = cases(args.legacy);
const newSide = args.new.flatMap(cases);
const legacyByName = new Map(legacy.map((c) => [`${c.where}::${c.name}`, c]));

const level = new Map();
const evidence = new Map();
const note = (key, lvl, what) => {
  if (!level.has(key) || lvl < level.get(key)) {
    level.set(key, lvl);
    evidence.set(key, what);
  }
};
for (const c of newSide) {
  if (!c.passed) continue;
  const keys = cited(c.title, known);
  const spec = c.where.startsWith("e2e/specs/") || c.where.startsWith("specs/");
  const onLegacy = spec ? legacyByName.get(`${c.where}::${c.name}`) : undefined;
  const fullTitle = `${c.where.replace(/^e2e\//, "")} :: ${c.name.replace(/ › /g, " › ")}`;
  const isExcepted = [...excepted].some((t) => fullTitle.endsWith(t) || t.endsWith(c.name));
  for (const key of keys) {
    if (onLegacy && (onLegacy.passed || isExcepted)) note(key, 1, `${c.where}: ${c.title}${onLegacy.passed ? "" : " (approved exception)"}`);
    else note(key, 2, `${c.where}: ${c.title}`);
  }
}

const count = (lvl) => required.filter((r) => (level.get(r.key) ?? 3) === lvl).length;
const stories = [...new Set(required.map((r) => r.story))].filter((st) => st !== "QR");
const storyRows = [...stories, "QR"].map((s) => {
  const mine = required.filter((r) => r.story === s);
  const lv = mine.map((r) => level.get(r.key) ?? 3);
  return { s, n: mine.length, l1: lv.filter((x) => x === 1).length, l2: lv.filter((x) => x === 2).length, l3: lv.filter((x) => x === 3).length };
});
const preserved = storyRows.filter((r) => r.s !== "QR" && r.l3 === 0);
const commit = execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim();

const out = [
  "# Parity: the final comparison",
  "",
  `True at commit: ${commit}. Computed by \`node scripts/parity-final.mjs\` from the reports of CI run ${args.run}: the`,
  `legacy suite (\`${args.legacy.split("/").at(-1)}\`) and the new application's suite, unit, integration, route and check reports`,
  `(${args.new.map((f) => `\`${f.split("/").slice(-2).join("/")}\``).join(", ")}).`,
  "",
  "## Preserved `required` criteria",
  "",
  "Counted over the criteria classed `required` in `docs/criteria-classes.tsv` only. A test holds a criterion when its",
  "title names the story and the criterion and it passed in this run.",
  "",
  "| Level | Criteria |",
  "|---|---|",
  `| 1. Shown on both applications (a comparison spec passed on both, or an approved exception) | ${count(1)} |`,
  `| 2. Held on the new side only (no page of legacy can show it, or it is not compared) | ${count(2)} |`,
  `| 3. Not tested | ${count(3)} |`,
  `| All \`required\` criteria | ${required.length} |`,
  "",
  `Stories with \`required\` criteria: ${stories.length}. Stories whose \`required\` criteria are all at level 1 or 2:`,
  `**${preserved.length}**, of which ${preserved.filter((r) => r.l2 > 0).length} rest at least in part on level 2 and ${preserved.filter((r) => r.l2 === 0).length} are shown on both applications throughout.`,
  "",
  `Quality requirements classed \`required\` (rows "QR" below): ${storyRows.at(-1).n}, of which ${storyRows.at(-1).l1} shown on both applications, ${storyRows.at(-1).l2} held on the new side only and ${storyRows.at(-1).l3} not tested.`,
  "",
  "A criterion held on the new side only says why in the last column: the row of `docs/differences.md` that names it",
  "(`one-side-only`: no page of legacy can show it; `approved-change`: the owner changed it, so legacy differs).",
  "",
  "## The comparison (parity.py compare)",
  "",
  "Its \"untested\" stories are stories with no comparison spec; the levels above count every test of the run.",
  "",
  readFileSync(args.comparison, "utf8").trim().replace(/^## /m, "### "),
  "",
  "## By story",
  "",
  "| Story | `required` | Both | New side only | Not tested |",
  "|---|---|---|---|---|",
  ...storyRows.map((r) => `| ${r.s} | ${r.n} | ${r.l1} | ${r.l2} | ${r.l3 || ""} |`),
  "",
  "## Every `required` criterion",
  "",
  "| Criterion | Level | A test that holds it | Why not on both |",
  "|---|---|---|---|",
  ...required.map((r) => {
    const lvl = level.get(r.key) ?? 3;
    const reason = lvl === 2 ? (why.get(r.key) ?? "**no reason recorded**") : "";
    return `| ${r.story} #${r.crit} | ${lvl === 1 ? "both" : lvl === 2 ? "new side only" : "**not tested**"} | ${(evidence.get(r.key) ?? "").replace(/\|/g, "\\|")} | ${reason} |`;
  }),
  "",
].join("\n");
writeFileSync("docs/parity-final.md", out);
console.log(`docs/parity-final.md: ${required.length} required: both ${count(1)}, new side only ${count(2)}, not tested ${count(3)}; stories preserved ${preserved.length}/${stories.length}`);
for (const r of required) if (!level.has(r.key)) console.log(`  not tested: ${r.story} #${r.crit}: ${r.reason}`);
for (const r of required) if (level.get(r.key) === 2 && !why.has(r.key)) console.log(`  new side only, no reason recorded: ${r.story} #${r.crit}`);
