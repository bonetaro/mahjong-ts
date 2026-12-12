import type { Random } from "../lib/Random.js";

export class Dice {
  private _num: number | undefined; // 振る前は undefined
  private emojiList = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

  get num(): number {
    if (this._num === undefined) {
      throw new Error("サイコロをまだ振っていない");
    }

    return this._num;
  }

  // 乱数は外から受け取る（対局を再現できるように。Random.ts）
  roll(random: Random): void {
    this._num = Math.floor(random() * 6) + 1;
  }

  toEmoji(withChar = true): string {
    const str = this.emojiList[this.num - 1];

    if (withChar) {
      return `${str} (${this.num})`;
    }

    return str;
  }
}
