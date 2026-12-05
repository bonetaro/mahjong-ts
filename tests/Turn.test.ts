import { expect, test, vi } from "vitest";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { Person } from "../src/models/Person.js";
import { AnKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile } from "../src/models/Tile.js";
import { Turn } from "../src/models/Turn.js";
import type { TurnResult } from "../src/models/TurnResult.js";
import type { FourMembers, 牌 } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";

// 結果のコマンドがロンであることを確かめ、ロンの型に絞って返す（kind で判別できるので、型が RonCommand に絞られる）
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
  const game = new Game(new GameOption(players), input);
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

  const result = await turn.otherPlayersTurn("ew");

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
  const { input, roundHand, turn, south } = setup(ponHands);
  input.playerActions.push({ kind: "discard", tile: "5p" });
  input.otherPlayersActions.push({ kind: "pon", who: south });
  input.discardTiles.push("9s");

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn("5p");

  // 南家の 9s には誰も反応できないので、聞かずに終わる
  expect(result.command.kind).toBe("nothing");
  expect(roundHand.currentPlayer.id).toBe(south.id);
  expect(south.hand.openMentsuList).toHaveLength(1);
  expect(south.hand.openMentsuList[0]).toBeInstanceOf(MinKouMentsu);
  expect(south.discardTiles.map((t) => t.tile)).toEqual(["9s"]);
  expect(input.isFinished).toBe(true);
});

test("手牌にない牌を捨てようとすると、例外になる", async () => {
  const { input, turn } = setup(noReactionHands);
  input.playerActions.push({ kind: "discard", tile: "9s" });

  await expect(turn.playerTurn()).rejects.toThrow("選択肢にないものが選ばれた");
});

test("ポンできない人をポンの主体にすると、例外になる", async () => {
  const { input, turn, west } = setup(ponHands);
  input.playerActions.push({ kind: "discard", tile: "5p" });
  input.otherPlayersActions.push({ kind: "pon", who: west });

  await turn.playerTurn();

  await expect(turn.otherPlayersTurn("5p")).rejects.toThrow("選択肢にないものが選ばれた");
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

test("他家がロンを選ぶと、和了の結果を返す。振り込んだのは捨てた人", async () => {
  const { input, roundHand, turn, east, south } = setup(ronHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", who: south });

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn("ew");

  expect(result.playerWin).toBe(true);
  const ron = expectRon(result);
  expect(ron.who.id).toBe(south.id);
  expect(ron.whomPlayer(roundHand).id).toBe(east.id);
  expect(ron.tile).toBe("ew");
  expect(input.isFinished).toBe(true);
});

test("2人がロンできるとき、打牌者から遠い人も選べる（近い人は見逃したことになる）", async () => {
  const { input, roundHand, turn, south, west } = setup(ronHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", who: west });
  const passed: number[] = [];
  roundHand.events.subscribe("ron-passed", (event) => passed.push(event.seat));

  await turn.playerTurn();
  const result = await turn.otherPlayersTurn("ew");

  expect(expectRon(result).who.id).toBe(west.id);
  // 見逃した南家（席 1）が、出来事として流れる
  expect(passed).toEqual([south.seat]);
});

test("ロンできない人をロンの主体にすると、例外になる", async () => {
  const { input, turn, north } = setup(ronHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", who: north });

  await turn.playerTurn();

  await expect(turn.otherPlayersTurn("ew")).rejects.toThrow("選択肢にないものが選ばれた");
});

test("捨て牌フリテン：待ち牌の1つが自分の河にあると、別の待ち牌でもロンできない", async () => {
  // 南家は 1p・4p 待ち（平和）。1p を河に捨ててある。西家が 4p を捨てる（南家は西家の上家なのでチーもできない）
  const { roundHand, turn, south } = setup({ ...noReactionHands, south: "1s2s3s4s5s6s7s8s9s2p3pwwww", north: "1m2m3m4m5m6m7m8m9m1s1s9s9s" });
  south.drawTile(new DrawTile("1p"));
  south.discardTile("1p");
  expect(south.isFuriten).toBe(true);
  roundHand.setCurrentPlayer(roundHand.players[2]);

  // 誰もアクションできないので、聞かずに「何もしない」になる（答えを用意していないので、聞かれたら例外）
  const result = await turn.otherPlayersTurn("4p");

  expect(result.command.kind).toBe("nothing");
});

test("同巡内フリテン：ロンを見逃すと、自分が次に牌を捨てるまでロンできない", async () => {
  const { input, roundHand, turn, south, west, north } = setup(ronHands);
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "nothing" });

  // 東家の東を、南家と西家が見逃す
  await turn.playerTurn();
  await turn.otherPlayersTurn("ew");
  expect(south.isFuriten).toBe(true);
  expect(west.isFuriten).toBe(true);

  // 続けて北家が捨てた東にも、ロンできない（答えを用意していないので、聞かれたら例外）
  roundHand.setCurrentPlayer(north);
  expect((await turn.otherPlayersTurn("ew")).command.kind).toBe("nothing");

  // 南家が牌を捨てると、南家のフリテンは解ける（河にあるのは待ち牌ではない 1m）
  south.drawTile(new DrawTile("1m"));
  south.discardTile("1m");
  expect(south.isFuriten).toBe(false);
  expect(west.isFuriten).toBe(true);
});

test("フリテンでも、ツモ和了はできる", async () => {
  // 東家は東の単騎待ちで、東を河に捨ててある（捨て牌フリテン）
  const { input, turn, east } = setup({ ...tsumoHands, draw: "ew" });
  east.discardTile("ew");
  expect(east.isFuriten).toBe(true);

  east.drawTile(new DrawTile("ew"));
  input.playerActions.push({ kind: "tsumo" });

  expect((await turn.playerTurn()).command.kind).toBe("tsumo");
});
