import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      exclude: [
        "**/node_modules/**",
        "**/dist/**",
        "**/*.test.ts",
        // Config file, not business logic
        "vitest.config.ts",
        // Bootstrap (createServer, CORS, listen) — covered via e2e, not unit
        "src/index.ts",
      ],
      thresholds: {
        lines: 70,
        statements: 70,
        branches: 70,
        functions: 70,
      },
    },
  },
});
