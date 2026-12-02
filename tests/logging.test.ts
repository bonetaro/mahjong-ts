import { afterEach, expect, test } from "vitest";
import { logger } from "../src/lib/logging.js";

// tests/setup.ts で設定したレベルを、テストのあとに戻す
const originalLevel = logger.level;
afterEach(() => {
  logger.level = originalLevel;
});

test("level を debug にすると、コンソールとファイルの両方で debug が有効になる", () => {
  logger.level = "debug";

  expect(logger.level).toBe("debug");
  expect(logger.consoleLogger.isLevelEnabled("debug")).toBe(true);
  expect(logger.fileLogger.isLevelEnabled("debug")).toBe(true);
});

test("level を info にすると debug は無効になり、ログを出してもレベルは変わらない", () => {
  logger.level = "info";
  logger.debug("この debug ログは出ない");

  expect(logger.level).toBe("info");
  expect(logger.consoleLogger.isLevelEnabled("debug")).toBe(false);
  expect(logger.fileLogger.isLevelEnabled("debug")).toBe(false);
  expect(logger.consoleLogger.isLevelEnabled("info")).toBe(true);
});
