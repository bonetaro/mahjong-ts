import { describe, expect, test } from "vitest";
import { DiscardCommand, PonCommand } from "../src/models/Command.js";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import type { GameRoundHand } from "../src/models/GameRoundHand.js";
import { MinKouMentsu } from "../src/models/Mentsu.js";
import { Person } from "../src/models/Person.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { AllTableTiles, DrawTile, kindsOf, notationOf, parseTableTiles, sortTableTiles, tableTileOf, tableTilesFromKinds } from "../src/models/TableTile.js";
import type { FourMembers, 卓牌 } from "../src/types/MahjongTypes.js";
import { RandomInput } from "./helpers/RandomInput.js";
import { seededRandom } from "../src/lib/Random.js";
import { handTile, handTiles } from "./helpers/handTile.js";
import { ponCommand } from "./helpers/meldCommand.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";

// 卓の牌（136枚を1枚ずつ区別する）。同じ1枚かは id、同じ種類かは kind で比べる

const ids = (tiles: readonly 卓牌[]) => tiles.map((tile) => tile.id);
const notations = (tiles: readonly 卓牌[]) => tiles.map(notationOf).join("");

describe("136枚", () => {
  test("番号は 0〜135 で重ならず、34種が4枚ずつある", () => {
    expect(ids(AllTableTiles)).toEqual(Array.from({ length: 136 }, (_, index) => index));

    const counts = Object.values(Object.groupBy(AllTableTiles, (tile) => tile.kind)).map((tiles) => tiles?.length);
    expect(counts).toHaveLength(34);
    expect(counts.every((count) => count === 4)).toBe(true);
  });

  test("赤は 5m・5p・5s の1枚目の3枚（天鳳の番号と同じ 16・52・88）", () => {
    const reds = AllTableTiles.filter((tile) => tile.red);

    expect(reds).toEqual([
      { id: 16, kind: "5m", red: true },
      { id: 52, kind: "5p", red: true },
      { id: 88, kind: "5s", red: true },
    ]);
  });

  test("牌は凍結されていて、書き換えられない", () => {
    expect(Object.isFrozen(AllTableTiles)).toBe(true);
    expect(Object.isFrozen(AllTableTiles[0])).toBe(true);
  });
});

describe("手牌の文字列での書き方", () => {
  test("0 は赤い5、5 は赤でない5。番号は並びの中で重ならない", () => {
    const tiles = parseTableTiles("5m0m5m");

    expect(tiles.map((tile) => [tile.kind, tile.red])).toEqual([
      ["5m", false],
      ["5m", true],
      ["5m", false],
    ]);
    expect(new Set(ids(tiles)).size).toBe(3);
    expect(notations(tiles)).toBe("5m0m5m");
  });

  test("used に渡した牌とは、番号が重ならない", () => {
    const used = parseTableTiles("1m1m");
    const tiles = parseTableTiles("1m1m", used);

    expect(ids(tiles).some((id) => ids(used).includes(id))).toBe(false);
  });

  test("赤でない5は3枚しかないので、4枚書くと例外。種類から作るときは、足りなければ赤を使う", () => {
    expect(() => parseTableTiles("5m5m5m5m")).toThrow("その牌はもう残っていない");
    expect(() => parseTableTiles("0m0m")).toThrow("その牌はもう残っていない");
    expect(tableTilesFromKinds(["5m", "5m", "5m", "5m"]).filter((tile) => tile.red)).toHaveLength(1);
  });

  test("牌の書き方でなければ例外", () => {
    expect(() => parseTableTiles("1m0z")).toThrow("牌の書き方ではない");
  });

  test("書き方から1枚を作ると、その書き方の牌のうち最後の1枚になる", () => {
    expect(tableTileOf("1m")).toEqual({ id: 3, kind: "1m", red: false });
    expect(tableTileOf("0p")).toEqual({ id: 52, kind: "5p", red: true });
  });
});

test("並べるときは、種類の順、同じ種類なら赤を先、そのあと番号の順", () => {
  const tiles = parseTableTiles("ew5m3m0m5m");

  expect(notations(sortTableTiles(tiles))).toBe("3m0m5m5mew");
  // 並べ替えても、もとの並びは変わらない
  expect(notations(tiles)).toBe("ew5m3m0m5m");
  // 同じ面の牌は番号の順（もとの並びが逆でも）
  expect(ids(sortTableTiles(parseTableTiles("5m5m5m").toReversed()))).toEqual([17, 18, 19]);
});

describe("手牌", () => {
  test("tiles は種類の並び（ルールの判定に使う）、tableTiles は卓の牌の並び", () => {
    const hand = new PlayerHand("1m2m3m4m0m6m7m8m9m1p2p3pew");

    expect(hand.tiles.join("")).toBe("1m2m3m4m5m6m7m8m9m1p2p3pew");
    expect(hand.tableTiles.filter((tile) => tile.red).map((tile) => tile.kind)).toEqual(["5m"]);
  });

  test("赤い5も、判定では普通の5として扱う（シャンテン数・待ち）", () => {
    const red = new PlayerHand("1m2m3m4m0m6m7m8m9m1p2p3pew");
    const normal = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew");

    expect(red.calculateShanten()).toBe(normal.calculateShanten());
    expect(red.waitingTiles()).toEqual(normal.waitingTiles());
  });

  test("捨てるときは、指定した1枚（番号）を捨てる。同じ種類の別の牌は残る", () => {
    const hand = new PlayerHand("0m5m2m3m4m6m7m8m9m1p2p3pew");
    const red = hand.tableTiles[0];

    hand.discardTile(red);

    expect(hand.tableTiles.some((tile) => tile.id === red.id)).toBe(false);
    expect(hand.tiles.filter((tile) => tile === "5m")).toHaveLength(1);
  });

  test("手牌にない牌（番号）を捨てようとしたら例外で、手牌は変わらない", () => {
    const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew");
    const before = notations(hand.tableTiles);

    // 同じ種類（1m）でも、番号が違えば手牌にない
    expect(() => hand.discardTile(tableTileOf("1m"))).toThrow("手牌にない牌");
    expect(notations(hand.tableTiles)).toBe(before);
  });

  test("鳴き・カンで取り除くときも、赤でない牌を先に使う。足りなければ例外で、手牌は変わらない", () => {
    const hand = new PlayerHand("0m5m5m3m4m6m7m8m9m1p2p3pew");

    const removed = hand.removeTiles(["5m", "5m"]);
    expect(removed.map((tile) => tile.red)).toEqual([false, false]);

    const before = notations(hand.tableTiles);
    expect(() => hand.removeTiles(["5m", "5m"])).toThrow();
    expect(notations(hand.tableTiles)).toBe(before);
  });

  test("書き方から作ったツモ牌は、手牌と番号が重ならないように振り直す", () => {
    // 1m の 0〜3番を手牌に入れ、0番を除く。tableTileOf("1m") は 3番で手牌と重なるので、空いている 0番に振り直す
    const hand = new PlayerHand("1m1m1m1m2m3m4m5m6m7m8m9m1p");
    hand.removeTiles(["1m"]);
    hand.drawTile(new DrawTile("1m"));

    expect(hand.drawingTile?.tableTile.id).toBe(0);
    expect(new Set(ids(hand.tableTiles)).size).toBe(hand.tableTiles.length);
  });

  test("同じ面の牌がすべて手牌にあれば、振り直さずに書き方の番号のまま（赤にはしない）", () => {
    // 普通の5m（赤でない3枚）がすべて手牌にある。赤の 0m に振り直さない
    const hand = new PlayerHand("5m5m5m1p2p3p4p6p7p8p9p1s2s");
    hand.drawTile(new DrawTile("5m"));

    expect(hand.drawingTile?.tableTile).toBe(tableTileOf("5m"));
    expect(hand.tiles.filter((tile) => tile === "5m")).toHaveLength(4);
  });
});

describe("副露", () => {
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

  test("ポンの面子は、河の牌（鳴かれた1枚）と、手牌から出した2枚（赤い5を含めて、選んだ牌そのもの）でできる", () => {
    const game = new Game(new GameOption(players), { input: new ScriptedInput() });
    game.init();
    game.startRoundHand();
    const roundHand = game.currentRoundHand;
    const [east, south] = roundHand.players;
    south.hand = new PlayerHand("0m5m1m2m3m4m6m7m8m9m1p2p3p");
    east.drawTile(new DrawTile("5m"));
    roundHand.executeCommand(new DiscardCommand(east, handTile(east.hand, "5m")));
    const called = east.discardTiles[0].tableTile;

    const own = handTiles(south.hand, ["0m", "5m"]);

    roundHand.executeCommand(new PonCommand(south, "toTheLeft", called, own));

    const [meld] = south.hand.openMentsuList;
    expect(meld.tableTiles).toEqual([called, ...own]);
    expect(meld.tableTiles.map((tile) => tile.red)).toEqual([false, true, false]);
    expect(south.hand.tableTiles.some((tile) => tile.kind === "5m")).toBe(false);
    expect(east.discardTiles[0].meld).toBe(true);
  });

  // 東家が 1m を捨て、南家（1m1m を持つ）が鳴ける局
  const discardOneMan = () => {
    const game = new Game(new GameOption(players), { input: new ScriptedInput() });
    game.init();
    game.startRoundHand();
    const roundHand = game.currentRoundHand;
    const [east, south] = roundHand.players;
    south.hand = new PlayerHand("1m1m2m2m3m4m6m7m8m9m1p2p3p");
    east.drawTile(new DrawTile("1m"));
    roundHand.executeCommand(new DiscardCommand(east, handTile(east.hand, "1m")));
    return { roundHand, east, south };
  };

  test("鳴く牌は番号で河の牌と照らし合わせる。同じ種類でも別の1枚なら例外", () => {
    const { roundHand, east, south } = discardOneMan();
    const anotherOneMan = AllTableTiles.find((tile) => tile.kind === "1m" && tile.id !== east.discardTiles[0].tableTile.id);
    if (anotherOneMan === undefined) throw new Error("1m がない");

    expect(() => roundHand.executeCommand(new PonCommand(south, "toTheLeft", anotherOneMan, handTiles(south.hand, ["1m", "1m"])))).toThrow(
      "鳴く牌が、捨てた人の河の最後の牌ではない"
    );
    expect(south.hand.tiles).toHaveLength(13);
  });

  test("手牌から出す牌の種類が面子に合わなければ例外（手牌も河も変わらない）", () => {
    const { roundHand, east, south } = discardOneMan();

    expect(() => roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "1m", ["2m", "2m"]))).toThrow("面子と卓の牌の種類が合わない");
    expect(south.hand.tiles).toHaveLength(13);
    expect(south.hand.openMentsuList).toHaveLength(0);
    expect(east.discardTiles[0].meld).toBe(false);
  });

  test("手牌から番号でまとめて取り除く。同じ牌を2度渡したり、手牌にない牌を渡したりしたら例外で、手牌は変わらない", () => {
    const hand = new PlayerHand("1m1m2m2m3m4m6m7m8m9m1p2p3p");
    const [first, second] = hand.tableTiles;

    expect(() => hand.removeTableTiles([first, first])).toThrow("手牌にない牌");
    expect(() => hand.removeTableTiles([first, tableTileOf("9s")])).toThrow("手牌にない牌");
    expect(hand.tiles).toHaveLength(13);

    hand.removeTableTiles([first, second]);
    expect(hand.tableTiles.map((tile) => tile.id)).not.toContain(first.id);
    expect(hand.tiles).toHaveLength(11);
  });

  test("鳴く牌が、捨てた人の河の最後の牌でなければ例外（手牌も河も変わらない）", () => {
    const game = new Game(new GameOption(players), { input: new ScriptedInput() });
    game.init();
    game.startRoundHand();
    const roundHand = game.currentRoundHand;
    const [east, south] = roundHand.players;
    south.hand = new PlayerHand("1m1m2m2m3m4m6m7m8m9m1p2p3p");
    east.drawTile(new DrawTile("1m"));
    roundHand.executeCommand(new DiscardCommand(east, handTile(east.hand, "1m")));

    expect(() => roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "2m"))).toThrow("鳴く牌が、捨てた人の河の最後の牌ではない");
    expect(south.hand.tiles).toHaveLength(13);
    expect(east.discardTiles[0].meld).toBe(false);
  });

  test("面子と卓の牌の種類が合わなければ例外", () => {
    expect(() => new MinKouMentsu("1m", "toTheLeft", parseTableTiles("1m1m2m"))).toThrow("面子と卓の牌の種類が合わない");
  });
});

// 卓の上のすべての牌（山・王牌・手牌・河・副露）。鳴かれた河の牌は副露に入っているので、河からは数えない
const allTilesOnTable = (roundHand: GameRoundHand): 卓牌[] => [
  ...roundHand.table.walls.flatMap((wall) => wall.tiles),
  ...roundHand.table.kingsWall.tiles,
  ...roundHand.players.flatMap((player) => [
    ...player.hand.tableTiles,
    ...player.discardTiles.filter((discard) => !discard.meld).map((discard) => discard.tableTile),
    ...player.hand.openMentsuList.flatMap((mentsu) => mentsu.tableTiles),
  ]),
];

test("性質：どんな選び方をしても、卓の上には136枚がちょうど1枚ずつある（ツモ・打牌・鳴き・カンの間ずっと）", async () => {
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

  for (let seed = 1; seed <= 20; seed++) {
    // 選び方も配牌も種から決める（落ちたら、同じ種で同じ局を再現できる）
    const game = new Game(new GameOption(players), { input: new RandomInput(seededRandom(seed)), random: seededRandom(seed * 1000) });
    game.init();
    game.startRoundHand();
    const roundHand = game.currentRoundHand;
    const expectAllTiles = () =>
      expect(
        ids(allTilesOnTable(roundHand)).toSorted((a, b) => a - b),
        `seed ${seed}`
      ).toEqual(ids(AllTableTiles));

    // 出来事が流れるたびに確かめる（ツモ・打牌・鳴き・カンの直後）
    roundHand.events.subscribeAll(() => expectAllTiles());
    expectAllTiles();

    await game.roundHandLoop();
  }
}, 60000);

test("種類の並びにすると、ルールの層の牌（34種）になる", () => {
  expect(kindsOf(parseTableTiles("0m0p0s"))).toEqual(["5m", "5p", "5s"]);
});
