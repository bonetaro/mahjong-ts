import { describe, expect, test } from "vitest";
import { AnKanCommand, DiscardCommand, RonCommand, TsumoCommand } from "../src/models/Command.js";
import { Game } from "../src/models/Game.js";
import type { GameEvent } from "../src/models/GameEvent.js";
import { GameOption } from "../src/models/GameOption.js";
import type { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { AnKanMentsu, type IMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { Person } from "../src/models/Person.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile, tableTileOf } from "../src/models/TableTile.js";
import { OtherPlayersTurnResult, PlayerTurnResult } from "../src/models/TurnResult.js";
import type { FourMembers, 牌 } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { handTile } from "./helpers/handTile.js";
import { daiminkanCommand, ponCommand } from "./helpers/meldCommand.js";

// 包：大三元・大四喜を確定させる牌（三元牌の3つ目・風牌の4つ目）を鳴かせた人

const createPersons = (): FourMembers<Person> => [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

// 配牌を終えた局。包になったときの出来事を集める
const setup = () => {
  const game = new Game(new GameOption(createPersons()), { input: new ScriptedInput() });
  game.init();
  game.startRoundHand();

  const roundHand = game.currentRoundHand;
  const events: GameEvent[] = [];
  roundHand.events.subscribeAll((event) => events.push(event));
  const paoEvents = () => events.filter((event) => event.type === "pao-established");
  return { roundHand, players: roundHand.players, events, paoEvents };
};

type RoundHand = ReturnType<typeof setup>["roundHand"];

// 13枚の手牌から、副露にした分（1つにつき3枚）を除き、副露を置く
const handWithMelds = (tiles: string, melds: IMentsu[], removed: 牌[]) => {
  const hand = new PlayerHand(tiles);
  hand.removeTiles(removed);
  hand.openMentsuList = melds;
  return hand;
};

// 東家が牌を捨てる
const discardByEast = (roundHand: RoundHand, east: GameRoundHandPlayer, tile: 牌) => {
  roundHand.setCurrentPlayer(east);
  east.drawTile(new DrawTile(tile));
  roundHand.executeCommand(new DiscardCommand(east, handTile(east.hand, tile)));
};

// 南家：白・發をポンしていて、中の対子を持つ（中をポンすれば大三元が確定する）
const twoDragonsHand = () =>
  handWithMelds("rdrd1m1m2m3m4mwdwdwdgdgdgd", [new MinKouMentsu("wd", "toTheLeft"), new MinKouMentsu("gd", "opposite")], ["wd", "wd", "wd", "gd", "gd", "gd"]);

describe("包になるとき", () => {
  test("三元牌の3つ目をポンさせた人が包になる（出来事も流れる）", () => {
    const { roundHand, players, paoEvents } = setup();
    const [east, south] = players;
    south.hand = twoDragonsHand();
    discardByEast(roundHand, east, "rd");

    roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "rd"));

    expect(south.paoSeat).toBe(east.seat);
    expect(paoEvents()).toEqual([{ type: "pao-established", seat: south.seat, pao: east.seat, yaku: "大三元" }]);
  });

  test("三元牌の3つ目を大明槓させた人も包になる", () => {
    const { roundHand, players } = setup();
    const [east, south] = players;
    south.hand = handWithMelds(
      "rdrdrd1m2m3m4mwdwdwdgdgdgd",
      [new MinKouMentsu("wd", "toTheLeft"), new MinKouMentsu("gd", "opposite")],
      ["wd", "wd", "wd", "gd", "gd", "gd"]
    );
    discardByEast(roundHand, east, "rd");

    roundHand.executeCommand(daiminkanCommand(roundHand, south, "toTheLeft", "rd"));

    expect(south.paoSeat).toBe(east.seat);
  });

  test("暗槓した三元牌も数える（暗槓2つのあとの3つ目のポン）", () => {
    const { roundHand, players } = setup();
    const [east, south] = players;
    south.hand = handWithMelds("rdrd1m1m2m3m4mwdwdwdgdgdgd", [new AnKanMentsu("wd"), new AnKanMentsu("gd")], ["wd", "wd", "wd", "gd", "gd", "gd"]);
    discardByEast(roundHand, east, "rd");

    roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "rd"));

    expect(south.paoSeat).toBe(east.seat);
  });

  test("風牌の4つ目をポンさせた人が包になる（大四喜）", () => {
    const { roundHand, players, paoEvents } = setup();
    const [east, south] = players;
    south.hand = handWithMelds(
      "nwnw1m2mewewewswswswwwwwww",
      [new MinKouMentsu("ew", "toTheLeft"), new MinKouMentsu("sw", "opposite"), new MinKouMentsu("ww", "toTheRight")],
      ["ew", "ew", "ew", "sw", "sw", "sw", "ww", "ww", "ww"]
    );
    discardByEast(roundHand, east, "nw");

    roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "nw"));

    expect(paoEvents()).toEqual([{ type: "pao-established", seat: south.seat, pao: east.seat, yaku: "大四喜" }]);
  });
});

describe("包にならないとき", () => {
  test("三元牌の2つ目のポンでは、包にならない", () => {
    const { roundHand, players, paoEvents } = setup();
    const [east, south] = players;
    south.hand = handWithMelds("gdgd1m1m2m3m4m5m6m7mwdwdwd", [new MinKouMentsu("wd", "toTheLeft")], ["wd", "wd", "wd"]);
    discardByEast(roundHand, east, "gd");

    roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "gd"));

    expect(south.paoSeat).toBeNull();
    expect(paoEvents()).toEqual([]);
  });

  test("風牌の3つ目のポン（小四喜まで）では、包にならない", () => {
    const { roundHand, players } = setup();
    const [east, south] = players;
    south.hand = handWithMelds(
      "wwww1m2m3m4m5mewewewswswsw",
      [new MinKouMentsu("ew", "toTheLeft"), new MinKouMentsu("sw", "opposite")],
      ["ew", "ew", "ew", "sw", "sw", "sw"]
    );
    discardByEast(roundHand, east, "ww");

    roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "ww"));

    expect(south.paoSeat).toBeNull();
  });

  test("三元牌の3つ目を暗槓しても、誰の捨て牌でもないので包にならない", () => {
    const { roundHand, players, paoEvents } = setup();
    const [, south] = players;
    south.hand = handWithMelds(
      "rdrdrd1m2m3m4mwdwdwdgdgdgd",
      [new MinKouMentsu("wd", "toTheLeft"), new MinKouMentsu("gd", "opposite")],
      ["wd", "wd", "wd", "gd", "gd", "gd"]
    );
    south.drawTile(new DrawTile("rd"));

    roundHand.executeCommand(new AnKanCommand(south, "rd"));

    expect(south.paoSeat).toBeNull();
    expect(paoEvents()).toEqual([]);
  });

  // 鳴いた牌が三元牌かを見るのは、このとき（暗槓で三元牌が3つそろった後の、ほかの牌のポン）のため
  // 風牌は、刻子が4つそろうと手牌が1枚になり、その後はポンできないので、同じことは起きない
  test("三元牌の3つ目を暗槓した後に、ほかの牌をポンしても、包にならない", () => {
    const { roundHand, players } = setup();
    const [, south, west] = players;
    south.hand = handWithMelds(
      "1m1m2m3mrdrdrdwdwdwdgdgdgd",
      [new MinKouMentsu("wd", "toTheLeft"), new MinKouMentsu("gd", "opposite"), new AnKanMentsu("rd")],
      ["wd", "wd", "wd", "gd", "gd", "gd", "rd", "rd", "rd"]
    );
    roundHand.setCurrentPlayer(west);
    west.drawTile(new DrawTile("1m"));
    roundHand.executeCommand(new DiscardCommand(west, handTile(west.hand, "1m")));

    roundHand.executeCommand(ponCommand(roundHand, south, "toTheRight", "1m"));

    expect(south.paoSeat).toBeNull();
  });
});

describe("和了の結果と出来事", () => {
  // 南家が東家から中をポンして大三元を確定させ、2m3m を残して 1m・4m 待ちにする
  const daisangen = () => {
    const context = setup();
    const { roundHand, players } = context;
    const [east, south] = players;
    south.hand = twoDragonsHand();
    discardByEast(roundHand, east, "rd");
    roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "rd"));
    roundHand.executeCommand(new DiscardCommand(south, handTile(south.hand, "4m")));
    return context;
  };

  test("ツモ和了の結果と出来事に、包の人が載る", () => {
    const { roundHand, players, events } = daisangen();
    const [east, south] = players;
    south.drawTile(new DrawTile("4m"));

    roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(south)));

    expect(roundHand.result).toMatchObject({ kind: "tsumo", winner: south.seat, pao: east.seat });
    expect(events.find((event) => event.type === "won")).toMatchObject({ pao: east.seat });
  });

  test("ロン和了の結果にも、包の人が載る", () => {
    const { roundHand, players } = daisangen();
    const [east, south, west] = players;
    roundHand.setCurrentPlayer(west);
    west.drawTile(new DrawTile("1m"));
    roundHand.executeCommand(new DiscardCommand(west, handTile(west.hand, "1m")));

    roundHand.playerWinEnd(new OtherPlayersTurnResult(new RonCommand([south], west, tableTileOf("1m"))));

    expect(roundHand.result).toMatchObject({ kind: "ron", from: west.seat, wins: [{ winner: south.seat, pao: east.seat }] });
  });

  test("包がなければ、結果と出来事の包は null", () => {
    const { roundHand, players, events } = setup();
    const [east] = players;
    east.hand = new PlayerHand("1m2m3m4m5m6m7s8s9s1p2p3psw");
    discardByEast(roundHand, east, "nw");
    east.drawTile(new DrawTile("sw"));

    roundHand.playerWinEnd(new PlayerTurnResult(new TsumoCommand(east)));

    expect(roundHand.result).toMatchObject({ kind: "tsumo", pao: null });
    expect(events.find((event) => event.type === "won")).toMatchObject({ pao: null });
  });
});
