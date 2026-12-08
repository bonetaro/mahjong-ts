import { expect, test } from "vitest";
import { meldEmojiText, meldText } from "../src/cli/TableText.js";
import { toEmoji } from "../src/cli/TileText.js";
import { AnKanMentsu, ChiMentsu, MinKanMentsu, MinKouMentsu } from "../src/models/Mentsu.js";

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
