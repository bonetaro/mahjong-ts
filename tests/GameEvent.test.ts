import { expect, test } from "vitest";
import { AnKanCommand, DiscardCommand } from "../src/models/Command.js";
import { Game } from "../src/models/Game.js";
import type { GameEvent } from "../src/models/GameEvent.js";
import { CheatOption, GameOption } from "../src/models/GameOption.js";
import { Person } from "../src/models/Person.js";
import { PlayerDrawTiles } from "../src/models/PlayerDrawTiles.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile, kindsOf, notationOf } from "../src/models/TableTile.js";
import { Tile } from "../src/models/Tile.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { TsumogiriInput } from "./helpers/TsumogiriInput.js";
import { handTile } from "./helpers/handTile.js";
import { daiminkanCommand, ponCommand } from "./helpers/meldCommand.js";

// モデルが流す出来事を確かめる。バスを全部購読して、流れた出来事を集める

const createPlayers = (): FourMembers<Person> => [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

const record = (game: Game): GameEvent[] => {
  const events: GameEvent[] = [];
  game.events.subscribeAll((event) => events.push(event));
  return events;
};

const createRoundHand = () => {
  const game = new Game(new GameOption(createPlayers()), { input: new ScriptedInput() });
  const events = record(game);
  game.init();
  game.startRoundHand();
  events.length = 0; // 局が始まるまでの出来事は、ここでは見ない

  return { roundHand: game.currentRoundHand, events };
};

test("ツモ切りだけの局は、開始 → 局開始 → ツモと打牌の繰り返し → 流局 → 終了 の順に流れる", async () => {
  const game = new Game(new GameOption(createPlayers()), { input: new TsumogiriInput() });
  const events = record(game);

  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;
  const restTilesCount = roundHand.table.restTilesCount;
  await game.roundHandLoop();
  game.end();

  const types = events.map((event) => event.type);
  expect(types.slice(0, 2)).toEqual(["game-started", "round-hand-started"]);
  expect(types.slice(-3)).toEqual(["exhaustive-draw", "round-hand-ended", "game-ended"]);

  // 山の牌を1枚ずつツモって捨てる。手番は、最後の1枚のあとには変わらない
  expect(types.filter((type) => type === "tile-drawn")).toHaveLength(restTilesCount);
  expect(types.filter((type) => type === "tile-discarded")).toHaveLength(restTilesCount);
  expect(types.filter((type) => type === "turn-changed")).toHaveLength(restTilesCount - 1);

  // ツモ → 打牌 → 手番の交代 の順
  expect(types.slice(2, 6)).toEqual(["tile-drawn", "tile-discarded", "turn-changed", "tile-drawn"]);
});

test("局開始の出来事に、局の名前・本場・供託、席の順の名前と持ち点、ドラが載る", () => {
  const game = new Game(new GameOption(createPlayers()), { input: new ScriptedInput() });
  const events = record(game);
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;

  expect(events.find((event) => event.type === "round-hand-started")).toEqual({
    type: "round-hand-started",
    name: "東1局",
    honba: 0,
    kyotaku: 0,
    players: roundHand.players.map((player) => ({ id: player.id, name: player.name, score: 25000 })),
    doras: roundHand.table.kingsWall.doras,
  });
});

test("ツモの出来事には、手牌に入った牌（番号）を載せる", () => {
  const { roundHand, events } = createRoundHand();
  const [east] = roundHand.players;
  // 1m の 0〜3番を手牌に入れて 0番を除く。書き方から作ったツモ牌（3番）は、手牌に入るときに 0番に振り直す
  east.hand = new PlayerHand("1m1m1m1m2m3m4m5m6m7m8m9m1p");
  east.hand.removeTiles(["1m"]);

  roundHand.drawTile(east, new DrawTile("1m"));

  expect(events).toEqual([{ type: "tile-drawn", seat: 0, tile: east.hand.drawingTile?.tableTile, kingsTile: false }]);
  expect(east.hand.drawingTile?.tableTile.id).toBe(0);
});

test("牌を捨てると、誰が何を捨てたかが流れる", () => {
  const { roundHand, events } = createRoundHand();
  const [east] = roundHand.players;
  const tile = east.hand.tableTiles[0];

  roundHand.executeCommand(new DiscardCommand(east, tile));

  // 配牌の牌（ツモ牌ではない）なので手出し
  expect(events).toEqual([{ type: "tile-discarded", seat: 0, tile, tsumogiri: false }]);
});

test("ポンすると、誰が誰から何をポンしたかが流れる", () => {
  const { roundHand, events } = createRoundHand();
  const [east, , west] = roundHand.players;
  east.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  east.discardTile(handTile(east.hand, "1m"));
  west.hand = new PlayerHand("1m1m2m3m4m5m6m7m8m9m1p2p3p");

  // 西家から見て、東家は対面
  roundHand.executeCommand(ponCommand(roundHand, west, "opposite", "1m"));

  expect(events).toEqual([{ type: "melded", seat: 2, meld: west.hand.openMentsuList[0].toTableMeld(), from: 0 }]);
  expect(events[0]).toMatchObject({ meld: { kind: "pon", tile: "1m", from: "opposite" } });
});

test("鳴きの出来事には、面子の卓の牌が載る（鳴いた牌が先。赤い5も区別できる）", () => {
  const { roundHand, events } = createRoundHand();
  const [east, south] = roundHand.players;
  east.hand = new PlayerHand("1m2m3m4m6m7m8m9m1p2p3p4p5p");
  east.drawTile(new DrawTile("5m"));
  east.discardTile(handTile(east.hand, "5m"));
  south.hand = new PlayerHand("0m5m5m1p2p3p4p6p7p8p9s9s9s");

  roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "5m", ["0m", "5m"]));

  const [event] = events;
  if (event.type !== "melded") throw new Error("鳴きの出来事ではない");
  expect(event.meld.tableTiles[0]).toEqual(east.discardTiles[0].tableTile);
  expect(event.meld.tableTiles.map(notationOf)).toEqual(["5m", "0m", "5m"]);
});

test("大明槓すると、鳴き → 嶺上牌のツモ の順に流れ、カンドラは打牌のときにめくる", () => {
  const { roundHand, events } = createRoundHand();
  const [east, south] = roundHand.players;
  east.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  east.discardTile(handTile(east.hand, "1m"));
  south.hand = new PlayerHand("1m1m1m2p3p4p5p6p7p8p9p1s2s");

  roundHand.executeCommand(daiminkanCommand(roundHand, south, "toTheLeft", "1m"));

  expect(events.map((event) => event.type)).toEqual(["melded", "tile-drawn"]);
  expect(events[0]).toEqual({ type: "melded", seat: 1, meld: south.hand.openMentsuList[0].toTableMeld(), from: 0 });
  expect(events[0]).toMatchObject({ meld: { kind: "daiminkan", tile: "1m" } });
  expect(events[1]).toMatchObject({ type: "tile-drawn", seat: 1, kingsTile: true });
  expect(roundHand.table.kingsWall.doras).toHaveLength(1);

  roundHand.executeCommand(new DiscardCommand(south, handTile(south.hand, "2s")));

  expect(events.slice(2).map((event) => event.type)).toEqual(["tile-discarded", "dora-revealed"]);
  expect(events[3]).toEqual({ type: "dora-revealed", doras: roundHand.table.kingsWall.doras });
  expect(roundHand.table.kingsWall.doras).toHaveLength(2);
});

test("大明槓のあと、打牌せずに暗槓すると、前のカンドラをめくってから暗槓のカンドラをめくる", () => {
  const { roundHand, events } = createRoundHand();
  const [east, south] = roundHand.players;
  east.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
  east.discardTile(handTile(east.hand, "1m"));
  south.hand = new PlayerHand("1m1m1m2p2p2p2p6p7p8p9p1s2s");

  roundHand.executeCommand(daiminkanCommand(roundHand, south, "toTheLeft", "1m"));
  roundHand.executeCommand(new AnKanCommand(south, "2p"));

  expect(events.map((event) => event.type)).toEqual(["melded", "tile-drawn", "melded", "dora-revealed", "dora-revealed", "tile-drawn"]);
  expect(roundHand.table.kingsWall.doras).toHaveLength(3);
});

test("暗槓は、牌を出した人がいない（from が null）", () => {
  const { roundHand, events } = createRoundHand();
  const [east] = roundHand.players;
  east.hand = new PlayerHand("1m1m1m1m2m3m4m5m6m7m8m9m1p");
  east.drawTile(new DrawTile("2p"));

  roundHand.executeCommand(new AnKanCommand(east, "1m"));

  expect(events[0]).toEqual({ type: "melded", seat: 0, meld: east.hand.openMentsuList[0].toTableMeld(), from: null });
  expect(events[0]).toMatchObject({ meld: { kind: "ankan", tile: "1m" } });
});

test("暗槓すると、鳴き → カンドラをすぐにめくる → 嶺上牌のツモ の順に流れる", () => {
  const { roundHand, events } = createRoundHand();
  const [east] = roundHand.players;
  east.hand = new PlayerHand("1m1m1m1m2m3m4m5m6m7m8m9m1p");
  east.drawTile(new DrawTile("2p"));

  roundHand.executeCommand(new AnKanCommand(east, "1m"));

  expect(events.map((event) => event.type)).toEqual(["melded", "dora-revealed", "tile-drawn"]);
  expect(roundHand.table.kingsWall.doras).toHaveLength(2);
});

test("ツモ和了すると、和了牌と、和了牌を除いた手牌が流れる", async () => {
  // 東家は東の単騎待ちのテンパイで、最初のツモが東
  const cheatOption = new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m2m3m4m5m6m1p2p3p7s8s9sew"), ["ew"]),
    new PlayerDrawTiles(new PlayerHand(), []),
    new PlayerDrawTiles(new PlayerHand(), []),
    new PlayerDrawTiles(new PlayerHand(), []),
  ]);
  const input = new ScriptedInput();
  input.playerActions.push({ kind: "tsumo" });
  const game = new Game(new GameOption(createPlayers(), cheatOption), { input });
  const events = record(game);
  game.init();
  game.startRoundHand();

  await game.roundHandLoop();

  // 和了のあとに、精算（round-hand-ended）が流れる
  const won = events.find((event) => event.type === "won");
  expect(won).toEqual({
    type: "won",
    method: "tsumo",
    seat: 0,
    tile: expect.objectContaining({ kind: "ew" }),
    rinshan: false,
    hand: expect.any(Array),
    melds: [],
    // 親の最初のツモでの和了なので天和（役満なので、ほかの役とドラは数えない）
    yaku: expect.objectContaining({ yaku: [{ name: "天和", han: 13 }], yakuman: 1 }),
    // 親のツモなので、子の3人が同じ点ずつ払う
    score: expect.objectContaining({ points: expect.objectContaining({ kind: "dealer-tsumo" }) }),
    // リーチしていないので、裏ドラは見せない
    uraDoras: [],
    pao: null,
  });
  // 手牌は卓の牌で、和了牌（ツモ牌。手牌に入っている）を除いたもの
  if (won?.type !== "won") throw new Error("和了の出来事がない");
  expect(kindsOf(won.hand)).toEqual(Tile.parse("1m2m3m4m5m6m1p2p3p7s8s9sew"));
  expect(won.hand.map((tile) => tile.id)).not.toContain(won.tile.id);
});

test("ロン和了すると、振り込んだ人が流れる", async () => {
  // 南家は東の単騎待ちのテンパイ。東家が最初に東をツモって捨てる
  const cheatOption = new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p"), ["ew"]),
    new PlayerDrawTiles(new PlayerHand("1s2s3s4s5s6s7p8p9pwdwdwdew"), []),
    // 西家・北家は東を持たない（東に何もできないので、聞かれない）
    new PlayerDrawTiles(new PlayerHand("1m4m7m2p5p8p3s6s9sswwwnwgd"), []),
    new PlayerDrawTiles(new PlayerHand("2m5m8m3p6p9p1s4s7sswwwnwrd"), []),
  ]);
  const input = new ScriptedInput();
  const game = new Game(new GameOption(createPlayers(), cheatOption), { input });
  const events = record(game);
  game.init();
  game.startRoundHand();
  const [, south] = game.currentRoundHand.players;
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat });

  await game.roundHandLoop();

  // 和了のあとに、精算（round-hand-ended）が流れる
  const won = events.find((event) => event.type === "won");
  expect(won).toEqual({
    type: "won",
    method: "ron",
    seat: 1,
    from: 0,
    tile: expect.objectContaining({ kind: "ew" }),
    hand: expect.any(Array),
    melds: [],
    yaku: expect.objectContaining({ yaku: [{ name: "役牌 白", han: 1 }], yakuman: 0 }),
    score: expect.objectContaining({ points: expect.objectContaining({ kind: "ron" }) }),
    uraDoras: [],
    pao: null,
  });
  if (won?.type !== "won") throw new Error("和了の出来事がない");
  // 配牌は並べ替えてある（萬子・筒子・索子・字牌の順）
  expect(kindsOf(won.hand)).toEqual(Tile.sortTiles(Tile.parse("1s2s3s4s5s6s7p8p9pwdwdwdew")));
  // 和了牌は、東家が捨てた牌（同じ1枚）
  const [east] = game.currentRoundHand.players;
  expect(won.tile).toEqual(east.discardTiles.at(-1)?.tableTile);
});
