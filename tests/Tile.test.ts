import { describe, expect, test } from "vitest";
import { Tile } from "../src/models/index.js";

describe("Tile.toMojiArray", () => {
  test("続いている同じ種類の数牌をまとめる", () => {
    const tiles = Tile.parse("1m1m1m1m2m2m3m3m4m4m9m2s4s7p");
    expect(Tile.toMojiArray(tiles)).toBe("11112233449m 24s 7p");
  });

  test("並べ替えないので、離れた同じ種類は別のまとまりになる", () => {
    expect(Tile.toMojiArray(Tile.parse("1m2m3p5m"))).toBe("12m 3p 5m");
  });

  test("字牌は1枚ずつ書く", () => {
    expect(Tile.toMojiArray(Tile.parse("1m2m3mewewrd"))).toBe("123m ew ew rd");
  });

  test("字牌のあとの数牌は新しいまとまりになる", () => {
    expect(Tile.toMojiArray(Tile.parse("1sew2s3s"))).toBe("1s ew 23s");
  });

  test("1枚だけ", () => {
    expect(Tile.toMojiArray(["5p"])).toBe("5p");
  });

  test("空", () => {
    expect(Tile.toMojiArray([])).toBe("");
  });
});

describe("Tile.toEmojiMoji", () => {
  test("絵文字と文字の間にスペースを入れる", () => {
    expect(Tile.toEmojiMoji("4s")).toBe("🀓 (4s)");
  });

  test("🀄 は2マス幅で表示されるので、スペースを入れない", () => {
    expect(Tile.toEmojiMoji("rd")).toBe("🀄(rd)");
  });
});

describe("Tile.joinEmojis", () => {
  test("牌の間に、はみ出し用の半角スペースを入れる", () => {
    expect(Tile.joinEmojis(["🀇", "🀈", "🀉"])).toBe("🀇 🀈 🀉");
  });

  test("🀄 は2マス幅なので、後ろにスペースを入れない", () => {
    expect(Tile.joinEmojis(["🀇", "🀄", "🀅"])).toBe("🀇 🀄🀅");
  });

  test("鳴いた牌の ( ) の中も同じ", () => {
    expect(Tile.joinEmojis([Tile.toCalledEmoji("rd"), Tile.toCalledEmoji("1m")])).toBe("(🀄) (🀇 )");
  });
});

describe("Tile.toSuitsTile", () => {
  test("数牌の数は、文字ではなく数になる", () => {
    // toBe は === で比べるので、文字の "5" では通らない
    expect(new Tile("5m").toSuitsTile().value).toBe(5);
  });

  test("字牌で呼ぶと例外になる", () => {
    expect(() => new Tile("ew").toSuitsTile()).toThrow("数牌ではない");
  });
});

describe("strictNullChecks に合わせた空や null の扱い", () => {
  test("牌の判定は、文字列でなければ落ちずに false を返す", () => {
    expect(Tile.isTile(null)).toBe(false);
    expect(Tile.isTile(undefined)).toBe(false);
    expect(Tile.isTile(1)).toBe(false);
  });

  test("空文字を parse すると、空の配列になる", () => {
    expect(Tile.parse("")).toEqual([]);
  });
});
