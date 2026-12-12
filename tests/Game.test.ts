import { expect, test } from "vitest";
import { CheatOption, GameOption } from "../src/models/GameOption.js";
import { Game } from "../src/models/Game.js";
import { Person } from "../src/models/Person.js";
import { PlayerDrawTiles } from "../src/models/PlayerDrawTiles.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { kindsOf } from "../src/models/TableTile.js";
import { Tile } from "../src/models/Tile.js";
import type { FourMembers, 牌 } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { TsumogiriInput } from "./helpers/TsumogiriInput.js";

const players = [new Person("player1"), new Person("player2"), new Person("player3"), new Person("player4")];
const option = new GameOption(players as FourMembers<Person>);

const game = new Game(option, { input: new ScriptedInput() });
game.init();
game.startRoundHand();

const allTilesCount = 136;
const dealedTiles = 13 * 4;
const deadWallTiles = 7 * 2;

test(`tiles is ${allTilesCount - dealedTiles - deadWallTiles} after game started.`, () => {
  expect(game.currentRoundHand.table.restTilesCount).toBe(allTilesCount - dealedTiles - deadWallTiles);
});

// チート（配牌固定）モード

const createCheatOption = () =>
  new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m1m1m1m9m2m3m1p3m4m4m2s4s"), ["2m"]),
    new PlayerDrawTiles(new PlayerHand(), ["1s"]),
    new PlayerDrawTiles(new PlayerHand(), []),
    new PlayerDrawTiles(new PlayerHand(), []),
  ]);

const sorted = (tiles: readonly 牌[]) => Tile.sortTiles(tiles);

test("チートの配牌になるのは最初の局だけで、2局目は通常の配牌になる", async () => {
  const cheatOption = createCheatOption();
  const cheatHand = sorted(cheatOption.playerDrawTilesList[0].hand.tiles);

  const cheatGame = new Game(new GameOption(players as FourMembers<Person>, cheatOption), { input: new ScriptedInput() });
  cheatGame.init();
  cheatGame.startRoundHand();
  expect(sorted(cheatGame.currentRoundHand.players[0].hand.tiles)).toEqual(cheatHand);

  // 2局目（局を終えずに nextRoundHand は呼べないので、局を直接作る）
  cheatGame.createRoundHand();
  cheatGame.startRoundHand();
  expect(sorted(cheatGame.currentRoundHand.players[0].hand.tiles)).not.toEqual(cheatHand);
});

test("チートの山を作っても、設定（PlayerDrawTiles）の中身は書き換わらない", () => {
  const cheatOption = createCheatOption();

  const cheatGame = new Game(new GameOption(players as FourMembers<Person>, cheatOption), { input: new ScriptedInput() });
  cheatGame.init();

  const [first, second, third] = cheatOption.playerDrawTilesList;
  expect(first.hand.tiles).toHaveLength(13);
  expect(kindsOf(first.drawTiles)).toEqual(["2m"]);
  expect(kindsOf(second.drawTiles)).toEqual(["1s"]);
  expect(third.hand.tiles).toHaveLength(0);
  expect(third.drawTiles).toHaveLength(0);
});

// 局の終わり方：精算して、連荘か親が移るかを決め、次の局を作る

const createPersons = (): FourMembers<Person> => [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

test("親がツモ和了すると連荘し、同じ親で「東1局 1本場」になる", async () => {
  // 東家は東の単騎待ちのテンパイで、最初のツモが東
  const cheatOption = new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew"), ["ew"]),
    new PlayerDrawTiles(new PlayerHand(), []),
    new PlayerDrawTiles(new PlayerHand(), []),
    new PlayerDrawTiles(new PlayerHand(), []),
  ]);
  const input = new ScriptedInput();
  input.playerActions.push({ kind: "tsumo" });
  const game = new Game(new GameOption(createPersons(), cheatOption), { input });
  game.init();
  game.startRoundHand();
  const dealer = game.currentRoundHand.players[0].person;

  await game.roundHandLoop();
  expect(await game.nextRoundHand()).toBe(true);

  expect(game.honba).toBe(1);
  expect(game.roundHandName).toBe("東1局 1本場");
  expect(game.currentRoundHand.players[0].person).toBe(dealer);
});

test("子がロン和了すると親が移り、本場は0のまま「東2局」になる", async () => {
  // 南家は東の単騎待ちのテンパイ。東家が最初に東をツモって捨てる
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
  const [, south] = game.currentRoundHand.players;
  input.playerActions.push({ kind: "discard", tile: "ew" });
  input.otherPlayersActions.push({ kind: "ron", seat: south.seat });

  await game.roundHandLoop();
  expect(await game.nextRoundHand()).toBe(true);

  expect(game.honba).toBe(0);
  expect(game.roundHandName).toBe("東2局");
  // 南家だった人が、次の局の親（東家）になる
  expect(game.currentRoundHand.players[0].person).toBe(south.person);
});

test("流局で親だけがテンパイなら、ノーテン罰符を受け取って連荘する", async () => {
  // 東家だけがテンパイ（東の単騎待ち）。ほかの3人はばらばらでノーテン。全員がツモ切りするので、手牌は最後まで変わらない
  const cheatOption = new CheatOption([
    new PlayerDrawTiles(new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3pew"), []),
    new PlayerDrawTiles(new PlayerHand("2s5s8s3p6p9p1m4m7mswwwnwwd"), []),
    new PlayerDrawTiles(new PlayerHand("1s4s7s2p5p8p3m6m9mewswgdrd"), []),
    new PlayerDrawTiles(new PlayerHand("3s6s9s1p4p7p2m5m8mwwnwwdgd"), []),
  ]);
  const game = new Game(new GameOption(createPersons(), cheatOption), { input: new TsumogiriInput() });
  game.init();
  game.startRoundHand();
  const persons = game.currentRoundHand.players.map((player) => player.person);

  await game.roundHandLoop();

  expect(game.currentRoundHand.result).toEqual({ kind: "exhaustive-draw", tenpai: [0], nagashi: [] });
  expect(persons.map((person) => game.scoreBoard.scoreOf(person))).toEqual([28000, 24000, 24000, 24000]);

  expect(await game.nextRoundHand()).toBe(true);
  expect(game.roundHandName).toBe("東1局 1本場");
}, 30000); // 局を流局まで打つので時間がかかる（並べて流すと既定の5秒を超えることがある）

test("半荘は南4局で親が移ったら終わり、最後に順位が流れる（点の合計は変わらない）", async () => {
  const game = new Game(new GameOption(createPersons()), { input: new TsumogiriInput() });
  const names: string[] = [];
  // 局の名前と、そのときの場風
  const winds: string[] = [];
  game.events.subscribe("round-hand-started", (event) => {
    names.push(event.name);
    winds.push(game.currentRoundHand.roundWind);
  });
  const rankings: number[][] = [];
  game.events.subscribe("game-ended", (event) => rankings.push(event.ranking.map((player) => player.score)));

  // 親が移らない不具合があると終わらないので、局の数に上限を設ける（ツモ切りでは手牌が変わらず、連荘はまれ）
  const maxHands = 30;
  game.init();
  do {
    if (names.length >= maxHands) {
      throw new Error(`${maxHands}局を超えても半荘が終わらない`);
    }
    game.startRoundHand();
    await game.roundHandLoop();
  } while (await game.nextRoundHand());
  game.end();

  expect(game.isOver).toBe(true);
  expect(names[0]).toBe("東1局");
  expect(names.at(-1)).toMatch(/^南4局/);
  // 場風は、東場なら東、南場なら南
  expect(names.map((name, index) => [name[0], winds[index]])).toEqual(names.map((name) => [name[0], name[0] === "東" ? "ew" : "sw"]));
  expect(rankings).toHaveLength(1);
  expect(rankings[0].reduce((a, b) => a + b, 0)).toBe(100000);
}, 60000);

test("局が終わる前に次の局へ進もうとすると、例外になる", async () => {
  const game = new Game(new GameOption(createPersons()), { input: new ScriptedInput() });
  game.init();
  game.startRoundHand();

  await expect(game.nextRoundHand()).rejects.toThrow("局が終わる前に");
});
