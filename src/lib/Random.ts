// 乱数。0 以上 1 未満の数を返す関数（Math.random と同じ形）
// 対局で使う乱数（洗牌・サイコロ）は、すべて外から渡す。種から作った乱数を渡せば、同じ選択の列で同じ対局を再現できる
export type Random = () => number;

// 種（seed）から決まった乱数の列を返す（mulberry32。32ビットの状態を持つ疑似乱数）
// 線形合同法（state * a + c）は下位のビットの周期が短いので、ビットをかき混ぜる処理（xor とかけ算）を足した方式を使う
// 暗号には使えない（次の値を予想できる）。対局の再現に使う
export const seededRandom = (seed: number): Random => {
  let state = seed >>> 0;
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};
