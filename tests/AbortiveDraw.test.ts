import { describe, expect, test } from "vitest";
import { listOtherPlayersChoices, listPlayerChoices } from "../src/models/Choices.js";
import { DiscardCommand, RiichiCommand } from "../src/models/Command.js";
import { Game } from "../src/models/Game.js";
import type { GameEvent } from "../src/models/GameEvent.js";
import { GameOption } from "../src/models/GameOption.js";
import { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { AnKanMentsu, ChiMentsu, MinKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { Person } from "../src/models/Person.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile, tableTileOf } from "../src/models/TableTile.js";
import { Turn } from "../src/models/Turn.js";
import type { FourMembers, 牌 } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { situation } from "./helpers/Situation.js";
import { handTile } from "./helpers/handTile.js";
import { choiceTexts } from "./helpers/choiceText.js";

// 途中流局（九種九牌・四風連打・四家立直・四開槓・三家和）と、カンは4回までであること

const createPersons = (): FourMembers<Person> => [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

// 配牌を終えた局。手牌はテストで置き換える（誰も何もできない手にしておく）
const setup = () => {
  const input = new ScriptedInput();
  const game = new Game(new GameOption(createPersons()), { input });
  game.init();
  game.startRoundHand();

  const roundHand = game.currentRoundHand;
  for (const player of roundHand.players) {
    player.hand = new PlayerHand(plainHand);
  }
  const events: GameEvent[] = [];
  roundHand.events.subscribeAll((event) => events.push(event));
  const abortiveDraws = () => events.filter((event) => event.type === "abortive-draw");

  return { input, roundHand, turn: new Turn(roundHand, input), players: roundHand.players, abortiveDraws };
};

type RoundHand = ReturnType<typeof setup>["roundHand"];

// 手番をこの人にして、牌をツモって捨てる（riichi なら、その牌を捨ててリーチする）
const discardBy = (roundHand: RoundHand, player: GameRoundHandPlayer, tile: 牌, riichi = false) => {
  roundHand.setCurrentPlayer(player);
  player.drawTile(new DrawTile(tile));
  roundHand.executeCommand(riichi ? new RiichiCommand(player, handTile(player.hand, tile)) : new DiscardCommand(player, handTile(player.hand, tile)));
};

// どの牌にも反応できない手（ロン・ポン・チー・カンできない。么九牌は8種）
const plainHand = "1m2m3m4m5m6m7m8m9m1p2p3p4p";

// 南の単騎待ち（リーチすれば和了できる）
const tenpaiHand = "1m2m3m4m5m6m7s8s9s1p2p3psw";

describe("九種九牌", () => {
  // 13枚の手牌に1枚ツモったプレイヤー
  const drawnPlayer = (tiles: string, draw: 牌) => {
    const player = new GameRoundHandPlayer(new Person("P0"), 0, new PlayerHand(tiles));
    player.drawTile(new DrawTile(draw));
    return player;
  };
  const firstTurn = situation({ noCallsYet: true });

  test("第一巡で么九牌が9種あれば、選択肢に出る（ツモの次。打牌も選べる）", () => {
    const choices = listPlayerChoices(drawnPlayer("1m9m1p9p1s9sewswww2m3m4m5m", "6m"), firstTurn);

    expect(choices[0]).toEqual({ kind: "nine-terminals" });
    expect(choiceTexts(choices)).toContain("discard 6m");
  });

  test("ツモった牌も数える", () => {
    expect(listPlayerChoices(drawnPlayer("1m9m1p9p1s9sewsw2m3m4m5m6m", "ww"), firstTurn)).toContainEqual({ kind: "nine-terminals" });
  });

  test.each([
    ["么九牌が8種", "1m9m1p9p1s9sewsw7m2m3m4m5m", "6m"],
    ["么九牌は11枚あるが、種類は8種", "1m1m1m9m1p9p1s9sewsw2m3m4m", "5m"],
  ] as const)("%s なら、選択肢に出ない", (_, tiles, draw) => {
    expect(listPlayerChoices(drawnPlayer(tiles, draw), firstTurn)).not.toContainEqual({ kind: "nine-terminals" });
  });

  test("誰かが鳴いた後と、自分が一度牌を捨てた後は、選択肢に出ない", () => {
    expect(listPlayerChoices(drawnPlayer("1m9m1p9p1s9sewswww2m3m4m5m", "6m"), situation({ noCallsYet: false }))).not.toContainEqual({
      kind: "nine-terminals",
    });

    const player = drawnPlayer("1m9m1p9p1s9sewswww2m3m4m5m", "6m");
    player.discardTile(handTile(player.hand, "6m"));
    player.drawTile(new DrawTile("7m"));
    expect(listPlayerChoices(player, firstTurn)).not.toContainEqual({ kind: "nine-terminals" });
  });

  test("選ぶと局が終わり、他家の番には進まない（結果と出来事に、流局にした人と14枚の手牌が載る）", async () => {
    const { input, roundHand, players, abortiveDraws } = setup();
    const [east] = players;
    // 13枚で么九牌が9種あるので、何をツモっても九種九牌になる
    east.hand = new PlayerHand("1m9m1p9p1s9sewswww2m3m4m5m");
    input.playerActions.push({ kind: "nine-terminals" });

    // 他家の答えを用意していないので、他家に聞いたら例外になる。局が終わらなければ、次の人の手番で例外になる
    await roundHand.mainLoop();

    expect(roundHand.result).toEqual({ kind: "abortive-draw", reason: "nine-terminals" });
    expect(roundHand.isDraw).toBe(true);
    expect(abortiveDraws()).toEqual([{ type: "abortive-draw", reason: "nine-terminals", seat: 0, hand: [...east.hand.tiles] }]);
    expect(east.hand.tiles).toHaveLength(14);
    expect(input.isFinished).toBe(true);
  });
});

describe("四風連打", () => {
  test("誰も鳴かずに、4人の最初の打牌が同じ風牌なら、4枚目が通ったときに流局", async () => {
    const { roundHand, turn, players, abortiveDraws } = setup();
    for (const player of players) {
      discardBy(roundHand, player, "ew");
    }

    const result = await turn.otherPlayersTurn(tableTileOf("ew"));

    expect(result.command.kind).toBe("nothing");
    expect(roundHand.result).toEqual({ kind: "abortive-draw", reason: "four-winds" });
    expect(abortiveDraws()).toEqual([{ type: "abortive-draw", reason: "four-winds" }]);
  });

  test.each([
    ["1人だけ違う風牌", ["ew", "ew", "ew", "sw"]],
    ["同じ字牌でも風牌でない", ["wd", "wd", "wd", "wd"]],
  ] as const)("%s なら、流局しない", async (_, tiles) => {
    const { roundHand, turn, players } = setup();
    players.forEach((player, index) => {
      discardBy(roundHand, player, tiles[index]);
    });

    await turn.otherPlayersTurn(tableTileOf(tiles[3]));

    expect(roundHand.isEnded).toBe(false);
  });

  test("誰かが鳴いた後なら、流局しない", async () => {
    const { roundHand, turn, players } = setup();
    roundHand.recordCall();
    for (const player of players) {
      discardBy(roundHand, player, "ew");
    }

    await turn.otherPlayersTurn(tableTileOf("ew"));

    expect(roundHand.isEnded).toBe(false);
  });

  test("2巡目の打牌で4人がそろっても、流局しない", async () => {
    const { roundHand, turn, players } = setup();
    discardBy(roundHand, players[0], "1s");
    for (const player of players) {
      discardBy(roundHand, player, "ew");
    }

    await turn.otherPlayersTurn(tableTileOf("ew"));

    expect(roundHand.isEnded).toBe(false);
  });
});

describe("四家立直", () => {
  // 東・南・西がリーチし（南の単騎待ち）、北が4人目のリーチをする
  const fourRiichi = (northRiichiTile: 牌) => {
    const context = setup();
    const { roundHand, players } = context;
    for (const player of players) {
      player.hand = new PlayerHand(tenpaiHand);
    }
    for (const player of players.slice(0, 3)) {
      discardBy(roundHand, player, "wd", true);
    }
    discardBy(roundHand, players[3], northRiichiTile, true);
    return context;
  };

  test("4人目のリーチの宣言牌が通ったら、流局", async () => {
    const { roundHand, turn, abortiveDraws } = fourRiichi("wd");

    await turn.otherPlayersTurn(tableTileOf("wd"));

    expect(roundHand.result).toEqual({ kind: "abortive-draw", reason: "four-riichi" });
    expect(abortiveDraws()).toEqual([{ type: "abortive-draw", reason: "four-riichi" }]);
  });

  test("3人のリーチでは、流局しない", async () => {
    const { roundHand, turn, players } = setup();
    for (const player of players.slice(0, 3)) {
      player.hand = new PlayerHand(tenpaiHand);
      discardBy(roundHand, player, "wd", true);
    }
    discardBy(roundHand, players[3], "wd");

    await turn.otherPlayersTurn(tableTileOf("wd"));

    expect(roundHand.isEnded).toBe(false);
  });

  test("宣言牌でロンされたら和了が優先し、4人目のリーチは成り立たない", async () => {
    const { input, roundHand, turn, players, abortiveDraws } = fourRiichi("sw");
    const [east, , , north] = players;
    // 東・南・西の3人ともロンできる（聞く順は 東 → 南 → 西）
    input.otherPlayersActions.push({ kind: "ron", seat: east.seat }, { kind: "nothing" }, { kind: "nothing" });

    roundHand.playerWinEnd(await turn.otherPlayersTurn(tableTileOf("sw")));

    expect(roundHand.result).toMatchObject({ kind: "ron", from: north.seat, wins: [{ winner: east.seat }] });
    expect(abortiveDraws()).toEqual([]);
    expect(north.isRiichi).toBe(false);
  });

  test("宣言牌で3人ともロンを選んだら、四家立直ではなく三家和。振り込みではないので、リーチは成り立つ", async () => {
    const { input, roundHand, turn, players, abortiveDraws } = fourRiichi("sw");
    const [east, south, west, north] = players;
    input.otherPlayersActions.push({ kind: "ron", seat: east.seat }, { kind: "ron", seat: south.seat }, { kind: "ron", seat: west.seat });

    await turn.otherPlayersTurn(tableTileOf("sw"));

    expect(roundHand.result).toEqual({ kind: "abortive-draw", reason: "triple-ron" });
    expect(abortiveDraws()).toEqual([{ type: "abortive-draw", reason: "triple-ron" }]);
    expect(north.isRiichi).toBe(true);
  });

  test("宣言牌でロンできる人が見逃したら、流局", async () => {
    const { input, roundHand, turn } = fourRiichi("sw");
    input.otherPlayersActions.push({ kind: "nothing" }, { kind: "nothing" }, { kind: "nothing" });

    await turn.otherPlayersTurn(tableTileOf("sw"));

    expect(roundHand.result).toEqual({ kind: "abortive-draw", reason: "four-riichi" });
    expect(input.isFinished).toBe(true);
  });
});

describe("四開槓", () => {
  // 東が9pを捨てる。西は9pをポンできる手
  const afterKans = (kans: { east: number; south: number }) => {
    const context = setup();
    const { roundHand, players } = context;
    const [east, south, west] = players;
    const kanTiles: 牌[] = ["1s", "2s", "3s", "4s"];
    // カン1回につき、手牌は3枚減る
    east.hand.removeTiles(east.hand.tiles.slice(0, 3 * kans.east));
    south.hand.removeTiles(south.hand.tiles.slice(0, 3 * kans.south));
    east.hand.openMentsuList = kanTiles.slice(0, kans.east).map((tile) => new AnKanMentsu(tile));
    south.hand.openMentsuList = kanTiles.slice(kans.east, kans.east + kans.south).map((tile) => new MinKanMentsu(tile, "toTheLeft"));
    west.hand = new PlayerHand("9p9p1m2m3m4m5m6m7m8m9m1s2s");
    discardBy(roundHand, east, "9p");
    return context;
  };

  test("2人で合計4回カンした後の打牌が通ったら、流局（ポンは選択肢に出ない）", async () => {
    // 他家の答えを用意していないので、ポンが選択肢に出れば聞かれて例外になる
    const { roundHand, turn, abortiveDraws } = afterKans({ east: 3, south: 1 });

    await turn.otherPlayersTurn(tableTileOf("9p"));

    expect(roundHand.result).toEqual({ kind: "abortive-draw", reason: "four-kans" });
    expect(abortiveDraws()).toEqual([{ type: "abortive-draw", reason: "four-kans" }]);
  });

  test("1人で4回カンしたとき（四槓子のテンパイ）は、流局しない（ポンもできる）", async () => {
    const { input, roundHand, turn } = afterKans({ east: 4, south: 0 });
    input.otherPlayersActions.push({ kind: "nothing" });

    await turn.otherPlayersTurn(tableTileOf("9p"));

    expect(roundHand.isEnded).toBe(false);
    expect(input.isFinished).toBe(true);
  });

  test("合計3回なら、流局しない", async () => {
    const { input, roundHand, turn } = afterKans({ east: 2, south: 1 });
    input.otherPlayersActions.push({ kind: "nothing" });

    await turn.otherPlayersTurn(tableTileOf("9p"));

    expect(roundHand.isEnded).toBe(false);
  });

  test("その打牌でロンできる人がいれば、ロンだけを聞き、和了が優先する", async () => {
    const { input, roundHand, turn, players, abortiveDraws } = afterKans({ east: 3, south: 1 });
    const west = players[2];
    // 断么九の単騎待ち（8p）
    west.hand = new PlayerHand("2p3p4p5s6s7s2m3m4m6m7m8m8p");
    discardBy(roundHand, players[0], "8p");
    input.otherPlayersActions.push({ kind: "ron", seat: west.seat });

    roundHand.playerWinEnd(await turn.otherPlayersTurn(tableTileOf("8p")));

    expect(roundHand.result).toMatchObject({ kind: "ron", wins: [{ winner: west.seat }] });
    expect(abortiveDraws()).toEqual([]);
  });

  test("局の状況のカンの数は、暗槓・大明槓・加槓を数え、ポン・チーは数えない", () => {
    const { roundHand, players } = setup();
    const [east, south] = players;
    east.hand.openMentsuList = [new AnKanMentsu("1s"), new MinKouMentsu("2s", "opposite")];
    south.hand.openMentsuList = [new MinKanMentsu("3s", "toTheLeft"), new MinKanMentsu("4s", "toTheLeft", "kakan"), new ChiMentsu("1m", ["2m", "3m"])];

    expect(roundHand.situation.kanCount).toBe(3);
  });
});

describe("カンは4回まで", () => {
  const createPlayer = (index: number, tiles: string) => new GameRoundHandPlayer(new Person(`P${index}`), index, new PlayerHand(tiles));

  test("4回カンした後は、暗槓・加槓が選択肢に出ない", () => {
    const player = createPlayer(0, "1m1m1m2m3m4m5m6m7m8m9mewew");
    player.hand.removeTiles(["ew", "ew"]);
    player.hand.openMentsuList.push(new MinKouMentsu("ew", "opposite"));
    player.drawTile(new DrawTile("1m"));
    player.drawTile(new DrawTile("ew"));
    const kinds = (kanCount: number) => listPlayerChoices(player, situation({ kanCount })).map((choice) => choice.kind);

    expect(kinds(3)).toEqual(expect.arrayContaining(["ankan", "kakan"]));
    expect(kinds(4)).not.toContain("ankan");
    expect(kinds(4)).not.toContain("kakan");
  });

  test("リーチの後も、4回カンした後は暗槓が選択肢に出ない", () => {
    // 8m・9m の双碰待ち。1m を暗槓しても待ちは変わらない
    const player = createPlayer(0, "1m1m1m2p3p4p5s6s7s8m8m9m9m");
    player.drawTile(new DrawTile("nw"));
    player.declareRiichi(handTile(player.hand, "nw"), false);
    player.drawTile(new DrawTile("1m"));

    expect(listPlayerChoices(player, situation({ kanCount: 3 }))).toContainEqual({ kind: "ankan", tile: "1m" });
    expect(listPlayerChoices(player, situation({ kanCount: 4 }))).not.toContainEqual({ kind: "ankan", tile: "1m" });
  });

  test("4回カンした後は、大明槓が選択肢に出ない（ポンは出る）", () => {
    const discarder = createPlayer(0, plainHand);
    const other = createPlayer(1, "9p9p9p1m2m3m4m5m6m7m8m9m1s");
    const kinds = (kanCount: number) =>
      listOtherPlayersChoices(discarder, [other], tableTileOf("9p"), situation({ kanCount }))[0].choices.map((choice) => choice.kind);

    expect(kinds(3)).toEqual(["nothing", "pon", "daiminkan"]);
    expect(kinds(4)).toEqual(["nothing", "pon"]);
  });

  test("途中流局になる打牌には、ロンだけが選択肢に出る", () => {
    const discarder = createPlayer(0, plainHand);
    // 南家：7s をポンできる。西家：一気通貫の 4s・7s 待ちで、7s でロンできる
    const south = createPlayer(1, "7s7s1m2m3m4m5m6m7m8m9m1s2s");
    const west = createPlayer(2, "1p2p3p4p5p6p7p8p9p1s1s5s6s");
    const kinds = (ronOnly: boolean) =>
      listOtherPlayersChoices(discarder, [south, west], tableTileOf("7s"), situation(), ronOnly).map(({ player, choices }) => [
        player.seat,
        choices.map((choice) => choice.kind),
      ]);

    expect(kinds(false)).toEqual([
      [1, ["nothing", "pon"]],
      [2, ["nothing", "ron"]],
    ]);
    expect(kinds(true)).toEqual([[2, ["nothing", "ron"]]]);
  });
});
