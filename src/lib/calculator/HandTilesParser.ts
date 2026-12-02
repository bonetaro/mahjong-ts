import { Mentsu, type PlayerHand, Tile } from "../../models/index.js";
import type { 刻子like, 塔子like, 対子like, 牌, 順子like } from "../../types/MahjongTypes.js";
import { Helper } from "../helper.js";
import { TileType } from "../../models/TileType.js";

export class HandTilesParser {
  public shuntsuList: 順子like[] = [];
  public koutsuList: 刻子like[] = [];
  public pairsList: 対子like[] = [];
  public tatsuList: 塔子like[] = [];

  constructor(protected hand: PlayerHand) {
    this.parse();
  }

  // 取りうるブロック（刻子、順子、対子、塔子）を解析する
  // 牌は重複して利用する（使いまわす）。あくまで取りうるブロックを全部列挙する
  parse(): void {
    // 牌種(tile[1])ごとにgrouping
    const groupByType = Object.groupBy(Tile.sortTiles(this.hand.rawTiles), (tile) => tile[1]);

    this.parseShuntsu(groupByType);
    this.parseKoutsu(groupByType);
    this.parsePair(groupByType);
    this.parseTatsu(groupByType);
  }

  parseTatsu(groupByType: { [key: string]: 牌[] }): void {
    for (const type in groupByType) {
      if (TileType.isSuitsType(type)) {
        const tiles = Helper.combination(
          groupByType[type].map((tile) => tile),
          2
        );

        for (let i = 0; i < tiles.length; i++) {
          const tatsu = tiles[i] as 塔子like;
          if (Mentsu.isTatsu(tatsu)) {
            this.tatsuList.push(tatsu);
          }
        }
      }
    }
  }

  parsePair(groupByType: { [key: string]: 牌[] }): void {
    for (const type in groupByType) {
      const groupByTile = Object.groupBy(groupByType[type], (tile) => tile);
      for (const sameTiles of Object.values(groupByTile)) {
        if (sameTiles.length >= 2) {
          const tiles = [...sameTiles];
          this.pairsList.push(tiles.splice(0, 2) as 対子like);
        }
      }
    }
  }

  parseKoutsu(groupType: { [key: string]: 牌[] }): void {
    for (const type in groupType) {
      const groupByTile = Object.groupBy(groupType[type], (tile) => tile);
      for (const sameTiles of Object.values(groupByTile)) {
        if (sameTiles.length >= 3) {
          const tiles = [...sameTiles];
          if (tiles.length > 3) {
            tiles.pop(); // 槓子
          }

          this.koutsuList.push(tiles as 刻子like);
        }
      }
    }
  }

  parseShuntsu(groupByType: { [key: string]: 牌[] }): void {
    for (const type in groupByType) {
      if (TileType.isSuitsType(type)) {
        const combinationArray = Helper.combination(groupByType[type], 3);

        for (let i = 0; i < combinationArray.length; i++) {
          const mentsu = combinationArray[i] as 順子like;
          if (Mentsu.isRunMentsu(mentsu)) {
            this.shuntsuList.push(mentsu);
          }
        }
      }
    }
  }
}
