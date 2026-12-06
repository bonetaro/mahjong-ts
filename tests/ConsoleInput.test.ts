import { beforeEach, describe, expect, test, vi } from "vitest";
import { select } from "@inquirer/prompts";
import { ConsoleInput, otherPlayersChoiceLabel, playerChoiceLabel } from "../src/cli/ConsoleInput.js";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { Person } from "../src/models/Person.js";
import type { OtherPlayersChoice, PlayerChoice } from "../src/models/PlayerInput.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";

// 対話入力の select を差し替える。テストごとに「選ばれた値」を決めて返す
vi.mock("@inquirer/prompts", () => ({ select: vi.fn() }));
const mockedSelect = vi.mocked(select);

const createRoundHand = () => {
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const input = new ConsoleInput();
  const game = new Game(new GameOption(players), input);
  game.init();
  game.startRoundHand();
  return { input, roundHand: game.currentRoundHand };
};

// select に渡したメニューの表示名
const shownNames = () =>
  mockedSelect.mock.calls[0][0].choices.map((choice) => (choice !== null && typeof choice === "object" && "name" in choice ? choice.name : choice));

beforeEach(() => {
  mockedSelect.mockReset();
});

describe("選択肢の表示名", () => {
  test("手番の選択肢", () => {
    expect(playerChoiceLabel({ kind: "tsumo" })).toBe("ツモ");
    expect(playerChoiceLabel({ kind: "nine-terminals" })).toBe("九種九牌（流局）");
    expect(playerChoiceLabel({ kind: "ankan", tile: "1m" })).toBe("暗槓 🀇 (1m)");
    expect(playerChoiceLabel({ kind: "kakan", tile: "1m" })).toBe("加槓 🀇 (1m)");
    expect(playerChoiceLabel({ kind: "discard", tile: "1m" })).toBe("🀇 (1m)");
  });

  test("他家の選択肢（1人ずつ聞くので、誰の選択かは付けない）", () => {
    const { roundHand } = createRoundHand();
    const south = roundHand.players[1];

    expect(otherPlayersChoiceLabel({ kind: "nothing" })).toBe("何もしない");
    expect(otherPlayersChoiceLabel({ kind: "ron", who: south })).toBe("ロン");
    expect(otherPlayersChoiceLabel({ kind: "pon", who: south })).toBe("ポン");
    expect(otherPlayersChoiceLabel({ kind: "daiminkan", who: south })).toBe("カン");
    expect(otherPlayersChoiceLabel({ kind: "chi", who: south, tatsu: ["2m", "3m"] })).toBe("チー 🀈 🀉");
  });
});

describe("ConsoleInput", () => {
  test("他家1人分の一覧をそのままの順でメニューにし、選ばれたものを返す", async () => {
    const { input, roundHand } = createRoundHand();
    const south = roundHand.players[1];
    const choices: OtherPlayersChoice[] = [{ kind: "nothing" }, { kind: "ron", who: south }, { kind: "pon", who: south }];
    mockedSelect.mockResolvedValue("1");

    const choice = await input.chooseOtherPlayerAction(roundHand, south, "ew", choices);

    expect(choice).toBe(choices[1]);
    expect(shownNames()).toEqual(["何もしない", "ロン", "ポン"]);
  });

  test("手番の選択も、一覧から選ばれたものを返す", async () => {
    const { input, roundHand } = createRoundHand();
    const choices: PlayerChoice[] = [{ kind: "tsumo" }, { kind: "discard", tile: "1m" }];
    mockedSelect.mockResolvedValue("0");

    expect(await input.choosePlayerAction(roundHand, roundHand.players[0], choices)).toBe(choices[0]);
    expect(shownNames()).toEqual(["ツモ", "🀇 (1m)"]);
  });
});
