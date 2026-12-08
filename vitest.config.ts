import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    environment: "node",
    // テストの中で vi.stubEnv で変えた環境変数を、テストごとに元に戻す
    unstubEnvs: true,
  },
});
