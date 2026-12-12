import { describe, expect, test } from "vitest";
import { judgeYaku } from "../src/lib/yaku/Yaku.js";
import { Game } from "../src/models/Game.js";
import type { GameEvent } from "../src/models/GameEvent.js";
import { CheatOption, GameOption } from "../src/models/GameOption.js";
import { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { MinKouMentsu } from "../src/models/Mentsu.js";
import { Person } from "../src/models/Person.js";
import { PlayerDrawTiles } from "../src/models/PlayerDrawTiles.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile, parseTableTiles, tableTileOf } from "../src/models/TableTile.js";
import { Turn } from "../src/models/Turn.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { situation } from "./helpers/Situation.js";
import { win } from "./helpers/WinBuilder.js";

// 赤ドラ（赤い5）は1枚1翻。ドラと同じく役ではないので、赤ドラだけでは和了できない。役満では数えない

describe("役の判定は、赤ドラの枚数を翻に足す", () => {
  // 断么九のロン（5p の単騎待ち）
  const tanyao = "2m3m4m5m6m7m2p3p4p6s7s8s5p5p";

  test("赤ドラの枚数だけ翻が増える", () => {
    const base = judgeYaku(win(tanyao));
    const withAka = judgeYaku(win(tanyao, { akaDora: 2 }));

    expect(base?.akaDora).toBe(0);
    expect(withAka?.akaDora).toBe(2);
    expect(withAka?.han).toBe((base?.han ?? 0) + 2);
  });

  test("役がなければ、赤ドラがあっても和了できない", () => {
    expect(judgeYaku(win("1m2m3m5p6p7p2s3s4s9s9s9sewew"))).toBeNull();
    expect(judgeYaku(win("1m2m3m5p6p7p2s3s4s9s9s9sewew", { akaDora: 1 }))).toBeNull();
  });

  test("役満（大三元）では、赤ドラを数えない", () => {
    const result = judgeYaku(win("wdwdwdgdgdgdrdrdrd4m5m6m1p1p", { akaDora: 1 }));

    expect(result).toMatchObject({ yakuman: 1, akaDora: 0, han: 13 });
  });
});

describe("和了の判定（judgeWin）は、手牌・副露・和了牌の赤い5を数える", () => {
  // 南家（席 1）。断么九の 5p 単騎待ち
  const createPlayer = (tiles: string) => new GameRoundHandPlayer(new Person("P1"), 1, new PlayerHand(tiles));

  test("ロンなら、手牌の赤い5と、和了牌（捨てられた牌）の赤い5を数える", () => {
    const player = createPlayer("2m3m4m0m6m7m2p3p4p6s7s8s5p");

    expect(player.judgeWin(tableTileOf("5p"), "ron", situation())?.akaDora).toBe(1);
    expect(player.judgeWin(tableTileOf("0p"), "ron", situation())?.akaDora).toBe(2);
  });

  test("ツモなら、和了牌は手牌に入っているので、二重に数えない", () => {
    const player = createPlayer("2m3m4m0m6m7m2p3p4p6s7s8s5p");
    player.drawTile(new DrawTile("0p"));
    const drawn = player.hand.drawingTile;
    if (drawn === null) throw new Error("ツモ牌がない");

    expect(player.judgeWin(drawn.tableTile, "tsumo", situation())?.akaDora).toBe(2);
  });

  test("副露（ポンした面子）の赤い5も数える", () => {
    const player = createPlayer("2m3m4m6m7m8m2p3p4p5p5s5s5s");
    player.hand.removeTiles(["5s", "5s", "5s"]);
    player.hand.openMentsuList.push(new MinKouMentsu("5s", "opposite", parseTableTiles("0s5s5s")));

    expect(player.judgeWin(tableTileOf("5p"), "ron", situation())?.akaDora).toBe(1);
  });
});

describe("局の中で", () => {
  // 局を作り、東家（手番）の手牌とツモ牌、他家の手牌を決める（西家・北家は萬子を持たないので、萬子に何もできない）
  const setup = (east: string, draw: string, south: string) => {
    const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
    const input = new ScriptedInput();
    const game = new Game(new GameOption(players), { input });
    game.init();
    game.startRoundHand();

    const roundHand = game.currentRoundHand;
    const [eastPlayer, southPlayer, west, north] = roundHand.players;
    eastPlayer.hand = new PlayerHand(east);
    southPlayer.hand = new PlayerHand(south);
    west.hand = new PlayerHand("1s2s3s4s5s6s7s8s9swdwdwdew");
    north.hand = new PlayerHand("1s2s3s4s5s6s7s8s9srdrdrdew");
    eastPlayer.drawTile(new DrawTile(draw as never));

    const won: Extract<GameEvent, { type: "won" }>[] = [];
    roundHand.events.subscribe("won", (event) => won.push(event));

    return { input, roundHand, turn: new Turn(roundHand, input), east: eastPlayer, south: southPlayer, won };
  };

  // 南家は 2m・5m 待ちの平和
  const southWaiting5m = "3m4m4p5p6p7p8p9p2s3s4s5s5s";

  test("赤い5を捨ててロンされたら、和了の出来事の和了牌は捨てた赤い5で、副露の赤い5とともに赤ドラに数える", async () => {
    // 東家が最初に東をツモり、赤い5m を捨てる。南家は赤い5s を含む 5s をポンしていて、2m・5m 待ちの断么九
    const cheatOption = new CheatOption([
      new PlayerDrawTiles(new PlayerHand("1m2m3m4m0m6m7m8m9m1p2p3p4p"), ["ew"]),
      new PlayerDrawTiles(new PlayerHand("3m4m4p5p6p6p7p8p2s2s5s5s5s"), []),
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
    south.hand.removeTiles(["5s", "5s", "5s"]);
    south.hand.openMentsuList.push(new MinKouMentsu("5s", "opposite", parseTableTiles("0s5s5s")));
    const won: Extract<GameEvent, { type: "won" }>[] = [];
    roundHand.events.subscribe("won", (event) => won.push(event));
    input.playerActions.push({ kind: "discard", tile: "0m" });
    input.otherPlayersActions.push({ kind: "ron", seat: south.seat });

    await game.roundHandLoop();

    expect(won[0].tile.red).toBe(true);
    expect(won[0].tile).toEqual(east.discardTiles.at(-1)?.tableTile);
    expect(won[0].melds[0].tableTiles.some((tile) => tile.red)).toBe(true);
    expect(won[0].yaku.akaDora).toBe(2);
  });

  test("加槓に使う牌が赤い5なら、槍槓で奪われるのは赤い5で、赤ドラを数える", async () => {
    // 東家は 5m をポンしていて（赤でない3枚）、手牌に残した赤い5で加槓する
    const { input, roundHand, turn, east, south, won } = setup("0m2m3m4m6m7m8m9m1p2p3p4p5p", "9p", southWaiting5m);
    east.hand.removeTiles(["2m", "3m", "4m"]);
    east.hand.openMentsuList.push(new MinKouMentsu("5m", "toTheLeft"));
    input.playerActions.push({ kind: "kakan", tile: "5m" });
    input.otherPlayersActions.push({ kind: "ron", seat: south.seat });

    const result = await turn.playerTurn();
    expect(result.command).toMatchObject({ kind: "chankan", tile: { kind: "5m", red: true } });

    roundHand.playerWinEnd(result);
    expect(won[0].tile.red).toBe(true);
    expect(won[0].yaku.akaDora).toBe(1);
    expect(won[0].yaku.yaku.map(({ name }) => name)).toContain("槍槓");
  });
});
