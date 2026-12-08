import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  retries: 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3100",
    ...devices["Desktop Chrome"],
    launchOptions: {
      // Block every host but localhost.
      args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"],
    },
  },
});
