import { vi } from "vitest";

// 色を付けて表示させる（tests/setup.ts で色を付けないようにしてある。テストが終わると vitest が元に戻す：unstubEnvs）
export const forceColor = (): void => {
  vi.stubEnv("FORCE_COLOR", "1");
};

// 赤い字の記号で囲んだ文字（util.styleText("red", text) が返すもの）
export const red = (text: string): string => `\u001b[31m${text}\u001b[39m`;
