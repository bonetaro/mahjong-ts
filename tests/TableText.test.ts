import { describe, expect, test } from "vitest";
import { discardsText, handMojiText, meldEmojiText, meldsText, meldText } from "../src/cli/TableText.js";
import { toEmoji } from "../src/cli/TileText.js";
import { AnKanMentsu, ChiMentsu, MinKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { DiscardTile, DrawTile, parseTableTiles, tableTileOf } from "../src/models/TableTile.js";
import { forceColor, red } from "./helpers/color.js";

// 鳴いた牌は横向きにする代わりに「( )」で囲む。位置は、上家から → 左端、対面から → 真ん中、下家から → 右端
const e = toEmoji("1m");

test("上家からポンすると、左端の牌が横向きになる", () => {
  expect(meldEmojiText(new MinKouMentsu("1m", "toTheLeft").toSnapshot())).toBe(`(${e} ) ${e} ${e}`);
});

test("対面からポンすると、真ん中の牌が横向きになる", () => {
  expect(meldEmojiText(new MinKouMentsu("1m", "opposite").toSnapshot())).toBe(`${e} (${e} ) ${e}`);
});

test("下家からポンすると、右端の牌が横向きになる", () => {
  expect(meldEmojiText(new MinKouMentsu("1m", "toTheRight").toSnapshot())).toBe(`${e} ${e} (${e} )`);
});

test("🀄 をポンしたときは、🀄 の後ろにスペースを入れない", () => {
  expect(meldEmojiText(new MinKouMentsu("rd", "toTheLeft").toSnapshot())).toBe("(🀄) 🀄🀄");
});

// 面子の表示は「種類 絵文字 文字（方向から）」。方向は鳴いた人から見たもの
test("ポンの表示に、種類とどこから鳴いたかを出す", () => {
  expect(meldText(new MinKouMentsu("1m", "toTheLeft").toSnapshot())).toBe(`ポン (${e} ) ${e} ${e} 1m（上家から）`);
  expect(meldText(new MinKouMentsu("1m", "opposite").toSnapshot())).toBe(`ポン ${e} (${e} ) ${e} 1m（対面から）`);
  expect(meldText(new MinKouMentsu("1m", "toTheRight").toSnapshot())).toBe(`ポン ${e} ${e} (${e} ) 1m（下家から）`);
});

test("チーの表示は、いつも上家から", () => {
  expect(meldText(new ChiMentsu("3m", ["1m", "2m"]).toSnapshot())).toBe(`チー (${toEmoji("3m")} ) ${toEmoji("1m")} ${toEmoji("2m")} 3m1m2m（上家から）`);
});

test("明槓は、大明槓と加槓を書き分ける", () => {
  expect(meldText(new MinKanMentsu("1m", "opposite").toSnapshot())).toBe(`大明槓 ${e} (${e} ) ${e} ${e} 1m（対面から）`);
  expect(meldText(new MinKanMentsu("1m", "opposite", "kakan").toSnapshot())).toBe(`加槓 ${e} (${e} ) ${e} ${e} 1m（対面から）`);
});

test("明槓の横向きにする牌の位置は、上家から → 左端、対面から → 2枚目、下家から → 右端", () => {
  expect(meldEmojiText(new MinKanMentsu("1m", "toTheLeft").toSnapshot())).toBe(`(${e} ) ${e} ${e} ${e}`);
  expect(meldEmojiText(new MinKanMentsu("1m", "opposite").toSnapshot())).toBe(`${e} (${e} ) ${e} ${e}`);
  expect(meldEmojiText(new MinKanMentsu("1m", "toTheRight").toSnapshot())).toBe(`${e} ${e} ${e} (${e} )`);
});

test("暗槓の表示は、両端を牌の背にし、方向を出さない", () => {
  expect(meldText(new AnKanMentsu("1m").toSnapshot())).toBe(`暗槓 🀫 ${e} ${e} 🀫 1m`);
});

test("面子をデータに写し、JSON にして戻しても、同じ表示になる", () => {
  const mentsuList = [
    new AnKanMentsu("nw"),
    new MinKouMentsu("rd", "opposite"),
    new MinKanMentsu("1m", "toTheRight"),
    new MinKanMentsu("1m", "toTheLeft", "kakan"),
    new ChiMentsu("3m", ["1m", "2m"]),
  ];

  mentsuList.forEach((mentsu) => {
    const snapshot = mentsu.toSnapshot();
    // データなので、JSON にして戻しても同じ
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
    expect(meldText(JSON.parse(JSON.stringify(snapshot)))).toBe(meldText(snapshot));
  });
});

describe("赤い5は赤い字にする", () => {
  const five = toEmoji("5m");
  const redFive = red(five);

  test("手牌の文字は、赤い5の数字だけを赤い字にする", () => {
    forceColor();
    expect(handMojiText(new PlayerHand("1m2m3m4m0m6m7m8m9m1p2p3p4p"))).toBe(`1234${red("5")}6789m 1234p`);
  });

  test("ツモ牌の赤い5も赤い字にする", () => {
    forceColor();
    const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
    hand.drawTile(new DrawTile("0p"));
    expect(handMojiText(hand)).toBe(`123456789m 1234p | ${red("5p")}`);
  });

  test("ポンは、赤い5の絵文字と、文字（1枚分）を赤い字にする。鳴いた牌が赤でも赤でなくても", () => {
    forceColor();
    // 鳴いた牌（先頭）が赤い5
    expect(meldText(new MinKouMentsu("5m", "opposite").toSnapshot(), parseTableTiles("0m5m5m"))).toBe(
      `ポン ${five} (${redFive} ) ${five} ${red("5m")}（対面から）`
    );
    // 手牌から出した牌が赤い5
    expect(meldText(new MinKouMentsu("5m", "toTheLeft").toSnapshot(), parseTableTiles("5m0m5m"))).toBe(
      `ポン (${five} ) ${redFive} ${five} ${red("5m")}（上家から）`
    );
  });

  test("チーは、赤い5だけを赤い字にする", () => {
    forceColor();
    expect(meldText(new ChiMentsu("4m", ["5m", "6m"]).toSnapshot(), parseTableTiles("4m0m6m"))).toBe(
      `チー (${toEmoji("4m")} ) ${redFive} ${toEmoji("6m")} 4m${red("5m")}6m（上家から）`
    );
  });

  test("暗槓は、赤い5を見える真ん中に置く（裏向きの両端に回さない）", () => {
    forceColor();
    expect(meldEmojiText(new AnKanMentsu("5m").toSnapshot(), parseTableTiles("0m5m5m5m"))).toBe(`🀫 ${redFive} ${five} 🀫`);
    expect(meldEmojiText(new AnKanMentsu("5m").toSnapshot(), parseTableTiles("5m5m5m0m"))).toBe(`🀫 ${redFive} ${five} 🀫`);
  });

  test("手牌の副露は、面子の卓の牌（赤い5）で表示する", () => {
    forceColor();
    const hand = new PlayerHand("1m2m3m4m5m6m7m8m9m1p2p3p4p");
    hand.openMentsuList = [new MinKouMentsu("5m", "opposite", parseTableTiles("5m0m5m")), new AnKanMentsu("5m", parseTableTiles("5m0m5m5m"))];
    expect(meldsText(hand)).toBe(`ポン ${redFive} (${five} ) ${five} ${red("5m")}（対面から）  暗槓 🀫 ${redFive} ${five} 🀫 ${red("5m")}`);
  });

  test("河の赤い5は、リーチの宣言牌でも鳴かれた牌でも赤い字にする", () => {
    forceColor();
    const discards = [new DiscardTile(tableTileOf("0p"), false, true), new DiscardTile(tableTileOf("0s"), false, false, true)];
    expect(discardsText(discards)).toBe(`[[${red(toEmoji("5p"))} ] (${red(toEmoji("5s"))} ) [${red("5p")}] (${red("5s")})]`);
  });

  test("データしかない面子（出来事の和了など）は、赤でない牌で表示する", () => {
    forceColor();
    expect(meldText(new MinKouMentsu("5m", "opposite").toSnapshot())).toBe(`ポン ${five} (${five} ) ${five} 5m（対面から）`);
  });
});
