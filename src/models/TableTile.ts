import { Tile, TileKinds } from "./Tile.js";
import { CustomError } from "../lib/CustomError.js";
import type { 五牌, 卓牌, 牌, 牌番号 } from "../types/MahjongTypes.js";

// 卓の牌（136枚）。山・手牌・河・副露の中で動く1枚ずつの牌と、その作り方・書き方・並べ方
// ルールの判定には種類（kind）を渡す。同じ1枚かは id で、同じ種類かは kind で比べる（オブジェクトどうしを === では比べない）

const CopiesPerKind = 4;
// 赤にする1枚（各色の5の、何枚目か）。天鳳の番号と同じく1枚目（5m なら16番、5p は52番、5s は88番）
const RedCopy = 0;

const isFive = (kind: 牌): kind is 五牌 => kind === "5m" || kind === "5p" || kind === "5s";

// 番号から牌を作る。番号（ブランド型）を作るのはここだけ
const createTableTile = (index: number): 卓牌 => {
  const id = index as 牌番号;
  const kind = TileKinds[Math.floor(index / CopiesPerKind)];
  const tile: 卓牌 = isFive(kind) && index % CopiesPerKind === RedCopy ? { id, kind, red: true } : { id, kind, red: false };
  return Object.freeze(tile);
};

// 136枚。最初に一度だけ作り、変えない（凍結する）。山はこの並べ替え
export const AllTableTiles: readonly 卓牌[] = Object.freeze(Array.from({ length: TileKinds.length * CopiesPerKind }, (_, index) => createTableTile(index)));

// ---- 手牌の文字列での書き方 ----
// テストやチートモードで手牌を "1m2m0m…" のように書く。赤い5は 0 で書く（天鳳の書き方と同じ）。普通の5は "5m"

const RedNotations = { "0m": "5m", "0p": "5p", "0s": "5s" } as const satisfies Record<string, 五牌>;
const RedNotationOfKind = { "5m": "0m", "5p": "0p", "5s": "0s" } as const satisfies Record<五牌, keyof typeof RedNotations>;

export type 赤五表記 = keyof typeof RedNotations;
export type 牌表記 = 牌 | 赤五表記;

export const isTileNotation = (value: unknown): value is 牌表記 => Tile.isTile(value) || (typeof value === "string" && Object.hasOwn(RedNotations, value));

// この牌の書き方（赤い5なら "0m"）。種類と赤の組み合わせ（牌の面）を表す
export const notationOf = (tile: 卓牌): 牌表記 => (tile.red ? RedNotationOfKind[tile.kind] : tile.kind);

// 書き方に合う牌を、まだ使っていないものから1枚選ぶ（番号の小さい順）
const pickUnused = (notation: 牌表記, used: ReadonlySet<牌番号>): 卓牌 => {
  const tile = AllTableTiles.find((candidate) => notationOf(candidate) === notation && !used.has(candidate.id));
  if (tile === undefined) {
    throw new CustomError({ message: "その牌はもう残っていない", notation });
  }
  return tile;
};

// 手牌の文字列（"1m2m0m…"）を卓の牌にする。番号は、この並びと used の中で重ならないように振る
// 普通の5は赤でない3枚から振るので、"5m" を4枚書くと足りずに例外になる（赤を含めるなら "0m" と書く）
export const parseTableTiles = (text: string, used: readonly 卓牌[] = []): 卓牌[] => {
  const notations = text.match(/.{2}/g) ?? [];
  const usedIds = new Set(used.map((tile) => tile.id));

  return notations.map((notation) => {
    if (!isTileNotation(notation)) {
      throw new CustomError({ message: "牌の書き方ではない", text, notation });
    }
    const tile = pickUnused(notation, usedIds);
    usedIds.add(tile.id);
    return tile;
  });
};

// 種類の並びを卓の牌にする（判定だけに使う手牌を作るときなど、赤かどうかを気にしない所で使う）
// 番号は、この並びの中で重ならないように振る。赤でない牌から振り、足りなければ赤を使う（5を4枚並べてもよい）
export const tableTilesFromKinds = (kinds: readonly 牌[]): 卓牌[] => {
  const used = new Set<牌番号>();

  return kinds.map((kind) => {
    const tile = chooseOfKind(
      AllTableTiles.filter((candidate) => !used.has(candidate.id)),
      kind
    );
    if (tile === undefined) {
      throw new CustomError({ message: "その牌はもう残っていない", kind, kinds });
    }
    used.add(tile.id);
    return tile;
  });
};

// 書き方から1枚を決める（テストでツモ牌を書くときなど）。番号は、その書き方の牌のうち最後の1枚
// 手牌の文字列は番号の小さい順に振るので、同じ手牌の牌とは重なりにくい
export const tableTileOf = (notation: 牌表記): 卓牌 => {
  const tile = AllTableTiles.findLast((candidate) => notationOf(candidate) === notation);
  if (tile === undefined) {
    throw new CustomError({ message: "牌の書き方ではない", notation });
  }
  return tile;
};

// ---- 並べ方・選び方 ----

// 種類の並びにする（ルールの判定に渡す）
export const kindsOf = (tiles: readonly 卓牌[]): 牌[] => tiles.map((tile) => tile.kind);

// 並べ替えた新しい配列を返す。種類の順（TileKinds の並び）、同じ種類なら赤を先、そのあと番号の順
// 3つ目・4つ目のキーがないと、同じ種類の牌の順がツモった順で変わってしまう（toSorted は、差が 0 なら元の順のまま）
export const sortTableTiles = (tiles: readonly 卓牌[]): 卓牌[] => {
  const kindOrder = (tile: 卓牌): number => TileKinds.indexOf(tile.kind);
  const redOrder = (tile: 卓牌): number => (tile.red ? 0 : 1);

  return tiles.toSorted((a, b) => kindOrder(a) - kindOrder(b) || redOrder(a) - redOrder(b) || a.id - b.id);
};

// この種類の牌を1枚選ぶ（どの1枚でもよいとき）。赤を残すように、赤でない牌を先に選ぶ。なければ undefined
export const chooseOfKind = (tiles: readonly 卓牌[], kind: 牌): 卓牌 | undefined =>
  tiles.find((tile) => tile.kind === kind && !tile.red) ?? tiles.find((tile) => tile.kind === kind);

// 判定のための仮の1枚（どの牌でもよいとき。手牌に足して和了形かを確かめるなど）
export const someTileOf = (kind: 牌): 卓牌 => {
  const tile = chooseOfKind(AllTableTiles, kind);
  if (tile === undefined) {
    throw new CustomError({ message: "牌ではない", kind });
  }
  return tile;
};

// ---- ツモ牌・捨て牌 ----

// ツモった牌。kingsTile は嶺上牌か
export class DrawTile {
  readonly tableTile: 卓牌;
  // 書き方から作ったか。そのときの番号は仮のもので、ツモる手牌が、手牌の牌と重ならない番号に振り直す（withNumberAvoiding）
  readonly fromNotation: boolean;

  // テストで書きやすいように、書き方（"1m"・"0m"）からも作れる
  constructor(
    tile: 卓牌 | 牌表記,
    public readonly kingsTile = false
  ) {
    this.fromNotation = typeof tile === "string";
    this.tableTile = typeof tile === "string" ? tableTileOf(tile) : tile;
  }

  // 書き方から作ったツモ牌の番号を、used と重ならない番号に振り直したもの（同じ面の牌）。卓の牌から作ったものは、そのまま返す
  // 同じ面の牌がすべて used にあれば（配った手牌に、普通の5が3枚そろっているときなど）、振り直さない。
  // テストの手牌は手牌ごとに番号を振るので、番号が重なってもよい（重ならないことを確かめるのは、通常の流れだけ）
  withNumberAvoiding(used: readonly 卓牌[]): DrawTile {
    const usedIds = new Set(used.map((tile) => tile.id));
    if (!this.fromNotation || !usedIds.has(this.tableTile.id)) {
      return this;
    }
    const notation = notationOf(this.tableTile);
    const unused = AllTableTiles.find((candidate) => notationOf(candidate) === notation && !usedIds.has(candidate.id));
    return unused === undefined ? this : new DrawTile(unused, this.kingsTile);
  }

  // 種類（ルールの判定に使う）
  get tile(): 牌 {
    return this.tableTile.kind;
  }
}

// 河の牌。reach はリーチの宣言牌か、meld は鳴かれたか
export class DiscardTile {
  constructor(
    public readonly tableTile: 卓牌,
    // ツモった牌をそのまま捨てたか（ツモ切り）。手牌から捨てたら手出し
    public readonly tsumogiri: boolean,
    public reach = false,
    public meld = false
  ) {}

  // 種類（ルールの判定に使う）
  get tile(): 牌 {
    return this.tableTile.kind;
  }
}
