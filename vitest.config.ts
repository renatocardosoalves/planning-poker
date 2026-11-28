import { defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tests import packages/domain from its TypeScript source (the "source" export condition).
  resolve: { conditions: ["source"] },
  ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
  test: {
    projects: [
      {
        test: {
          name: "domain",
          root: "./packages/domain",
          include: ["test/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        test: {
          name: "server",
          root: "./apps/server",
          include: ["test/**/*.test.ts"],
          environment: "node",
        },
      },
    ],
  },
});
