import { describe, expect, test } from "vitest";
import { seededRandom } from "../src/lib/Random.js";
import { Game } from "../src/models/Game.js";
import type { GameEvent } from "../src/models/GameEvent.js";
import { CheatOption, GameOption } from "../src/models/GameOption.js";
import { PlayerDrawTiles } from "../src/models/PlayerDrawTiles.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { Person } from "../src/models/Person.js";
import type { FourMembers } from "../src/types/MahjongTypes.js";
import { RandomInput } from "./helpers/RandomInput.js";

// 乱数を外から渡す（Random.ts）。同じ種と同じ選択なら、同じ対局になる（選択の記録と再実行の土台）

describe("seededRandom", () => {
  test("同じ種なら同じ列、違う種なら違う列になる", () => {
    const take = (seed: number) => {
      const random = seededRandom(seed);
      return Array.from({ length: 10 }, () => random());
    };

    expect(take(42)).toEqual(take(42));
    expect(take(42)).not.toEqual(take(43));
  });

  // 保存した対局（種と選択の列）を再現するには、種から作る列が変わってはいけない。式を変えたら、ここで気づける
  // 値は mulberry32 の参照実装と同じ（種 42 の最初の値 0.6011037519201636 は、よく知られた値と一致する）
  test("種から作る列は固定（同じ種なら、いつ・どこで動かしても同じ値）", () => {
    const random = seededRandom(42);

    expect([random(), random(), random()]).toEqual([0.6011037519201636, 0.44829055899754167, 0.8524657934904099]);
  });

  test("値は 0 以上 1 未満で、平均はほぼ 0.5", () => {
    const random = seededRandom(1);
    const values = Array.from({ length: 10000 }, () => random());

    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    // 一様分布の平均の標準偏差は約 0.003。±0.02 は約7倍なので、正しい実装が外れることはまずない
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);
  });
});

describe("対局の再現", () => {
  // 同じ人で対局する（出来事には人の id が載る。起家決めで並びが変わるので、並びはコピーして渡す）
  const persons: FourMembers<Person> = [new Person("Aさん"), new Person("Bさん"), new Person("Cさん"), new Person("Dさん")];

  // 東1局を最後まで打ち、流れた出来事を集める。選び方（入力）も乱数で、その種は固定する
  const playFirstHand = async (seed: number): Promise<GameEvent[]> => {
    const game = new Game(new GameOption([...persons]), { input: new RandomInput(seededRandom(7)), random: seededRandom(seed) });
    const events: GameEvent[] = [];
    game.events.subscribeAll((event) => events.push(event));
    game.init();
    game.startRoundHand();
    await game.roundHandLoop();
    return events;
  };

  test("同じ種なら、起家・配牌・ツモ・結果まで、流れる出来事がすべて同じ", async () => {
    const first = await playFirstHand(123);
    const second = await playFirstHand(123);

    expect(first.some((event) => event.type === "round-hand-ended")).toBe(true);
    expect(second).toEqual(first);
  }, 30000);

  test("同じ種なら、起家が同じ（起家決めのサイコロも、渡した乱数で振る）", () => {
    const dealerOf = (seed: number) => {
      const game = new Game(new GameOption([...persons]), { input: new RandomInput(seededRandom(7)), random: seededRandom(seed) });
      game.init();
      return game.players[0].name;
    };

    // サイコロが別の乱数を使っていたら、8つの種のどれかで、まず食い違う（すべて一致するのは 1/4 の8乗）
    for (let seed = 1; seed <= 8; seed++) {
      expect(dealerOf(seed), `seed ${seed}`).toBe(dealerOf(seed));
    }
  });

  test("チート（配牌固定）でも、指定しなかった牌は種で決まる", () => {
    // 東家の配牌だけを指定する。ほかの人の配牌と山は、洗牌した山から積む
    const cheatOption = new CheatOption([
      new PlayerDrawTiles(new PlayerHand("1m2m3m4m5m6m1p2p3p7s8s9sew"), []),
      new PlayerDrawTiles(new PlayerHand(), []),
      new PlayerDrawTiles(new PlayerHand(), []),
      new PlayerDrawTiles(new PlayerHand(), []),
    ]);
    const tilesOf = (seed: number) => {
      const game = new Game(new GameOption([...persons], cheatOption), { input: new RandomInput(seededRandom(7)), random: seededRandom(seed) });
      game.init();
      game.startRoundHand();
      const roundHand = game.currentRoundHand;
      return [...roundHand.players.flatMap((player) => player.hand.tableTiles), ...roundHand.table.walls.flatMap((wall) => wall.tiles)].map((tile) => tile.id);
    };

    expect(tilesOf(5)).toEqual(tilesOf(5));
    expect(tilesOf(5)).not.toEqual(tilesOf(6));
  });

  test("違う種なら、山が変わる（ツモった牌の並びが違う）", async () => {
    const drawn = (events: GameEvent[]) => events.flatMap((event) => (event.type === "tile-drawn" ? [event.tile.id] : []));

    expect(drawn(await playFirstHand(1))).not.toEqual(drawn(await playFirstHand(2)));
  }, 30000);
});
