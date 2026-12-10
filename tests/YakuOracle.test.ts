import fc from "fast-check";
import { type CalledMeld, calculate, createGameState, type Direction, type MahjongTile, type Meld, type YakuName } from "riichi-score";
import { expect, test } from "vitest";
import { type WinPoints, winPoints } from "../src/lib/yaku/Score.js";
import { judgeYaku, meldTiles } from "../src/lib/yaku/Yaku.js";
import type { MeldSnapshot } from "../src/models/Mentsu.js";
import { Tile, TileKinds } from "../src/models/Tile.js";
import type { PlayerDirection, 四風牌, 牌 } from "../src/types/MahjongTypes.js";

// 答え合わせ（テストオラクル）：役の判定を、別の人が作ったライブラリ riichi-score の結果と突き合わせる
// ランダムな和了形について、実装した役だけが付く手なら、役の名前・翻・符・基本点・支払いが一致するはず
// ライブラリはテストだけで使う（devDependencies）。役の判定そのものは自分で実装する

// ---- アダプター：このプロジェクトの書き方を、ライブラリの書き方に変える ----

// 字牌は 1z〜7z（東南西北白發中）
const honorNumbers: Record<string, number> = { ew: 1, sw: 2, ww: 3, nw: 4, wd: 5, gd: 6, rd: 7 };

const toLibraryTile = (tile: 牌): MahjongTile => {
  const libraryTile = Tile.isSuits(tile) ? tile : `${honorNumbers[tile]}z`;
  // 文字列の形はライブラリの型と同じなので、ここで型を付け直す（ライブラリの書き方への変換の境目）
  return libraryTile as MahjongTile;
};

const directions = ["east", "south", "west", "north"] as const satisfies readonly Direction[];

// 鳴いた相手の向き（自分から見た相対の向き）を、ライブラリの絶対の向き（東南西北）にする
const directionOffsets: Record<PlayerDirection, number> = { self: 0, toTheRight: 1, opposite: 2, toTheLeft: 3 };
const absoluteDirection = (seat: number, direction: PlayerDirection): Direction => directions[(seat + directionOffsets[direction]) % 4];

const toLibraryMeld = (meld: MeldSnapshot, seat: number): Meld => {
  switch (meld.kind) {
    case "pon":
      return { type: "triplet", tiles: Array(3).fill(toLibraryTile(meld.tile)), from: absoluteDirection(seat, meld.from), calledIndex: 0 } satisfies CalledMeld;
    case "chi":
      return {
        type: "run",
        tiles: [meld.tile, ...meld.tatsu].map(toLibraryTile),
        from: absoluteDirection(seat, "toTheLeft"),
        calledIndex: 0,
      } satisfies CalledMeld;
    case "daiminkan":
      return {
        type: "daiminkan",
        tiles: Array(4).fill(toLibraryTile(meld.tile)),
        from: absoluteDirection(seat, meld.from),
        calledIndex: 0,
      } satisfies CalledMeld;
    case "ankan":
      return { type: "ankan", tiles: Array(4).fill(toLibraryTile(meld.tile)) };
    default:
      throw new Error(`答え合わせでは作らない副露: ${meld.kind}`);
  }
};

// ライブラリの役の名前と、このプロジェクトの役の名前（実装した役だけ）
const yakuNames: Partial<Record<YakuName, string>> = {
  riichi: "立直",
  "double-riichi": "ダブル立直",
  ippatsu: "一発",
  tenhou: "天和",
  chiihou: "地和",
  "menzen-tsumo": "門前清自摸和",
  haitei: "海底摸月",
  houtei: "河底撈魚",
  "rinshan-kaihou": "嶺上開花",
  chankan: "槍槓",
  pinfu: "平和",
  tanyao: "断么九",
  iipeiko: "一盃口",
  haku: "役牌 白",
  hatsu: "役牌 發",
  chun: "役牌 中",
  "seat-wind": "自風牌",
  "round-wind": "場風牌",
  chiitoitsu: "七対子",
  "kokushi-musou": "国士無双",
  sanshoku: "三色同順",
  ittsuu: "一気通貫",
  toitoi: "対々和",
  sanankou: "三暗刻",
  "sanshoku-doukou": "三色同刻",
  sankantsu: "三槓子",
  shousangen: "小三元",
  ryanpeikou: "二盃口",
  chanta: "混全帯么九",
  junchan: "純全帯么九",
  honroutou: "混老頭",
  honitsu: "混一色",
  chinitsu: "清一色",
  suuankou: "四暗刻",
  daisangen: "大三元",
  shousuushii: "小四喜",
  daisuushii: "大四喜",
  tsuuiisou: "字一色",
  ryuuiisou: "緑一色",
  chinroutou: "清老頭",
  suukantsu: "四槓子",
  "chuuren-poutou": "九蓮宝燈",
};

// ---- 生成器：ランダムな和了形（4面子1雀頭）と、和了の状況 ----

const winds = ["ew", "sw", "ww", "nw"] as const satisfies readonly 四風牌[];
const suitStarts = TileKinds.filter((_, index) => index < 27 && index % 9 <= 6);
const runTiles = (start: 牌): 牌[] => {
  const index = TileKinds.indexOf(start);
  return [TileKinds[index], TileKinds[index + 1], TileKinds[index + 2]];
};

type BlockSpec = { readonly kind: "koutsu" | "shuntsu" | "kantsu"; readonly tile: 牌; readonly open: boolean; readonly from: Exclude<PlayerDirection, "self"> };

// 面子。使う牌（pool）の中から作る。平和が作られやすいように、順子を刻子・槓子より多めにする
// 4つの面子のうち、ときどき鳴いた面子にする（槓子なら大明槓、鳴いていなければ暗槓）
const blockArbOf = (pool: readonly 牌[]): fc.Arbitrary<BlockSpec> => {
  const starts = suitStarts.filter((start) => runTiles(start).every((tile) => pool.includes(tile)));
  const runs = starts.length > 0 ? [{ arbitrary: fc.constantFrom(...starts).map((tile) => ({ kind: "shuntsu" as const, tile })), weight: 3 }] : [];

  return fc
    .record({
      shape: fc.oneof(
        ...runs,
        { arbitrary: fc.constantFrom(...pool).map((tile) => ({ kind: "koutsu" as const, tile })), weight: 1 },
        { arbitrary: fc.constantFrom(...pool).map((tile) => ({ kind: "kantsu" as const, tile })), weight: 1 }
      ),
      open: fc.nat(4).map((n) => n === 0),
      from: fc.constantFrom("toTheRight" as const, "opposite" as const, "toTheLeft" as const),
    })
    .map(({ shape, open, from }) => ({ ...shape, open, from }));
};

const blockTilesOf = (block: BlockSpec): 牌[] => {
  switch (block.kind) {
    case "shuntsu":
      return runTiles(block.tile);
    case "koutsu":
      return [block.tile, block.tile, block.tile];
    case "kantsu":
      return [block.tile, block.tile, block.tile, block.tile];
  }
};

// 副露として手の外に出す面子か（鳴いた面子と、暗槓）
const isMeld = (block: BlockSpec): boolean => block.open || block.kind === "kantsu";

const toMeld = (block: BlockSpec): MeldSnapshot => {
  if (block.kind === "kantsu") {
    return block.open ? { kind: "daiminkan", tile: block.tile, from: block.from } : { kind: "ankan", tile: block.tile };
  }
  if (block.kind === "koutsu") {
    return { kind: "pon", tile: block.tile, from: block.from };
  }
  const [first, second, third] = runTiles(block.tile).map((tile) => Tile.toSuits(tile));
  return { kind: "chi", tile: first, tatsu: [second, third] };
};

// 同じ牌は4枚まで
const isValidTiles = (tiles: readonly 牌[]): boolean => TileKinds.every((kind) => tiles.filter((tile) => tile === kind).length <= 4);

// 和了の状況（どの席か・場風・ツモかロンか・リーチか・誰が捨てたか・どの牌で和了したか・山の最後か・嶺上牌か・ドラと裏ドラの表示牌など）
const situationArb = fc.record({
  seat: fc.nat(3),
  round: fc.nat(1),
  tsumo: fc.boolean(),
  riichi: fc.boolean(),
  discarderOffset: fc.integer({ min: 1, max: 3 }),
  winIndex: fc.nat(),
  lastTile: fc.nat(7).map((n) => n === 0),
  rinshan: fc.nat(2).map((n) => n === 0),
  chankan: fc.nat(5).map((n) => n === 0),
  doubleRiichi: fc.nat(3).map((n) => n === 0),
  ippatsu: fc.nat(3).map((n) => n === 0),
  firstTurn: fc.nat(5).map((n) => n === 0),
  // ドラ表示牌と、その下の裏ドラ表示牌の組（最初の1組と、カンドラの分）
  indicators: fc.array(fc.tuple(fc.constantFrom(...TileKinds), fc.constantFrom(...TileKinds)), { minLength: 1, maxLength: 5 }),
});
type Situation = typeof situationArb extends fc.Arbitrary<infer T> ? T : never;

// 雀頭＋4面子の和了形
const standardWinArbOf = (pool: readonly 牌[]) => {
  const blockArb = blockArbOf(pool);
  return fc
    .record({ blocks: fc.tuple(blockArb, blockArb, blockArb, blockArb), pair: fc.constantFrom(...pool), situation: situationArb })
    .filter(({ blocks, pair }) => isValidTiles([pair, pair, ...blocks.flatMap(blockTilesOf)]))
    .map(({ blocks, pair, situation }) => ({
      tiles: [pair, pair, ...blocks.filter((block) => !isMeld(block)).flatMap(blockTilesOf)],
      melds: blocks.filter(isMeld).map(toMeld),
      situation,
    }));
};

// 七対子の和了形（違う7種の対子）
const sevenPairsWinArbOf = (pool: readonly 牌[]) =>
  fc
    .record({ pairs: fc.uniqueArray(fc.constantFrom(...pool), { minLength: 7, maxLength: 7 }), situation: situationArb })
    .map(({ pairs, situation }) => ({ tiles: pairs.flatMap((pair) => [pair, pair]), melds: [], situation }));

// 役満が出やすいように、使う牌を絞る（字牌だけ・么九牌だけ・一と九だけ・緑の牌だけ・1種類の数牌だけ・1種類の数牌と風牌・1種類の数牌と三元牌）
const honors = TileKinds.filter((tile) => Tile.isHonours(tile));
const suitOf = (suit: string) => TileKinds.filter((tile) => Tile.isSuits(tile) && tile[1] === suit);
const yakumanPools: readonly (readonly 牌[])[] = [
  honors,
  TileKinds.filter((tile) => Tile.isTerminalOrHonourTile(tile)),
  TileKinds.filter((tile) => Tile.isTerminalOrHonourTile(tile) && !Tile.isHonours(tile)),
  ["2s", "3s", "4s", "6s", "8s", "gd"],
  suitOf("m"),
  [...suitOf("p"), ...honors.filter((tile) => Tile.isKazehai(tile))],
  [...suitOf("s"), ...honors.filter((tile) => Tile.isSangenpai(tile))],
];
const pooledWinArb = fc
  .constantFrom(...yakumanPools)
  .chain((pool) =>
    pool.length >= 7 ? fc.oneof({ arbitrary: standardWinArbOf(pool), weight: 4 }, { arbitrary: sevenPairsWinArbOf(pool), weight: 1 }) : standardWinArbOf(pool)
  );

// 九蓮宝燈は、絞った牌でもまず出ないので、形を決めて作る（1112345678999 ともう1枚）
const nineGatesWinArb = fc
  .record({ suit: fc.constantFrom("m", "p", "s"), extra: fc.integer({ min: 1, max: 9 }), situation: situationArb })
  .map(({ suit, extra, situation }) => ({
    tiles: [1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, extra].map((number) => Tile.toTile(`${number}${suit}`)),
    melds: [],
    situation,
  }));

const yakumanWinArb = fc.oneof({ arbitrary: pooledWinArb, weight: 9 }, { arbitrary: nineGatesWinArb, weight: 1 });

// 自分の判定とライブラリの判定を突き合わせる
const compareWithLibrary = ({ tiles, melds, situation }: { tiles: 牌[]; melds: MeldSnapshot[]; situation: Situation }): void => {
  const { seat, round, tsumo, discarderOffset, winIndex } = situation;
  const winningTile = tiles[winIndex % tiles.length];
  // リーチは門前（暗槓だけなら門前）のときだけ
  const riichi = situation.riichi && melds.every((meld) => meld.kind === "ankan");
  // 嶺上牌でツモ和了できるのは、カンしたとき
  const rinshan = situation.rinshan && tsumo && melds.some((meld) => meld.kind === "ankan" || meld.kind === "daiminkan" || meld.kind === "kakan");
  const { lastTile } = situation;
  // 槍槓はロンのときだけ。カンした人が残りの3枚を持っているので、和了牌を自分では持っていない（手の中に1枚だけ）
  const chankan = situation.chankan && !tsumo && tiles.filter((tile) => tile === winningTile).length === 1;
  // ダブルリーチ・一発はリーチのときだけ。カンをすると一発は消えるので、嶺上牌のツモ和了には付かない
  const doubleRiichi = riichi && situation.doubleRiichi;
  const ippatsu = riichi && situation.ippatsu && !rinshan;
  // 第一巡は、まだ誰も鳴いておらず（副露なし）、リーチもしていない。山の最後でも嶺上牌でもない
  const firstTurn = situation.firstTurn && melds.length === 0 && !riichi && !lastTile && !rinshan;
  // 表示牌も同じ牌の4枚から出るので、手牌・副露と合わせて5枚目になる組は使わない（ライブラリは5枚目を誤りにする）
  const used = [...tiles, ...melds.flatMap(meldTiles)];
  const indicators = situation.indicators.filter(([dora, ura]) => {
    if (!isValidTiles([...used, dora, ura])) return false;
    used.push(dora, ura);
    return true;
  });
  const doraIndicators = indicators.map(([dora]) => dora);
  const uraIndicators = indicators.map(([, ura]) => ura);

  const ours = judgeYaku({
    tiles,
    melds,
    winningTile,
    method: tsumo ? "tsumo" : "ron",
    seatWind: winds[seat],
    roundWind: winds[round],
    riichi,
    doubleRiichi,
    ippatsu,
    firstTurn,
    doras: doraIndicators.map((tile) => Tile.nextTile(tile)),
    uraDoras: uraIndicators.map((tile) => Tile.nextTile(tile)),
    // 赤ドラは比べない。ライブラリ（riichi-score 3.0.0）は赤い5（"0m"）を5と同じ牌として扱わないところがあり
    // （ドラに数えない、副露の赤い5で三色同順を見落とす、など）、天鳳と結果が違う。赤ドラは tests/AkaDora.test.ts で確かめる
    akaDora: 0,
    lastTile,
    rinshan,
    chankan,
  });

  // ライブラリは、和了牌を除いた手牌と、和了牌を別に受け取る
  const closedWithoutWinning = [...tiles];
  closedWithoutWinning.splice(closedWithoutWinning.indexOf(winningTile), 1);
  const analysis = calculate({
    closedTiles: closedWithoutWinning.map(toLibraryTile),
    openMelds: melds.map((meld) => toLibraryMeld(meld, seat)),
    winningTile: tsumo
      ? { tile: toLibraryTile(winningTile), isTsumo: true }
      : { tile: toLibraryTile(winningTile), from: directions[(seat + discarderOffset) % 4] },
    gameState: createGameState({
      roundWind: directions[round],
      seatWind: directions[seat],
      doraIndicators: doraIndicators.map(toLibraryTile),
      uradoraIndicators: uraIndicators.map(toLibraryTile),
      isRiichi: riichi && !doubleRiichi,
      isDoubleRiichi: doubleRiichi,
      isIppatsu: ippatsu,
      isTenhou: firstTurn,
      isChiihou: firstTurn,
      isHaitei: tsumo && lastTile && !rinshan,
      isHoutei: !tsumo && lastTile,
      isRinshan: rinshan,
      isChankan: chankan,
    }),
  });

  // 役が1つもない（ライブラリが和了と認めない）なら、こちらも和了できない
  if (!analysis.valid) {
    expect(ours, analysis.errors.join("\n")).toBeNull();
    return;
  }

  // まだ実装していない役が付く解釈がある手は、比べられないので飛ばす
  const interpretations = analysis.handInterpretations;
  fc.pre(interpretations.every((interpretation) => interpretation.yaku.every((yaku) => yakuNames[yaku.name] !== undefined)));

  expect(ours).not.toBeNull();
  if (ours === null) return;

  // 点数（基本点）がいちばん高い解釈と比べる。同じ基本点の解釈が複数あれば、そのどれかと一致すればよい
  const maxBasic = Math.max(...interpretations.map((interpretation) => interpretation.basicPoints));
  const best = interpretations.filter((interpretation) => interpretation.basicPoints === maxBasic);
  expect(ours.basicPoints.points).toBe(maxBasic);

  // 役の名前・翻・符・ドラと裏ドラの数（役満は符・ドラを使わないので比べない）
  // 役満の翻は、ライブラリは0、こちらは役満1つにつき13にしているので比べない（役満の数は基本点で比べる）
  const summary = (names: (string | undefined)[], han: number, fu: number, dora: number, uraDora: number) => ({
    names: names.toSorted(),
    ...(ours.yakuman > 0 ? {} : { han, fu, dora, uraDora }),
  });
  expect(
    best.map((interpretation) =>
      summary(
        interpretation.yaku.map((yaku) => yakuNames[yaku.name]),
        interpretation.han,
        interpretation.fu,
        interpretation.dora,
        interpretation.uradora
      )
    )
  ).toContainEqual(
    summary(
      ours.yaku.map((yaku) => yaku.name),
      ours.han,
      ours.fu.total,
      ours.dora,
      ours.uraDora
    )
  );

  // 誰がいくら払うか（親は東家。本場は0）
  const points = winPoints(ours.basicPoints.points, seat === 0, tsumo ? "tsumo" : "ron");
  const payers = tsumo ? [1, 2, 3].map((offset) => (seat + offset) % 4) : [(seat + discarderOffset) % 4];
  const ourPayments = payers.map((payer) => ({ seat: directions[payer], value: paymentOf(points, payer === 0) })).toSorted(bySeat);
  expect(best.map((interpretation) => interpretation.seatPayments.toSorted(bySeat))).toContainEqual(ourPayments);
};

// 払う人が払う点（ロンなら振り込んだ人が全部、親のツモなら子が同じ点ずつ、子のツモなら親と子で違う）
const paymentOf = (points: WinPoints, payerIsDealer: boolean): number => {
  switch (points.kind) {
    case "ron":
      return points.points;
    case "dealer-tsumo":
      return points.each;
    case "non-dealer-tsumo":
      return payerIsDealer ? points.dealer : points.nonDealer;
  }
};

const bySeat = (a: { seat: Direction }, b: { seat: Direction }) => directions.indexOf(a.seat) - directions.indexOf(b.seat);

test("性質：実装した役だけが付く和了形なら、役・翻・符・点数が riichi-score と一致する（雀頭＋4面子）", () => {
  fc.assert(fc.property(standardWinArbOf(TileKinds), compareWithLibrary), { numRuns: 500 });
});

test("性質：七対子でも、役・翻・符・点数が riichi-score と一致する", () => {
  fc.assert(fc.property(sevenPairsWinArbOf(TileKinds), compareWithLibrary), { numRuns: 200 });
});

test("性質：使う牌を絞った和了形（役満が出やすい）でも、役・点数が riichi-score と一致する", () => {
  fc.assert(fc.property(yakumanWinArb, compareWithLibrary), { numRuns: 300 });
});
