# mahjong-ts

[![CI](https://github.com/bonetaro/mahjong-ts/actions/workflows/ci.yml/badge.svg)](https://github.com/bonetaro/mahjong-ts/actions/workflows/ci.yml)

麻雀をtypescriptで実装してみました。

麻雀ゲームをつくるのが目的ではありません。

## 必要なもの

- Node.js 26 以上（`.nvmrc` があるので、nvm などを使っていれば `nvm use` で切り替わります）

## 実行

```
git clone https://github.com/bonetaro/mahjong-ts.git
cd mahjong-ts/
npm ci
npm start
```

ビルドは不要です。[tsx](https://tsx.is/) で TypeScript のまま実行します。

## 開発用のコマンド

```
npm test            # テスト（Vitest）
npm run typecheck   # 型チェック（tsc）
npm run lint        # Lint（Biome）
npm run format      # 整形（Biome。ファイルを書き換える）
npm run check       # Lint と整形の確認をまとめて行う（書き換えない）
npm run circular    # 循環参照の検出（dpdm。型だけの import は数えない）
```

Vitest は型チェックをしないので、テストと型チェックは別々に実行してください。

Windows では、ドライブ文字が大文字のパス（`C:\...`）から `npm test` を実行してください。小文字（`c:\...`）から実行すると、Vitest が二重に読み込まれてテストが失敗します。
