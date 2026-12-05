import { describe, expect, test } from "vitest";
import { isSameChoice, listDiscardTiles, listOtherPlayersChoices, listPlayerChoices } from "../src/models/Choices.js";
import { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { MinKouMentsu } from "../src/models/Mentsu.js";
import { Person } from "../src/models/Person.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile } from "../src/models/Tile.js";
import type { 牌 } from "../src/types/MahjongTypes.js";

// 席の番号（0〜3）に座るプレイヤーを作る
const createPlayer = (index: number, tiles: string) => new GameRoundHandPlayer(new Person(`P${index}`), index, new PlayerHand(tiles));

// 13枚の手牌に1枚ツモったプレイヤー
const drawnPlayer = (tiles: string, draw: 牌) => {
  const player = createPlayer(0, tiles);
  player.drawTile(new DrawTile(draw));
  return player;
};

// 山の残り枚数（リーチできる枚数）
const rest = 70;

// どの種類も作れない手（他家の手として使う）
const plainHand = "1m4m7m2p5p8p3s6s9sewswwwnw";

describe("手番の選択肢", () => {
  test("和了牌をツモると、ツモが先頭に並ぶ。打牌も選べる（和了を見逃せる）", () => {
    const choices = listPlayerChoices(drawnPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "ew"), rest);

    expect(choices[0]).toEqual({ kind: "tsumo" });
    expect(choices).toContainEqual({ kind: "discard", tile: "ew" });
  });

  test("七対子・国士無双の和了牌をツモっても、ツモが並ぶ", () => {
    expect(listPlayerChoices(drawnPlayer("1m1m2m2m3m3m4m4m5m5m6m6m7m", "7m"), rest)).toContainEqual({ kind: "tsumo" });
    expect(listPlayerChoices(drawnPlayer("1m9m1p9p1s9sewswwwnwwdgdrd", "rd"), rest)).toContainEqual({ kind: "tsumo" });
  });

  test("和了牌でなければ、ツモは並ばない", () => {
    expect(listPlayerChoices(drawnPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw"), rest)).not.toContainEqual({ kind: "tsumo" });
  });

  test("4枚そろった牌は暗槓、ポンした牌の4枚目は加槓として並ぶ", () => {
    expect(listPlayerChoices(drawnPlayer("1m1m1m2m3m4m5m6m7m8m9m1p2p", "1m"), rest)).toContainEqual({ kind: "ankan", tile: "1m" });

    // 1m をポンしたあと、手牌に残していた 1m で加槓する（ツモ牌は 9p。前から手牌にある牌でも加槓できる）
    const player = createPlayer(0, "1m2m3m4m5m6m7m8m9m1p2p3p4p");
    player.hand.removeTiles(["2m", "3m", "4m"]);
    player.hand.openMentsuList.push(new MinKouMentsu("1m", "toTheLeft"));
    player.drawTile(new DrawTile("9p"));

    const kanChoices = listPlayerChoices(player, rest).filter((choice) => choice.kind === "ankan" || choice.kind === "kakan");
    expect(kanChoices).toEqual([{ kind: "kakan", tile: "1m" }]);
  });

  test("打牌は、手牌の並び順に、同じ牌を1つずつ並べる", () => {
    const player = drawnPlayer("1m1m2m3m4m5m6m7m8m9m1p2p3p", "1m");

    expect(listDiscardTiles(player)).toEqual(["1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m", "1p", "2p", "3p"]);
  });
});

describe("他家の選択肢", () => {
  test("誰も何もできなければ、「何もしない」だけになる", () => {
    const discarder = createPlayer(0, plainHand);
    const others = [1, 2, 3].map((index) => createPlayer(index, plainHand));

    expect(listOtherPlayersChoices(discarder, others, "rd")).toEqual([{ kind: "nothing" }]);
  });

  test("並びは 何もしない → ロン → ポン → 大明槓 → チー。ロンは打牌者に近い人から並ぶ", () => {
    // 西家（2）が 3m を捨てる。北家（3）は下家なのでチーでき、東家（0）と北家（3）はロンでき、南家（1）は大明槓できる
    const discarder = createPlayer(2, plainHand);
    const east = createPlayer(0, "1s2s3s4s5s6s7s8s9s1p2p3p3m");
    const south = createPlayer(1, "3m3m3m1s4s7s1p4p7pewswwwnw");
    const north = createPlayer(3, "1m2m4m4m1s2s3s4s5s6s7s8s9s");

    const choices = listOtherPlayersChoices(discarder, [east, south, north], "3m");

    expect(choices.map((choice) => [choice.kind, "who" in choice ? choice.who.index : null])).toEqual([
      ["nothing", null],
      ["ron", 3],
      ["ron", 0],
      ["pon", 1],
      ["daiminkan", 1],
      ["chi", 3],
      ["chi", 3],
    ]);
    // チーは塔子ごとに並ぶ
    expect(choices.filter((choice) => choice.kind === "chi").map((choice) => choice.tatsu)).toEqual([
      ["1m", "2m"],
      ["2m", "4m"],
    ]);
  });

  test("七対子の待ち牌でも、ロンが並ぶ", () => {
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "1m1m2m2m3m3m4m4m5m5m6m6m7m");

    expect(listOtherPlayersChoices(discarder, [south], "7m")).toContainEqual({ kind: "ron", who: south });
  });

  test("フリテンの人のロンは並ばない", () => {
    // 南家は東の単騎待ちで、東を河に捨ててある
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "1m2m3m4m5m6m7m8m9m1p2p3pew");
    south.drawTile(new DrawTile("ew"));
    south.discardTile("ew");

    expect(listOtherPlayersChoices(discarder, [south], "ew")).toEqual([{ kind: "nothing" }]);
  });

  test("ロンを判定しても、手牌は変わらない", () => {
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "1m2m3m4m5m6m7m8m9m1p2p3pew");

    listOtherPlayersChoices(discarder, [south], "ew");

    expect(south.hand.tiles).toHaveLength(13);
  });
});

describe("isSameChoice", () => {
  const b = createPlayer(1, plainHand);
  const c = createPlayer(2, plainHand);

  test("別のオブジェクトでも、中身が同じなら同じ選択", () => {
    expect(isSameChoice({ kind: "discard", tile: "1m" }, { kind: "discard", tile: "1m" })).toBe(true);
    expect(isSameChoice({ kind: "chi", who: b, tatsu: ["2m", "3m"] }, { kind: "chi", who: b, tatsu: ["2m", "3m"] })).toBe(true);
  });

  test("プレイヤーは id で比べる（同じ人を指す別のオブジェクトでも同じ）", () => {
    const sameB = new GameRoundHandPlayer(b.person, 1);

    expect(isSameChoice({ kind: "ron", who: b }, { kind: "ron", who: sameB })).toBe(true);
  });

  test("種類・牌・人・塔子のどれかが違えば、違う選択", () => {
    expect(isSameChoice({ kind: "ankan", tile: "1m" }, { kind: "kakan", tile: "1m" })).toBe(false);
    expect(isSameChoice({ kind: "discard", tile: "1m" }, { kind: "discard", tile: "2m" })).toBe(false);
    expect(isSameChoice({ kind: "ron", who: b }, { kind: "ron", who: c })).toBe(false);
    expect(isSameChoice({ kind: "chi", who: b, tatsu: ["2m", "3m"] }, { kind: "chi", who: b, tatsu: ["4m", "5m"] })).toBe(false);
  });
});
