import { afterAll, describe, expect, inject, it } from "vitest";
import { HEALTH_PROBE } from "../../app/config.ts";
import { startFakeRelay, type FakeRelay } from "./relay.ts";
import { freePort, startServer, type RunningServer } from "./server.ts";

// A13 (QR-12): the health check, through the built server, with each dependency up or down. The mail relay is a
// stand-in on a port of its own (./relay.ts), which counts the connections each probe makes.

/** The application's database address with its port changed to one nothing listens on. */
async function unreachableDatabase(): Promise<string> {
  const u = new URL(inject("appUrl"));
  u.port = String(await freePort());
  return u.toString();
}

/** Settings that point the server's relay at `port` on this machine, with nothing required of it. */
const relayAt = (port: number) => ({ SMTP_HOST: "127.0.0.1", SMTP_PORT: String(port) });

const health = async (server: RunningServer) => {
  const res = await fetch(`${server.url}/healthz`);
  return { status: res.status, body: await res.text(), headers: res.headers };
};

const started: { stop: () => Promise<void> }[] = [];
async function server(extra: Record<string, string>): Promise<RunningServer> {
  const s = await startServer(extra);
  started.push(s);
  return s;
}
async function relay(mode: "answers" | "silent"): Promise<FakeRelay> {
  const r = await startFakeRelay(mode);
  started.push({ stop: r.close });
  return r;
}
afterAll(async () => {
  for (const s of started.reverse()) await s.stop();
});

describe("A13: the health check names what failed", () => {
  it("A13: QR-12: with the database and the relay reachable it answers 200 ok, without signing in", async () => {
    const s = await server(relayAt((await relay("answers")).port));
    const r = await health(s);
    expect(r.status).toBe(200);
    expect(r.body).toBe("ok");
    expect(r.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("A13: QR-12: with the database unreachable it answers 503 naming the database and nothing more", async () => {
    const s = await server({ ...relayAt((await relay("answers")).port), DATABASE_URL: await unreachableDatabase() });
    const r = await health(s);
    expect(r.status).toBe(503);
    expect(r.body).toBe("unavailable: database");
  });

  it("A13: QR-12: with the relay unreachable it answers 503 naming the mail relay and nothing more", async () => {
    const s = await server(relayAt(await freePort()));
    const r = await health(s);
    expect(r.status).toBe(503);
    expect(r.body).toBe("unavailable: mail relay");
  });

  it("A13: QR-12: with both unreachable it answers 503 naming both", async () => {
    const s = await server({ ...relayAt(await freePort()), DATABASE_URL: await unreachableDatabase() });
    const r = await health(s);
    expect(r.status).toBe(503);
    expect(r.body).toBe("unavailable: database, mail relay");
  });

  it("A13: a relay that accepts the connection and never answers fails within the time limit", async () => {
    const silent = await relay("silent");
    const s = await server(relayAt(silent.port));
    const began = performance.now();
    const r = await health(s);
    const took = performance.now() - began;
    expect(r.status).toBe(503);
    expect(r.body).toBe("unavailable: mail relay");
    expect(silent.connections()).toBe(1);
    expect(took).toBeGreaterThanOrEqual(HEALTH_PROBE.timeLimitMs - 100);
    expect(took).toBeLessThan(HEALTH_PROBE.timeLimitMs + 1_500);
  });

  it("A13: A20: the probe uses the mail's connection rules: a relay that offers no STARTTLS fails while it is required", async () => {
    const plain = await relay("answers");
    const s = await server({ ...relayAt(plain.port), SMTP_REQUIRE_TLS: "on" });
    const r = await health(s);
    expect(r.status).toBe(503);
    expect(r.body).toBe("unavailable: mail relay");
    expect(plain.connections()).toBe(1);
  });

  it("A13: A20: a relay that offers no sign-in fails while credentials are required", async () => {
    const plain = await relay("answers");
    const s = await server({ ...relayAt(plain.port), SMTP_REQUIRE_AUTH: "on", SMTP_USER: "probe", SMTP_PASSWORD: "not-a-secret" });
    const r = await health(s);
    expect(r.status).toBe(503);
    expect(r.body).toBe("unavailable: mail relay");
  });
});

describe("A13: calling the check often cannot load the relay", () => {
  it("A13: many calls at once make one probe, and every caller gets its answer", async () => {
    const counting = await relay("answers");
    const s = await server(relayAt(counting.port));
    const answers = await Promise.all(Array.from({ length: 25 }, () => health(s)));
    expect(answers.map((a) => `${a.status} ${a.body}`)).toEqual(Array(25).fill("200 ok"));
    expect(counting.connections()).toBe(1);
  });

  it("A13: within the reuse time a call makes no new probe; after it, the next call makes one", async () => {
    const counting = await relay("answers");
    const s = await server(relayAt(counting.port));
    expect((await health(s)).body).toBe("ok");
    for (let i = 0; i < 5; i++) expect((await health(s)).body).toBe("ok");
    expect(counting.connections()).toBe(1);
    await new Promise((r) => setTimeout(r, HEALTH_PROBE.reuseMs + 200));
    expect((await health(s)).body).toBe("ok");
    expect(counting.connections()).toBe(2);
  });

  it("A13: a request cannot change the figures: a query or header asking for a fresh probe gets the reused result", async () => {
    const counting = await relay("answers");
    const s = await server(relayAt(counting.port));
    await health(s);
    for (const path of ["/healthz?fresh=1", "/healthz?timeLimitMs=0&reuseMs=0", "/healthz/"]) {
      await fetch(`${s.url}${path}`, { headers: { "Cache-Control": "no-cache", Pragma: "no-cache" } });
    }
    expect(counting.connections()).toBe(1);
  });
});
