import { expect, test } from "vitest";
import { DiscardCommand, RonCommand, TsumoCommand } from "../src/models/Command.js";
import { Game } from "../src/models/Game.js";
import { CheatOption, GameOption } from "../src/models/GameOption.js";
import { OtherPlayersTurnResult, PlayerTurnResult } from "../src/models/TurnResult.js";
import { AnKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { Person } from "../src/models/Person.js";
import { PlayerDrawTiles } from "../src/models/PlayerDrawTiles.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile, tableTileOf } from "../src/models/TableTile.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { TsumogiriInput } from "./helpers/TsumogiriInput.js";
import { handTile } from "./helpers/handTile.js";
import { progressText, riversText } from "../src/cli/TableText.js";
import { toEmojiMoji, toTableEmoji, toTableMoji } from "../src/cli/TileText.js";

const createRoundHand = () => {
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const game = new Game(new GameOption(players), { input: new ScriptedInput() });
  game.init();
  game.startRoundHand();

  return game.currentRoundHand;
};

test("ツモ和了の結果なら、局を終えられる（例外が出ない）", () => {
  const roundHand = createRoundHand();
  const [playerA] = roundHand.players;
  // 東の単騎待ちで、東をツモる（門前清自摸和）
  playerA.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew");
  playerA.drawTile(new DrawTile("ew"));

  expect(() => roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(playerA)))).not.toThrow();
});

test("役がないのに和了の結果なら、例外が出る（和了の選択肢は役があるときだけ出るので、起きないはず）", () => {
  const roundHand = createRoundHand();
  const [playerA, playerB] = roundHand.players;
  // 東の単騎待ち。南家なので、東の対子は役にならない
  playerB.hand = new PlayerHand("1m2m3m4m5m6m1p2p3p7s8s9sew");

  expect(() => roundHand.playerWinEnd(new OtherPlayersTurnResult(new RonCommand([playerB], playerA, tableTileOf("ew"))))).toThrow("役がないのに和了した");
});

test("和了の出来事の役には、ドラも数える（副露していなければ手牌の中のドラ）", () => {
  const roundHand = createRoundHand();
  const [playerA] = roundHand.players;
  const [dora] = roundHand.table.kingsWall.doras;
  const won: number[] = [];
  roundHand.events.subscribe("won", (event) => won.push(event.yaku.dora));

  // ドラの単騎待ちで、ドラをツモる（門前清自摸和。ドラは少なくとも2枚）
  // 最初のツモだと天和（役満なのでドラを数えない）になるので、先に1枚捨てておく
  playerA.hand = new PlayerHand(`1m2m3m4m5m6m7m8m9m1p2p3p${dora}`);
  playerA.drawTile(new DrawTile("nw"));
  playerA.discardTile(handTile(playerA.hand, "nw"));
  playerA.drawTile(new DrawTile(dora));
  roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(playerA)));

  expect(won).toEqual([playerA.hand.tiles.filter((tile) => roundHand.table.kingsWall.doras.includes(tile)).length]);
  expect(won[0]).toBeGreaterThanOrEqual(2);
});

test("ツモ牌がないのにツモ和了の結果なら、例外が出る", () => {
  const roundHand = createRoundHand();
  const [playerA] = roundHand.players;

  expect(() => roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(playerA)))).toThrow("ツモ牌がないのにツモ和了した");
});

test("ロン和了の結果なら、局を終えられる（例外が出ない）", () => {
  const roundHand = createRoundHand();
  const [playerA, playerB] = roundHand.players;

  // Bさんが、上家のAさんが捨てた東でロンする（白の刻子があるので役牌）
  playerB.hand = new PlayerHand("1s2s3s4s5s6s7s8s9swdwdwdew");
  expect(() => roundHand.playerWinEnd(new OtherPlayersTurnResult(new RonCommand([playerB], playerA, tableTileOf("ew"))))).not.toThrow();
});

test("和了ではない結果なら、例外が出る", () => {
  const roundHand = createRoundHand();
  const [playerA] = roundHand.players;

  expect(() => roundHand.playerWinEnd(new PlayerTurnResult(new DiscardCommand(playerA, handTile(playerA.hand, "1m"))))).toThrow();
});

test("河は東家から順に4人分を並べ、手番のプレイヤーの行に > を付ける", () => {
  const roundHand = createRoundHand();
  // 誰が東家になるかは対局を始めるたびに変わるので、名前は決め打ちしない
  const [east, south, west, north] = roundHand.players;
  // 種類ではなく卓の牌のまま捨てる（先頭が赤い5でも、書き方を経由せずに済む）
  const tile = east.hand.tableTiles[0];
  east.discardTile(tile);

  const lines = riversText(roundHand).split("\n");

  expect(lines).toHaveLength(5);
  expect(lines[0]).toBe("河");
  expect(lines[1]).toBe(`> 東家 ${east.name}: [${toTableEmoji(tile)} ${toTableMoji(tile)}]`);
  expect(lines[2]).toBe(`  南家 ${south.name}: []`);
  expect(lines[3]).toBe(`  西家 ${west.name}: []`);
  expect(lines[4]).toBe(`  北家 ${north.name}: []`);
});

test("鳴いている人の河の下にだけ、副露の行を足す", () => {
  const roundHand = createRoundHand();
  const [east, south] = roundHand.players;
  // 南家が、対面（北家）から 🀄 をポンし、暗槓もしている
  south.hand.openMentsuList = [new MinKouMentsu("rd", "opposite"), new AnKanMentsu("nw")];

  const lines = riversText(roundHand).split("\n");

  expect(lines).toHaveLength(6);
  expect(lines[1]).toBe(`> 東家 ${east.name}: []`);
  expect(lines[2]).toBe(`  南家 ${south.name}: []`);
  expect(lines[3]).toBe("    副露: ポン 🀄(🀄) 🀄 rd（対面から）  暗槓 🀫 🀃 🀃 🀫 nw");
  expect(lines[4]).toMatch(/^ {2}西家/);
});

test("局の進み具合に、残りの山の枚数とドラを出す", () => {
  const roundHand = createRoundHand();
  const doras = roundHand.table.kingsWall.doras.map((dora) => toEmojiMoji(dora)).join(" ");

  expect(progressText(roundHand)).toBe(`残り：${roundHand.table.restTilesCount}牌 ドラ: ${doras}`);
});

test("全員がツモ切りすると、山が尽きて流局する", async () => {
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const game = new Game(new GameOption(players), { input: new TsumogiriInput() });
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;
  const restTilesCount = roundHand.table.restTilesCount;

  await game.roundHandLoop();

  expect(roundHand.isDraw).toBe(true);
  expect(roundHand.table.restTilesCount).toBe(0);
  // 山の牌を1枚ずつツモって捨てたので、河の牌の合計は最初の山の枚数と同じ
  const discardCount = roundHand.players.reduce((sum, player) => sum + player.discardTiles.length, 0);
  expect(discardCount).toBe(restTilesCount);
  // 手牌は13枚に戻っている
  roundHand.players.forEach((player) => {
    expect(player.hand.tiles).toHaveLength(13);
  });
});

test("東家が1巡目にツモ和了すると、局が終わる", async () => {
  // チートの配牌：起家（東家）は東の単騎待ちのテンパイで、最初のツモが東
  const cheatOption = new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew"), ["ew"]),
    new PlayerDrawTiles(new PlayerHand(), []),
    new PlayerDrawTiles(new PlayerHand(), []),
    new PlayerDrawTiles(new PlayerHand(), []),
  ]);
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const input = new ScriptedInput();
  input.playerActions.push({ kind: "tsumo" });

  const game = new Game(new GameOption(players, cheatOption), { input });
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;
  const [east] = roundHand.players;

  await game.roundHandLoop();

  // 打牌せずに局が終わる（流局ではない）。用意した答えはツモの1つだけで、ほかには何も聞かれていない
  expect(roundHand.isDraw).toBe(false);
  expect(east.discardTiles).toHaveLength(0);
  expect(east.hand.tiles).toHaveLength(14);
  expect(east.hand.drawingTile?.tile).toBe("ew");
  expect(input.isFinished).toBe(true);
});

test("東家の1打目で南家がロン和了すると、局が終わる", async () => {
  // チートの配牌：南家は東の単騎待ちのテンパイ。起家（東家）は最初に東をツモって、それを捨てる
  const cheatOption = new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p"), ["ew"]),
    new PlayerDrawTiles(new PlayerHand("1s2s3s4s5s6s7s8s9swdwdwdew"), []),
    // 西家・北家は東を持たない（東に何もできないので、聞かれない）
    new PlayerDrawTiles(new PlayerHand("1m4m7m2p5p8p3s6s9sswwwnwgd"), []),
    new PlayerDrawTiles(new PlayerHand("2m5m8m3p6p9p1s4s7sswwwnwrd"), []),
  ]);
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const input = new ScriptedInput();

  const game = new Game(new GameOption(players, cheatOption), { input });
  game.init();
  game.startRoundHand();
  const roundHand = game.currentRoundHand;
  const [east, south] = roundHand.players;
  // 鳴く人などは局を作ってから決まるので、答えはここで並べる
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat });

  await game.roundHandLoop();

  // 流局ではなく、東家の1打目で局が終わる。用意した答えはすべて使い、ほかには何も聞かれていない
  expect(roundHand.isDraw).toBe(false);
  expect(east.discardTiles.map((t) => t.tile)).toEqual(["ew"]);
  expect(south.discardTiles).toHaveLength(0);
  expect(input.isFinished).toBe(true);
});

test("リーチした人の和了なら、和了の出来事に裏ドラが載り、裏ドラも数える", () => {
  const roundHand = createRoundHand();
  const [playerA] = roundHand.players;
  const [uraDora] = roundHand.table.kingsWall.uraDoras;
  const won: { uraDoras: readonly string[]; uraDora: number }[] = [];
  roundHand.events.subscribe("won", (event) => won.push({ uraDoras: event.uraDoras, uraDora: event.yaku.uraDora }));

  // 裏ドラの単騎待ちでリーチして、裏ドラをツモる（裏ドラは少なくとも2枚）
  playerA.hand = new PlayerHand(`1m2m3m4m5m6m7s8s9s1p2p3p${uraDora}`);
  playerA.drawTile(new DrawTile("nw"));
  playerA.declareRiichi(handTile(playerA.hand, "nw"), false);
  playerA.drawTile(new DrawTile(uraDora));
  roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(playerA)));

  expect(won).toEqual([{ uraDoras: roundHand.table.kingsWall.uraDoras, uraDora: playerA.hand.tiles.filter((tile) => tile === uraDora).length }]);
  expect(won[0].uraDora).toBeGreaterThanOrEqual(2);
});
