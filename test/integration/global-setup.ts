import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import type { TestProject } from "vitest/node";

// A fresh database for the integration tests, on the server named by ADMIN_DATABASE_URL, OWNER_DATABASE_URL and
// DATABASE_URL (from the environment, or .env): the same roles, a database of its own (<name>_test), migrated.
declare module "vitest" {
  export interface ProvidedContext {
    ownerUrl: string;
    appUrl: string;
    adminUrl: string;
  }
}

function withDatabase(url: string, name: string): string {
  const u = new URL(url);
  u.pathname = `/${name}`;
  return u.toString();
}

export default function setup(project: TestProject) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const { ADMIN_DATABASE_URL, OWNER_DATABASE_URL, DATABASE_URL } = process.env;
  if (!ADMIN_DATABASE_URL || !OWNER_DATABASE_URL || !DATABASE_URL) {
    throw new Error("integration tests need ADMIN_DATABASE_URL, OWNER_DATABASE_URL and DATABASE_URL (see README.md)");
  }
  const name = `${new URL(OWNER_DATABASE_URL).pathname.slice(1)}_test`;
  const env = {
    ...process.env,
    APP_ENV: "test",
    DB_FRESH: "1",
    OWNER_DATABASE_URL: withDatabase(OWNER_DATABASE_URL, name),
    DATABASE_URL: withDatabase(DATABASE_URL, name),
  };
  execFileSync("node", ["db/setup.ts"], { env, stdio: "inherit" });
  execFileSync("node", ["db/migrate.ts"], { env, stdio: "inherit" });
  project.provide("ownerUrl", env.OWNER_DATABASE_URL);
  project.provide("appUrl", env.DATABASE_URL);
  project.provide("adminUrl", ADMIN_DATABASE_URL);
}
