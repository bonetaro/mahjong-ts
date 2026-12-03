import { logger } from "./logging.js";

// 例外を投げると同時に、内容をログ（error）に出す
// 引数は文字列でもオブジェクトでもよい。message は次の順で決める：文字列ならそのまま／message を持つオブジェクトならその値／それ以外は JSON
// 元の値は、標準の cause（ES2022）に入れる。metadata があればそちらを cause にする
export class CustomError extends Error {
  constructor(messageOrObject: unknown, metadata?: unknown) {
    const message = CustomError.toMessage(messageOrObject);
    super(message, { cause: metadata ?? messageOrObject });
    this.name = "CustomError";

    if (metadata !== undefined) {
      logger.error(message, CustomError.stringify(metadata));
    } else if (typeof messageOrObject === "string") {
      logger.error(messageOrObject);
    } else {
      logger.error(CustomError.stringify(messageOrObject));
    }
  }

  private static toMessage(value: unknown): string {
    if (typeof value === "string") {
      return value;
    }

    if (typeof value === "object" && value !== null && "message" in value && typeof value.message === "string") {
      return value.message;
    }

    return CustomError.stringify(value);
  }

  private static stringify(value: unknown): string {
    // JSON.stringify は undefined や関数を渡すと undefined を返すので、そのときは String で文字にする
    return JSON.stringify(value, null, 2) ?? String(value);
  }
}
