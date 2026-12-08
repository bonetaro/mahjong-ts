import { logger } from "../src/lib/logging.js";

logger.level = "debug";

// logger.consoleLogger.silent = true;
logger.fileLogger.silent = true;

// 端末の色（赤い5など）は付けない（出力先や CI の設定で結果が変わらないように）。色を確かめるテストだけ、FORCE_COLOR=1 にする（tests/helpers/color.ts）
process.env.FORCE_COLOR = "0";
