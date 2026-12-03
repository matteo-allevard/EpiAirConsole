import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      // Logic only. React pages and components are covered by end-to-end tests later (E13-02).
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/api/**"],
      reporter: ["text", "lcov"],
      // Same minimum as the other workspaces. Raise it as the test suite grows.
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
});
