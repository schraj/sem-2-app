import { readFileSync } from "node:fs";
import pg from "pg";
import { inject } from "vitest";

// Reads the team's statements from docs/team-guide.md and runs them as psql would, as the database's owner. Under each
// task's heading the guide has a statement block, and before it, when the statement needs values, a questions block of
// `\prompt` lines that the team pastes and answers first. The statement is run word for word; the answers are given
// as psql variables and put into the text the way psql puts `:'name'` in (a quoted literal).

const GUIDE = "docs/team-guide.md";

/** One task of the guide: the `\prompt` lines it asks first (if any), and its statement. */
export type GuideTask = { questions: string | null; statement: string };

const isQuestions = (block: string) => block.trim().split("\n").every((l) => l.startsWith("\\prompt "));

/** The tasks of the guide, by the heading above each. */
export function guideTasks(): Map<string, GuideTask> {
  const text = readFileSync(GUIDE, "utf8");
  const found = new Map<string, string[]>();
  let heading: string | null = null;
  for (const m of text.matchAll(/^(#{2,4}) (.+)$|^```sql\n([\s\S]*?)^```$/gm)) {
    if (m[2] !== undefined) heading = m[2].trim();
    else if (heading !== null) found.set(heading, [...(found.get(heading) ?? []), m[3]!]);
  }
  const tasks = new Map<string, GuideTask>();
  for (const [h, blocks] of found) {
    if (blocks.length === 1 && !isQuestions(blocks[0]!)) tasks.set(h, { questions: null, statement: blocks[0]! });
    else if (blocks.length === 2 && isQuestions(blocks[0]!) && !isQuestions(blocks[1]!)) tasks.set(h, { questions: blocks[0]!, statement: blocks[1]! });
    else throw new Error(`under "${h}" ${GUIDE} must have a statement block, after a questions block if it asks for values`);
  }
  return tasks;
}

/** The task under `heading`; fails when the guide has none. */
export function guideTask(heading: string): GuideTask {
  const task = guideTasks().get(heading);
  if (task === undefined) throw new Error(`${GUIDE} has no sql block under the heading "${heading}"`);
  return task;
}

/** The variable names a questions block asks for, in order. */
export function asked(task: GuideTask): string[] {
  if (task.questions === null) return [];
  return task.questions.trim().split("\n").map((line) => {
    const m = /^\\prompt\s+'[^']*'\s+(\w+)\s*$/.exec(line);
    if (!m) throw new Error(`a question psql would not read as one: ${line}`);
    return m[1]!;
  });
}

/** The variable names a statement uses as `:'name'`. */
export const used = (task: GuideTask): string[] => [...new Set([...task.statement.matchAll(/:'(\w+)'/g)].map((m) => m[1]!))];

/** A value as psql writes `:'name'`: PQescapeLiteral's quoting (quotes doubled; with a backslash, E'' and it doubled). */
export function psqlLiteral(value: string): string {
  const quoted = value.replaceAll("'", "''");
  return value.includes("\\") ? ` E'${quoted.replaceAll("\\", "\\\\")}'` : `'${quoted}'`;
}

/** The SQL text psql sends for a task's statement, its questions answered from `values`. */
export function asPsqlSends(task: GuideTask, values: Record<string, string>): string {
  const names = asked(task);
  const sortedJoin = (a: string[]) => [...a].sort().join(", ");
  if (sortedJoin(names) !== sortedJoin(used(task))) {
    throw new Error(`the questions ask for [${sortedJoin(names)}] but the statement uses [${sortedJoin(used(task))}]`);
  }
  if (sortedJoin(Object.keys(values)) !== sortedJoin(names)) {
    throw new Error(`the test answers [${sortedJoin(Object.keys(values))}] but the questions ask for [${sortedJoin(names)}]`);
  }
  if (/^\\/m.test(task.statement)) throw new Error("a statement block holds a psql command");
  return task.statement.replace(/:'(\w+)'/g, (_, name: string) => psqlLiteral(values[name]!));
}

/** A psql session as the database's owner. */
export class TeamSession {
  private readonly client: pg.Client;
  private constructor(client: pg.Client) {
    this.client = client;
  }

  /** Connects as the owner and runs the guide's "Start of every session" block; returns the session and what it showed. */
  static async begin(): Promise<{ session: TeamSession; shown: Record<string, unknown> }> {
    const client = new pg.Client({ connectionString: inject("ownerUrl") });
    await client.connect();
    const session = new TeamSession(client);
    const shown = (await session.run("Start of every session")).rows[0]!;
    return { session, shown };
  }

  /** Connects as the owner and runs the start block, which must show that logging is off. */
  static async start(): Promise<TeamSession> {
    const { session, shown } = await TeamSession.begin();
    if (shown.logging_off !== true) throw new Error("the guide's start block shows logging_off false: the owner role is not set up");
    return session;
  }

  /** Runs the guide's statement under `heading` with these answers to its questions; returns the last result. */
  async run(heading: string, values: Record<string, string> = {}): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
    const results = await this.client.query(asPsqlSends(guideTask(heading), values));
    const last = Array.isArray(results) ? (results.at(-1) as pg.QueryResult) : results;
    return { rows: last.rows as Record<string, unknown>[], rowCount: last.rowCount ?? 0 };
  }

  /** A setting of this session, as SHOW gives it. */
  async show(parameter: string): Promise<string> {
    const r = await this.client.query(`SHOW ${this.client.escapeIdentifier(parameter)}`);
    return String(Object.values(r.rows[0] as Record<string, unknown>)[0]);
  }

  /** Runs text that is not one of the guide's statements, as the owner (to show what the owner may not do). */
  async query(text: string): Promise<pg.QueryResult> {
    return this.client.query(text);
  }

  async end(): Promise<void> {
    await this.client.end();
  }
}
