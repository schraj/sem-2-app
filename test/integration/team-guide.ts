import { readFileSync } from "node:fs";
import pg from "pg";
import { inject } from "vitest";

// Reads the team's statements from docs/team-guide.md and runs them as psql would, as the database's owner: each
// statement is the fenced `sql` block under its heading, word for word; the values `\prompt` asks for are given as
// psql variables and put into the text the way psql puts `:'name'` in (a quoted literal).

const GUIDE = "docs/team-guide.md";

/** The `sql` blocks of the guide, by the heading above each. */
export function guideBlocks(): Map<string, string> {
  const text = readFileSync(GUIDE, "utf8");
  const blocks = new Map<string, string>();
  let heading: string | null = null;
  for (const m of text.matchAll(/^(#{2,4}) (.+)$|^```sql\n([\s\S]*?)^```$/gm)) {
    if (m[2] !== undefined) heading = m[2].trim();
    else if (heading !== null) {
      if (blocks.has(heading)) throw new Error(`two sql blocks under "${heading}" in ${GUIDE}`);
      blocks.set(heading, m[3]!);
    }
  }
  return blocks;
}

/** The statement under `heading`; fails when the guide has none. */
export function guideStatement(heading: string): string {
  const block = guideBlocks().get(heading);
  if (block === undefined) throw new Error(`${GUIDE} has no sql block under the heading "${heading}"`);
  return block;
}

/** A value as psql writes `:'name'`: PQescapeLiteral's quoting (quotes doubled; with a backslash, E'' and it doubled). */
export function psqlLiteral(value: string): string {
  const quoted = value.replaceAll("'", "''");
  return value.includes("\\") ? ` E'${quoted.replaceAll("\\", "\\\\")}'` : `'${quoted}'`;
}

/** The SQL text psql sends for a block: the `\prompt` lines answered from `values`, the variables put in. */
export function asPsqlSends(block: string, values: Record<string, string>): string {
  const asked = new Set<string>();
  const sqlLines: string[] = [];
  for (const line of block.split("\n")) {
    const prompt = /^\\prompt\s+'[^']*'\s+(\w+)\s*$/.exec(line);
    if (prompt) {
      if (values[prompt[1]!] === undefined) throw new Error(`no value given for \\prompt ${prompt[1]}`);
      asked.add(prompt[1]!);
    } else if (line.startsWith("\\")) {
      throw new Error(`a psql command the tests cannot run: ${line}`);
    } else sqlLines.push(line);
  }
  const unused = Object.keys(values).filter((k) => !asked.has(k));
  if (unused.length > 0) throw new Error(`values given that the statement does not ask for: ${unused.join(", ")}`);
  return sqlLines.join("\n").replace(/:'(\w+)'/g, (_, name: string) => {
    if (!asked.has(name)) throw new Error(`the statement uses :'${name}' without asking for it`);
    return psqlLiteral(values[name]!);
  });
}

/** A psql session as the database's owner. */
export class TeamSession {
  private readonly client: pg.Client;
  private constructor(client: pg.Client) {
    this.client = client;
  }

  /** Connects as the owner and runs the guide's "Start of every session" block. */
  static async start(): Promise<TeamSession> {
    const client = new pg.Client({ connectionString: inject("ownerUrl") });
    await client.connect();
    const session = new TeamSession(client);
    await session.run("Start of every session");
    return session;
  }

  /** Runs the guide's statement under `heading` with these answers to its prompts; returns the last result's rows. */
  async run(heading: string, values: Record<string, string> = {}): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
    const results = await this.client.query(asPsqlSends(guideStatement(heading), values));
    const last = Array.isArray(results) ? (results.at(-1) as pg.QueryResult) : results;
    return { rows: last.rows as Record<string, unknown>[], rowCount: last.rowCount ?? 0 };
  }

  /** A setting of this session, as SHOW gives it. */
  async show(parameter: "log_statement" | "log_min_duration_statement" | "log_min_error_statement" | "TimeZone"): Promise<string> {
    const r = await this.client.query(`SHOW ${parameter}`);
    return String(Object.values(r.rows[0] as Record<string, unknown>)[0]);
  }

  async end(): Promise<void> {
    await this.client.end();
  }
}
