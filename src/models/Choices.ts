import { ChiCalculator, KanCalculator, PonCalculator } from "../lib/calculator/MentsuCalculator.js";
import { CustomError } from "../lib/CustomError.js";
import type { GameRoundHandPlayer } from "./GameRoundHandPlayer.js";
import type { OtherPlayersChoice, PlayerChoice } from "./PlayerInput.js";
import type { 卓牌, 牌 } from "../types/MahjongTypes.js";
import { KyotakuPoints } from "./HandSettlement.js";
import type { HandSituation } from "./HandSituation.js";
import { notationOf, sortTableTiles } from "./TableTile.js";
import { Tile } from "./Tile.js";

// リーチできるのは、山が4枚以上残っているとき（自分のツモがまだ残っている）
const MinRestTilesForRiichi = 4;

// カンは局の中で4回まで（嶺上牌が4枚しかない）
export const MaxKanCount = 4;

// 九種九牌で流局にできるのは、么九牌が9種以上あるとき
const MinNineTerminalsKinds = 9;

// カンできるか：山が残っていて（最後の牌の後は嶺上牌をツモれない）、まだ4回カンしていない
const canKan = (situation: HandSituation): boolean => situation.restTilesCount > 0 && situation.kanCount < MaxKanCount;

// 選べるものを、1つずつ並べた一覧にする（何が選べるかはルールなので、UI ではなくモデルが決める）
// UI は一覧を見せて1つ選んで返すだけ。ゲームの側は、返ってきたものが一覧にあるか（isSameChoice）だけを確かめる

// 手番のプレイヤー（牌をツモったあと）の選択肢。並びは ツモ → 九種九牌 → 暗槓 → 加槓 → リーチ → 打牌
// situation は局の状況（場風・山の残り枚数など。役があるか＝和了できるか、リーチ・カンできるかに使う）
export const listPlayerChoices = (player: GameRoundHandPlayer, situation: HandSituation): PlayerChoice[] => {
  const hand = player.hand;
  const choices: PlayerChoice[] = [];

  // ツモ和了。ツモ牌で和了形になり、役があれば和了できる（役がなければ和了できない）。打牌の選択肢も残すので、見逃すこともできる
  // ポン・チーの直後はツモ牌がないので、和了できない
  const drawingTile = hand.drawingTile;
  if (drawingTile !== null && player.judgeWin(drawingTile.tableTile, "tsumo", situation) !== null) {
    choices.push({ kind: "tsumo" });
  }

  // 九種九牌。続けて和了を目指すこともできる（打牌の選択肢も残す）
  if (canDeclareNineTerminals(player, situation)) {
    choices.push({ kind: "nine-terminals" });
  }

  // リーチの後は、ツモ和了・待ちが変わらない暗槓・ツモ切りだけ
  if (player.isRiichi) {
    if (canKan(situation)) {
      choices.push(...listAnkanTilesAfterRiichi(player).map((tile): PlayerChoice => ({ kind: "ankan", tile })));
    }

    if (drawingTile === null) {
      throw new CustomError({ message: "リーチの後なのにツモ牌がない", who: player.name });
    }
    choices.push({ kind: "discard", tile: drawingTile.tableTile });

    return choices;
  }

  // 暗槓・加槓。どちらになるかは牌と手牌から決まるので、選択肢の時点で分けておく
  if (canKan(situation)) {
    const kanCalculator = new KanCalculator(hand);
    choices.push(...kanCalculator.getAnkanCandidateTiles().map((tile): PlayerChoice => ({ kind: "ankan", tile })));
    choices.push(...kanCalculator.getKakanCandidateTiles().map((tile): PlayerChoice => ({ kind: "kakan", tile })));
  }

  // リーチ。捨てるとテンパイになる牌ごとに、「この牌を捨ててリーチ」を並べる
  // テンパイになるかは種類で決まるので、種類ごとに1回だけ計算する
  if (canDeclareRiichi(player, situation.restTilesCount)) {
    const tenpaiKinds = new Set([...new Set(hand.tiles)].filter((tile) => hand.withoutTile(tile).calculateShanten() === 0));
    const tiles = listDiscardTiles(player).filter((tile) => tenpaiKinds.has(tile.kind));
    choices.push(...tiles.map((tile): PlayerChoice => ({ kind: "riichi", tile })));
  }

  // 打牌
  choices.push(...listDiscardChoices(player));

  return choices;
};

// 打牌の選択肢（鳴いたあとの打牌は、これだけを選ぶ）
export const listDiscardChoices = (player: GameRoundHandPlayer): PlayerChoice[] =>
  listDiscardTiles(player).map((tile): PlayerChoice => ({ kind: "discard", tile }));

// 九種九牌で流局にできるか：第一巡（自分がまだ牌を捨てておらず、誰も鳴いていない）で、手牌（ツモ牌を含む14枚）に么九牌が9種以上
const canDeclareNineTerminals = (player: GameRoundHandPlayer, situation: HandSituation): boolean =>
  player.isFirstTurn(situation) && new Set(player.hand.tiles.filter((tile) => Tile.isTerminalOrHonourTile(tile))).size >= MinNineTerminalsKinds;

// リーチを宣言できるか（捨てる牌の条件は別）：門前、まだリーチしていない、山が4枚以上、局の始まりの持ち点が1000点以上
const canDeclareRiichi = (player: GameRoundHandPlayer, restTilesCount: number): boolean =>
  player.hand.isMenzen && !player.isRiichi && restTilesCount >= MinRestTilesForRiichi && player.startScore >= KyotakuPoints;

// リーチの後にできる暗槓。ツモ牌で4枚そろった牌で（送り槓はできない）、カンしても待ち牌が変わらないときだけ
// 面子の分け方が変わるかまでは見ない
const listAnkanTilesAfterRiichi = (player: GameRoundHandPlayer): 牌[] => {
  const hand = player.hand;
  const drawingTile = hand.drawingTile?.tile;
  if (drawingTile === undefined) {
    return [];
  }

  const candidates = new KanCalculator(hand).getAnkanCandidateTiles().filter((tile) => tile === drawingTile);
  // 待ち牌は、ツモ牌を捨てた（ツモる前の）手で比べる
  const waitingTiles = hand.withoutTile(drawingTile).waitingTiles();

  return candidates.filter((tile) => {
    const afterKan = hand.withAnkan(tile).waitingTiles();
    return afterKan.length === waitingTiles.length && afterKan.every((t) => waitingTiles.includes(t));
  });
};

// 捨てられる牌。手牌の1枚ずつで、並べた順（種類 → 赤 → 番号）、ツモ牌は最後
// 同じ種類の牌も1枚ずつ並べる（どの1枚を捨てたかは、赤・ツモ切りの区別や、GUI で1枚を動かすのに要る）。まとめて見せるかは UI が決める
// todo 食い替えの禁止（鳴いた直後に、鳴いた牌と同じ牌などを捨てられない）は、ここで絞る
export const listDiscardTiles = (player: GameRoundHandPlayer): 卓牌[] => {
  const tiles = player.hand.tableTiles;
  const drawn = player.hand.drawingTile?.tableTile;
  const drawnInHand = drawn !== undefined && tiles.some((tile) => tile.id === drawn.id) ? drawn : undefined;
  const rest = sortTableTiles(tiles.filter((tile) => tile.id !== drawnInHand?.id));
  return drawnInHand === undefined ? rest : [...rest, drawnInHand];
};

// 他家1人分の選択肢。選べるものがある人にだけ、1人ずつ聞く（GUI・CPU・通信でも、各自が自分の分だけ答える）
export type OtherPlayerChoices = { readonly player: GameRoundHandPlayer; readonly choices: OtherPlayersChoice[] };

// 捨てられた牌に対する、他家の選択肢。人ごとに分け、打牌者に近い人（下家 → 対面 → 上家）から並べる
// 1人分の並びは 何もしない → ロン → ポン → 大明槓 → チー。「何もしない」しか選べない人は入れない（聞かない）
// ronOnly は、ロンされなければ途中流局になる打牌（四風連打・四家立直・四開槓）か。そのときは鳴きを出さない
export const listOtherPlayersChoices = (
  discarder: GameRoundHandPlayer,
  otherPlayers: GameRoundHandPlayer[],
  tableTile: 卓牌,
  situation: HandSituation,
  ronOnly = false
): OtherPlayerChoices[] => {
  // 鳴けるかは種類で決まる。ロン（和了の判定）には、赤ドラを数えるために卓の牌を渡す
  const tile = tableTile.kind;
  // 最後の捨て牌（山が残っていない）と、途中流局になる打牌は誰も鳴けない
  const canMeldTile = situation.restTilesCount > 0 && !ronOnly;

  const choicesOf = (who: GameRoundHandPlayer): OtherPlayersChoice[] => {
    const choices: OtherPlayersChoice[] = [{ kind: "nothing" }];

    // ロン。捨て牌を足して和了形になり、役があるなら（見逃すこともできる）。フリテンならできない
    // フリテンの確かめ（待ち牌を34種調べる）は重いので、軽い役の判定を先にする
    // todo 役がなくてロンできない待ち牌を見逃したときのフリテン（今はロンの選択肢が出ないので、見逃しにならない）
    if (who.judgeWin(tableTile, "ron", situation) !== null && !who.isFuriten) {
      choices.push({ kind: "ron", seat: who.seat });
    }

    // ここから下は鳴き。リーチしている人は鳴けない
    if (!canMeldTile || who.isRiichi) {
      return choices;
    }

    // ポン。手牌から出す2枚に赤い5を使うかどうかで、選択肢を分ける
    if (new PonCalculator(who.hand).canPon(tile)) {
      choices.push(...listHandTileSets(who, [tile, tile]).map((tiles): OtherPlayersChoice => ({ kind: "pon", seat: who.seat, tiles })));
    }

    // 大明槓（4回カンした後はできない）。手牌の3枚をすべて使うので、選択肢は1つ
    if (canKan(situation) && new KanCalculator(who.hand).canDaiminkan(tile)) {
      choices.push(...listHandTileSets(who, [tile, tile, tile]).map((tiles): OtherPlayersChoice => ({ kind: "daiminkan", seat: who.seat, tiles })));
    }

    // チー。打牌者の下家（打牌者が上家にあたる人）だけができる。塔子ごとに、赤い5を使うかどうかで選択肢にする
    if (discarder.isLeftPlayerOf(who)) {
      choices.push(
        ...new ChiCalculator(who.hand)
          .chiCandidates(tile)
          .flatMap((tatsu) => listHandTileSets(who, tatsu).map((tiles): OtherPlayersChoice => ({ kind: "chi", seat: who.seat, tiles })))
      );
    }

    return choices;
  };

  return sortBySeatFrom(discarder, otherPlayers)
    .map((player) => ({ player, choices: choicesOf(player) }))
    .filter(({ choices }) => choices.length > 1);
};

// 鳴きで手牌から出す牌の組み合わせ。kinds（種類の並び）の牌を手牌から1枚ずつ選ぶ
// 同じ書き方（種類と赤）の牌はどれを使っても同じなので、1つにまとめる。違いが出るのは赤い5を使うかどうかだけ
// 並びは赤を使わないものが先。1つの組み合わせの中は、手牌と同じ並べ方（種類の順、同じ種類なら赤が先）
const listHandTileSets = (who: GameRoundHandPlayer, kinds: readonly 牌[]): 卓牌[][] => {
  const pick = (rest: readonly 卓牌[], index: number): 卓牌[][] => {
    if (index === kinds.length) {
      return [[]];
    }
    // この種類の牌を1枚選び、残りから次の種類を選ぶ（同じ書き方の組み合わせは、あとでまとめる）
    return sortTableTiles(rest.filter((tile) => tile.kind === kinds[index])).flatMap((tile) =>
      pick(
        rest.filter((other) => other.id !== tile.id),
        index + 1
      ).map((tail) => [tile, ...tail])
    );
  };

  const keyOf = (tiles: readonly 卓牌[]): string => tiles.map(notationOf).join();
  const sets = pick(who.hand.tableTiles, 0).map(sortTableTiles);
  const distinct = sets.filter((tiles, i) => sets.findIndex((other) => keyOf(other) === keyOf(tiles)) === i);
  const redCount = (tiles: readonly 卓牌[]): number => tiles.filter((tile) => tile.red).length;
  return distinct.toSorted((a, b) => redCount(a) - redCount(b));
};

// 加槓・暗槓した牌に対する、他家の選択肢（槍槓）。ロンできる人だけを、カンした人に近い人から並べる（1人分は 何もしない → ロン）
// 加槓にはどの和了形でもロンできる。暗槓には国士無双でしかロンできない。フリテンならできない
export const listChankanChoices = (
  kanPlayer: GameRoundHandPlayer,
  otherPlayers: GameRoundHandPlayer[],
  tile: 卓牌,
  kan: "ankan" | "kakan",
  situation: HandSituation
): OtherPlayerChoices[] => {
  const canRob = (who: GameRoundHandPlayer): boolean => {
    const result = who.judgeWin(tile, "ron", { ...situation, chankan: true });
    return result !== null && (kan === "kakan" || result.decomposition.kind === "thirteen-orphans") && !who.isFuriten;
  };

  return sortBySeatFrom(kanPlayer, otherPlayers)
    .filter(canRob)
    .map((player) => ({ player, choices: [{ kind: "nothing" }, { kind: "ron", seat: player.seat }] }));
};

// 牌を出した人から見て近い順（下家 → 対面 → 上家）に並べる
const sortBySeatFrom = (from: GameRoundHandPlayer, players: GameRoundHandPlayer[]): GameRoundHandPlayer[] => {
  const distance = (player: GameRoundHandPlayer) => (player.index - from.index + 4) % 4;
  return [...players].sort((a, b) => distance(a) - distance(b));
};

// 2つの選択が同じか。オブジェクトが同じ（===）かではなく、中身で比べる
// テストや、将来の通信（GUI からデータとして送られてくる選択）では、一覧と同じオブジェクトは返ってこないため
// 卓の牌は番号だけで比べる（送られてきた種類・赤は見ない。実行には一覧の側の牌を使う）
export const isSameChoice = (a: PlayerChoice | OtherPlayersChoice, b: PlayerChoice | OtherPlayersChoice): boolean => {
  if (a.kind !== b.kind) return false;
  if ("tile" in a && "tile" in b && tileKey(a.tile) !== tileKey(b.tile)) return false;
  if ("seat" in a && "seat" in b && a.seat !== b.seat) return false;
  if ("tiles" in a && "tiles" in b && tileIdsKey(a.tiles) !== tileIdsKey(b.tiles)) return false;
  return true;
};

// 鳴きで手牌から出す牌を比べるための値。番号の集まり（並びは問わない）
const tileIdsKey = (tiles: readonly 卓牌[]): string =>
  tiles
    .map((tile) => tile.id)
    .toSorted((a, b) => a - b)
    .join();

// 選択肢の牌を比べるための値。種類（暗槓・加槓）はそのまま、卓の牌（打牌・リーチ）は番号
const tileKey = (tile: 牌 | 卓牌): string | number => (typeof tile === "string" ? tile : tile.id);

// 選ばれたものを一覧から探して、一覧の側の選択肢を返す。なければ例外
// 返ってきた選択（通信なら外から来たデータ）ではなく、モデルが作った一覧の選択肢を使って実行する
export const findInChoices = <T extends PlayerChoice | OtherPlayersChoice>(choices: readonly T[], choice: T): T => {
  const found = choices.find((c) => isSameChoice(c, choice));
  if (found === undefined) {
    throw new CustomError({ message: "選択肢にないものが選ばれた", choice });
  }
  return found;
};
