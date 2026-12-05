import { expect, test } from "vitest";
import { AnKanMentsu, AnKouMentsu, ChiMentsu, Mentsu, MinKanMentsu, MinKouMentsu, meldFromSnapshot } from "../src/models/Mentsu.js";
import { PlayerHand } from "../src/models/PlayerHand.js";
import { Tile } from "../src/models/Tile.js";

// 鳴いた牌は横向きにする代わりに「( )」で囲む。位置は、上家から → 左端、対面から → 真ん中、下家から → 右端
const e = Tile.toEmoji("1m");

test("上家からポンすると、左端の牌が横向きになる", () => {
  expect(new MinKouMentsu("1m", "toTheLeft").emojiStatus()).toBe(`(${e} ) ${e} ${e}`);
});

test("対面からポンすると、真ん中の牌が横向きになる", () => {
  expect(new MinKouMentsu("1m", "opposite").emojiStatus()).toBe(`${e} (${e} ) ${e}`);
});

test("下家からポンすると、右端の牌が横向きになる", () => {
  expect(new MinKouMentsu("1m", "toTheRight").emojiStatus()).toBe(`${e} ${e} (${e} )`);
});

test("チー面子は、シャンテン数を計算しても牌の順番（鳴いた牌が左端）が変わらない", () => {
  // 3m を 1m2m でチーした手
  const hand = new PlayerHand("1m2m4m5m6m7m8m9m1p2p3p4p5p");
  hand.removeTiles(["1m", "2m"]);
  hand.openMentsuList.push(new ChiMentsu("3m", ["1m", "2m"]));

  hand.calculateShanten();

  expect(hand.openMentsuList[0].tiles).toEqual(["3m", "1m", "2m"]);
});

test("🀄 をポンしたときは、🀄 の後ろにスペースを入れない", () => {
  expect(new MinKouMentsu("rd", "toTheLeft").emojiStatus()).toBe("(🀄) 🀄🀄");
});

// 面子の表示は「種類 絵文字 文字（方向から）」。方向は鳴いた人から見たもの
test("ポンの表示に、種類とどこから鳴いたかを出す", () => {
  expect(new MinKouMentsu("1m", "toTheLeft").status()).toBe(`ポン (${e} ) ${e} ${e} 1m（上家から）`);
  expect(new MinKouMentsu("1m", "opposite").status()).toBe(`ポン ${e} (${e} ) ${e} 1m（対面から）`);
  expect(new MinKouMentsu("1m", "toTheRight").status()).toBe(`ポン ${e} ${e} (${e} ) 1m（下家から）`);
});

test("チーの表示は、いつも上家から", () => {
  expect(new ChiMentsu("3m", ["1m", "2m"]).status()).toBe(`チー (${Tile.toEmoji("3m")} ) ${Tile.toEmoji("1m")} ${Tile.toEmoji("2m")} 3m1m2m（上家から）`);
});

test("明槓は、大明槓と加槓を書き分ける", () => {
  expect(new MinKanMentsu("1m", "opposite").status()).toBe(`大明槓 ${e} (${e} ) ${e} ${e} 1m（対面から）`);
  expect(new MinKanMentsu("1m", "opposite", "kakan").status()).toBe(`加槓 ${e} (${e} ) ${e} ${e} 1m（対面から）`);
});

test("暗槓の表示は、両端を牌の背にし、方向を出さない", () => {
  expect(new AnKanMentsu("1m").status()).toBe(`暗槓 🀫 ${e} ${e} 🀫 1m`);
});

test("面子をデータに写して作り直すと、同じ表示になる", () => {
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
    expect(meldFromSnapshot(snapshot).status()).toBe(mentsu.status());
  });
});

test("暗刻は副露にならないので、データに写せない", () => {
  expect(() => new AnKouMentsu("1m").toSnapshot()).toThrow("暗刻は副露にならない");
});

test("isRunMentsu は、同じ色の連続した数牌3枚のときだけ true", () => {
  expect(Mentsu.isRunMentsu(["3m", "1m", "2m"])).toBe(true);
  expect(Mentsu.isRunMentsu(["1m", "2m", "3p"])).toBe(false); // 色が違う
  expect(Mentsu.isRunMentsu(["ew", "sw", "ww"])).toBe(false); // 字牌
  expect(Mentsu.isRunMentsu(["1m", "2m", "3m", "4m"])).toBe(false); // 4枚
  expect(Mentsu.isRunMentsu(["1m", "2m"])).toBe(false); // 2枚
});

test("isTatsu は、同じ色の数牌2枚で、両面・辺張・嵌張のときだけ true", () => {
  expect(Mentsu.isTatsu(["2m", "3m"])).toBe(true);
  expect(Mentsu.isTatsu(["3m", "1m"])).toBe(true);
  expect(Mentsu.isTatsu(["1m", "1m"])).toBe(false); // 対子
  expect(Mentsu.isTatsu(["1m", "4m"])).toBe(false); // 離れている
  expect(Mentsu.isTatsu(["1m", "2p"])).toBe(false); // 色が違う
  expect(Mentsu.isTatsu(["ew", "sw"])).toBe(false); // 字牌
  expect(Mentsu.isTatsu(["1m", "2m", "3m"])).toBe(false); // 3枚
});
