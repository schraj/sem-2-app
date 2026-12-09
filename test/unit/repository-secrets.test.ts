import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// A19: the repository holds no working secret. The secret scan in CI finds secrets of a known shape (API keys,
// private keys); this finds a password written in plain words where settings are written: the example settings, the
// compose file, the workflows, the scripts and the documents. A value is allowed when it is empty, a reference to a
// variable or secret, a development default named `dev-only-…`, or the seeded legacy test sign-in.

const SETTINGS_FILES = /(^|\/)(\.env[^/]*|[^/]+\.(ya?ml|md|sh|json|toml|ini|conf))$/;
const NOT_SCANNED = /(^|\/)(package-lock\.json)$|^\.agent\/artifacts\//;
/** A setting whose name says it holds a secret, written as NAME=value or NAME: value, commented out or not. */
const SECRET_SETTING = /^[\s#>*-]*(?:export\s+)?([A-Z][A-Z0-9_]*(?:PASSWORD|PASSWD|SECRET|TOKEN|_KEY|_PASS)[A-Z0-9_]*)\s*[:=]\s*(.*)$/;
/** A password inside an address: scheme://user:password@host. */
const ADDRESS_PASSWORD = /[a-z][a-z0-9+.-]*:\/\/[^\s:/@'"]+:([^\s@'"]+)@/gi;
const SEEDED_SIGN_IN = "bergen22";

/** `${NAME:-default}` or `${NAME-default}`: the default is held to the same rules; any other reference is allowed. */
function allowedDefault(reference: string): boolean {
  const withDefault = /^\$\{[A-Za-z_][A-Za-z0-9_]*:?-(.*)\}$/.exec(reference);
  return withDefault === null || allowed(withDefault[1]!);
}

function allowed(raw: string): boolean {
  // The value is the first word, or the whole of a quoted text.
  const text = raw.trim();
  const quoted = /^(["'])(.*?)\1/.exec(text);
  const value = quoted ? quoted[2]! : text.split(/\s/)[0]!.replace(/,$/, "");
  return (
    value === "" ||
    value === "…" ||
    // A reference to a variable or secret, unless it carries a default that is itself not allowed.
    (value.startsWith("$") && allowedDefault(value)) ||
    value.startsWith("dev-only-") ||
    value === SEEDED_SIGN_IN ||
    /^<[^>]*>$/.test(value)
  );
}

/** Every place in the text where a secret is written in plain words: "file:line: NAME". */
export function plainSecrets(file: string, text: string): string[] {
  const found: string[] = [];
  text.split("\n").forEach((line, i) => {
    const setting = SECRET_SETTING.exec(line);
    if (setting && !allowed(setting[2]!)) found.push(`${file}:${i + 1}: ${setting[1]}`);
    for (const m of line.matchAll(ADDRESS_PASSWORD)) {
      if (!allowed(m[1]!)) found.push(`${file}:${i + 1}: a password in an address`);
    }
  });
  return found;
}

describe("A19: no working secret in the repository", () => {
  it("A19: no tracked settings file, workflow, script or document writes a password, secret or key in plain words", () => {
    const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
      .split("\0")
      .filter((f) => f && SETTINGS_FILES.test(f) && !NOT_SCANNED.test(f));
    expect(files).toContain(".env.example");
    const found = files.flatMap((f) => plainSecrets(f, readFileSync(f, "utf8")));
    expect(found).toEqual([]);
  });

  it("A19: the scan finds a plain-words password, in a setting or in an address, and lets the allowed values pass", () => {
    expect(plainSecrets(".env.example", "SMTP_PASSWORD=correct horse battery")).toEqual([".env.example:1: SMTP_PASSWORD"]);
    expect(plainSecrets("compose.yaml", "      POSTGRES_PASSWORD: hunter2")).toEqual(["compose.yaml:1: POSTGRES_PASSWORD"]);
    expect(plainSecrets("README.md", "# SESSION_SECRET=abcdefabcdefabcdefabcdefabcdefabcdef")).toEqual(["README.md:1: SESSION_SECRET"]);
    expect(plainSecrets(".env.example", "DATABASE_URL=postgres://app:s3cret@db:5432/x")).toEqual([".env.example:1: a password in an address"]);
    expect(plainSecrets(".env.example", "SMTP_PASSWORD=${SMTP_PASSWORD:-plainpassword}")).toEqual([".env.example:1: SMTP_PASSWORD"]);
    expect(plainSecrets("compose.yaml", "      POSTGRES_PASSWORD: ${PG_PASSWORD-hunter2}")).toEqual(["compose.yaml:1: POSTGRES_PASSWORD"]);
    const fine = [
      "SESSION_SECRET=",
      "OWNER_PASSWORD=dev-only-owner",
      "      POSTGRES_PASSWORD: ${PG_SUPERUSER_PASSWORD:-dev-only-superuser}",
      "          GH_TOKEN: ${{ github.token }}",
      "  STAFF_PASSWORD: bergen22",
      "DATABASE_URL=postgres://seminars_app:dev-only-app@localhost:5432/seminars",
      "  WALK_PASSWORD='<a password you choose>' sh scripts/walkthrough/legacy-data.sh",
      "  GH_TOKEN=… GITHUB_REPOSITORY=owner/repo",
    ];
    expect(fine.flatMap((line) => plainSecrets("x", line))).toEqual([]);
  });
});
