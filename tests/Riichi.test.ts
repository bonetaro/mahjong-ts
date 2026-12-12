import { describe, expect, test } from "vitest";
import { playerChoiceLabel } from "../src/cli/ConsoleInput.js";
import { formatEvent } from "../src/cli/ConsoleView.js";
import { listOtherPlayersChoices, listPlayerChoices } from "../src/models/Choices.js";
import { ChankanRonCommand } from "../src/models/Command.js";
import { Game } from "../src/models/Game.js";
import type { GameRoundHand } from "../src/models/GameRoundHand.js";
import { CheatOption, GameOption } from "../src/models/GameOption.js";
import { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { settleHand } from "../src/models/HandSettlement.js";
import { MinKouMentsu } from "../src/models/Mentsu.js";
import { Person } from "../src/models/Person.js";
import { PlayerDrawTiles } from "../src/models/PlayerDrawTiles.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import type { PlayerChoice, PlayerInput } from "../src/models/PlayerInput.js";
import { DrawTile, tableTileOf } from "../src/models/TableTile.js";
import type { FourMembers, 牌 } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { situation } from "./helpers/Situation.js";
import { TsumogiriInput } from "./helpers/TsumogiriInput.js";
import { handTile } from "./helpers/handTile.js";
import { choiceTexts } from "./helpers/choiceText.js";
import { playerText, riverText } from "../src/cli/TableText.js";
import { toEmojiMoji, toPaddedEmoji } from "../src/cli/TileText.js";

const createPlayer = (index: number, tiles: string, startScore?: number) =>
  new GameRoundHandPlayer(new Person(`P${index}`), index, new PlayerHand(tiles), startScore);

// 13枚の手牌に1枚ツモったプレイヤー
const drawnPlayer = (tiles: string, draw: 牌, startScore?: number) => {
  const player = createPlayer(0, tiles, startScore);
  player.drawTile(new DrawTile(draw));
  return player;
};

// 13枚のテンパイの手で、ツモった牌（declareTile）をそのまま捨ててリーチしたプレイヤー
const riichiPlayer = (tiles: string, declareTile: 牌, index = 0) => {
  const player = createPlayer(index, tiles);
  player.drawTile(new DrawTile(declareTile));
  player.declareRiichi(handTile(player.hand, declareTile), false);
  return player;
};

describe("リーチの選択肢", () => {
  test("捨てるとテンパイになる牌ごとに、リーチが並ぶ。並びは暗槓・加槓の後、打牌の前", () => {
    // 東を捨てれば南待ち、南を捨てれば東待ちのテンパイ
    const choices = choiceTexts(listPlayerChoices(drawnPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw"), situation()));

    expect(choices.filter((choice) => choice.startsWith("riichi"))).toEqual(["riichi ew", "riichi sw"]);
    expect(choices.indexOf("riichi ew")).toBeLessThan(choices.indexOf("discard 1m"));
  });

  test("鳴いている・山が3枚・局の始まりの持ち点が1000点未満、のどれかならリーチできない", () => {
    // 中をポンしている（門前ではない）
    const melded = createPlayer(0, "1m2m3m4m5m6m7m8m9m1p2p3pew");
    melded.hand.removeTiles(["1p", "2p", "3p"]);
    melded.hand.openMentsuList.push(new MinKouMentsu("rd", "toTheLeft"));
    melded.drawTile(new DrawTile("sw"));

    const noRiichi = (choices: PlayerChoice[]) => choices.every((choice) => choice.kind !== "riichi");
    expect(noRiichi(listPlayerChoices(melded, situation()))).toBe(true);
    expect(noRiichi(listPlayerChoices(drawnPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw"), situation({ restTilesCount: 3 })))).toBe(true);
    expect(noRiichi(listPlayerChoices(drawnPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw", 900), situation()))).toBe(true);
    // 山が4枚・持ち点がちょうど1000点ならできる
    expect(noRiichi(listPlayerChoices(drawnPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw", 1000), situation({ restTilesCount: 4 })))).toBe(false);
  });

  test("リーチの後は、ツモ切りだけ。和了牌ならツモも選べる", () => {
    const player = riichiPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw");
    player.drawTile(new DrawTile("9s"));
    expect(choiceTexts(listPlayerChoices(player, situation()), player.hand.drawingTile?.tableTile)).toEqual(["discard 9s*"]);

    player.discardTile(handTile(player.hand, "9s"));
    player.drawTile(new DrawTile("ew"));
    // 手牌にも東があるが、捨てられるのはツモ牌（*）だけ
    expect(choiceTexts(listPlayerChoices(player, situation()), player.hand.drawingTile?.tableTile)).toEqual(["tsumo", "discard ew*"]);
  });

  test("リーチの後の暗槓は、ツモ牌で4枚そろい、待ちが変わらないときだけできる", () => {
    // 東と中のシャンポン待ち。9p を暗槓しても待ちは変わらない
    const keeps = riichiPlayer("1m2m3m4m5m6m9p9p9pewewrdrd", "nw");
    keeps.drawTile(new DrawTile("9p"));
    expect(listPlayerChoices(keeps, situation())).toContainEqual({ kind: "ankan", tile: "9p" });

    // 2m・3m 待ち（111m+2m の単騎と、11m+12m）。1m を暗槓すると 2m 待ちだけになるので、できない
    const changes = riichiPlayer("1m1m1m2m5p6p7p9s9s9sewewew", "nw");
    changes.drawTile(new DrawTile("1m"));
    expect(choiceTexts(listPlayerChoices(changes, situation()), changes.hand.drawingTile?.tableTile)).toEqual(["discard 1m*"]);
  });

  test("リーチの後でも、山の最後の牌をツモったあとは暗槓できない", () => {
    const player = riichiPlayer("1m2m3m4m5m6m9p9p9pewewrdrd", "nw");
    player.drawTile(new DrawTile("9p"));
    expect(choiceTexts(listPlayerChoices(player, situation({ restTilesCount: 0 })))).toEqual(["discard 9p"]);
  });

  test("リーチしている人は、ロンはできるが鳴けない", () => {
    const discarder = createPlayer(0, "1m4m7m2p5p8p3s6s9sewswwwnw");
    // 南家（1）は東と中のシャンポン待ちでリーチしている。中を2枚持っているので、リーチしていなければポンもできる
    const south = riichiPlayer("1m2m3m4m5m6m9p9p9pewewrdrd", "nw", 1);
    const others = [south, createPlayer(2, "1m4m7m2p5p8p3s6s9sewswwwnw"), createPlayer(3, "1m4m7m2p5p8p3s6s9sewswwwnw")];

    const list = listOtherPlayersChoices(discarder, others, tableTileOf("rd"), situation());

    expect(list.map(({ player, choices }) => [player.seat, choices.map((choice) => choice.kind)])).toEqual([[1, ["nothing", "ron"]]]);
  });

  test("リーチは役になる。ほかに役がない手でも、リーチしていればロンできる", () => {
    const discarder = createPlayer(0, "1m4m7m2p5p8p3s6s9sewswwwnw");
    // 南家は東の単騎待ち。南家・東場なので、東の対子は役にならない
    const south = riichiPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "nw", 1);

    expect(listOtherPlayersChoices(discarder, [south], tableTileOf("ew"), situation())[0].choices).toContainEqual({ kind: "ron", seat: south.seat });
  });
});

test("リーチの後にロンを見逃すと、牌を捨ててもフリテンのまま", () => {
  const player = riichiPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw");
  player.passRon();
  player.drawTile(new DrawTile("9s"));
  player.discardTile(handTile(player.hand, "9s"));

  expect(player.isFuriten).toBe(true);
});

test("河の宣言牌は [ ] で囲み、名前の後ろに「リーチ」を付ける", () => {
  const player = riichiPlayer("1m2m3m4m5m6m7m8m9m1p2p3pew", "sw");

  expect(riverText(player)).toBe(`東家 P0: [[${toPaddedEmoji("sw")}] [sw]] リーチ`);
  expect(playerText(player)).toContain(" リーチ");
});

test("リーチ棒：リーチした人は1000点を出し、和了した人がもらう。流局なら持ち越す", () => {
  // 南家と西家がリーチし、西家が東家から1000点をロン和了。西家は和了の1000点と、自分の分を含む供託2本をもらう
  expect(
    settleHand({ kind: "ron", from: 0, wins: [{ winner: 2, points: { kind: "ron", points: 1000 }, pao: null }] }, { honba: 0, kyotaku: 0, riichi: [1, 2] })
  ).toMatchObject({
    deltas: [-1000, -1000, 2000, 0],
    kyotaku: 0,
  });
  // 東家だけがリーチしてテンパイで流局
  expect(settleHand({ kind: "exhaustive-draw", tenpai: [0], nagashi: [] }, { honba: 0, kyotaku: 0, riichi: [0] })).toMatchObject({
    deltas: [2000, -1000, -1000, -1000],
    kyotaku: 1,
  });
});

test("表示：メニューの文言と、リーチの出来事の文", () => {
  expect(playerChoiceLabel({ kind: "riichi", tile: tableTileOf("1s") })).toBe(`リーチ ${toEmojiMoji("1s")}`);
  expect(formatEvent({ type: "riichi-declared", seat: 0, tile: tableTileOf("1s"), double: false }, ["Aさん", "Bさん", "Cさん", "Dさん"])).toBe(
    `東家 Aさんが${toEmojiMoji("1s")}でリーチしました`
  );
  expect(formatEvent({ type: "riichi-declared", seat: 1, tile: tableTileOf("1s"), double: true }, ["Aさん", "Bさん", "Cさん", "Dさん"])).toBe(
    `南家 Bさんが${toEmojiMoji("1s")}でダブルリーチしました`
  );
});

// 対局の流れの中でのリーチ

const createPersons = (): FourMembers<Person> => [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

// 南でリーチできたらリーチし、ほかはツモ切りする（鳴かない）
// TsumogiriInput を継承すると引数の数が合わないので、持って任せる（委譲）
// asked には、手番の行動を聞かれた人の席を記録する
const riichiThenTsumogiriInput = (asked: number[]): PlayerInput => {
  const tsumogiri = new TsumogiriInput();
  return {
    choosePlayerAction: async (roundHand: GameRoundHand, player: GameRoundHandPlayer, choices: PlayerChoice[]) => {
      asked.push(player.seat);
      return choices.find((choice) => choice.kind === "riichi" && choice.tile.kind === "sw") ?? tsumogiri.choosePlayerAction(roundHand, player);
    },
    chooseOtherPlayerAction: () => tsumogiri.chooseOtherPlayerAction(),
    confirmNextHand: () => tsumogiri.confirmNextHand(),
  };
};

test("リーチして流局すると、1000点を出して供託が1本になる（リーチの後は聞かれずにツモ切りする）", async () => {
  // 東家は東の単騎待ち（東は4枚とも配牌にあるので、和了にはならない）。最初のツモの南を捨ててリーチする
  // ほかの3人はばらばらでノーテン。全員がツモ切りするので、手牌は最後まで変わらない
  const cheatOption = new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew"), ["sw"]),
    new PlayerDrawTiles(new PlayerHand("2s5s8s3p6p9p1m4m7mswwwnwew"), []),
    new PlayerDrawTiles(new PlayerHand("1s4s7s2p5p8p3m6m9mewswgdrd"), []),
    new PlayerDrawTiles(new PlayerHand("3s6s9s1p4p7p2m5m8mwwnwwdew"), []),
  ]);
  const asked: number[] = [];
  const game = new Game(new GameOption(createPersons(), cheatOption), { input: riichiThenTsumogiriInput(asked) });
  const declared: number[] = [];
  game.events.subscribe("riichi-declared", (event) => declared.push(event.seat));
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;
  const persons = roundHand.players.map((player) => player.person);

  await game.roundHandLoop();

  expect(declared).toEqual([0]);
  // 東家が聞かれたのはリーチのときだけ。リーチの後はツモ切りしか選べないので、聞かれない
  expect(asked.filter((seat) => seat === 0)).toHaveLength(1);
  expect(roundHand.players[0].isRiichi).toBe(true);
  expect(roundHand.result).toEqual({ kind: "exhaustive-draw", tenpai: [0], nagashi: [] });
  // ノーテン罰符 +3000、リーチ棒 -1000
  expect(persons.map((person) => game.scoreBoard.scoreOf(person))).toEqual([27000, 24000, 24000, 24000]);
  expect(game.kyotaku).toBe(1);
}, 30000); // 局を流局まで打つので時間がかかる（並べて流すと既定の5秒を超えることがある）

test("宣言牌でロンされると、リーチは成立せず、リーチ棒を出さない", async () => {
  // 東家は東を捨ててリーチする（1p・4p 待ち）。南家は東の単騎待ちで、その東でロンする
  const cheatOption = new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p"), ["ew"]),
    new PlayerDrawTiles(new PlayerHand("1s2s3s4s5s6s7s8s9swdwdwdew"), []),
    // 西家・北家は東を持たない（東に何もできないので、聞かれない）
    new PlayerDrawTiles(new PlayerHand("1m4m7m2p5p8p3s6s9sswwwnwgd"), []),
    new PlayerDrawTiles(new PlayerHand("2m5m8m3p6p9p1s4s7sswwwnwrd"), []),
  ]);
  const input = new ScriptedInput();
  const game = new Game(new GameOption(createPersons(), cheatOption), { input });
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;
  const [east, south] = roundHand.players;
  input.playerActions.push({ kind: "riichi", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat });

  await game.roundHandLoop();

  expect(east.isRiichi).toBe(false);
  expect(east.isDoubleRiichi).toBe(false);
  expect(east.isIppatsu).toBe(false);
  // 東家は和了の点だけを払う（リーチ棒の1000点は出さない）
  const { result } = roundHand;
  const paid = result.kind === "ron" && result.wins[0].points.kind === "ron" ? result.wins[0].points.points : Number.NaN;
  expect(roundHand.players.map((player) => game.scoreBoard.scoreOf(player.person))).toEqual([25000 - paid, 25000 + paid, 25000, 25000]);
  expect(game.kyotaku).toBe(0);
});

test("リーチの宣言牌を捨てた次の手番で暗槓し、国士無双に槍槓されても、リーチは取り消さない（槍槓の牌は捨て牌ではない）", () => {
  const game = new Game(new GameOption(createPersons()), { input: new ScriptedInput() });
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;
  const [east, south] = roundHand.players;
  // 東家は東を捨ててリーチした（河の最後の牌が宣言牌）。南家は 1m 待ちの国士無双
  east.hand = new PlayerHand("1m1m1m2m3m4m5m6m7m8m9m1p1p");
  east.drawTile(new DrawTile("ew"));
  east.declareRiichi(handTile(east.hand, "ew"), false);
  south.hand = new PlayerHand("9m1p9p1s9sewswwwnwwdgdrdrd");

  roundHand.ronEnd(new ChankanRonCommand([south], east, tableTileOf("1m")));

  expect(east.isRiichi).toBe(true);
});
