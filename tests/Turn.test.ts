import { expect, test, vi } from "vitest";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { Person } from "../src/models/Person.js";
import { AnKanMentsu, MinKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import type { GameEvent } from "../src/models/GameEvent.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile, notationOf, tableTileOf } from "../src/models/TableTile.js";
import { Turn } from "../src/models/Turn.js";
import type { TurnResult } from "../src/models/TurnResult.js";
import type { FourMembers, 牌 } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { choiceTexts } from "./helpers/choiceText.js";
import { handTile } from "./helpers/handTile.js";

// 結果のコマンドがロンであることを確かめ、ロンの型に絞って返す（kind で判別できるので、型が RonCommand に絞られる）
// 人の並びを id の並びにする（比べやすくする）
const ids = (players: readonly { id: string }[]) => players.map((player) => player.id);

const expectRon = (result: TurnResult) => {
  const command = result.command;
  if (command.kind !== "ron") {
    throw new Error(`ロンではない: ${command.kind}`);
  }
  return command;
};

// 局を作り、東家（手番）の手牌とツモ牌、他家の手牌を決める
// Turn.run は山から（どの牌かわからない）ツモるので、ツモはテストの中で行い、playerTurn から始める
const setup = (hands: { east: string; draw: 牌; south: string; west: string; north: string }) => {
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const input = new ScriptedInput();
  const game = new Game(new GameOption(players), { input });
  game.init();
  game.startRoundHand();

  const roundHand = game.currentRoundHand;
  const [east, south, west, north] = roundHand.players;
  east.hand = new PlayerHand(hands.east);
  south.hand = new PlayerHand(hands.south);
  west.hand = new PlayerHand(hands.west);
  north.hand = new PlayerHand(hands.north);
  east.drawTile(new DrawTile(hands.draw));

  return { input, roundHand, turn: new Turn(roundHand, input), east, south, west, north };
};

// 他家3人とも東を持っていないので、東家が捨てた東にポン・チー・カンできない
const noReactionHands = {
  east: "1m2m3m4m5m6m7m8m9m1p2p3p4p",
  draw: "ew",
  south: "1m2m3m4m5m6m7m8m9m1p2p3p4p",
  west: "1m2m3m4m5m6m7m8m9m1p2p3p4p",
  north: "1m2m3m4m5m6m7m8m9m1p2p3p4p",
} as const;

// 南家だけが 5p をポンできる。南家がポンして 9s を捨てても、誰も反応できない
const ponHands = {
  east: "1m2m3m4m5m6m7m8m9m1s2s3s5p",
  draw: "ew",
  south: "5p5p1m2m3m4m5m6m7m8m9m9s9s",
  west: "1m2m3m4m5m6m7m8m9m1p1p9p9p",
  north: "1m2m3m4m5m6m7m8m9m1p1p9p9p",
} as const;

test("他家が誰もアクションできないときは、聞かずに「何もしない」を返す", async () => {
  // 答えを1つも用意しないので、聞かれたら例外になる
  const { turn } = setup(noReactionHands);

  const result = await turn.otherPlayersTurn(tableTileOf("ew"));

  expect(result.command.kind).toBe("nothing");
});

test("打牌を選ぶと、その牌が河に入り、手牌から消える", async () => {
  const { input, turn, east } = setup(noReactionHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });

  const result = await turn.playerTurn();

  expect(result.command.kind).toBe("discard");
  expect(east.discardTiles.map((t) => t.tile)).toEqual(["ew"]);
  expect(east.hand.tiles).toHaveLength(13);
  expect(east.hand.tiles).not.toContain("ew");
  expect(input.isFinished).toBe(true);
});

test("暗槓を選ぶと面子をさらし、嶺上牌をツモってから、もう一度行動を選ばせる", async () => {
  const { input, turn, east } = setup({ ...noReactionHands, east: "1m1m1m2m3m4m5m6m7m8m9m1p2p", draw: "1m" });
  input.playerActions.push({ kind: "ankan", tile: "1m" }, { kind: "discard", tile: "9m" });

  const result = await turn.playerTurn();

  expect(east.hand.openMentsuList).toHaveLength(1);
  expect(east.hand.openMentsuList[0]).toBeInstanceOf(AnKanMentsu);
  expect(result.command.kind).toBe("discard");
  expect(east.discardTiles.map((t) => t.tile)).toEqual(["9m"]);
  // 14枚 - 暗槓4枚 + 嶺上牌1枚 - 打牌1枚
  expect(east.hand.tiles).toHaveLength(10);
  expect(input.isFinished).toBe(true);
});

test("他家がポンを選ぶと、手番がその人に移り、鳴いたあとの打牌を聞く", async () => {
  const { input, roundHand, turn, east, south } = setup(ponHands);
  input.playerActions.push({ kind: "discard", tile: "5p" });
  input.otherPlayersActions.push({ kind: "pon", seat: south.seat });
  // 鳴いたあとの打牌も、手番の答えに並べる
  input.playerActions.push({ kind: "discard", tile: "9s" });

  await turn.playerTurn();
  // 鳴く牌は番号で河の牌と照らし合わせるので、東家が実際に捨てた牌を渡す
  const result = await turn.otherPlayersTurn(east.discardTiles[0].tableTile);

  // 南家の 9s には誰も反応できないので、聞かずに終わる
  expect(result.command.kind).toBe("nothing");
  expect(roundHand.currentPlayer.id).toBe(south.id);
  expect(south.hand.openMentsuList).toHaveLength(1);
  expect(south.hand.openMentsuList[0]).toBeInstanceOf(MinKouMentsu);
  expect(south.discardTiles.map((t) => t.tile)).toEqual(["9s"]);
  expect(input.isFinished).toBe(true);
});

test("鳴いたあとの打牌は、打牌だけを聞く（暗槓できる牌があっても出さない）。並びは手牌の順", async () => {
  // 南家は 1m を4枚持っている（ツモのあとなら暗槓できる）
  const { input, turn, east, south } = setup({ ...ponHands, south: "5p5p1m1m1m1m3m4m5m6m7m9s9s" });
  input.playerActions.push({ kind: "discard", tile: "5p" });
  input.otherPlayersActions.push({ kind: "pon", seat: south.seat });
  input.playerActions.push({ kind: "discard", tile: "9s" });

  await turn.playerTurn();
  await turn.otherPlayersTurn(east.discardTiles[0].tableTile);

  expect(choiceTexts(input.askedPlayerChoices[1])).toEqual([
    "discard 1m",
    "discard 1m",
    "discard 1m",
    "discard 1m",
    "discard 3m",
    "discard 4m",
    "discard 5m",
    "discard 6m",
    "discard 7m",
    "discard 9s",
    "discard 9s",
  ]);
});

test("赤い5と普通の5は別の選択肢。選んだ1枚を捨て、ツモ切りかを河と出来事に残す", async () => {
  // 手牌に 0m と 5m、ツモ牌も 5m
  const hands = { ...noReactionHands, east: "0m5m1m2m3m4m6m7m8m9m1p2p3p", draw: "5m" } as const;

  const red = setup(hands);
  const redEvents: GameEvent[] = [];
  red.roundHand.events.subscribeAll((event) => redEvents.push(event));
  const redDrawn = red.east.hand.drawingTile?.tableTile ?? null;
  red.input.playerActions.push({ kind: "discard", tile: "0m" });
  await red.turn.playerTurn();

  // 選択肢は1枚ずつ（赤・普通の5・ツモ牌の5）
  const redTexts = choiceTexts(red.input.askedPlayerChoices[0], redDrawn);
  expect(redTexts.filter((text) => text.startsWith("discard 5m") || text.startsWith("discard 0m"))).toEqual(["discard 0m", "discard 5m", "discard 5m*"]);
  expect(red.east.discardTiles.map((t) => [t.tableTile.red, t.tsumogiri])).toEqual([[true, false]]);
  expect(redEvents).toContainEqual(expect.objectContaining({ type: "tile-discarded", tsumogiri: false }));

  const drawn = setup(hands);
  const drawnEvents: GameEvent[] = [];
  drawn.roundHand.events.subscribeAll((event) => drawnEvents.push(event));
  const drawnTile = drawn.east.hand.drawingTile?.tableTile;
  drawn.input.playerActions.push({ kind: "discard", tile: "5m" });
  await drawn.turn.playerTurn();

  expect(drawn.east.discardTiles.map((t) => [t.tableTile.id, t.tsumogiri])).toEqual([[drawnTile?.id, true]]);
  expect(drawnEvents).toContainEqual({ type: "tile-discarded", seat: 0, tile: drawnTile, tsumogiri: true });
});

test("手牌にない牌を捨てようとすると、例外になる", async () => {
  const { input, turn } = setup(noReactionHands);
  input.playerActions.push({ kind: "discard", tile: "9s" });

  await expect(turn.playerTurn()).rejects.toThrow("選択肢にないものが選ばれた");
});

test("ポンできない人をポンの主体にすると、例外になる", async () => {
  const { input, turn, east, west } = setup(ponHands);
  input.playerActions.push({ kind: "discard", tile: "5p" });
  input.otherPlayersActions.push({ kind: "pon", seat: west.seat });

  await turn.playerTurn();

  await expect(turn.otherPlayersTurn(east.discardTiles[0].tableTile)).rejects.toThrow("選択肢にないものが選ばれた");
});

test("赤い5を使うポンを選ぶと、赤い5が副露に入り、普通の5が手牌に残る", async () => {
  // 南家は 0m5m5m を持ち、東家がツモ切りした 5m をポンする
  const { input, turn, east, south } = setup({ ...ponHands, east: "1m2m3m4m6m7m8m9m1s2s3s5p9p", draw: "5m", south: "0m5m5m1p2p3p4p6p7p8p9s9s9s" });
  input.playerActions.push({ kind: "discard", tile: "5m" });
  input.otherPlayersActions.push({ kind: "pon", seat: south.seat, tiles: ["0m", "5m"] });
  input.playerActions.push({ kind: "discard", tile: "4p" });

  await turn.playerTurn();
  await turn.otherPlayersTurn(east.discardTiles[0].tableTile);

  const [meld] = south.hand.openMentsuList;
  // 鳴いた牌が先、そのあと手牌から出した2枚（赤が先）
  expect(meld.tableTiles.map(notationOf)).toEqual(["5m", "0m", "5m"]);
  expect(meld.tableTiles[0]).toEqual(east.discardTiles[0].tableTile);
  expect(south.hand.tableTiles.map(notationOf)).toContain("5m");
  expect(south.hand.tableTiles.map(notationOf)).not.toContain("0m");
  expect(input.isFinished).toBe(true);
});

test("ポンで手牌から出す牌を言わなければ、赤い5を使わない（一覧の先頭）", async () => {
  const { input, turn, east, south } = setup({ ...ponHands, east: "1m2m3m4m6m7m8m9m1s2s3s5p9p", draw: "5m", south: "0m5m5m1p2p3p4p6p7p8p9s9s9s" });
  input.playerActions.push({ kind: "discard", tile: "5m" });
  input.otherPlayersActions.push({ kind: "pon", seat: south.seat });
  input.playerActions.push({ kind: "discard", tile: "4p" });

  await turn.playerTurn();
  await turn.otherPlayersTurn(east.discardTiles[0].tableTile);

  expect(south.hand.openMentsuList[0].tableTiles.map(notationOf)).toEqual(["5m", "5m", "5m"]);
  expect(south.hand.tableTiles.map(notationOf)).toContain("0m");
});

// 東家は東の単騎待ちのテンパイ
const tsumoHands = { ...noReactionHands, east: "1m2m3m4m5m6m7m8m9m1p2p3pew" } as const;

test("和了牌をツモってツモを選ぶと、打牌せずに和了の結果を返す", async () => {
  const { input, turn, east } = setup({ ...tsumoHands, draw: "ew" });
  input.playerActions.push({ kind: "tsumo" });

  const result = await turn.playerTurn();

  expect(result.command.kind).toBe("tsumo");
  expect(result.playerWin).toBe(true);
  expect(east.discardTiles).toHaveLength(0);
  expect(east.hand.tiles).toHaveLength(14);
  expect(input.isFinished).toBe(true);
});

test("和了形でないのにツモを選ぶと、例外になる", async () => {
  const { input, turn } = setup({ ...tsumoHands, draw: "sw" });
  input.playerActions.push({ kind: "tsumo" });

  await expect(turn.playerTurn()).rejects.toThrow("選択肢にないものが選ばれた");
});

test("暗槓のあとの嶺上牌で和了できる（嶺上開花）", async () => {
  // 1m を暗槓すると、234m 567m 123p と東の単騎待ちになる
  const { input, roundHand, turn, east } = setup({ ...noReactionHands, east: "1m1m1m2m3m4m5m6m7m1p2p3pew", draw: "1m" });
  // 嶺上牌は山の作り方で決まるので、東が出るように差し替える（vi.spyOn はメソッドを見張り、戻り値を決められる）
  vi.spyOn(roundHand, "pickKingsTile").mockReturnValue(new DrawTile("ew", true));
  input.playerActions.push({ kind: "ankan", tile: "1m" }, { kind: "tsumo" });

  const result = await turn.playerTurn();

  expect(result.command.kind).toBe("tsumo");
  expect(east.hand.openMentsuList[0]).toBeInstanceOf(AnKanMentsu);
  expect(east.hand.drawingTile?.kingsTile).toBe(true);
  expect(input.isFinished).toBe(true);
});

// 東家が東を捨てる。南家と西家は東の単騎待ちのテンパイで、北家は東に何もできない
const ronHands = {
  east: "1m2m3m4m5m6m7m8m9m1p2p3p4p",
  draw: "ew",
  south: "1s2s3s4s5s6s7s8s9swdwdwdew",
  west: "1s2s3s4s5s6s7s8s9srdrdrdew",
  north: "1m2m3m4m5m6m7m8m9m1p2p3p4p",
} as const;

test("他家がロンを選ぶと、和了の結果を返す。振り込んだのは捨てた人。聞くのは選べるものがある人だけで、打牌者に近い人から", async () => {
  const { input, turn, east, south, west } = setup(ronHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat }, { kind: "nothing" });

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn(tableTileOf("ew"));

  expect(result.playerWin).toBe(true);
  const ron = expectRon(result);
  expect(ids(ron.winners)).toEqual([south.id]);
  expect(ron.from.id).toBe(east.id);
  expect(ron.tile.kind).toBe("ew");
  expect(input.askedOtherPlayers).toEqual([south.seat, west.seat]);
  expect(input.isFinished).toBe(true);
});

test("2人がロンできるとき、近い人が見逃せば、遠い人が和了する（近い人は見逃したことになる）", async () => {
  const { input, roundHand, turn, south, west } = setup(ronHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "nothing" }, { kind: "ron", seat: west.seat });
  const passed: number[] = [];
  roundHand.events.subscribe("ron-passed", (event) => passed.push(event.seat));

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn(tableTileOf("ew"));

  expect(ids(expectRon(result).winners)).toEqual([west.id]);
  // 見逃した南家（席 1）が、出来事として流れる
  expect(passed).toEqual([south.seat]);
});

test("2人ともロンを選ぶと、2人とも和了する（ダブロン）。並びは打牌者に近い順で、どちらも見逃したことにはならない", async () => {
  const { input, roundHand, turn, east, south, west } = setup(ronHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat }, { kind: "ron", seat: west.seat });
  const passed: number[] = [];
  roundHand.events.subscribe("ron-passed", (event) => passed.push(event.seat));
  const won: GameEvent[] = [];
  roundHand.events.subscribe("won", (event) => won.push(event));

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn(tableTileOf("ew"));

  expect(ids(expectRon(result).winners)).toEqual([south.id, west.id]);
  expect(passed).toEqual([]);

  // 局の結果は和了した人ごとに点を持ち、和了の出来事も1人ずつ流れる
  roundHand.playerWinEnd(result);
  expect(roundHand.result).toMatchObject({ kind: "ron", from: east.seat, wins: [{ winner: south.seat }, { winner: west.seat }] });
  expect(won).toMatchObject([
    { seat: south.seat, from: east.seat },
    { seat: west.seat, from: east.seat },
  ]);
});

// ronHands に加えて、北家も東の単騎待ちのテンパイ（發の刻子）
const tripleRonHands = { ...ronHands, north: "1p2p3p4p5p6p7p8p9pgdgdgdew" } as const;

test("3人ともロンを選ぶと、誰も和了せずに途中流局（三家和）。見逃しにもならない", async () => {
  const { input, roundHand, turn } = setup(tripleRonHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push(
    { kind: "ron", seat: roundHand.players[1].seat },
    { kind: "ron", seat: roundHand.players[2].seat },
    { kind: "ron", seat: roundHand.players[3].seat }
  );
  const events: GameEvent[] = [];
  roundHand.events.subscribeAll((event) => events.push(event));

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn(tableTileOf("ew"));

  expect(result.playerWin).toBe(false);
  expect(roundHand.result).toEqual({ kind: "abortive-draw", reason: "triple-ron" });
  expect(events.filter((event) => event.type !== "tile-discarded")).toEqual([{ type: "abortive-draw", reason: "triple-ron" }]);
});

test("3人がロンできても、2人だけがロンを選べばダブロン。選ばなかった人は見逃したことになる", async () => {
  const { input, roundHand, turn, south, west, north } = setup(tripleRonHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat }, { kind: "nothing" }, { kind: "ron", seat: north.seat });

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn(tableTileOf("ew"));

  expect(ids(expectRon(result).winners)).toEqual([south.id, north.id]);
  expect(west.isFuriten).toBe(true);
  expect(roundHand.isEnded).toBe(false);
});

test("ロンできない人をロンの主体にすると、例外になる", async () => {
  const { input, turn, north } = setup(ronHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", seat: north.seat });

  await turn.playerTurn();

  await expect(turn.otherPlayersTurn(tableTileOf("ew"))).rejects.toThrow("選択肢にないものが選ばれた");
});

test("捨て牌フリテン：待ち牌の1つが自分の河にあると、別の待ち牌でもロンできない", async () => {
  // 南家は 1p・4p 待ち（平和）。1p を河に捨ててある。西家が 4p を捨てる（南家は西家の上家なのでチーもできない）
  const { roundHand, turn, south } = setup({ ...noReactionHands, south: "1s2s3s4s5s6s7s8s9s2p3pwwww", north: "1m2m3m4m5m6m7m8m9m1s1s9s9s" });
  south.drawTile(new DrawTile("1p"));
  south.discardTile(handTile(south.hand, "1p"));
  expect(south.isFuriten).toBe(true);
  roundHand.setCurrentPlayer(roundHand.players[2]);

  // 誰もアクションできないので、聞かずに「何もしない」になる（答えを用意していないので、聞かれたら例外）
  const result = await turn.otherPlayersTurn(tableTileOf("4p"));

  expect(result.command.kind).toBe("nothing");
});

test("同巡内フリテン：ロンを見逃すと、自分が次に牌を捨てるまでロンできない", async () => {
  const { input, roundHand, turn, south, west, north } = setup(ronHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "nothing" }, { kind: "nothing" });

  // 東家の東を、南家と西家が見逃す
  await turn.playerTurn();
  await turn.otherPlayersTurn(tableTileOf("ew"));
  expect(south.isFuriten).toBe(true);
  expect(west.isFuriten).toBe(true);

  // 続けて北家が捨てた東にも、ロンできない（答えを用意していないので、聞かれたら例外）
  roundHand.setCurrentPlayer(north);
  expect((await turn.otherPlayersTurn(tableTileOf("ew"))).command.kind).toBe("nothing");

  // 南家が牌を捨てると、南家のフリテンは解ける（河にあるのは待ち牌ではない 1m）
  south.drawTile(new DrawTile("1m"));
  south.discardTile(handTile(south.hand, "1m"));
  expect(south.isFuriten).toBe(false);
  expect(west.isFuriten).toBe(true);
});

test("フリテンでも、ツモ和了はできる", async () => {
  // 東家は東の単騎待ちで、東を河に捨ててある（捨て牌フリテン）
  const { input, turn, east } = setup({ ...tsumoHands, draw: "ew" });
  east.discardTile(handTile(east.hand, "ew"));
  expect(east.isFuriten).toBe(true);

  east.drawTile(new DrawTile("ew"));
  input.playerActions.push({ kind: "tsumo" });

  expect((await turn.playerTurn()).command.kind).toBe("tsumo");
});

// ---- 槍槓・大明槓のあとの手番 ----

// 東家が 1m をポンしていて、手牌に残した 1m で加槓できる（ツモは 9p）。南家は 1m・4m 待ちの平和
const kakanSetup = () => {
  const context = setup({ ...noReactionHands, east: "1m2m3m4m5m6m7m8m9m1p2p3p4p", draw: "9p", south: "2m3m4p5p6p7p8p9p2s3s4s5s5s" });
  context.east.hand.removeTiles(["2m", "3m", "4m"]);
  context.east.hand.openMentsuList.push(new MinKouMentsu("1m", "toTheLeft"));
  return context;
};

test("加槓した牌でロンできる人がいれば、槍槓できる。槍槓されたらカンは成り立たず、局はロン和了で終わる", async () => {
  const { input, roundHand, turn, east, south } = kakanSetup();
  input.playerActions.push({ kind: "kakan", tile: "1m" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat });
  const won: GameEvent[] = [];
  roundHand.events.subscribeAll((event) => won.push(event));

  const result = await turn.playerTurn();

  expect(result.playerWin).toBe(true);
  expect(result.command).toMatchObject({ kind: "chankan", tile: { kind: "1m" } });
  // カンは成り立たないので、明刻のまま
  expect(east.hand.openMentsuList[0]).toBeInstanceOf(MinKouMentsu);
  expect(won.map((event) => event.type)).toEqual([]);

  roundHand.playerWinEnd(result);
  expect(roundHand.result).toMatchObject({ kind: "ron", from: east.seat, wins: [{ winner: south.seat }] });
  expect(won.find((event) => event.type === "won")).toMatchObject({
    yaku: { yaku: [{ name: "槍槓", han: 1 }, { name: "平和" }] },
  });
});

test("槍槓を見逃すと、カンが成り立ち、見逃した人はフリテンになる", async () => {
  const { input, turn, east, south } = kakanSetup();
  input.playerActions.push({ kind: "kakan", tile: "1m" }, { kind: "discard", tile: "9p" });
  input.otherPlayersActions.push({ kind: "nothing" });

  const result = await turn.playerTurn();

  expect(result.command.kind).toBe("discard");
  expect(east.hand.openMentsuList[0]).toBeInstanceOf(MinKanMentsu);
  expect(south.isFuriten).toBe(true);
  expect(input.isFinished).toBe(true);
});

test("暗槓した牌では、国士無双でしか槍槓できない", async () => {
  // 南家は 1m 待ちの国士無双、西家は 1m・4m 待ちの平和。東家が 1m を暗槓する
  const { input, turn, south, west } = setup({
    ...noReactionHands,
    east: "1m1m1m1m2m3m4m5m6m7m8m9m1p",
    draw: "2p",
    south: "9m1p9p1s9sewswwwnwwdgdrdrd",
    west: "2m3m4p5p6p7p8p9p2s3s4s5s5s",
  });
  input.playerActions.push({ kind: "ankan", tile: "1m" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat });

  const result = await turn.playerTurn();

  expect(result.command).toMatchObject({ kind: "chankan", winners: [south] });
  // 西家は選択肢に出ないので、見逃したことにもならない
  expect(west.isFuriten).toBe(false);
});

test("暗槓した牌でロンできるのが国士無双でなければ、聞かずにカンする", async () => {
  const { input, turn, east } = setup({ ...noReactionHands, east: "1m1m1m1m2m3m4m5m6m7m8m9m1p", draw: "2p", west: "2m3m4p5p6p7p8p9p2s3s4s5s5s" });
  input.playerActions.push({ kind: "ankan", tile: "1m" }, { kind: "discard", tile: "2p" });

  const result = await turn.playerTurn();

  expect(result.command.kind).toBe("discard");
  expect(east.hand.openMentsuList[0]).toBeInstanceOf(AnKanMentsu);
  expect(input.isFinished).toBe(true);
});

// 東家が東を捨てる。南家は東を3枚持っていて大明槓でき、カンすると白の単騎待ちになる
const daiminkanHands = { ...noReactionHands, south: "ewewew2m3m4m5m6m7m1p2p3pwd" } as const;

test("大明槓のあとの嶺上牌で、ツモ和了できる（嶺上開花）。明槓のカンドラはめくらない", async () => {
  const { input, roundHand, turn, south } = setup(daiminkanHands);
  vi.spyOn(roundHand, "pickKingsTile").mockReturnValue(new DrawTile("wd", true));
  input.playerActions.push({ kind: "discard", tile: "ew" }, { kind: "tsumo" });
  input.otherPlayersActions.push({ kind: "daiminkan", seat: south.seat });

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn(tableTileOf("ew"));

  expect(result.command).toMatchObject({ kind: "tsumo", who: south });
  const won: GameEvent[] = [];
  roundHand.events.subscribe("won", (event) => won.push(event));
  roundHand.playerWinEnd(result);
  expect(won[0]).toMatchObject({ rinshan: true, yaku: { yaku: expect.arrayContaining([{ name: "嶺上開花", han: 1 }]) } });
  expect(roundHand.table.kingsWall.doras).toHaveLength(1);
  expect(input.isFinished).toBe(true);
});

test("大明槓のあとは、ふつうの手番と同じに打牌を選び、その牌にほかの人が反応できる", async () => {
  const { input, roundHand, turn, south } = setup(daiminkanHands);
  vi.spyOn(roundHand, "pickKingsTile").mockReturnValue(new DrawTile("9s", true));
  input.playerActions.push({ kind: "discard", tile: "ew" }, { kind: "discard", tile: "9s" });
  input.otherPlayersActions.push({ kind: "daiminkan", seat: south.seat });

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn(tableTileOf("ew"));

  // 9s には誰も反応できないので、何もしないで終わる。手番は南家
  expect(result.command.kind).toBe("nothing");
  expect(roundHand.currentPlayer.id).toBe(south.id);
  expect(south.discardTiles.map((tile) => tile.tile)).toEqual(["9s"]);
  expect(input.isFinished).toBe(true);
});

test("加槓した牌で3人ともロンを選ぶと、三家和。カンは成り立たない", async () => {
  // 南家に加えて、西家・北家も 1m・4m 待ちの平和
  const { input, roundHand, turn, east, south, west, north } = kakanSetup();
  west.hand = new PlayerHand("2m3m4p5p6p7p8p9p2s3s4s5s5s");
  north.hand = new PlayerHand("2m3m4p5p6p7p8p9p2s3s4s5s5s");
  input.playerActions.push({ kind: "kakan", tile: "1m" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat }, { kind: "ron", seat: west.seat }, { kind: "ron", seat: north.seat });

  const result = await turn.playerTurn();

  expect(result.playerWin).toBe(false);
  expect(roundHand.result).toEqual({ kind: "abortive-draw", reason: "triple-ron" });
  expect(east.hand.openMentsuList[0]).toBeInstanceOf(MinKouMentsu);
});

test("大明槓のあとの加槓で三家和になったら、局が終わる（打牌には進まない）", async () => {
  // 南家は 1m をポンしていて、東を大明槓したあと、手牌の 1m で加槓する。ほかの3人は 1m・4m 待ちの平和
  const pinfu = "2m3m4p5p6p7p8p9p2s3s4s5s5s";
  const { input, roundHand, turn, south, west, north } = setup({ east: pinfu, draw: "ew", south: "ewewew1m2m3m4m5m6mwd7p8p9p", west: pinfu, north: pinfu });
  south.hand.removeTiles(["7p", "8p", "9p"]);
  south.hand.openMentsuList.push(new MinKouMentsu("1m", "toTheLeft"));
  vi.spyOn(roundHand, "pickKingsTile").mockReturnValue(new DrawTile("9s", true));
  input.playerActions.push({ kind: "discard", tile: "ew" }, { kind: "kakan", tile: "1m" });
  input.otherPlayersActions.push({ kind: "daiminkan", seat: south.seat });
  input.otherPlayersActions.push({ kind: "ron", seat: west.seat }, { kind: "ron", seat: north.seat }, { kind: "ron", seat: roundHand.players[0].seat });

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn(tableTileOf("ew"));

  expect(result.command.kind).toBe("kakan");
  expect(roundHand.result).toEqual({ kind: "abortive-draw", reason: "triple-ron" });
  expect(input.isFinished).toBe(true);
});

test("フリテンの人は、槍槓できない（聞かずにカンする）", async () => {
  const { input, turn, east, south } = kakanSetup();
  // 南家は待ち牌の 4m を河に捨ててある
  south.drawTile(new DrawTile("4m"));
  south.discardTile(handTile(south.hand, "4m"));
  input.playerActions.push({ kind: "kakan", tile: "1m" }, { kind: "discard", tile: "9p" });

  const result = await turn.playerTurn();

  expect(result.command.kind).toBe("discard");
  expect(east.hand.openMentsuList[0]).toBeInstanceOf(MinKanMentsu);
  expect(input.isFinished).toBe(true);
});
