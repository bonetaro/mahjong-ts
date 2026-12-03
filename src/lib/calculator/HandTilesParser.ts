import { Mentsu } from "../../models/Mentsu.js";
import type { PlayerHand } from "../../models/PlayerHand.js";
import { Tile } from "../../models/Tile.js";
import type { 刻子like, 塔子like, 対子like, 牌, 牌種, 順子like } from "../../types/MahjongTypes.js";
import { Helper } from "../helper.js";
import { TileType } from "../../models/TileType.js";

// 牌種ごとに分けた手牌。groupBy の結果なので、手牌にない牌種のキーはない（Partial）
type TilesByType = Partial<Record<牌種, 牌[]>>;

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
    // 牌種ごとにgrouping。キーを 牌種 にするため、Tile の type を使う
    const groupByType: TilesByType = Object.groupBy(Tile.sortTiles(this.hand.rawTiles), (tile) => new Tile(tile).type);

    this.parseShuntsu(groupByType);
    this.parseKoutsu(groupByType);
    this.parsePair(groupByType);
    this.parseTatsu(groupByType);
  }

  parseTatsu(groupByType: TilesByType): void {
    for (const [type, tiles] of Object.entries(groupByType)) {
      if (TileType.isSuitsType(type)) {
        // 2枚の組み合わせのうち、塔子のものだけ（型ガードで 塔子like に絞られる）
        this.tatsuList.push(...Helper.combination(tiles, 2).filter((pair) => Mentsu.isTatsu(pair)));
      }
    }
  }

  parsePair(groupByType: TilesByType): void {
    for (const tiles of Object.values(groupByType)) {
      const groupByTile = Object.groupBy(tiles, (tile) => tile);
      for (const sameTiles of Object.values(groupByTile)) {
        if (sameTiles.length >= 2) {
          const [first, second] = sameTiles;
          this.pairsList.push([first, second]);
        }
      }
    }
  }

  parseKoutsu(groupByType: TilesByType): void {
    for (const tiles of Object.values(groupByType)) {
      const groupByTile = Object.groupBy(tiles, (tile) => tile);
      for (const sameTiles of Object.values(groupByTile)) {
        // 槓子（4枚）は、そのうち3枚を刻子として数える
        if (sameTiles.length >= 3) {
          const [first, second, third] = sameTiles;
          this.koutsuList.push([first, second, third]);
        }
      }
    }
  }

  parseShuntsu(groupByType: TilesByType): void {
    for (const [type, tiles] of Object.entries(groupByType)) {
      if (TileType.isSuitsType(type)) {
        // 3枚の組み合わせのうち、順子のものだけ（型ガードで 順子like に絞られる）
        this.shuntsuList.push(...Helper.combination(tiles, 3).filter((tiles) => Mentsu.isRunMentsu(tiles)));
      }
    }
  }
}
