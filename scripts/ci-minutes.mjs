// Runner minutes by job, for docs/ci-cost.md: every job of every workflow run in the repository (or of the runs
// created before a given moment), each job's duration rounded up to the minute, skipped jobs not counted. All runners
// are GitHub-hosted Linux runners, so each minute counts once.
//
//   node scripts/ci-minutes.mjs [--until <ISO time>]
//
// Reads GitHub through `gh` (GITHUB_REPOSITORY, or the repository of the checkout).
import { execFileSync } from "node:child_process";

const until = process.argv[2] === "--until" ? process.argv[3] : undefined;
const repo =
  process.env.GITHUB_REPOSITORY ?? execFileSync("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], { encoding: "utf8" }).trim();
const gh = (path) => JSON.parse(execFileSync("gh", ["api", "--paginate", "--slurp", path], { encoding: "utf8", maxBuffer: 1 << 28 }));

const runs = gh(`repos/${repo}/actions/runs?per_page=100`)
  .flatMap((page) => page.workflow_runs)
  .filter((r) => !until || r.created_at < until);

const minutes = (job) => {
  if (!job.started_at || !job.completed_at || job.conclusion === "skipped") return null;
  const seconds = (Date.parse(job.completed_at) - Date.parse(job.started_at)) / 1000;
  return seconds > 0 ? Math.ceil(seconds / 60) : 0;
};

const byJob = new Map();
const byEvent = new Map();
let total = 0;
for (const run of runs) {
  for (const job of gh(`repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`).flatMap((page) => page.jobs)) {
    const m = minutes(job);
    if (m === null) continue;
    // Shards count under their job: "e2e-full (1)" is "e2e-full".
    const key = `${run.name} / ${job.name.replace(/ \(\d+\)$/, "")}`;
    const seen = byJob.get(key) ?? { jobs: 0, minutes: 0 };
    seen.jobs += 1;
    seen.minutes += m;
    byJob.set(key, seen);
    const event = `${run.name} / ${run.event}`;
    byEvent.set(event, (byEvent.get(event) ?? 0) + m);
    total += m;
  }
}

console.log(`${runs.length} workflow runs${until ? ` created before ${until}` : ""}; ${total} runner minutes.\n`);
console.log("| Workflow / job | Jobs run | Minutes |\n|---|---|---|");
for (const [key, v] of [...byJob].sort((a, b) => b[1].minutes - a[1].minutes)) console.log(`| ${key} | ${v.jobs} | ${v.minutes} |`);
console.log("\n| Workflow / event | Minutes |\n|---|---|");
for (const [key, m] of [...byEvent].sort((a, b) => b[1] - a[1])) console.log(`| ${key} | ${m} |`);
