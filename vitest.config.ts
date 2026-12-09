import { defineConfig } from "vitest/config";

// Three sets of tests (docs/system-design.md §10):
//   unit         the domain and other code that needs nothing outside the process
//   integration  services, the request handler and the server against a real PostgreSQL and mail catcher
//   routes       the built application rendered through its request handler (the CI job `frontend`)
export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["test/unit/**/*.test.ts"] } },
      {
        test: {
          name: "integration",
          include: ["test/integration/**/*.test.ts"],
          globalSetup: ["test/integration/global-setup.ts"],
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
      { test: { name: "routes", include: ["test/routes/**/*.test.tsx"] } },
    ],
  },
});
