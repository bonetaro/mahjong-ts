// 型付きのイベントバス（Pub/Sub）
// 発行する側（publish）と購読する側（subscribe）は、互いを知らない。間にこのバスを置くだけ
// 出来事は type で見分ける判別可能なユニオンにし、type を話題（トピック）として購読する
//
// 決まり
// - 配るのは同期的に、購読した順。publish から戻ったときには、全員に配り終わっている
// - 購読者が例外を出したら、そのまま呼び出し元（発行した側）に伝わる。表示などの誤りに気づけるように、握りつぶさない
// - 購読者は、受け取った出来事を書き換えない（型でも readonly にしておく）

type Handler<E> = (event: E) => void;

export class EventBus<E extends { readonly type: string }> {
  // 購読者の一覧。話題ごとの購読も、全部の購読も、1つの一覧に購読した順で入れる
  private handlers: Handler<E>[] = [];

  // 話題（type）を1つ指定して購読する。受け取る出来事は、その type の型に絞られる（Extract）
  // 戻り値は、購読をやめる関数
  subscribe<T extends E["type"]>(type: T, handler: Handler<Extract<E, { type: T }>>): () => void {
    // 型の述語（e is ...）で、type が一致した出来事を Extract の型に絞る
    const isTarget = (event: E): event is Extract<E, { type: T }> => event.type === type;

    return this.add((event) => {
      if (isTarget(event)) {
        handler(event);
      }
    });
  }

  // すべての出来事を購読する（表示・牌譜の記録・デバッグ用のログなど）
  subscribeAll(handler: Handler<E>): () => void {
    return this.add(handler);
  }

  publish(event: E): void {
    // 配っている途中で購読をやめる人がいても、一覧の並びが崩れないように、写してから回す
    [...this.handlers].forEach((handler) => {
      handler(event);
    });
  }

  // 購読者を足し、やめるための関数を返す。返す関数は、足した handler をクロージャで覚えている
  private add(handler: Handler<E>): () => void {
    this.handlers = [...this.handlers, handler];

    return () => {
      this.handlers = this.handlers.filter((h) => h !== handler);
    };
  }
}
