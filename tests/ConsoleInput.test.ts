import { beforeEach, describe, expect, test, vi } from "vitest";
import { select } from "@inquirer/prompts";
import { ConsoleInput, groupPlayerChoices, otherPlayersChoiceLabel, playerChoiceLabel } from "../src/cli/ConsoleInput.js";
import { Game } from "../src/models/Game.js";
import { GameOption } from "../src/models/GameOption.js";
import { Person } from "../src/models/Person.js";
import type { OtherPlayersChoice, PlayerChoice } from "../src/models/PlayerInput.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { parseTableTiles, tableTileOf } from "../src/models/TableTile.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { forceColor, red } from "./helpers/color.js";

// 対話入力の select を差し替える。テストごとに「選ばれた値」を決めて返す
vi.mock("@inquirer/prompts", () => ({ select: vi.fn() }));
const mockedSelect = vi.mocked(select);

const createRoundHand = () => {
  const players: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];
  const input = new ConsoleInput();
  const game = new Game(new GameOption(players), { input });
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
    expect(playerChoiceLabel({ kind: "discard", tile: tableTileOf("1m") })).toBe("🀇 (1m)");
  });

  test("ツモ牌を捨てる選択肢には「ツモ切り」を付ける。赤い5は赤い字", () => {
    const drawn = tableTileOf("1m");

    expect(playerChoiceLabel({ kind: "discard", tile: drawn }, drawn)).toBe("ツモ切り 🀇 (1m)");
    expect(playerChoiceLabel({ kind: "riichi", tile: drawn }, drawn)).toBe("リーチ（ツモ切り） 🀇 (1m)");
    forceColor();
    expect(playerChoiceLabel({ kind: "discard", tile: tableTileOf("0m") }, drawn)).toBe(`${red("🀋")} (${red("5m")})`);
  });

  test("他家の選択肢（1人ずつ聞くので、誰の選択かは付けない）", () => {
    const { roundHand } = createRoundHand();
    const south = roundHand.players[1];

    expect(otherPlayersChoiceLabel({ kind: "nothing" })).toBe("何もしない");
    expect(otherPlayersChoiceLabel({ kind: "ron", seat: south.seat })).toBe("ロン");
    expect(otherPlayersChoiceLabel({ kind: "pon", seat: south.seat, tiles: parseTableTiles("1m1m") })).toBe("ポン 🀇 🀇");
    expect(otherPlayersChoiceLabel({ kind: "daiminkan", seat: south.seat, tiles: parseTableTiles("1m1m1m") })).toBe("カン");
    expect(otherPlayersChoiceLabel({ kind: "chi", seat: south.seat, tiles: parseTableTiles("2m3m") })).toBe("チー 🀈 🀉");
  });

  test("ポン・チーは手牌から出す牌を見せ、赤い5は赤い字にする（赤を使うかで選択肢が分かれる）", () => {
    const { roundHand } = createRoundHand();
    const south = roundHand.players[1];
    forceColor();

    expect(otherPlayersChoiceLabel({ kind: "pon", seat: south.seat, tiles: parseTableTiles("0m5m") })).toBe(`ポン ${red("🀋")} 🀋`);
    expect(otherPlayersChoiceLabel({ kind: "chi", seat: south.seat, tiles: parseTableTiles("4m0m") })).toBe(`チー 🀊 ${red("🀋")}`);
  });
});

describe("ConsoleInput", () => {
  test("他家1人分の一覧をそのままの順でメニューにし、選ばれたものを返す", async () => {
    const { input, roundHand } = createRoundHand();
    const south = roundHand.players[1];
    const choices: OtherPlayersChoice[] = [
      { kind: "nothing" },
      { kind: "ron", seat: south.seat },
      { kind: "pon", seat: south.seat, tiles: parseTableTiles("ewew") },
    ];
    mockedSelect.mockResolvedValue("1");

    const choice = await input.chooseOtherPlayerAction(roundHand, south, tableTileOf("ew"), choices);

    expect(choice).toBe(choices[1]);
    expect(shownNames()).toEqual(["何もしない", "ロン", "ポン 🀀 🀀"]);
  });

  test("他家に聞くときは、捨てられた牌（赤い5なら赤い字）を見せる", async () => {
    forceColor();
    const { input, roundHand } = createRoundHand();
    const south = roundHand.players[1];
    mockedSelect.mockResolvedValue("0");

    await input.chooseOtherPlayerAction(roundHand, south, tableTileOf("0m"), [{ kind: "nothing" }, { kind: "ron", seat: south.seat }]);

    expect(mockedSelect.mock.calls[0][0].message.endsWith(`${red("🀋")} (${red("5m")})に対して、どうしますか`)).toBe(true);
  });

  test("手番の選択も、一覧から選ばれたものを返す", async () => {
    const { input, roundHand } = createRoundHand();
    const roundHandPlayer = roundHand.players[0];
    roundHandPlayer.hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
    const choices: PlayerChoice[] = [{ kind: "tsumo" }, { kind: "discard", tile: roundHandPlayer.hand.tableTiles[0] }];
    mockedSelect.mockResolvedValue("0");

    expect(await input.choosePlayerAction(roundHand, roundHand.players[0], choices)).toBe(choices[0]);
    expect(shownNames()).toEqual(["ツモ", "🀇 (1m)"]);
  });
});

describe("打牌のメニュー", () => {
  test("同じ面（種類と赤）の打牌は1行にまとめ、赤い5とツモ牌は別の行にする", () => {
    // 手牌の 5m・5m・0m と、ツモ牌の 5m
    const [normal1, normal2, redFive, drawn] = parseTableTiles("5m5m0m5m");
    const choices: PlayerChoice[] = [normal1, normal2, redFive, drawn].map((tile) => ({ kind: "discard", tile }));

    const grouped = groupPlayerChoices(choices, drawn);

    expect(grouped).toEqual([choices[0], choices[2], choices[3]]);
    forceColor();
    expect(grouped.map((choice) => playerChoiceLabel(choice, drawn))).toEqual(["🀋 (5m)", `${red("🀋")} (${red("5m")})`, "ツモ切り 🀋 (5m)"]);
  });

  test("リーチと打牌は別にまとめ、ほかの選択肢はそのまま", () => {
    const [a, b] = parseTableTiles("1m1m");
    const choices: PlayerChoice[] = [
      { kind: "tsumo" },
      { kind: "ankan", tile: "9m" },
      { kind: "riichi", tile: a },
      { kind: "riichi", tile: b },
      { kind: "discard", tile: a },
      { kind: "discard", tile: b },
    ];

    expect(groupPlayerChoices(choices, null)).toEqual([choices[0], choices[1], choices[2], choices[4]]);
  });
});
