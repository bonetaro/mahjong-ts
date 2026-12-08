import { afterEach, expect, test, vi } from "vitest";
import { logger } from "../src/lib/logging.js";
import { red } from "./helpers/color.js";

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

test("ログの時刻は YYYY-MM-DD HH:mm:ss の書式になる（秒は小数部ではない）", () => {
  // 今の時刻に頼らないように、テストの中だけ時刻を固定する（2026-12-02 12:34:56.789、ローカル時刻）
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 2, 12, 34, 56, 789));

  try {
    // コンソール用の書式で、ログ1件を1行の文字列にする
    const info = logger.consoleLogger.format.transform({ level: "info", message: "テスト" });

    // transform はログを捨てるときに false を返す
    if (typeof info === "boolean") {
      throw new Error("ログが捨てられた");
    }

    // 完成した1行は Symbol.for("message") に入る。型定義には文字列のキーしかないので、Reflect.get で読む
    expect(Reflect.get(info, Symbol.for("message"))).toBe("[2026-12-02 12:34:56] info: テスト");
  } finally {
    vi.useRealTimers();
  }
});

test("端末の色の記号（赤い5など）は、コンソールには残し、ファイルには書かない", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 2, 12, 34, 56, 789));

  try {
    const line = (transformed: ReturnType<typeof logger.fileLogger.format.transform>) => {
      if (typeof transformed === "boolean") {
        throw new Error("ログが捨てられた");
      }
      return Reflect.get(transformed, Symbol.for("message"));
    };
    const message = `Aさんが${red("5m")}を捨てました`;

    expect(line(logger.consoleLogger.format.transform({ level: "info", message }))).toBe(`[2026-12-02 12:34:56] info: ${message}`);
    expect(line(logger.fileLogger.format.transform({ level: "info", message }))).toBe("[2026-12-02 12:34:56] info: Aさんが5mを捨てました");
  } finally {
    vi.useRealTimers();
  }
});
