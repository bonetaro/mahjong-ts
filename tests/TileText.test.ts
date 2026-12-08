import { describe, expect, test } from "vitest";
import {
  joinEmojis,
  paddingAfter,
  tableTileText,
  toCalledEmoji,
  toEmojiMoji,
  toMojiArray,
  toTableEmoji,
  toTableEmojiArray,
  toTableMojiArray,
} from "../src/cli/TileText.js";
import { parseTableTiles, tableTileOf } from "../src/models/TableTile.js";
import { Tile } from "../src/models/Tile.js";
import { forceColor, red } from "./helpers/color.js";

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
  test("卓の牌は種類の絵文字と文字。赤い5は、色を付けられるなら絵文字と文字の両方を赤い字にする", () => {
    expect(tableTileText(tableTileOf("5m"))).toBe("🀋 (5m)");
    // 色を付けない出力先（ファイル・パイプ）では、普通の5と同じ
    expect(tableTileText(tableTileOf("0m"))).toBe("🀋 (5m)");

    forceColor();
    expect(tableTileText(tableTileOf("0m"))).toBe(`${red("🀋")} (${red("5m")})`);
    expect(tableTileText(tableTileOf("5m"))).toBe("🀋 (5m)");
  });
});

describe("赤い5の色", () => {
  test("並びをまとめて書くときは、赤い5の数字だけを赤い字にする", () => {
    forceColor();
    expect(toTableMojiArray(parseTableTiles("3m4m0m6m0p"))).toBe(`34${red("5")}6m ${red("5")}p`);
    expect(toTableEmojiArray(parseTableTiles("4m0m"))).toBe(`🀊 ${red("🀋")}`);
  });

  test("はみ出し用のスペースは、色の記号を取り除いてから決める", () => {
    forceColor();
    expect(paddingAfter(red("🀄"))).toBe("");
    expect(paddingAfter(red("🀋"))).toBe(" ");
  });

  test("裏向きの牌（暗槓の両端）は、赤い5でも色を付けない", () => {
    forceColor();
    expect(toTableEmoji(tableTileOf("0m"), true)).toBe("🀫");
  });
});
