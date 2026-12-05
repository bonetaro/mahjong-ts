import { CustomError } from "../lib/CustomError.js";
import { StartingScore } from "./HandSettlement.js";
import type { Person } from "./Person.js";

// 半荘を通した持ち点。人（Person の id）ごとに持つ
// Person は「誰か」を表すだけにして、対局の中で変わる状態（持ち点）はここに置く
export class ScoreBoard {
  private readonly scores = new Map<string, number>();

  constructor(persons: readonly Person[]) {
    persons.forEach((person) => {
      this.scores.set(person.id, StartingScore);
    });
  }

  scoreOf(person: Person): number {
    const score = this.scores.get(person.id);
    if (score === undefined) {
      throw new CustomError({ message: "持ち点がない人", name: person.name });
    }

    return score;
  }

  add(person: Person, delta: number): void {
    this.scores.set(person.id, this.scoreOf(person) + delta);
  }

  // 順位の高い順。同じ点なら、persons の並び（起家から）で前にいる人を上にする
  ranking(persons: readonly Person[]): { readonly person: Person; readonly score: number }[] {
    // sort は安定ソート（同じ値なら元の順番を保つ）なので、点だけで比べれば同じ点の人は起家に近い順に残る
    return persons.map((person) => ({ person, score: this.scoreOf(person) })).sort((a, b) => b.score - a.score);
  }
}
