import { expect, test } from "vitest";
import { DiscardCommand } from "../src/models/Command.js";
import { Game } from "../src/models/Game.js";
import type { GameEvent } from "../src/models/GameEvent.js";
import { GameOption } from "../src/models/GameOption.js";
import type { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { Person } from "../src/models/Person.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DrawTile } from "../src/models/TableTile.js";
import type { FourMembers, 牌 } from "../src/types/MahjongTypes.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { handTile } from "./helpers/handTile.js";
import { ponCommand } from "./helpers/meldCommand.js";

// 流し満貫：流局のとき、河の牌がすべて么九牌で、どれも鳴かれていない人

const createPersons = (): FourMembers<Person> => [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

// 配牌を終えた局。手牌はテストで置き換える
const setup = () => {
  const game = new Game(new GameOption(createPersons()), { input: new ScriptedInput() });
  game.init();
  game.startRoundHand();

  const roundHand = game.currentRoundHand;
  const events: GameEvent[] = [];
  roundHand.events.subscribeAll((event) => events.push(event));
  return { roundHand, players: roundHand.players, events };
};

type RoundHand = ReturnType<typeof setup>["roundHand"];

// 手番をこの人にして、牌を順にツモって捨てる
const discardAll = (roundHand: RoundHand, player: GameRoundHandPlayer, tiles: 牌[]) => {
  roundHand.setCurrentPlayer(player);
  for (const tile of tiles) {
    player.drawTile(new DrawTile(tile));
    roundHand.executeCommand(new DiscardCommand(player, handTile(player.hand, tile)));
  }
};

test("河の牌がすべて么九牌で、鳴かれていなければ、流し満貫", () => {
  const { roundHand, players } = setup();
  discardAll(roundHand, players[0], ["1m", "9p", "ew", "wd"]);

  expect(players[0].isNagashiMangan).toBe(true);
});

test("么九牌でない牌が1枚でもあれば、流し満貫にならない", () => {
  const { roundHand, players } = setup();
  discardAll(roundHand, players[0], ["1m", "9p", "2s", "wd"]);

  expect(players[0].isNagashiMangan).toBe(false);
});

test("河に牌がなければ、流し満貫にならない", () => {
  const { players } = setup();

  expect(players[0].isNagashiMangan).toBe(false);
});

test("捨てた么九牌が鳴かれたら、流し満貫にならない", () => {
  const { roundHand, players } = setup();
  const [east, south] = players;
  south.hand = new PlayerHand("wdwd1m2m3m4m5m6m7m8m9m1p2p");
  discardAll(roundHand, east, ["1m", "wd"]);

  roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "wd"));

  expect(east.isNagashiMangan).toBe(false);
});

test("自分が鳴いていても、流し満貫になる", () => {
  const { roundHand, players } = setup();
  const [east, south] = players;
  south.hand = new PlayerHand("wdwd1m9m1p9p1s9sewswwwnwrd");
  discardAll(roundHand, east, ["wd"]);
  roundHand.executeCommand(ponCommand(roundHand, south, "toTheLeft", "wd"));

  roundHand.executeCommand(new DiscardCommand(south, handTile(south.hand, "1m")));

  expect(south.isNagashiMangan).toBe(true);
});

test("流局したら、流し満貫の人（何人でも）を結果と出来事に載せる", () => {
  const { roundHand, players, events } = setup();
  const [east, south, west] = players;
  discardAll(roundHand, east, ["1m", "9m"]);
  discardAll(roundHand, south, ["1m", "5m"]);
  discardAll(roundHand, west, ["ew", "rd"]);

  roundHand.drawEnd();

  expect(roundHand.result).toMatchObject({ kind: "exhaustive-draw", nagashi: [0, 2] });
  expect(events.filter((event) => event.type === "exhaustive-draw")).toEqual([{ type: "exhaustive-draw", nagashi: [0, 2] }]);
});
