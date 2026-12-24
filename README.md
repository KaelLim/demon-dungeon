# 惡魔地下城

類 Vampire Survivors 的生存遊戲。目前是瀏覽器版的程式底子，畫面一律用幾何圖形佔位，重點在機制。

## 開始

需要 Node 22.12 以上與 pnpm。

```
pnpm install
pnpm dev        開發伺服器，依畫面顯示的網址開啟
pnpm build      型別檢查並輸出到 dist/
pnpm typecheck  只做型別檢查
pnpm test       全部測試
pnpm sim        無頭模擬器
```

`pnpm test` 內含效能測試，機器忙碌時可能誤報超標，閒置時重跑即可。

## 怎麼玩

選角色與本局長度後開始。武器會自動攻擊，你只負責移動。撿經驗寶石升級，每次從選項中挑一個。
撐到時間結束就算獲勝，之後死神會登場。

| 操作 | 按鍵 |
|---|---|
| 移動 | WASD、方向鍵、手把左搖桿 |
| 選升級 | 數字鍵，或方向鍵加 Enter；手把用方向鍵加 A |
| 暫停 | Esc 或 P；手把 Start |
| 除錯面板 | F1 或 ` |
| 顯示 hitbox | F2 |

**進化**：武器升到 8 級並持有指定被動，再開一個寶箱。寶箱由菁英與 Boss 掉落。

| 武器 | 被動 | 進化為 |
|---|---|---|
| 鞭 | 生命之器 | 血鞭 |
| 魔杖 | 急促沙漏 | 星辰法杖 |
| 飛刀 | 鷹羽 | 千刃風暴 |
| 斧 | 擴散燭台 | 死神鐮 |
| 聖經 | 束縛之線 | 永恆聖典 |
| 閃電戒指 | 鏡影戒 | 雷霆審判 |

## 除錯面板

按 F1，或在網址加 `?debug`。可以生成怪物、取得或移除武器與被動、開關機制、修改數值、無敵、快轉、逐格前進（停住時選單移到底部，不遮場景）。
其他網址參數：`?seed=文字` 固定種子，`?duration=秒數` 設定本局長度，`?wave=id` 指定波次表。

## 加減模組

武器、怪物、被動、掉落物、角色、波次、機制、進化都是 `src/content/` 內的獨立檔案。

- **移除**：刪掉 `src/content/index.ts` 的那一行。引用到它的地方會警告並降級，不會崩潰。
- **新增**：寫一個模組檔，在 `index.ts` 加一行，在 `strings.ts` 加上名稱（武器還要說明）。

範例與規則見 [docs/MODULES.md](docs/MODULES.md)。換成正式美術只需要改 `src/render/looks.ts`，圖檔的大小、方向與解析度規則寫在該檔開頭。

## 模擬器

不開畫面，由機器人跑完整局並輸出報告，用來抓錯與調整平衡。

```
pnpm sim --seed 1 --character knight --picks evolve                      一局的完整報告
pnpm sim --seeds 1-24 --character all --bot kite,idle --picks evolve     多局彙總
pnpm sim --check determinism --seed 1                                    同種子跑兩次，結果必須相同
pnpm sim --check removal                                                 逐一移除每個模組，確認不會壞
pnpm sim --help                                                          全部選項
```

`kite` 會閃避並撿寶石，`idle` 站著不動。機器人不代表真人水準，適合比較修改前後的差異。

## 文件

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)：架構、每步順序、傷害管線、命中規則
- [docs/MODULES.md](docs/MODULES.md)：如何加減模組、標籤、調整平衡
- `docs/build-log/`：各階段的完整報告
