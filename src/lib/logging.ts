import { stripVTControlCharacters } from "node:util";
import * as winston from "winston";

// ログの時刻の書式（winston の format.timestamp が使う記号。ss は秒、SS は秒の小数部なので注意）
const TimestampFormat = "YYYY-MM-DD HH:mm:ss";

class Logger {
  public consoleLogger: winston.Logger;
  public fileLogger: winston.Logger;

  constructor() {
    this.consoleLogger = this.createConsoleLogger();
    this.fileLogger = this.createFileLogger();
  }

  // レベルは winston のロガーに持たせ、このクラスでは持たない（2か所に持つとずれるため）
  get level(): string {
    return this.consoleLogger.level;
  }

  set level(value: string) {
    this.consoleLogger.level = value;
    this.fileLogger.level = value;
  }

  set silent(value: boolean) {
    this.consoleLogger.silent = value;
    this.fileLogger.silent = value;
  }

  // 何でも受け取れるように unknown にする（any と違い、確かめずには使えない）。オブジェクトは JSON の文字列にする
  private log = (level: string, message: unknown, meta?: unknown): void => {
    const text = typeof message === "object" ? JSON.stringify(message) : String(message);

    this.consoleLogger.log(level, text, meta);
    this.fileLogger.log(level, text, meta);
  };

  debug = (message: unknown, meta?: unknown): void => {
    this.log("debug", message, meta);
  };

  info = (message: unknown, meta?: unknown): void => {
    this.log("info", message, meta);
  };

  error = (message: unknown, meta?: unknown): void => {
    this.log("error", message, meta);
  };

  createFileLogger = (): winston.Logger => {
    return winston.createLogger({
      level: "info", // 初期値（winston の既定値と同じ）。変えるときは logger.level に代入する
      transports: [
        new winston.transports.File({ dirname: "logs", filename: "error.log", level: "error" }),
        new winston.transports.File({ dirname: "logs", filename: "combined.log" }),
      ],
      format: winston.format.combine(
        winston.format.timestamp({ format: TimestampFormat }), // info.timestamp に時刻を入れる
        winston.format.printf((info): string => {
          // 引数を展開する
          const {
            level, // デフォルトで level と message が渡る
            message,
            timestamp, // 上の format.timestamp() が入れた時刻
            ...etc // その他の内容は JSON で表示する
          } = info;

          // その他の内容（etc）があれば、JSON にして次の行から出す
          const detail = etc && Object.keys(etc).length ? `\n${JSON.stringify(etc, null, 2)}` : "";

          // 端末の色の記号（赤い5など）は、ファイルには書かない
          return stripVTControlCharacters(`[${timestamp}] ${level}: ${message}${detail}`);
        })
      ),
    });
  };

  createConsoleLogger = (): winston.Logger => {
    return winston.createLogger({
      level: "info", // 初期値（winston の既定値と同じ）。変えるときは logger.level に代入する
      transports: [new winston.transports.Console()],
      format: winston.format.combine(
        winston.format.timestamp({ format: TimestampFormat }), // info.timestamp に時刻を入れる
        winston.format.printf((info): string => {
          // 引数を展開する
          const {
            level, // デフォルトで level と message が渡る
            message,
            timestamp, // 上の format.timestamp() が入れた時刻
            ...etc // その他の内容は JSON で表示する
          } = info;

          // その他の内容（etc）があれば、JSON にして次の行から出す。コンソールでは、info のときは出さない
          const detail = etc && Object.keys(etc).length ? `\n${JSON.stringify(etc, null, 2)}` : "";

          return `[${timestamp}] ${level}: ${message}${level !== "info" ? detail : ""}`;
        })
      ),
    });
  };
}

export const logger = new Logger();
