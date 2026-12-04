import type { OtherPlayersCommandType, PlayerCommandType, 牌 } from "../types/MahjongTypes.js";
import type { PlayerHand } from "../models/PlayerHand.js";
import { ChiCalculator, KanCalculator, PonCalculator } from "./calculator/MentsuCalculator.js";

export class CommandParser {
  constructor(private readonly hand: PlayerHand) {}

  public parseAsPlayerCommand = (): Map<PlayerCommandType, 牌[]> => {
    const map = new Map<PlayerCommandType, 牌[]>();

    // 牌を捨てる
    map.set("discard", this.hand.tiles);

    const kanCalculator = new KanCalculator(this.hand);

    // 暗槓
    const ankanCandidateTiles = kanCalculator.getAnkanCandidateTiles();
    if (ankanCandidateTiles.length > 0) {
      map.set("kan", ankanCandidateTiles);
    }

    // 加槓
    const kakanCandidateTiles = kanCalculator.getKakanCandidateTiles();
    if (kakanCandidateTiles.length > 0) {
      // has で確かめてから get しても、get の戻り値の型は 牌[] | undefined のまま。get の結果を ?? で確かめる
      const tiles: 牌[] = map.get("kan") ?? [];
      tiles.push(...kakanCandidateTiles);

      map.set("kan", tiles);
    }

    // ツモ和了。打牌前の手牌全体でシャンテン数が -1 なら和了形（七対子・国士無双も含む）
    // 役の判定はまだないので、形ができていれば和了できる。打牌の選択肢も残すので、和了を見逃すこともできる
    // 選ぶ牌はないので、牌の一覧は空にする
    if (this.hand.calculateShanten() === -1) {
      map.set("tsumo", []);
    }

    return map;
  };

  /**
   * @param tile
   * @param leftPlayer tileが上家が捨てた牌として処理するか
   * @param furiten フリテンか（河を知っているプレイヤーの側が判断して渡す。フリテンならロンできない）
   * @returns
   */
  parseAsOtherPlayersCommand = (tile: 牌, leftPlayer: boolean, furiten = false): Map<OtherPlayersCommandType, 牌[][]> => {
    const map = new Map<OtherPlayersCommandType, 牌[][]>();

    // 何もしない。Map は入れた順を保つので、選択肢の先頭に表示される
    map.set("nothing", []);

    // ロン。捨て牌を足して和了形になるなら（ツモと同じく、役がなくても和了でき、見逃すこともできる）。フリテンならできない
    if (!furiten && this.hand.canWinWith(tile)) {
      map.set("ron", [[tile]]);
    }

    // ポン
    if (new PonCalculator(this.hand).canPon(tile)) {
      map.set("pon", [[tile]]);
    }

    // チー
    if (leftPlayer) {
      const candidates = new ChiCalculator(this.hand).chiCandidates(tile);
      if (candidates.length > 0) {
        map.set("chi", candidates);
      }
    }

    // カン（大明槓）
    if (new KanCalculator(this.hand).canDaiminkan(tile)) {
      map.set("kan", [[tile]]);
    }

    return map;
  };
}
