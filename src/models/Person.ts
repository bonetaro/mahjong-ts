/**
 * 人。半荘を通して同じオブジェクトを使う
 * 局の中での席・手牌などは GameRoundHandPlayer が持ち、「誰か」はこの Person を指す（継承ではなくコンポジション）
 */
export class Person {
  // Web 標準の crypto.randomUUID() で UUID v4 を作る
  readonly id: string = crypto.randomUUID();

  constructor(public readonly name: string) {}
}
