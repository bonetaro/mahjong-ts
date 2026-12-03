import { beforeEach, describe, expect, test, vi } from "vitest";
import { select } from "@inquirer/prompts";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { selectCommand } from "../src/cli/readline.js";

// 対話入力の select を差し替える。テストごとに「選ばれた値」を決めて返す
vi.mock("@inquirer/prompts", () => ({ select: vi.fn() }));
const mockedSelect = vi.mocked(select);

describe("selectCommand", () => {
  const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p"); // 13枚

  beforeEach(() => {
    mockedSelect.mockReset();
  });

  test("コマンドを選ぶと、kind が command になる", async () => {
    mockedSelect.mockResolvedValue("kan");

    expect(await selectCommand("", hand, ["discard", "kan"])).toEqual({ kind: "command", type: "kan" });
  });

  test("牌を選ぶと、kind が tile になり、番号が数で入る", async () => {
    mockedSelect.mockResolvedValue("12");

    expect(await selectCommand("", hand, ["discard"])).toEqual({ kind: "tile", index: 12 });
  });

  test("手牌の枚数と同じ番号は範囲の外なので、例外になる", async () => {
    mockedSelect.mockResolvedValue("13");

    await expect(selectCommand("", hand, ["discard"])).rejects.toThrow("選んだ値がコマンドでも牌の番号でもない");
  });
});
