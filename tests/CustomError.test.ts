import { describe, expect, test } from "vitest";
import { CustomError } from "../src/lib/CustomError.js";

describe("CustomError", () => {
  test("文字列なら、そのまま message になる", () => {
    const error = new CustomError("山が空です");

    expect(error.message).toBe("山が空です");
    expect(error.name).toBe("CustomError");
    expect(error).toBeInstanceOf(Error);
  });

  test("message を持つオブジェクトなら、その値が message になり、元の値は cause に入る", () => {
    const value = { message: "鳴けるプレイヤーが1人ではない", count: 2 };
    const error = new CustomError(value);

    expect(error.message).toBe("鳴けるプレイヤーが1人ではない");
    expect(error.cause).toBe(value);
  });

  test("それ以外のオブジェクトは、JSON が message になる", () => {
    const error = new CustomError({ tile: "1m" });

    expect(error.message).toBe(JSON.stringify({ tile: "1m" }, null, 2));
  });

  test("metadata があれば、cause は metadata になる", () => {
    const error = new CustomError("hand tiles count must be 13", ["1m"]);

    expect(error.message).toBe("hand tiles count must be 13");
    expect(error.cause).toEqual(["1m"]);
  });

  test("undefined でも message は文字になる", () => {
    expect(new CustomError(undefined).message).toBe("undefined");
  });
});
