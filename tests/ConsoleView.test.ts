import { expect, test } from "vitest";
import { ConsoleView, formatEvent } from "../src/cli/ConsoleView.js";
import { EventBus } from "../src/lib/EventBus.js";
import type { GameEvent } from "../src/models/GameEvent.js";
import { Tile } from "../src/models/Tile.js";

const names = ["Aさん", "Bさん", "Cさん", "Dさん"];
const em = (tile: Parameters<typeof Tile.toEmojiMoji>[0]) => Tile.toEmojiMoji(tile);

test("手番の交代は、席の名前を付けて出す", () => {
  expect(formatEvent({ type: "turn-changed", seat: 2 }, names)).toBe("西家 Cさんの手番です");
});

test("ツモ・打牌は、名前と牌を出す。嶺上牌なら「王牌から」を付ける", () => {
  expect(formatEvent({ type: "tile-drawn", seat: 0, tile: "1m", kingsTile: false }, names)).toBe(`Aさんが${em("1m")}をツモりました`);
  expect(formatEvent({ type: "tile-drawn", seat: 0, tile: "1m", kingsTile: true }, names)).toBe(`Aさんが王牌から${em("1m")}をツモりました`);
  expect(formatEvent({ type: "tile-discarded", seat: 1, tile: "rd" }, names)).toBe(`Bさんが${em("rd")}を捨てました`);
});

test("鳴きは、誰から鳴いたかを出す。暗槓・加槓は出さない", () => {
  expect(formatEvent({ type: "melded", seat: 2, kind: "pon", tile: "rd", from: 0 }, names)).toBe(`西家 Cさんが東家 Aさんから${em("rd")}をポンしました`);
  expect(formatEvent({ type: "melded", seat: 0, kind: "ankan", tile: "nw", from: null }, names)).toBe(`東家 Aさんが${em("nw")}を暗槓しました`);
});

test("ツモ和了は、嶺上開花かどうかと、手牌・副露を出す", () => {
  const event: GameEvent = {
    type: "won",
    method: "tsumo",
    seat: 0,
    tile: "ew",
    rinshan: true,
    hand: Tile.parse("1m2m3m4m5m6m7m8m9mew"),
    melds: [{ kind: "ankan", tile: "nw" }],
  };

  const lines = formatEvent(event, names).split("\n");

  expect(lines[0]).toBe(`東家 Aさんが${em("ew")}でツモ和了しました（嶺上開花）`);
  expect(lines[1]).toMatch(/^Aさんの手牌 \[.+\(123456789m ew\)\] 副露 \[暗槓 .+ nw\]$/);
});

test("ロン和了は、振り込んだ人を出す", () => {
  const event: GameEvent = { type: "won", method: "ron", seat: 1, from: 0, tile: "ew", hand: [], melds: [] };

  expect(formatEvent(event, names).split("\n")[0]).toBe(`南家 Bさんが東家 Aさんから${em("ew")}でロン和了しました`);
});

test("ConsoleView は、局開始の出来事で名前を覚え、以降の出来事の表示に使う", () => {
  const bus = new EventBus<GameEvent>();
  const written: string[] = [];
  new ConsoleView(bus, (text) => written.push(text));

  bus.publish({
    type: "round-hand-started",
    name: "東1局",
    players: names.map((name, index) => ({ id: `${index}`, name })),
    doras: ["1m"],
  });
  bus.publish({ type: "turn-changed", seat: 1 });

  expect(written).toEqual([`東1局\nドラ: ${em("1m")}`, "南家 Bさんの手番です"]);
});
