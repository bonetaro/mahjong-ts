import { expect, test } from "vitest";
import { arbitrate, type MeldChoice } from "../src/models/Arbiter.js";
import { GameRoundHandPlayer } from "../src/models/GameRoundHandPlayer.js";
import { Person } from "../src/models/Person.js";
import type { OtherPlayersChoice } from "../src/models/PlayerInput.js";
import { parseTableTiles } from "../src/models/TableTile.js";

// 調停役：他家それぞれの答え（聞いた順＝打牌者に近い順）から、何が起きるかを優先順位で1つに決める

const [south, west, north] = [1, 2, 3].map((seat) => new GameRoundHandPlayer(new Person(`P${seat}`), seat));

const nothing: OtherPlayersChoice = { kind: "nothing" };
const ron = (who: GameRoundHandPlayer): OtherPlayersChoice => ({ kind: "ron", who });
const pon = (who: GameRoundHandPlayer): MeldChoice => ({ kind: "pon", who, tiles: parseTableTiles("1m1m") });
const daiminkan = (who: GameRoundHandPlayer): MeldChoice => ({ kind: "daiminkan", who, tiles: parseTableTiles("1m1m1m") });
const chi = (who: GameRoundHandPlayer): MeldChoice => ({ kind: "chi", who, tiles: parseTableTiles("2m3m") });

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
