import { ChiCalculator, KanCalculator, PonCalculator } from "../lib/calculator/MentsuCalculator.js";
import type { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import type { OtherPlayersChoice, PlayerChoice } from "./PlayerInput.js";
import type { 牌 } from "../types/MahjongTypes.js";

// 選べるものを、1つずつ並べた一覧にする（何が選べるかはルールなので、UI ではなくモデルが決める）
// UI は一覧を見せて1つ選んで返すだけ。ゲームの側は、返ってきたものが一覧にあるか（isSameChoice）だけを確かめる

// 手番のプレイヤー（牌をツモったあと）の選択肢。並びは ツモ → 暗槓 → 加槓 → 打牌
export const listPlayerChoices = (player: GameRoundHandPlayer): PlayerChoice[] => {
  const hand = player.hand;
  const choices: PlayerChoice[] = [];

  // ツモ和了。打牌前の手牌全体でシャンテン数が -1 なら和了形（七対子・国士無双も含む）
  // 役の判定はまだないので、形ができていれば和了できる。打牌の選択肢も残すので、見逃すこともできる
  if (hand.calculateShanten() === -1) {
    choices.push({ kind: "tsumo" });
  }

  // 暗槓・加槓。どちらになるかは牌と手牌から決まるので、選択肢の時点で分けておく
  const kanCalculator = new KanCalculator(hand);
  choices.push(...kanCalculator.getAnkanCandidateTiles().map((tile): PlayerChoice => ({ kind: "ankan", tile })));
  choices.push(...kanCalculator.getKakanCandidateTiles().map((tile): PlayerChoice => ({ kind: "kakan", tile })));

  // 打牌
  choices.push(...listDiscardTiles(player).map((tile): PlayerChoice => ({ kind: "discard", tile })));

  return choices;
};

// 捨てられる牌。手牌の並び順に、同じ牌は1つだけ（どれを捨てても同じなので）
// todo 食い替えの禁止（鳴いた直後に、鳴いた牌と同じ牌などを捨てられない）は、ここで絞る
export const listDiscardTiles = (player: GameRoundHandPlayer): 牌[] => [...new Set(player.hand.tiles)];

// 捨てられた牌に対する、他家の選択肢。並びは 何もしない → ロン → ポン → 大明槓 → チー
// ロンは鳴きより優先するので先に並べる。同じ種類の中では、打牌者に近い人（下家 → 対面 → 上家）から並べる
export const listOtherPlayersChoices = (discarder: GameRoundHandPlayer, otherPlayers: GameRoundHandPlayer[], tile: 牌): OtherPlayersChoice[] => {
  // 打牌者から見た席の近さ（下家が1、対面が2、上家が3）
  const distance = (player: GameRoundHandPlayer) => (player.index - discarder.index + 4) % 4;
  const players = [...otherPlayers].sort((a, b) => distance(a) - distance(b));

  const choices: OtherPlayersChoice[] = [{ kind: "nothing" }];

  // ロン。捨て牌を足して和了形になるなら（ツモと同じく、役がなくても和了でき、見逃すこともできる）。フリテンならできない
  choices.push(...players.filter((who) => !who.isFuriten && who.hand.canWinWith(tile)).map((who): OtherPlayersChoice => ({ kind: "ron", who })));

  // ポン
  choices.push(...players.filter((who) => new PonCalculator(who.hand).canPon(tile)).map((who): OtherPlayersChoice => ({ kind: "pon", who })));

  // 大明槓
  choices.push(...players.filter((who) => new KanCalculator(who.hand).canDaiminkan(tile)).map((who): OtherPlayersChoice => ({ kind: "daiminkan", who })));

  // チー。打牌者の下家（打牌者が上家にあたる人）だけができる。塔子ごとに選択肢にする
  players
    .filter((who) => discarder.isLeftPlayerOf(who))
    .forEach((who) => {
      choices.push(...new ChiCalculator(who.hand).chiCandidates(tile).map((tatsu): OtherPlayersChoice => ({ kind: "chi", who, tatsu })));
    });

  return choices;
};

// 2つの選択が同じか。オブジェクトが同じ（===）かではなく、中身で比べる
// テストや、将来の通信（GUI からデータとして送られてくる選択）では、一覧と同じオブジェクトは返ってこないため
export const isSameChoice = (a: PlayerChoice | OtherPlayersChoice, b: PlayerChoice | OtherPlayersChoice): boolean => {
  if (a.kind !== b.kind) return false;
  if ("tile" in a && "tile" in b && a.tile !== b.tile) return false;
  if ("who" in a && "who" in b && a.who.id !== b.who.id) return false;
  if ("tatsu" in a && "tatsu" in b && (a.tatsu[0] !== b.tatsu[0] || a.tatsu[1] !== b.tatsu[1])) return false;
  return true;
};
