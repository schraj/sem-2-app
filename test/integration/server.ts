import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { inject } from "vitest";

/** A free port on this machine. */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
  });
}

export type RunningServer = { url: string; process: ChildProcess; output: () => string; stop: () => Promise<void> };

/** The base settings for a server under test: the test database, a loopback site address, a test mail relay. */
export function serverEnv(port: number, extra: Record<string, string | undefined> = {}): Record<string, string> {
  const env: Record<string, string | undefined> = {
    PATH: process.env.PATH,
    DATABASE_URL: inject("appUrl"),
    SITE_URL: `http://localhost:${port}`,
    SESSION_SECRET: randomBytes(32).toString("base64url"),
    // The test mail catcher (Mailpit): SMTP_PORT from the environment or .env, else its usual port.
    SMTP_HOST: "localhost",
    SMTP_PORT: process.env.SMTP_PORT ?? "1025",
    SMTP_REQUIRE_TLS: "off",
    SMTP_REQUIRE_AUTH: "off",
    PORT: String(port),
    LOG_LEVEL: "info",
    ...extra,
  };
  return Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => e[1] !== undefined));
}

/** Starts the built server (npm run build first) and waits until it answers. */
export async function startServer(extra: Record<string, string | undefined> = {}): Promise<RunningServer> {
  if (!existsSync("build/server/index.js")) throw new Error("no build: run npm run build before the integration tests");
  // A port free when chosen can be taken by another test file's server before this one binds it; the server then
  // stops, naming EADDRINUSE, and another port is chosen. This is the setup finding a port, not a test run again.
  for (let attempt = 1; ; attempt++) {
    try {
      return await startOnce(extra);
    } catch (e) {
      if (attempt < 5 && e instanceof PortTaken) continue;
      throw e;
    }
  }
}

class PortTaken extends Error {}

async function startOnce(extra: Record<string, string | undefined>): Promise<RunningServer> {
  const port = await freePort();
  const child = spawn("node", ["server.ts"], { env: serverEnv(port, extra), stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout!.on("data", (d) => (out += d));
  child.stderr!.on("data", (d) => (out += d));
  const url = `http://localhost:${port}`;
  const stop = () =>
    new Promise<void>((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", () => resolve());
      child.kill("SIGTERM");
    });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) {
      if (out.includes('"code":"EADDRINUSE"')) throw new PortTaken(`port ${port} was taken before the server bound it`);
      throw new Error(`the server stopped (exit ${child.exitCode}):\n${out}`);
    }
    try {
      await fetch(url, { redirect: "manual" });
      return { url, process: child, output: () => out, stop };
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  await stop();
  throw new Error(`the server did not answer within 10 seconds:\n${out}`);
}

/** Runs the server with these settings and returns how it ended, for a configuration it must refuse. */
export async function serverRefuses(extra: Record<string, string | undefined>): Promise<{ code: number | null; output: string }> {
  const port = await freePort();
  const child = spawn("node", ["server.ts"], { env: serverEnv(port, extra), stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout!.on("data", (d) => (out += d));
  child.stderr!.on("data", (d) => (out += d));
  const timer = setTimeout(() => child.kill("SIGTERM"), 10_000);
  const code = await new Promise<number | null>((resolve) => child.once("exit", (c) => resolve(c)));
  clearTimeout(timer);
  return { code, output: out };
}
