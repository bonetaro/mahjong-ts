import { describe, expect, test } from "vitest";
import {
  findInChoices,
  isSameChoice,
  listChankanChoices,
  listDiscardTiles,
  listOtherPlayersChoices,
  listPlayerChoices,
  type OtherPlayerChoices,
} from "../src/models/Choices.js";
import { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { ChiMentsu, MinKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { Person } from "../src/models/Person.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import type { PlayerChoice } from "../src/models/PlayerInput.js";
import { DrawTile, kindsOf, notationOf, parseTableTiles, tableTileOf } from "../src/models/TableTile.js";
import { situation } from "./helpers/Situation.js";
import type { 牌 } from "../src/types/MahjongTypes.js";
import { handTile } from "./helpers/handTile.js";
import { choiceTexts } from "./helpers/choiceText.js";

// 席の番号（0〜3）に座るプレイヤーを作る
const createPlayer = (index: number, tiles: string) => new GameRoundHandPlayer(new Person(`P${index}`), index, new PlayerHand(tiles));

// 13枚の手牌に1枚ツモったプレイヤー
const drawnPlayer = (tiles: string, draw: 牌) => {
  const player = createPlayer(0, tiles);
  player.drawTile(new DrawTile(draw));
  return player;
};

// どの種類も作れない手（他家の手として使う）
const plainHand = "1m4m7m2p5p8p3s6s9sewswwwnw";

// 人ごとの選択肢を、[席, 種類の並び] にする（聞く順のまま）
const kindsBySeat = (list: OtherPlayerChoices[]) => list.map(({ player, choices }) => [player.seat, choices.map((choice) => choice.kind)]);

// 人ごとの選択肢を、1つの並びにする
const allChoices = (list: OtherPlayerChoices[]) => list.flatMap(({ choices }) => choices);

describe("手番の選択肢", () => {
  test("和了牌をツモると、ツモが先頭に並ぶ。打牌も選べる（和了を見逃せる）", () => {
    const choices = listPlayerChoices(drawnPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "ew"), situation());

    expect(choices[0]).toEqual({ kind: "tsumo" });
    expect(choiceTexts(choices)).toContain("discard ew");
  });

  test("七対子・国士無双の和了牌をツモっても、ツモが並ぶ", () => {
    expect(listPlayerChoices(drawnPlayer("1m1m2m2m3m3m4m4m5m5m6m6m7m", "7m"), situation())).toContainEqual({ kind: "tsumo" });
    expect(listPlayerChoices(drawnPlayer("1m9m1p9p1s9sewswwwnwwdgdrd", "rd"), situation())).toContainEqual({ kind: "tsumo" });
  });

  test("鳴いていて役がなければ、和了形でもツモは並ばない（門前なら門前清自摸和が付く）", () => {
    // 1m2m3m をチーして、東の単騎待ち。東をツモる（南家・東場なので、東の対子は役にならない）
    const player = createPlayer(1, "1m2m3m4m5m6m1p2p3p7s8s9sew");
    player.hand.removeTiles(["1m", "2m", "3m"]);
    player.hand.openMentsuList.push(new ChiMentsu("1m", ["2m", "3m"]));
    player.drawTile(new DrawTile("ew"));

    expect(listPlayerChoices(player, situation())).not.toContainEqual({ kind: "tsumo" });
  });

  test("山の最後の牌なら、鳴いていて手に役がなくても、海底摸月でツモが並ぶ", () => {
    const player = createPlayer(1, "1m2m3m4m5m6m1p2p3p7s8s9sew");
    player.hand.removeTiles(["1m", "2m", "3m"]);
    player.hand.openMentsuList.push(new ChiMentsu("1m", ["2m", "3m"]));
    player.drawTile(new DrawTile("ew"));

    expect(listPlayerChoices(player, situation({ restTilesCount: 0 }))).toContainEqual({ kind: "tsumo" });
  });

  test("嶺上牌でツモったら、鳴いていて手に役がなくても、嶺上開花でツモが並ぶ", () => {
    // 北を大明槓して、東の単騎待ち（南家・東場なので、北の刻子と東の対子は役にならない）
    const kanPlayer = (kingsTile: boolean) => {
      const player = createPlayer(1, "1m2m3m4m5m6m7s8s9sewnwnwnw");
      player.hand.removeTiles(["nw", "nw", "nw"]);
      player.hand.openMentsuList.push(new MinKanMentsu("nw", "opposite"));
      player.drawTile(new DrawTile("ew", kingsTile));
      return player;
    };

    expect(listPlayerChoices(kanPlayer(false), situation())).not.toContainEqual({ kind: "tsumo" });
    expect(listPlayerChoices(kanPlayer(true), situation())).toContainEqual({ kind: "tsumo" });
    expect(kanPlayer(true).judgeWin(tableTileOf("ew"), "tsumo", situation())?.yaku).toEqual([{ name: "嶺上開花", han: 1 }]);
  });

  test("山の最後の牌をツモったあとは、カンできない", () => {
    const player = drawnPlayer("1m1m1m2m3m4m5m6m7m8m9m1p2p", "1m");
    expect(listPlayerChoices(player, situation({ restTilesCount: 1 }))).toContainEqual({ kind: "ankan", tile: "1m" });
    expect(listPlayerChoices(player, situation({ restTilesCount: 0 })).filter((choice) => choice.kind === "ankan")).toEqual([]);
  });

  test("和了牌でなければ、ツモは並ばない", () => {
    expect(listPlayerChoices(drawnPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw"), situation())).not.toContainEqual({ kind: "tsumo" });
  });

  test("4枚そろった牌は暗槓、ポンした牌の4枚目は加槓として並ぶ", () => {
    expect(listPlayerChoices(drawnPlayer("1m1m1m2m3m4m5m6m7m8m9m1p2p", "1m"), situation())).toContainEqual({ kind: "ankan", tile: "1m" });

    // 1m をポンしたあと、手牌に残していた 1m で加槓する（ツモ牌は 9p。前から手牌にある牌でも加槓できる）
    const player = createPlayer(0, "1m2m3m4m5m6m7m8m9m1p2p3p4p");
    player.hand.removeTiles(["2m", "3m", "4m"]);
    player.hand.openMentsuList.push(new MinKouMentsu("1m", "toTheLeft"));
    player.drawTile(new DrawTile("9p"));

    const kanChoices = listPlayerChoices(player, situation()).filter((choice) => choice.kind === "ankan" || choice.kind === "kakan");
    expect(kanChoices).toEqual([{ kind: "kakan", tile: "1m" }]);
  });

  test("打牌は手牌の1枚ずつ（同じ種類も1枚ずつ）。並べた順で、ツモ牌は最後", () => {
    const player = drawnPlayer("3p1m2m3m4m5m6m7m8m9m1p2p1m", "1m");
    const tiles = listDiscardTiles(player);

    expect(tiles.map(notationOf)).toEqual(["1m", "1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m", "1p", "2p", "3p", "1m"]);
    expect(tiles.at(-1)?.id).toBe(player.hand.drawingTile?.tableTile.id);
  });

  test("ポン・チーのあと（ツモ牌がない）は、手牌を並べた順だけ", () => {
    const player = createPlayer(1, "3p1m2m3m4m5m6m7m8m9m1p2p1m");

    expect(listDiscardTiles(player).map(notationOf)).toEqual(["1m", "1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m", "1p", "2p", "3p"]);
  });
});

describe("他家の選択肢", () => {
  test("最後の捨て牌なら、手に役がなくても河底撈魚でロンが並ぶ。鳴きは誰もできない（何もできない人には聞かない）", () => {
    // 西家（2）が 3m を捨てる。南家（1）は東の単騎待ちで役がない（南家・東場）。北家（3）は 3m をポン・チーできる
    const discarder = createPlayer(2, plainHand);
    const south = createPlayer(1, "1m2m3m4m5m6m1p2p3p7s8s9sew");
    const north = createPlayer(3, "3m3m1m2m1s4s7s1p4p7pswwwnw");

    expect(listOtherPlayersChoices(discarder, [south, north], tableTileOf("ew"), situation({ restTilesCount: 1 }))).toEqual([]);
    expect(listOtherPlayersChoices(discarder, [south, north], tableTileOf("ew"), situation({ restTilesCount: 0 }))).toEqual([
      { player: south, choices: [{ kind: "nothing" }, { kind: "ron", seat: south.seat }] },
    ]);

    expect(kindsBySeat(listOtherPlayersChoices(discarder, [north], tableTileOf("3m"), situation({ restTilesCount: 1 })))).toEqual([
      [3, ["nothing", "pon", "chi"]],
    ]);
    expect(listOtherPlayersChoices(discarder, [north], tableTileOf("3m"), situation({ restTilesCount: 0 }))).toEqual([]);
  });

  test("誰も何もできなければ、誰にも聞かない（一覧が空）", () => {
    const discarder = createPlayer(0, plainHand);
    const others = [1, 2, 3].map((index) => createPlayer(index, plainHand));

    expect(listOtherPlayersChoices(discarder, others, tableTileOf("rd"), situation())).toEqual([]);
  });

  test("人は打牌者に近い順に並び、1人分は 何もしない → ロン → ポン → 大明槓 → チー の順に並ぶ", () => {
    // 西家（2）が 3m を捨てる。北家（3）は下家なのでチーでき、東家（0）と北家（3）はロンでき、南家（1）は大明槓できる
    const discarder = createPlayer(2, plainHand);
    const east = createPlayer(0, "2s3s4s5s6s7s2p3p4p6p7p8p3m"); // 断么九
    const south = createPlayer(1, "3m3m3m1s4s7s1p4p7pewswwwnw");
    const north = createPlayer(3, "1m2m4m4m2s3s4s2s3s4s6p7p8p"); // 一盃口

    const list = listOtherPlayersChoices(discarder, [east, south, north], tableTileOf("3m"), situation());

    expect(kindsBySeat(list)).toEqual([
      [3, ["nothing", "ron", "chi", "chi"]],
      [0, ["nothing", "ron"]],
      [1, ["nothing", "pon", "daiminkan"]],
    ]);
    // 1人分の選択肢は、その人の選択（seat がその人の席）
    expect(list.every(({ player, choices }) => choices.every((choice) => !("seat" in choice) || choice.seat === player.seat))).toBe(true);
    // チーは塔子ごとに並ぶ
    expect(allChoices(list).flatMap((choice) => (choice.kind === "chi" ? [kindsOf(choice.tiles)] : []))).toEqual([
      ["1m", "2m"],
      ["2m", "4m"],
    ]);
  });

  test("七対子の待ち牌でも、ロンが並ぶ", () => {
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "1m1m2m2m3m3m4m4m5m5m6m6m7m");

    expect(allChoices(listOtherPlayersChoices(discarder, [south], tableTileOf("7m"), situation()))).toContainEqual({ kind: "ron", seat: south.seat });
  });

  test("フリテンの人のロンは並ばない", () => {
    // 南家は東の単騎待ちで（白の刻子があるので役はある）、東を河に捨ててある
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "1s2s3s4s5s6s7s8s9swdwdwdew");
    expect(allChoices(listOtherPlayersChoices(discarder, [south], tableTileOf("ew"), situation()))).toContainEqual({ kind: "ron", seat: south.seat });

    south.drawTile(new DrawTile("ew"));
    south.discardTile(handTile(south.hand, "ew"));

    expect(listOtherPlayersChoices(discarder, [south], tableTileOf("ew"), situation())).toEqual([]);
  });

  test("役がなければ、和了形でもロンは並ばない", () => {
    // 南家は東の単騎待ち。南家・東場なので、東の対子は役にならない
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "1m2m3m4m5m6m1p2p3p7s8s9sew");

    expect(listOtherPlayersChoices(discarder, [south], tableTileOf("ew"), situation())).toEqual([]);
  });

  test("場風と自風で役が変わる（南の刻子は、南場なら場風牌、東場の西家には役にならない。西の刻子は西家の自風牌）", () => {
    const discarder = createPlayer(0, plainHand);
    const west = createPlayer(2, "1m2m3m4m5m6m7s8s9sswswsw1p");

    expect(allChoices(listOtherPlayersChoices(discarder, [west], tableTileOf("1p"), situation({ roundWind: "sw" })))).toContainEqual({
      kind: "ron",
      seat: west.seat,
    });
    expect(listOtherPlayersChoices(discarder, [west], tableTileOf("1p"), situation())).toEqual([]);

    const westWithWest = createPlayer(2, "1m2m3m4m5m6m7s8s9swwwwww1p");
    expect(allChoices(listOtherPlayersChoices(discarder, [westWithWest], tableTileOf("1p"), situation()))).toContainEqual({
      kind: "ron",
      seat: westWithWest.seat,
    });
  });

  test("ロンを判定しても、手牌は変わらない", () => {
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "1m2m3m4m5m6m7m8m9m1p2p3pew");

    listOtherPlayersChoices(discarder, [south], tableTileOf("ew"), situation());

    expect(south.hand.tiles).toHaveLength(13);
  });
});

describe("鳴きで赤い5を使うか", () => {
  // 手牌から出す牌の書き方の並び（選択肢の順）
  const tilesOf = (list: OtherPlayerChoices[], kind: "pon" | "daiminkan" | "chi") =>
    allChoices(list).flatMap((choice) => (choice.kind === kind ? [choice.tiles.map(notationOf)] : []));

  test("ポンは、赤い5を使うかどうかで選択肢が分かれる（赤を使わないものが先）", () => {
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "0m5m5m1p2p3p4p6p7p8p1s2s3s");

    expect(tilesOf(listOtherPlayersChoices(discarder, [south], tableTileOf("5m"), situation()), "pon")).toEqual([
      ["5m", "5m"],
      ["0m", "5m"],
    ]);
  });

  test("赤い5と普通の5が1枚ずつなら、ポンの選択肢は1つ。大明槓は手牌の3枚をすべて使うので1つ", () => {
    const discarder = createPlayer(0, plainHand);
    const pair = createPlayer(1, "0m5m1p2p3p4p6p7p8p1s2s3s4s");
    const triple = createPlayer(2, "0m5m5m1p2p3p4p6p7p8p1s2s3s");

    expect(tilesOf(listOtherPlayersChoices(discarder, [pair], tableTileOf("5m"), situation()), "pon")).toEqual([["0m", "5m"]]);
    expect(tilesOf(listOtherPlayersChoices(discarder, [triple], tableTileOf("5m"), situation()), "daiminkan")).toEqual([["0m", "5m", "5m"]]);
  });

  test("チーは塔子ごとに、赤い5を使うかどうかで分かれる", () => {
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "2m3m0m5m6m1p2p3p4p6p7p8p9p");

    expect(tilesOf(listOtherPlayersChoices(discarder, [south], tableTileOf("4m"), situation()), "chi")).toEqual([
      ["2m", "3m"],
      ["3m", "5m"],
      ["3m", "0m"],
      ["5m", "6m"],
      ["0m", "6m"],
    ]);
  });
});

describe("isSameChoice", () => {
  test("別のオブジェクトでも、中身が同じなら同じ選択", () => {
    expect(isSameChoice({ kind: "discard", tile: tableTileOf("1m") }, { kind: "discard", tile: { ...tableTileOf("1m") } })).toBe(true);
    expect(isSameChoice({ kind: "chi", seat: 1, tiles: parseTableTiles("2m3m") }, { kind: "chi", seat: 1, tiles: parseTableTiles("2m3m") })).toBe(true);
  });

  test("種類・牌・人（席）・塔子のどれかが違えば、違う選択", () => {
    expect(isSameChoice({ kind: "ankan", tile: "1m" }, { kind: "kakan", tile: "1m" })).toBe(false);
    expect(isSameChoice({ kind: "discard", tile: tableTileOf("1m") }, { kind: "discard", tile: tableTileOf("2m") })).toBe(false);
    expect(isSameChoice({ kind: "ron", seat: 1 }, { kind: "ron", seat: 2 })).toBe(false);
    expect(isSameChoice({ kind: "chi", seat: 1, tiles: parseTableTiles("2m3m") }, { kind: "chi", seat: 1, tiles: parseTableTiles("4m5m") })).toBe(false);
  });

  test("卓の牌は番号で比べる。同じ種類でも番号が違えば違う選択、番号が同じなら種類・赤が違っても同じ選択", () => {
    const [first, second] = parseTableTiles("1m1m");

    expect(isSameChoice({ kind: "discard", tile: first }, { kind: "discard", tile: second })).toBe(false);
    // 通信などで、番号と中身が食い違った答えが来ても、番号だけを見る（実行には一覧の側の牌を使う）
    expect(isSameChoice({ kind: "discard", tile: first }, { kind: "discard", tile: { id: first.id, kind: "9s", red: false } })).toBe(true);
  });

  test("鳴きで手牌から出す牌も番号で比べる。並びは問わない。赤い5を使うかが違えば違う選択", () => {
    const [red, five, other] = parseTableTiles("0m5m5m");

    expect(isSameChoice({ kind: "pon", seat: 1, tiles: [five, other] }, { kind: "pon", seat: 1, tiles: [other, five] })).toBe(true);
    expect(isSameChoice({ kind: "pon", seat: 1, tiles: [five, other] }, { kind: "pon", seat: 1, tiles: [red, five] })).toBe(false);
  });
});

describe("findInChoices", () => {
  test("答えと同じ選択を、一覧から探して一覧の側を返す（答えの中身は使わない）", () => {
    const tile = tableTileOf("1m");
    const choices: PlayerChoice[] = [{ kind: "tsumo" }, { kind: "discard", tile }];

    const found = findInChoices(choices, { kind: "discard", tile: { id: tile.id, kind: "9s", red: false } });

    expect(found).toBe(choices[1]);
  });

  // 保存・通信のために、選択肢と答えは JSON にできるデータ（モデルのオブジェクトを持たない）
  test("JSON にして戻した選択でも、一覧から同じ選択が見つかる（手番の選択肢・他家の選択肢）", () => {
    const playerChoices = listPlayerChoices(drawnPlayer(plainHand, "1m"), situation());
    const discarder = createPlayer(0, plainHand);
    const south = createPlayer(1, "0m5m5m1p2p3p4p6p7p8p1s2s3s");
    const [{ choices: otherChoices }] = listOtherPlayersChoices(discarder, [south], tableTileOf("5m"), situation());
    const throughJson = <T>(value: T): T => JSON.parse(JSON.stringify(value));

    expect(otherChoices.map((choice) => choice.kind)).toEqual(["nothing", "pon", "pon", "daiminkan"]);
    throughJson(playerChoices).forEach((choice, i) => {
      expect(findInChoices(playerChoices, choice)).toBe(playerChoices[i]);
    });
    throughJson(otherChoices).forEach((choice, i) => {
      expect(findInChoices(otherChoices, choice)).toBe(otherChoices[i]);
    });
  });

  test("一覧になければ例外", () => {
    expect(() => findInChoices<PlayerChoice>([{ kind: "tsumo" }], { kind: "discard", tile: tableTileOf("1m") })).toThrow("選択肢にないものが選ばれた");
  });
});

describe("槍槓の選択肢", () => {
  test("手に役がなくても、槍槓（1翻）でロンできる", () => {
    // 南家は 1m・4m 待ち。東の雀頭は場風なので平和にならず、手には役がない（南家・東場）
    const kanPlayer = createPlayer(0, plainHand);
    const south = createPlayer(1, "2m3m4p5p6p7p8p9p2s3s4sewew");

    expect(south.judgeWin(tableTileOf("1m"), "ron", situation())).toBeNull();
    expect(listChankanChoices(kanPlayer, [south], tableTileOf("1m"), "kakan", situation())).toEqual([
      { player: south, choices: [{ kind: "nothing" }, { kind: "ron", seat: south.seat }] },
    ]);
  });

  test("暗槓には、国士無双でしかロンできない", () => {
    const kanPlayer = createPlayer(0, plainHand);
    const south = createPlayer(1, "9m1p9p1s9sewswwwnwwdgdrdrd");
    const west = createPlayer(2, "2m3m4p5p6p7p8p9p2s3s4s5s5s");

    expect(kindsBySeat(listChankanChoices(kanPlayer, [south, west], tableTileOf("1m"), "ankan", situation()))).toEqual([[1, ["nothing", "ron"]]]);
    expect(kindsBySeat(listChankanChoices(kanPlayer, [south, west], tableTileOf("1m"), "kakan", situation()))).toEqual([
      [1, ["nothing", "ron"]],
      [2, ["nothing", "ron"]],
    ]);
  });
});
