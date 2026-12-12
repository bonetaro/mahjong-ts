import { describe, expect, test } from "vitest";
import { AnKanCommand, ChankanRonCommand, DiscardCommand, KaKanCommand, RiichiCommand, TsumoCommand } from "../src/models/Command.js";
import { Game } from "../src/models/Game.js";
import type { WonYaku } from "../src/models/GameEvent.js";
import { GameOption } from "../src/models/GameOption.js";
import type { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { MinKouMentsu } from "../src/models/Mentsu.js";
import { Person } from "../src/models/Person.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile, tableTileOf } from "../src/models/TableTile.js";
import { PlayerTurnResult } from "../src/models/TurnResult.js";
import type { FourMembers, 牌 } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { handTile } from "./helpers/handTile.js";
import { chiCommand, daiminkanCommand, ponCommand } from "./helpers/meldCommand.js";

// 一発・ダブルリーチ・天和・地和を、局の流れ（コマンドの実行）の中で確かめる

const createPersons = (): FourMembers<Person> => [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

// 配牌を終えた局（手牌はテストで置き換える）
const startRoundHand = () => {
  const game = new Game(new GameOption(createPersons()), { input: new ScriptedInput() });
  game.init();
  game.startRoundHand();
  return game.currentRoundHand;
};

type RoundHand = ReturnType<typeof startRoundHand>;

// 牌をツモって、その牌を捨てる
const drawAndDiscard = (roundHand: RoundHand, player: GameRoundHandPlayer, tile: 牌) => {
  player.drawTile(new DrawTile(tile));
  roundHand.executeCommand(new DiscardCommand(player, handTile(player.hand, tile)));
};

// 牌をツモって、その牌を捨ててリーチする
const drawAndRiichi = (roundHand: RoundHand, player: GameRoundHandPlayer, tile: 牌) => {
  player.drawTile(new DrawTile(tile));
  roundHand.executeCommand(new RiichiCommand(player, handTile(player.hand, tile)));
};

// 和了の出来事の役の名前
const recordWonYaku = (roundHand: RoundHand) => {
  const won: WonYaku[] = [];
  roundHand.events.subscribe("won", (event) => won.push(event.yaku));
  return () => won.flatMap((yaku) => yaku.yaku.map(({ name }) => name));
};

// 南の単騎待ち（門前清自摸和のほかに役がない形）
const tenpaiHand = "1m2m3m4m5m6m7s8s9s1p2p3psw";

describe("ダブルリーチ", () => {
  test("第一巡のリーチはダブルリーチになり、出来事にも載る", () => {
    const roundHand = startRoundHand();
    const [east] = roundHand.players;
    const declared: boolean[] = [];
    roundHand.events.subscribe("riichi-declared", (event) => declared.push(event.double));
    east.hand = new PlayerHand(tenpaiHand);

    drawAndRiichi(roundHand, east, "nw");

    expect(east.isDoubleRiichi).toBe(true);
    expect(declared).toEqual([true]);
  });

  test("自分が一度牌を捨てた後のリーチは、ダブルリーチにならない", () => {
    const roundHand = startRoundHand();
    const [east] = roundHand.players;
    east.hand = new PlayerHand(tenpaiHand);

    drawAndDiscard(roundHand, east, "nw");
    drawAndRiichi(roundHand, east, "nw");

    expect(east.isRiichi).toBe(true);
    expect(east.isDoubleRiichi).toBe(false);
  });

  test("誰かがポンした後は、まだ牌を捨てていない人のリーチもダブルリーチにならない", () => {
    const roundHand = startRoundHand();
    const [east, south, west] = roundHand.players;
    // 東家の捨てた白を、南家がポンする
    south.hand = new PlayerHand("wdwd1m2m3m4m5m6m7m8m9m1p2p");
    drawAndDiscard(roundHand, east, "wd");
    roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "wd"));
    west.hand = new PlayerHand(tenpaiHand);

    drawAndRiichi(roundHand, west, "nw");

    expect(west.isDoubleRiichi).toBe(false);
  });

  test("親が最初に暗槓すると、第一巡は途切れる（リーチはダブルリーチにならず、嶺上牌の和了は天和にならない）", () => {
    const roundHand = startRoundHand();
    const [east] = roundHand.players;
    east.hand = new PlayerHand("1m1m1m1m2m3m4m5m6m7m8m9mew");
    east.drawTile(new DrawTile("ew"));

    roundHand.executeCommand(new AnKanCommand(east, "1m"));

    expect(roundHand.situation.noCallsYet).toBe(false);
    expect(east.isFirstTurn(roundHand.situation)).toBe(false);
  });
});

describe("一発", () => {
  test("リーチすると一発の権利が立ち、他家が牌を捨てても消えず、自分が次に牌を捨てると消える", () => {
    const roundHand = startRoundHand();
    const [east, south] = roundHand.players;
    east.hand = new PlayerHand(tenpaiHand);

    drawAndRiichi(roundHand, east, "nw");
    expect(east.isIppatsu).toBe(true);

    drawAndDiscard(roundHand, south, "nw");
    expect(east.isIppatsu).toBe(true);

    drawAndDiscard(roundHand, east, "nw");
    expect(east.isIppatsu).toBe(false);
    expect(east.isRiichi).toBe(true);
  });

  test("他家がポンすると、一発は消える", () => {
    const roundHand = startRoundHand();
    const [east, south] = roundHand.players;
    east.hand = new PlayerHand(tenpaiHand);
    south.hand = new PlayerHand("nwnw1m2m3m4m5m6m7m8m9m1p2p");

    drawAndRiichi(roundHand, east, "nw");
    roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "nw"));

    expect(east.isIppatsu).toBe(false);
  });

  // 東家がリーチした後、南家・西家が鳴く。どの鳴きでも、第一巡は途切れ、一発は消える
  test.each<[string, (roundHand: RoundHand) => void]>([
    [
      "チー",
      (roundHand) => {
        const [, south, west] = roundHand.players;
        west.hand = new PlayerHand("1p2p1m2m3m4m5m6m7m8m9m1s2s");
        drawAndDiscard(roundHand, south, "3p");
        roundHand.executeCommand(chiCommand(roundHand, west, "3p", ["1p", "2p"]));
      },
    ],
    [
      "大明槓",
      (roundHand) => {
        const [, south] = roundHand.players;
        south.hand = new PlayerHand("nwnwnw1m2m3m4m5m6m7m8m9m1p");
        roundHand.executeCommand(daiminkanCommand(roundHand, south, "toTheLeft", "nw"));
      },
    ],
    [
      "加槓",
      (roundHand) => {
        const [, south] = roundHand.players;
        // 南家は 1m をポンしてある（ポンを実行すると、ポンで途切れてしまうので、副露を直接置く）
        south.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
        south.hand.openMentsuList.push(new MinKouMentsu("1m", "toTheLeft"));
        roundHand.executeCommand(new KaKanCommand(south, "1m"));
      },
    ],
  ])("%sでも、第一巡は途切れ、一発は消える", (_name, call) => {
    const roundHand = startRoundHand();
    const [east] = roundHand.players;
    east.hand = new PlayerHand(tenpaiHand);
    drawAndRiichi(roundHand, east, "nw");
    expect(roundHand.situation.noCallsYet).toBe(true);

    call(roundHand);

    expect(roundHand.situation.noCallsYet).toBe(false);
    expect(east.isIppatsu).toBe(false);
  });

  test("自分が暗槓しても、一発は消える", () => {
    const roundHand = startRoundHand();
    const [east] = roundHand.players;
    east.hand = new PlayerHand("1m1m1m2m3m4m5m6m7m8m9m1p1p");

    drawAndRiichi(roundHand, east, "nw");
    east.drawTile(new DrawTile("1m"));
    roundHand.executeCommand(new AnKanCommand(east, "1m"));

    expect(east.isIppatsu).toBe(false);
  });

  test("一発の権利があるうちに、加槓した牌でロンすると、一発と槍槓が付く（カンは成り立たないので、一発は消えない）", () => {
    const roundHand = startRoundHand();
    const [east, south] = roundHand.players;
    const wonYaku = recordWonYaku(roundHand);
    // 南家は 1m・4m 待ちでリーチする（第一巡なのでダブルリーチ）。東家が 1m を加槓しようとする
    south.hand = new PlayerHand("2m3m4p5p6p7p8p9p2s3s4sewew");
    drawAndDiscard(roundHand, east, "nw");
    drawAndRiichi(roundHand, south, "nw");

    roundHand.ronEnd(new ChankanRonCommand([south], east, tableTileOf("1m")));

    expect(wonYaku()).toEqual(["ダブル立直", "一発", "槍槓"]);
  });
});

describe("天和・地和", () => {
  test("親の最初のツモで和了すると天和", () => {
    const roundHand = startRoundHand();
    const [east] = roundHand.players;
    const wonYaku = recordWonYaku(roundHand);
    east.hand = new PlayerHand(tenpaiHand);
    east.drawTile(new DrawTile("sw"));

    roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(east)));

    expect(wonYaku()).toEqual(["天和"]);
  });

  test("子の最初のツモで和了すると地和（親が先に牌を捨てていてもよい）", () => {
    const roundHand = startRoundHand();
    const [east, south] = roundHand.players;
    const wonYaku = recordWonYaku(roundHand);
    drawAndDiscard(roundHand, east, "nw");
    south.hand = new PlayerHand(tenpaiHand);
    south.drawTile(new DrawTile("sw"));

    roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(south)));

    expect(wonYaku()).toEqual(["地和"]);
  });

  test("誰かがポンした後の最初のツモの和了は、地和にならない", () => {
    const roundHand = startRoundHand();
    const [east, south, west] = roundHand.players;
    const wonYaku = recordWonYaku(roundHand);
    south.hand = new PlayerHand("wdwd1m2m3m4m5m6m7m8m9m1p2p");
    drawAndDiscard(roundHand, east, "wd");
    roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "wd"));
    west.hand = new PlayerHand(tenpaiHand);
    west.drawTile(new DrawTile("sw"));

    roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(west)));

    expect(wonYaku()).toEqual(["門前清自摸和"]);
  });
});
