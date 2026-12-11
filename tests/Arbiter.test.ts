import { expect, test } from "vitest";
import { arbitrate, type MeldChoice } from "../src/models/Arbiter.js";
import type { OtherPlayersChoice } from "../src/models/PlayerInput.js";
import { parseTableTiles } from "../src/models/TableTile.js";
import type { PlayerIndex } from "../src/types/MahjongTypes.js";

// 調停役：他家それぞれの答え（聞いた順＝打牌者に近い順）から、何が起きるかを優先順位で1つに決める
// 答えも結果もデータ（人は席の番号）なので、プレイヤーを作らずに確かめられる

const [south, west, north]: PlayerIndex[] = [1, 2, 3];

const nothing: OtherPlayersChoice = { kind: "nothing" };
const ron = (seat: PlayerIndex): OtherPlayersChoice => ({ kind: "ron", seat });
const pon = (seat: PlayerIndex): MeldChoice => ({ kind: "pon", seat, tiles: parseTableTiles("1m1m") });
const daiminkan = (seat: PlayerIndex): MeldChoice => ({ kind: "daiminkan", seat, tiles: parseTableTiles("1m1m1m") });
const chi = (seat: PlayerIndex): MeldChoice => ({ kind: "chi", seat, tiles: parseTableTiles("2m3m") });

test.each<[string, OtherPlayersChoice[], ReturnType<typeof arbitrate>]>([
  ["誰にも聞いていない", [], { kind: "nothing" }],
  ["全員が何もしない", [nothing, nothing], { kind: "nothing" }],
  ["ロンは鳴きより優先する", [chi(south), ron(west), pon(north)], { kind: "ron", winners: [west] }],
  ["ロンが2人なら、2人とも答えの順（打牌者に近い順）に返す（ダブロン）", [ron(south), nothing, ron(north)], { kind: "ron", winners: [south, north] }],
  ["ロンが3人なら、三家和", [ron(south), ron(west), ron(north)], { kind: "triple-ron" }],
  ["ポンはチーより優先する（チーの人が先に聞かれていても）", [chi(south), pon(west)], { kind: "meld", choice: pon(west) }],
  ["大明槓もチーより優先する", [chi(south), nothing, daiminkan(north)], { kind: "meld", choice: daiminkan(north) }],
  ["ほかに何もなければチー", [chi(south), nothing], { kind: "meld", choice: chi(south) }],
])("%s", (_, answers, expected) => {
  expect(arbitrate(answers)).toEqual(expected);
});
