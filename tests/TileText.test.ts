import { describe, expect, test } from "vitest";
import { joinEmojis, tableTileText, toCalledEmoji, toEmojiMoji, toMojiArray } from "../src/cli/TileText.js";
import { tableTileOf } from "../src/models/TableTile.js";
import { Tile } from "../src/models/Tile.js";

describe("toMojiArray", () => {
  test("続いている同じ種類の数牌をまとめる", () => {
    const tiles = Tile.parse("1m1m1m1m2m2m3m3m4m4m9m2s4s7p");
    expect(toMojiArray(tiles)).toBe("11112233449m 24s 7p");
  });

  test("並べ替えないので、離れた同じ種類は別のまとまりになる", () => {
    expect(toMojiArray(Tile.parse("1m2m3p5m"))).toBe("12m 3p 5m");
  });

  test("字牌は1枚ずつ書く", () => {
    expect(toMojiArray(Tile.parse("1m2m3mewewrd"))).toBe("123m ew ew rd");
  });

  test("字牌のあとの数牌は新しいまとまりになる", () => {
    expect(toMojiArray(Tile.parse("1sew2s3s"))).toBe("1s ew 23s");
  });

  test("1枚だけ", () => {
    expect(toMojiArray(["5p"])).toBe("5p");
  });

  test("空", () => {
    expect(toMojiArray([])).toBe("");
  });
});

describe("toEmojiMoji", () => {
  test("絵文字と文字の間にスペースを入れる", () => {
    expect(toEmojiMoji("4s")).toBe("🀓 (4s)");
  });

  test("🀄 は2マス幅で表示されるので、スペースを入れない", () => {
    expect(toEmojiMoji("rd")).toBe("🀄(rd)");
  });
});

describe("joinEmojis", () => {
  test("牌の間に、はみ出し用の半角スペースを入れる", () => {
    expect(joinEmojis(["🀇", "🀈", "🀉"])).toBe("🀇 🀈 🀉");
  });

  test("🀄 は2マス幅なので、後ろにスペースを入れない", () => {
    expect(joinEmojis(["🀇", "🀄", "🀅"])).toBe("🀇 🀄🀅");
  });

  test("鳴いた牌の ( ) の中も同じ", () => {
    expect(joinEmojis([toCalledEmoji("rd"), toCalledEmoji("1m")])).toBe("(🀄) (🀇 )");
  });
});

describe("tableTileText", () => {
  test("卓の牌は種類の絵文字と文字。赤い5は「赤」を書き添える", () => {
    expect(tableTileText(tableTileOf("5m"))).toBe("🀋 (5m)");
    expect(tableTileText(tableTileOf("0m"))).toBe("🀋 (5m)赤");
  });
});
