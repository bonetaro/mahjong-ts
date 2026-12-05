import { expect, test } from "vitest";
import { EventBus } from "../src/lib/EventBus.js";

type TestEvent = { readonly type: "a"; readonly value: number } | { readonly type: "b"; readonly text: string };

test("話題を指定して購読すると、その type の出来事だけを受け取る", () => {
  const bus = new EventBus<TestEvent>();
  const values: number[] = [];
  // event は { type: "a"; value: number } に絞られているので、value が使える
  bus.subscribe("a", (event) => values.push(event.value));

  bus.publish({ type: "a", value: 1 });
  bus.publish({ type: "b", text: "x" });
  bus.publish({ type: "a", value: 2 });

  expect(values).toEqual([1, 2]);
});

test("全部を購読すると、すべての出来事を発行した順に受け取る", () => {
  const bus = new EventBus<TestEvent>();
  const received: TestEvent[] = [];
  bus.subscribeAll((event) => received.push(event));

  bus.publish({ type: "a", value: 1 });
  bus.publish({ type: "b", text: "x" });

  expect(received).toEqual([
    { type: "a", value: 1 },
    { type: "b", text: "x" },
  ]);
});

test("1つの出来事は、購読した順に配る（話題の購読と全部の購読が混ざっていても）", () => {
  const bus = new EventBus<TestEvent>();
  const order: string[] = [];
  bus.subscribe("a", () => order.push("1"));
  bus.subscribeAll(() => order.push("2"));
  bus.subscribe("a", () => order.push("3"));

  bus.publish({ type: "a", value: 1 });

  expect(order).toEqual(["1", "2", "3"]);
});

test("購読をやめる関数を呼ぶと、それ以降は受け取らない", () => {
  const bus = new EventBus<TestEvent>();
  const values: number[] = [];
  const unsubscribe = bus.subscribe("a", (event) => values.push(event.value));

  bus.publish({ type: "a", value: 1 });
  unsubscribe();
  bus.publish({ type: "a", value: 2 });

  expect(values).toEqual([1]);
});

test("配っている途中で購読をやめても、ほかの購読者には配られる", () => {
  const bus = new EventBus<TestEvent>();
  const order: string[] = [];
  const unsubscribe = bus.subscribeAll(() => {
    order.push("1");
    unsubscribe();
  });
  bus.subscribeAll(() => order.push("2"));

  bus.publish({ type: "a", value: 1 });
  bus.publish({ type: "a", value: 2 });

  expect(order).toEqual(["1", "2", "2"]);
});

test("購読者が例外を出すと、発行した側に伝わる（握りつぶさない）", () => {
  const bus = new EventBus<TestEvent>();
  bus.subscribeAll(() => {
    throw new Error("表示の誤り");
  });

  expect(() => bus.publish({ type: "a", value: 1 })).toThrow("表示の誤り");
});
