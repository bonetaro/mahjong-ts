import { CheatTable, GameTable } from "../models/GameTable.js";
import { PlayerHand } from "../models/PlayerHand.js";
import { PlayerDrawTiles } from "../models/PlayerDrawTiles.js";
import { notationOf, sortTableTiles } from "../models/TableTile.js";
import type { FourMembers, 卓牌 } from "../types/MahjongTypes.js";
import { CustomError } from "./CustomError.js";
import { Validator } from "./Validator.js";
import type { Random } from "./Random.js";

export class CheatTableBuilder {
  public _baseCheatTable: CheatTable;
  public _playerDrawTilesList: FourMembers<PlayerDrawTiles>;

  // 指定しなかった牌は、洗牌した山から順に積む。その洗牌の乱数を受け取る
  constructor(random: Random) {
    this._baseCheatTable = new CheatTable(GameTable.shuffled(random).washedTiles);

    if (!Validator.isValidAllTiles(this._baseCheatTable.washedTiles)) {
      throw new CustomError(this._baseCheatTable);
    }

    this._playerDrawTilesList = [new PlayerDrawTiles(), new PlayerDrawTiles(), new PlayerDrawTiles(), new PlayerDrawTiles()];
  }

  build(): CheatTable {
    const playerDrawTilesList = this._playerDrawTilesList.map((item: PlayerDrawTiles, index: number) => this.fillPlayerDrawTiles(item, index > 1));

    if (!Validator.isValidPlayerDrawTilesList(playerDrawTilesList, this._baseCheatTable.washedTiles)) {
      throw new CustomError(playerDrawTilesList);
    }

    // ここでthis._baseCheatTableが残り14枚（王牌分）になっているはず
    if (this._baseCheatTable.washedTiles.length !== 14) {
      throw new CustomError(this._baseCheatTable.washedTiles);
    }

    const kingsTiles = this._baseCheatTable.drawTiles(14); // 王牌
    const allPlayerDrawTiles = this.aggretateAllPlayerDrawTiles(playerDrawTilesList); // プレイヤーがツモる順番に牌を
    const allTiles = kingsTiles.concat(allPlayerDrawTiles);

    if (!Validator.isValidAllTiles(allTiles)) {
      throw new CustomError({ length: allTiles.length.toString(), sortTiles: sortTableTiles(allTiles).map(notationOf) });
    }

    const table = new CheatTable(allTiles);
    return table;
  }

  private aggretateAllPlayerDrawTiles(playerDrawTilesList: PlayerDrawTiles[]) {
    const tiles: 卓牌[] = [];

    // 配牌時の4つずつ取ってくるツモ
    [...Array(3).keys()].forEach((count: number) => {
      playerDrawTilesList.forEach((playerDrawTiles) => {
        // 4枚とる処理
        [...Array(4).keys()].forEach((i: number) => {
          tiles.push(playerDrawTiles.hand.tableTiles[i + count * 4]);
        });
      });
    });

    // 配牌時の最後のツモ
    playerDrawTilesList.forEach((playerDrawTiles) => {
      tiles.push(playerDrawTiles.hand.tableTiles[12]);
    });

    // 配牌が終わった後の順番にツモってくる牌
    for (let i = 0; i < 18; i++) {
      playerDrawTilesList.forEach((playerDrawTiles, index) => {
        // playserDrawTilesList[2] playserDrawTilesList[3]は、drawTilesが17枚なので判定する
        if (i === 17 && index > 1) {
          return;
        }

        tiles.push(playerDrawTiles.drawTiles[i]);
      });
    }

    return tiles;
  }

  setPlayerDrawTiles(playerDrawTiles: PlayerDrawTiles, index: number) {
    // イカサマ配牌とツモ牌を、テーブルの山から同じ面（種類と赤）の牌を抜き出して作り直す
    // 指定された牌は、設定の文字列から作った牌で、番号は山とは関係ない。山の牌を使えば、番号が重ならない
    // build() で足りない牌を埋めるときに中身を書き換えるので、呼び出し側（設定）のオブジェクトは書き換えない
    const hand = playerDrawTiles.hand.tableTiles.map((tile) => this._baseCheatTable.takeTile(tile));
    const drawTiles = playerDrawTiles.drawTiles.map((tile) => this._baseCheatTable.takeTile(tile));
    this._playerDrawTilesList[index] = new PlayerDrawTiles(new PlayerHand(hand), drawTiles);
  }

  // PlayerDealedTilesの不十分な牌を補う
  fillPlayerDrawTiles(playerDrawTiles: PlayerDrawTiles, less: boolean): PlayerDrawTiles {
    this.fillHandOfPlayerDrawTiles(playerDrawTiles);
    this.fillDrawTilesOfPlayerDrawTiles(playerDrawTiles, less);

    if (!Validator.isValidPlayerDrawTiles(playerDrawTiles, less)) {
      throw new CustomError(playerDrawTiles);
    }

    return playerDrawTiles;
  }

  fillHandOfPlayerDrawTiles = (playerDrawTiles: PlayerDrawTiles) => {
    if (playerDrawTiles.hand.tiles.length === 0) {
      playerDrawTiles.hand = new PlayerHand(this._baseCheatTable.drawTiles(13));
    } else if (playerDrawTiles.hand.tiles.length !== 13) {
      throw new CustomError(playerDrawTiles);
    }
  };

  private fillDrawTilesOfPlayerDrawTiles(playerDrawTiles: PlayerDrawTiles, less: boolean) {
    const drawTilesCount = less ? 17 : 18;

    if (playerDrawTiles.drawTiles.length !== drawTilesCount) {
      if (playerDrawTiles.drawTiles.length > drawTilesCount) {
        throw new CustomError("too match dealedTiles");
      } else {
        playerDrawTiles.drawTiles = playerDrawTiles.drawTiles.concat(this._baseCheatTable.drawTiles(drawTilesCount - playerDrawTiles.drawTiles.length));
      }
    }
  }
}
