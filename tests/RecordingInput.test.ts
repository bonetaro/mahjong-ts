import { describe, expect, test, vi } from "vitest";
import { seededRandom } from "../src/lib/Random.js";
import { Game } from "../src/models/Game.js";
import type { GameEvent } from "../src/models/GameEvent.js";
import { GameOption } from "../src/models/GameOption.js";
import { Person } from "../src/models/Person.js";
import type { OtherPlayersChoice, PlayerChoice, PlayerInput } from "../src/models/PlayerInput.js";
import { RecordingInput } from "../src/models/RecordingInput.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { RandomInput } from "./helpers/RandomInput.js";
import { ScriptedInput } from "./helpers/ScriptedInput.js";
import { TsumogiriInput } from "./helpers/TsumogiriInput.js";

// 選択を記録する入力（Decorator）。本物の入力を包み、答えをそのまま返しながら、聞かれた順に記録する

// 同じ人で対局する（出来事には人の id が載る。起家決めで並びが変わるので、並びはコピーして渡す）
const persons: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

describe("記録のしかた", () => {
  const startedRoundHand = (input: PlayerInput) => {
    const game = new Game(new GameOption([...persons]), { input, random: seededRandom(1) });
    game.init();
    game.startRoundHand();
    return game.currentRoundHand;
  };

  test("中身の入力の答えをそのまま返し、問いの種類・席・答えを聞かれた順に記録する", async () => {
    const inner = new ScriptedInput();
    inner.playerActions.push({ kind: "tsumo" });
    inner.otherPlayersActions.push({ kind: "ron", seat: 2 });
    const recording = new RecordingInput(inner);
    const roundHand = startedRoundHand(recording);
    const [east, , west] = roundHand.players;
    const tile = east.hand.tableTiles[0];
    const playerChoices: PlayerChoice[] = [{ kind: "tsumo" }, { kind: "discard", tile }];
    const otherChoices: OtherPlayersChoice[] = [{ kind: "nothing" }, { kind: "ron", seat: 2 }];

    expect(await recording.choosePlayerAction(roundHand, east, playerChoices)).toEqual({ kind: "tsumo" });
    expect(await recording.chooseOtherPlayerAction(roundHand, west, tile, otherChoices)).toEqual({ kind: "ron", seat: 2 });
    expect(recording.answers).toEqual([
      { question: "player-action", seat: 0, answer: { kind: "tsumo" } },
      { question: "other-player-action", seat: 2, answer: { kind: "ron", seat: 2 } },
    ]);
  });

  test("局の間の確認は、中身の入力に任せ、記録しない（答えがない）", async () => {
    const inner = new TsumogiriInput();
    const confirm = vi.spyOn(inner, "confirmNextHand");
    const recording = new RecordingInput(inner);

    await recording.confirmNextHand();

    expect(confirm).toHaveBeenCalledOnce();
    expect(recording.answers).toEqual([]);
  });
});

describe("局を通して記録する", () => {
  // 東1局を最後まで打つ。選び方は乱数（ツモ・ロン・鳴き・カン・リーチも選ぶ）で、種は固定する
  const playFirstHand = async (input: PlayerInput): Promise<GameEvent[]> => {
    const game = new Game(new GameOption([...persons]), { input, random: seededRandom(123) });
    const events: GameEvent[] = [];
    game.events.subscribeAll((event) => events.push(event));
    game.init();
    game.startRoundHand();
    await game.roundHandLoop();
    return events;
  };

  test("聞かれた回数だけ、聞かれた人の席と返した答えを記録する。記録は JSON にして戻しても同じ", async () => {
    // 中身の入力の呼ばれ方を見張る（spyOn は、元の処理をそのまま呼ぶ）
    const inner = new RandomInput(seededRandom(7));
    const playerSpy = vi.spyOn(inner, "choosePlayerAction");
    const otherSpy = vi.spyOn(inner, "chooseOtherPlayerAction");
    const recording = new RecordingInput(inner);

    await playFirstHand(recording);

    const recordedOf = (question: "player-action" | "other-player-action") => recording.answers.filter((answer) => answer.question === question);
    const returned = (results: { value: unknown }[]) => Promise.all(results.map((result) => result.value));
    expect(otherSpy).toHaveBeenCalled();
    expect(recordedOf("player-action").map((answer) => answer.seat)).toEqual(playerSpy.mock.calls.map(([, player]) => player.seat));
    expect(recordedOf("other-player-action").map((answer) => answer.seat)).toEqual(otherSpy.mock.calls.map(([, player]) => player.seat));
    expect(recordedOf("player-action").map((answer) => answer.answer)).toEqual(await returned(playerSpy.mock.results));
    expect(recordedOf("other-player-action").map((answer) => answer.answer)).toEqual(await returned(otherSpy.mock.results));
    expect(JSON.parse(JSON.stringify(recording.answers))).toEqual(recording.answers);
  }, 30000);

  test("包んでも、対局は変わらない（同じ種・同じ選び方なら、流れる出来事が同じ）", async () => {
    const plain = await playFirstHand(new RandomInput(seededRandom(7)));
    const recorded = await playFirstHand(new RecordingInput(new RandomInput(seededRandom(7))));

    expect(recorded).toEqual(plain);
  }, 30000);
});
