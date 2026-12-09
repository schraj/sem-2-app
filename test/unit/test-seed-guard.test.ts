import { describe, expect, it } from "vitest";
import { seedRefusal } from "../../db/test-seed.ts";

describe("A14: the test seed needs the opt-in and a loopback site address", () => {
  it("A14: refuses without APP_ENV=test", () => {
    expect(seedRefusal({ SITE_URL: "http://localhost:3000" })).toMatch(/APP_ENV=test/);
    expect(seedRefusal({ APP_ENV: "production", SITE_URL: "http://localhost:3000" })).toMatch(/APP_ENV=test/);
  });
  it("A14: refuses a site address that is not loopback", () => {
    expect(seedRefusal({ APP_ENV: "test", SITE_URL: "https://seminars.example.org" })).toMatch(/loopback/);
    expect(seedRefusal({ APP_ENV: "test" })).toMatch(/loopback/);
  });
  it("A14: runs with both", () => {
    expect(seedRefusal({ APP_ENV: "test", SITE_URL: "http://127.0.0.1:3000" })).toBeNull();
  });
});
