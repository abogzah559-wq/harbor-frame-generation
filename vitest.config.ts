import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  define: {
    __APP_VERSION__: JSON.stringify("test"),
    __IS_BETA_BUILD__: "false",
    __IS_FORK_BUILD__: "true",
  },
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    // Type checks without a test suite: `tsc -b` covers them.
    exclude: ["src/lib/providers/tmdb/tmdb-episode-*.test.ts"],
    environment: "node",
    passWithNoTests: true,
  },
});
