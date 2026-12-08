import { PlayerDirectionNames } from "../constants.js";
import { Helper } from "../lib/helper.js";
import type { GameRoundHand } from "../models/GameRoundHand.js";
import type { GameRoundHandPlayer } from "../models/GameRoundHandPlayer.js";
import type { MeldSnapshot } from "../models/Mentsu.js";
import type { PlayerHand } from "../models/PlayerHand.js";
import { type DiscardTile, tableTilesFromKinds } from "../models/TableTile.js";
import type { PlayerDirection, 卓牌, 牌 } from "../types/MahjongTypes.js";
import {
  joinEmojis,
  paddingAfter,
  redText,
  toCalledTableEmoji,
  toEmojiMoji,
  toMoji,
  toPaddedTableEmoji,
  toTableEmoji,
  toTableEmojiArray,
  toTableMoji,
  toTableMojiArray,
} from "./TileText.js";

// 卓の上のもの（手牌・副露・河・局の進み具合）を、コンソールに表示する文字にする
// モデルは表示を知らない。ここでモデル（やデータ）を読んで文字にする

// シャンテン数を表示用の文字にする。計算（calculateShanten）は数のまま返し、言葉にするのはここで行う
export const shantenText = (shanten: number): string => {
  if (shanten < 0) return "和了";
  if (shanten === 0) return "テンパイ";
  return `${shanten}シャンテン`;
};

// 手牌の文字表記。ツモ牌があれば " | " で区切る（例: "48m 599p 14566s ww nw nw | 9m"）
// ツモ牌は手牌の最後にある。ポンのあとはツモ牌がない（drawingTile が null）ので区切らない
export const handMojiText = (hand: PlayerHand): string => {
  if (hand.drawingTile === null) {
    return toTableMojiArray(hand.tableTiles);
  }

  return `${toTableMojiArray(hand.tableTiles.slice(0, -1))} | ${toTableMoji(hand.drawingTile.tableTile)}`;
};

// 手牌（絵文字と文字）、副露、シャンテン数
export const handText = (hand: PlayerHand): string => {
  const parts: string[] = [];
  const emojis = toTableEmojiArray(hand.tableTiles);
  parts.push(`[${emojis}${paddingAfter(emojis)}(${handMojiText(hand)})]`);

  if (hand.openMentsuList.length > 0) {
    parts.push(`副露 [${meldsText(hand)}]`);
  }

  parts.push(shantenText(hand.calculateShanten()));

  return parts.join(" ");
};

// 副露（鳴いた面子と暗槓）を並べる。手牌の表示と河の表示の両方で使う
// 例: "ポン 🀄(🀄)🀄 rd（対面から）  暗槓 🀫🀃 🀃 🀫 nw"。面子の間は、1つの面子の中より広く空ける
export const meldsText = (hand: PlayerHand): string => hand.openMentsuList.map((mentsu) => meldText(mentsu.toSnapshot(), mentsu.tableTiles)).join("  ");

// 面子の種類の名前
export const meldKindNames = { pon: "ポン", chi: "チー", daiminkan: "大明槓", kakan: "加槓", ankan: "暗槓" } satisfies Record<MeldSnapshot["kind"], string>;

// 鳴いた方向の表示。方向は鳴いた人から見たもの（例: "（対面から）"）
const fromDirectionText = (direction: PlayerDirection): string => `（${PlayerDirectionNames[direction]}から）`;

// 面子の表示。例: "ポン 🀄(🀄) 🀄 rd（対面から）"、"暗槓 🀫 🀃 🀃 🀫 nw"
// 面子のデータ（MeldSnapshot）から作るので、手牌の表示と出来事（和了）の表示の両方で使える
// tableTiles は面子をつくる卓の牌（鳴いた牌が先）。渡せば赤い5を赤い字にする。データしかなければ、種類から作った（赤でない）牌で表示する
export const meldText = (meld: MeldSnapshot, tableTiles: readonly 卓牌[] = tableTilesFromKinds(meldKinds(meld))): string => {
  // チーは上家からしか鳴けない。暗槓は鳴いていないので、方向を書かない
  const from = meld.kind === "ankan" ? "" : fromDirectionText(meld.kind === "chi" ? "toTheLeft" : meld.from);
  return `${meldKindNames[meld.kind]} ${meldEmojiText(meld, tableTiles)} ${meldMojiText(meld, tableTiles)}${from}`;
};

// 面子の種類の並び（鳴いた牌が先）
const meldKinds = (meld: MeldSnapshot): 牌[] => {
  switch (meld.kind) {
    case "ankan":
    case "daiminkan":
    case "kakan":
      return [meld.tile, meld.tile, meld.tile, meld.tile];
    case "pon":
      return [meld.tile, meld.tile, meld.tile];
    case "chi":
      return [meld.tile, ...meld.tatsu];
    default:
      return Helper.assertNever(meld);
  }
};

// 鳴いた牌（先頭）を、横向きにする位置に置いた並び
const placeCalledTile = (tableTiles: readonly 卓牌[], calledIndex: number): 卓牌[] => {
  const [called, ...rest] = tableTiles;
  return [...rest.slice(0, calledIndex), called, ...rest.slice(calledIndex)];
};

// 面子の絵文字。鳴いた牌は横向きにする代わりに ( ) で囲む
export const meldEmojiText = (meld: MeldSnapshot, tableTiles: readonly 卓牌[] = tableTilesFromKinds(meldKinds(meld))): string => {
  switch (meld.kind) {
    case "ankan": {
      // 両端を裏向きにする。赤い5は見える真ん中に置く（赤でない牌を先にして、両端に回す）
      const sorted = [...tableTiles].sort((a, b) => Number(a.red) - Number(b.red));
      const shown = [sorted[0], sorted[3], sorted[2], sorted[1]];
      return joinEmojis(shown.map((tile, index) => toTableEmoji(tile, index === 0 || index === 3)));
    }
    case "pon": {
      // 横向きにする（鳴いた）牌の位置：上家から → 左端、対面から → 真ん中、下家から → 右端
      // PlayerDirectionList の番号（席の向きの順番）とは意味が違うので、対応表で書く
      const calledIndex = { toTheLeft: 0, opposite: 1, toTheRight: 2, self: -1 }[meld.from];
      return joinEmojis(placeCalledTile(tableTiles, calledIndex).map((tile, index) => (index === calledIndex ? toCalledTableEmoji(tile) : toTableEmoji(tile))));
    }
    case "daiminkan":
    case "kakan": {
      // todo 対面から明槓のときの横向きにする牌の位置を確認
      const calledIndex = { toTheLeft: 0, opposite: 1, toTheRight: 3, self: -1 }[meld.from];
      return joinEmojis(placeCalledTile(tableTiles, calledIndex).map((tile, index) => (index === calledIndex ? toCalledTableEmoji(tile) : toTableEmoji(tile))));
    }
    case "chi":
      // 鳴いた牌が左端（上家から）
      return joinEmojis(tableTiles.map((tile, index) => (index === 0 ? toCalledTableEmoji(tile) : toTableEmoji(tile))));
    default:
      return Helper.assertNever(meld);
  }
};

// 面子の文字。刻子・槓子は1枚分（赤い5を含めば赤い字）、チーは3枚（鳴いた牌が先）
export const meldMojiText = (meld: MeldSnapshot, tableTiles: readonly 卓牌[] = tableTilesFromKinds(meldKinds(meld))): string => {
  if (meld.kind === "chi") {
    return tableTiles.map((tile) => toTableMoji(tile)).join("");
  }
  return tableTiles.some((tile) => tile.red) ? redText(toMoji(meld.tile)) : toMoji(meld.tile);
};

// 河の牌を並べる。リーチの宣言牌は [ ]、鳴かれた牌は ( ) で囲む（両方なら ([ ])）
// 例: "[🀇 🀙 1m 1p]"、リーチの宣言牌があれば "[🀇 [🀙 ] 1m [1p]]"
export const discardsText = (discards: readonly DiscardTile[]): string => {
  const emoji = (discard: DiscardTile) => {
    const inner = discard.reach
      ? `[${toPaddedTableEmoji(discard.tableTile)}]`
      : discard.meld
        ? toPaddedTableEmoji(discard.tableTile)
        : toTableEmoji(discard.tableTile);
    return discard.meld ? `(${inner})` : inner;
  };
  const moji = (discard: DiscardTile) => {
    const inner = discard.reach ? `[${toTableMoji(discard.tableTile)}]` : toTableMoji(discard.tableTile);
    return discard.meld ? `(${inner})` : inner;
  };

  if (discards.length === 0) {
    return "[]";
  }

  const emojis = joinEmojis(discards.map(emoji));
  return `[${emojis}${paddingAfter(emojis)}${discards.map(moji).join(" ")}]`;
};

// 河（1人分）。例: "東家 Aさん: [🀇 🀙 1m 1p]"、リーチしていれば後ろに " リーチ"
export const riverText = (player: GameRoundHandPlayer): string => `${player.fullName}: ${discardsText(player.discardTiles)}${player.isRiichi ? " リーチ" : ""}`;

// 人と手牌。リーチ・フリテンなら後ろに付ける
export const playerText = (player: GameRoundHandPlayer): string =>
  `${player.name}の手牌 ${handText(player.hand)}${player.isRiichi ? " リーチ" : ""}${player.isFuriten ? " フリテン" : ""}`;

// 河（4人分）。東家から順に並べ、手番のプレイヤーの行に ">" を付ける
// 鳴いている人（暗槓を含む）は、その下に副露の行を足す。方向（上家など）は、その行の人から見たもの
export const riversText = (roundHand: GameRoundHand): string => {
  const lines = roundHand.players.flatMap((player) => {
    const river = `${player.id === roundHand.currentPlayer.id ? ">" : " "} ${riverText(player)}`;
    return player.hand.openMentsuList.length > 0 ? [river, `    副露: ${meldsText(player.hand)}`] : [river];
  });
  return ["河", ...lines].join("\n");
};

// 局の進み具合。例: "残り：40牌 ドラ: 🀇 (1m)"
// 巡目は、ポンやチーで手番が飛ぶと意味がなくなるので出さない
export const progressText = (roundHand: GameRoundHand): string => {
  const doras = roundHand.table.kingsWall.doras.map((dora) => toEmojiMoji(dora)).join(" ");
  return `残り：${roundHand.table.restTilesCount}牌 ドラ: ${doras}`;
};
