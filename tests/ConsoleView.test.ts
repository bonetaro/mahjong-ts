import { expect, test } from "vitest";
import { ConsoleView, formatEvent } from "../src/cli/ConsoleView.js";
import { EventBus } from "../src/lib/EventBus.js";
import type { GameEvent, WonScore, WonYaku } from "../src/models/GameEvent.js";
import { AnKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { parseTableTiles, tableTileOf } from "../src/models/TableTile.js";
import { Tile } from "../src/models/Tile.js";
import type { PlayerIndex, 牌 } from "../src/types/MahjongTypes.js";
import { toEmoji, toEmojiMoji } from "../src/cli/TileText.js";
import { forceColor, red } from "./helpers/color.js";

const names = ["Aさん", "Bさん", "Cさん", "Dさん"];
const em = (tile: Parameters<typeof toEmojiMoji>[0]) => toEmojiMoji(tile);

test("手番の交代は、席の名前を付けて出す", () => {
  expect(formatEvent({ type: "turn-changed", seat: 2 }, names)).toBe("西家 Cさんの手番です");
});

test("ツモ・打牌は、名前と牌を出す。嶺上牌なら「王牌から」、ツモ切りなら「ツモ切り」と出す", () => {
  expect(formatEvent({ type: "tile-drawn", seat: 0, tile: tableTileOf("1m"), kingsTile: false }, names)).toBe(`Aさんが${em("1m")}をツモりました`);
  expect(formatEvent({ type: "tile-drawn", seat: 0, tile: tableTileOf("1m"), kingsTile: true }, names)).toBe(`Aさんが王牌から${em("1m")}をツモりました`);
  expect(formatEvent({ type: "tile-discarded", seat: 1, tile: tableTileOf("rd"), tsumogiri: false }, names)).toBe(`Bさんが${em("rd")}を捨てました`);
  expect(formatEvent({ type: "tile-discarded", seat: 1, tile: tableTileOf("rd"), tsumogiri: true }, names)).toBe(`Bさんが${em("rd")}をツモ切りしました`);
  forceColor();
  expect(formatEvent({ type: "tile-discarded", seat: 1, tile: tableTileOf("0p"), tsumogiri: false }, names)).toBe(
    `Bさんが${red("🀝")} (${red("5p")})を捨てました`
  );
});

test("鳴きは、誰から鳴いたかと面子を出す。暗槓・加槓は誰からかを出さない", () => {
  // 西家が、対面の東家からポンした
  const pon = new MinKouMentsu("rd", "opposite").toTableMeld();
  expect(formatEvent({ type: "melded", seat: 2, meld: pon, from: 0 }, names)).toBe("西家 Cさんが東家 Aさんからポンしました 🀄(🀄) 🀄 rd");
  const ankan = new AnKanMentsu("nw").toTableMeld();
  expect(formatEvent({ type: "melded", seat: 0, meld: ankan, from: null }, names)).toBe("東家 Aさんが暗槓しました 🀫 🀃 🀃 🀫 nw");
});

test("鳴いた面子の赤い5は、赤い字で出す", () => {
  forceColor();
  // 南家が、上家の東家から 5m をポンした（手牌から赤い5と普通の5を出した）
  const pon = new MinKouMentsu("5m", "toTheLeft", parseTableTiles("5m0m5m")).toTableMeld();
  expect(formatEvent({ type: "melded", seat: 1, meld: pon, from: 0 }, names)).toBe(`南家 Bさんが東家 Aさんからポンしました (🀋 ) ${red("🀋")} 🀋 ${red("5m")}`);
});

test("ツモ和了は、嶺上開花かどうかと、手牌・副露・役・符・点数を出す", () => {
  const event: GameEvent = {
    type: "won",
    method: "tsumo",
    seat: 0,
    tile: tableTileOf("ew"),
    rinshan: true,
    hand: parseTableTiles("1m2m3m4m5m6m7m8m9mew"),
    melds: [new AnKanMentsu("nw").toTableMeld()],
    yaku: { yaku: [{ name: "門前清自摸和", han: 1 }], yakuman: 0, dora: 0, uraDora: 0, akaDora: 0, han: 1 },
    score: {
      fu: {
        items: [
          { kind: "base", fu: 20 },
          { kind: "tsumo", fu: 2 },
          { kind: "wait", wait: "tanki", fu: 2 },
          { kind: "meld", block: { kind: "kantsu", tile: "nw", open: false }, concealed: true, fu: 32 },
        ],
        raw: 56,
        total: 60,
      },
      limit: null,
      points: { kind: "dealer-tsumo", each: 1000 },
    },
    uraDoras: [],
    pao: null,
  };

  const lines = formatEvent(event, names).split("\n");

  expect(lines[0]).toBe(`東家 Aさんが${em("ew")}でツモ和了しました（嶺上開花）`);
  expect(lines[1]).toMatch(/^Aさんの手牌 \[.+\(123456789m ew\)\] 副露 \[暗槓 .+ nw\]$/);
  expect(lines[2]).toBe("役: 門前清自摸和 1翻  計1翻");
  expect(lines[3]).toBe(`符: 副底 20、ツモ 2、単騎待ち 2、暗槓 ${em("nw")} 32 → 56 → 60符`);
  expect(lines[4]).toBe("60符 1翻 親のツモ 1000点オール");
});

const pinfuRonScore: WonScore = {
  fu: {
    items: [
      { kind: "base", fu: 20 },
      { kind: "menzen-ron", fu: 10 },
    ],
    raw: 30,
    total: 30,
  },
  limit: null,
  points: { kind: "ron", points: 1000 },
};
const riichiOnly: WonYaku = { yaku: [{ name: "立直", han: 1 }], yakuman: 0, dora: 0, uraDora: 0, akaDora: 0, han: 1 };

// 南家が東家からロン和了した出来事（uraDoras は、リーチした人の和了のときに見せる裏ドラ。pao は包の人）
const ronEvent = (yaku: WonYaku, score: WonScore = pinfuRonScore, uraDoras: 牌[] = [], pao: PlayerIndex | null = null): GameEvent => ({
  type: "won",
  method: "ron",
  seat: 1,
  from: 0,
  tile: tableTileOf("ew"),
  hand: [],
  melds: [],
  yaku,
  score,
  uraDoras,
  pao,
});

test("ロン和了は、振り込んだ人を出す", () => {
  expect(formatEvent(ronEvent(riichiOnly), names).split("\n")[0]).toBe(`南家 Bさんが東家 Aさんから${em("ew")}でロン和了しました`);
});

test("和了の役は、役ごとの翻とドラ、合計を出す。役満なら役の名前と「役満」", () => {
  const yakuLine = (yaku: WonYaku) => formatEvent(ronEvent(yaku), names).split("\n")[2];

  expect(
    yakuLine({
      yaku: [
        { name: "立直", han: 1 },
        { name: "断么九", han: 1 },
      ],
      yakuman: 0,
      dora: 2,
      uraDora: 1,
      akaDora: 0,
      han: 5,
    })
  ).toBe("役: 立直 1翻、断么九 1翻、ドラ 2、裏ドラ 1  計5翻");
  expect(yakuLine({ yaku: [{ name: "国士無双", han: 13 }], yakuman: 1, dora: 0, uraDora: 0, akaDora: 0, han: 13 })).toBe("役: 国士無双  役満");
});

test("符の内訳は、合計が切り上げで変わらなければ、合計を1回だけ出す", () => {
  const lines = formatEvent(ronEvent(riichiOnly), names).split("\n");
  expect(lines[3]).toBe("符: 副底 20、門前加符 10 → 30符");
  expect(lines[4]).toBe("30符 1翻 子のロン 1000点");

  const sevenPairs = formatEvent(ronEvent(riichiOnly, { ...pinfuRonScore, fu: { items: [{ kind: "seven-pairs", fu: 25 }], raw: 25, total: 25 } }), names);
  expect(sevenPairs.split("\n")[3]).toBe("符: 七対子 25 → 25符");
});

test("点数の行：満貫以上は翻と上限の名前、子のツモは「子・親」の順、役満は符の行を出さない", () => {
  const mangan = ronEvent({ ...riichiOnly, han: 5 }, { ...pinfuRonScore, limit: "mangan", points: { kind: "ron", points: 8000 } });
  expect(formatEvent(mangan, names).split("\n")[4]).toBe("5翻 満貫 子のロン 8000点");

  const nonDealerTsumo: GameEvent = {
    type: "won",
    method: "tsumo",
    seat: 1,
    tile: tableTileOf("ew"),
    rinshan: false,
    hand: [],
    melds: [],
    yaku: riichiOnly,
    score: { ...pinfuRonScore, points: { kind: "non-dealer-tsumo", dealer: 1000, nonDealer: 500 } },
    uraDoras: [],
    pao: null,
  };
  expect(formatEvent(nonDealerTsumo, names).split("\n")[4]).toBe("30符 1翻 子のツモ 500・1000点");

  const yakuman = ronEvent(
    { yaku: [{ name: "国士無双", han: 13 }], yakuman: 1, dora: 0, uraDora: 0, akaDora: 0, han: 13 },
    { ...pinfuRonScore, limit: "yakuman", points: { kind: "ron", points: 32000 } }
  );
  expect(formatEvent(yakuman, names).split("\n").slice(2)).toEqual(["役: 国士無双  役満", "役満 子のロン 32000点"]);
});

test("役満が複合したら、役満の数の呼び名を出す（ダブル役満・トリプル役満・4倍役満）", () => {
  const yakumanLines = (count: number) => {
    const yaku: WonYaku = { yaku: [{ name: "字一色", han: 13 }], yakuman: count, dora: 0, uraDora: 0, akaDora: 0, han: 13 * count };
    const score: WonScore = { ...pinfuRonScore, limit: "yakuman", points: { kind: "ron", points: 32000 * count } };
    return formatEvent(ronEvent(yaku, score), names).split("\n").slice(2);
  };

  expect(yakumanLines(2)).toEqual(["役: 字一色  ダブル役満", "ダブル役満 子のロン 64000点"]);
  expect(yakumanLines(3)[0]).toBe("役: 字一色  トリプル役満");
  expect(yakumanLines(4)[0]).toBe("役: 字一色  4倍役満");
});

test("ConsoleView は、局開始の出来事で名前を覚え、以降の出来事の表示に使う", () => {
  const bus = new EventBus<GameEvent>();
  const written: string[] = [];
  new ConsoleView(bus, (text) => written.push(text));

  bus.publish({
    type: "round-hand-started",
    name: "東1局 1本場",
    honba: 1,
    kyotaku: 0,
    players: names.map((name, index) => ({ id: `${index}`, name, score: 25000 })),
    doras: ["1m"],
  });
  bus.publish({ type: "turn-changed", seat: 1 });

  expect(written).toEqual([
    `東1局 1本場\nドラ: ${em("1m")}\n持ち点: 東家 Aさん 25000  南家 Bさん 25000  西家 Cさん 25000  北家 Dさん 25000`,
    "南家 Bさんの手番です",
  ]);
});

test("局の終わりは、結果と、席ごとの点の増減・精算後の持ち点、連荘かを出す", () => {
  const event: GameEvent = {
    type: "round-hand-ended",
    result: { kind: "exhaustive-draw", tenpai: [0], nagashi: [] },
    deltas: [3000, -1000, -1000, -1000],
    scores: [28000, 24000, 24000, 24000],
    renchan: true,
    honba: 1,
    kyotaku: 0,
  };

  expect(formatEvent(event, names).split("\n")).toEqual([
    "局の結果: 流局（テンパイ: 東家 Aさん）",
    "  東家 Aさん +3000 → 28000",
    "  南家 Bさん -1000 → 24000",
    "  西家 Cさん -1000 → 24000",
    "  北家 Dさん -1000 → 24000",
    "連荘します（次は1本場）",
  ]);
});

test("局の結果の要約：ロンは振り込んだ人、流局でテンパイがいなければ「なし」。親が移るとき", () => {
  const ron: GameEvent = {
    type: "round-hand-ended",
    result: { kind: "ron", from: 0, wins: [{ winner: 1, points: { kind: "ron", points: 1000 }, pao: null }] },
    deltas: [0, 0, 0, 0],
    scores: [25000, 25000, 25000, 25000],
    renchan: false,
    honba: 0,
    kyotaku: 0,
  };
  const draw: GameEvent = { ...ron, result: { kind: "exhaustive-draw", tenpai: [], nagashi: [] } };

  expect(formatEvent(ron, names).split("\n")).toEqual([
    "局の結果: 南家 Bさんのロン和了（東家 Aさんから）",
    "  東家 Aさん ±0 → 25000",
    "  南家 Bさん ±0 → 25000",
    "  西家 Cさん ±0 → 25000",
    "  北家 Dさん ±0 → 25000",
    "親が移ります",
  ]);
  expect(formatEvent(draw, names).split("\n")[0]).toBe("局の結果: 流局（テンパイ: なし）");

  const nagashi: GameEvent = { ...ron, result: { kind: "exhaustive-draw", tenpai: [1], nagashi: [0, 2] } };
  expect(formatEvent(nagashi, names).split("\n")[0]).toBe("局の結果: 流局（テンパイ: 南家 Bさん、流し満貫: 東家 Aさん、西家 Cさん）");

  const abortive: GameEvent = { ...ron, result: { kind: "abortive-draw", reason: "four-riichi" } };
  expect(formatEvent(abortive, names).split("\n")[0]).toBe("局の結果: 途中流局（四家立直）");

  const paoRon: GameEvent = { ...ron, result: { kind: "ron", from: 3, wins: [{ winner: 1, points: { kind: "ron", points: 32000 }, pao: 2 }] } };
  expect(formatEvent(paoRon, names).split("\n")[0]).toBe("局の結果: 南家 Bさん（包: 西家 Cさん）のロン和了（北家 Dさんから）");
  const doubleRon: GameEvent = {
    ...ron,
    result: {
      kind: "ron",
      from: 0,
      wins: [
        { winner: 1, points: { kind: "ron", points: 1000 }, pao: null },
        { winner: 2, points: { kind: "ron", points: 32000 }, pao: 3 },
      ],
    },
  };
  expect(formatEvent(doubleRon, names).split("\n")[0]).toBe("局の結果: 南家 Bさん・西家 Cさん（包: 北家 Dさん）のロン和了（東家 Aさんから）");
  const tripleRon: GameEvent = { ...ron, result: { kind: "abortive-draw", reason: "triple-ron" } };
  expect(formatEvent(tripleRon, names).split("\n")[0]).toBe("局の結果: 途中流局（三家和）");
  const paoTsumo: GameEvent = { ...ron, result: { kind: "tsumo", winner: 1, points: { kind: "dealer-tsumo", each: 16000 }, pao: 0 } };
  expect(formatEvent(paoTsumo, names).split("\n")[0]).toBe("局の結果: 南家 Bさんのツモ和了（包: 東家 Aさん）");
});

test("包が決まったら、包の人と役を出す。包のある和了は、最後の行に包の人を出す", () => {
  expect(formatEvent({ type: "pao-established", seat: 1, pao: 0, yaku: "大三元" }, names)).toBe("東家 Aさんが包になりました（南家 Bさんの大三元）");

  const won = ronEvent({ yaku: [{ name: "大三元", han: 13 }], yakuman: 1, dora: 0, uraDora: 0, akaDora: 0, han: 13 }, pinfuRonScore, [], 0);
  expect(formatEvent(won, names).split("\n").at(-1)).toBe("包: 東家 Aさん");
  expect(formatEvent(ronEvent(riichiOnly), names)).not.toContain("包");
});

test("流局は、流し満貫の人がいれば続けて出す", () => {
  expect(formatEvent({ type: "exhaustive-draw", nagashi: [] }, names)).toBe("流局しました");
  expect(formatEvent({ type: "exhaustive-draw", nagashi: [1] }, names).split("\n")).toEqual(["流局しました", "南家 Bさんの流し満貫です"]);
});

test("途中流局は理由を出し、九種九牌なら流局にした人と手牌も出す", () => {
  expect(formatEvent({ type: "abortive-draw", reason: "four-winds" }, names)).toBe("四風連打で流局しました");
  expect(formatEvent({ type: "abortive-draw", reason: "four-riichi" }, names)).toBe("四家立直で流局しました");
  expect(formatEvent({ type: "abortive-draw", reason: "four-kans" }, names)).toBe("四開槓で流局しました");

  const hand = Tile.parse("1m9m1p9p1s9sewswww2m3m4m5m6m");
  const lines = formatEvent({ type: "abortive-draw", reason: "nine-terminals", seat: 1, hand }, names).split("\n");
  expect(lines[0]).toBe("南家 Bさんが九種九牌で流局にしました");
  expect(lines[1]).toMatch(/^Bさんの手牌 \[.+\(19m 19p 19s ew sw ww 23456m\)\]$/);
});

test("半荘の終わりは、順位を出す", () => {
  const event: GameEvent = {
    type: "game-ended",
    ranking: [
      { id: "1", name: "Bさん", score: 28000 },
      { id: "0", name: "Aさん", score: 24000 },
    ],
  };

  expect(formatEvent(event, names)).toBe("半荘終了\n1位 Bさん 28000\n2位 Aさん 24000");
});

test("リーチした人の和了なら、手牌の次の行に裏ドラを出す", () => {
  const lines = formatEvent(ronEvent(riichiOnly, pinfuRonScore, ["3m", "ew"]), names).split("\n");
  expect(lines[2]).toBe(`裏ドラ: ${em("3m")} ${em("ew")}`);
  expect(lines[3]).toBe("役: 立直 1翻  計1翻");
});

test("和了の表示は、和了牌・手牌・副露の赤い5を赤い字にし、役の行に赤ドラの数を出す", () => {
  forceColor();
  const base = ronEvent({ yaku: [{ name: "立直", han: 1 }], yakuman: 0, dora: 0, uraDora: 0, akaDora: 2, han: 3 });
  if (base.type !== "won") throw new Error("和了の出来事ではない");
  const event: GameEvent = {
    ...base,
    tile: tableTileOf("0m"),
    hand: parseTableTiles("3m4m4p0p6p"),
    melds: [new MinKouMentsu("5s", "opposite", parseTableTiles("0s5s5s")).toTableMeld()],
  };
  const [first, hand, yaku] = formatEvent(event, names).split("\n");
  const [m3, m4, p4, p5, p6, s5] = (["3m", "4m", "4p", "5p", "6p", "5s"] as const).map((tile) => toEmoji(tile));

  expect(first).toBe(`南家 Bさんが東家 Aさんから${red(toEmoji("5m"))} (${red("5m")})でロン和了しました`);
  expect(hand).toBe(`Bさんの手牌 [${m3} ${m4} ${p4} ${red(p5)} ${p6} (34m 4${red("5")}6p)] 副露 [ポン ${s5} (${red(s5)} ) ${s5} ${red("5s")}（対面から）]`);
  expect(yaku).toBe("役: 立直 1翻、赤ドラ 2  計3翻");

  const tsumo: GameEvent = { ...base, method: "tsumo", rinshan: false, tile: tableTileOf("0p") };
  expect(formatEvent(tsumo, names).split("\n")[0]).toBe(`南家 Bさんが${red(p5)} (${red("5p")})でツモ和了しました`);
});
