# build-sim：無頭模擬器

## 用法

```
pnpm sim -- --seed 1 --minutes 15 --bot kite --character <id>   一局的完整報告
pnpm sim --seeds 1-20 --character all --bot idle,kite           多種子批次與彙總表
pnpm sim --check determinism --seed 1 --minutes 5               同種子跑兩次，每秒比對雜湊
pnpm sim --check removal                                        逐一移除每個模組，各跑 60 秒
pnpm sim --list ／ --help
```

- 結束碼：0 正常；1 例外、NaN、無限值、數量失控、流程卡住或檢查未通過；2 參數錯誤。死亡不算異常。
- 升級策略 `--picks`：`random`、`weapons`、`evolve`（湊進化）、`list:id,id`。
- `--mod might:percent:0.5` 可加任意數值，方便試平衡；`--out 檔案` 另存 JSON。
- `--content 路徑` 可重複，用來測尚未接進 `src/content/index.ts` 的子目錄清單。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/sim/runner.ts` | 跑一局、收集統計 |
| `src/sim/guard.ts` | 每步檢查無效數值與實體數量 |
| `src/sim/bots.ts`、`pickers.ts` | 機器人、升級策略 |
| `src/sim/checks.ts` | 決定性與移除檢查 |
| `src/sim/format.ts` | 文字報告 |
| `scripts/sim.ts`、`jobs.ts` | 指令列、子行程平行執行與逾時 |

## 判讀注意

- 移除檢查為了在 60 秒內碰到較多模組，壓縮整條時間軸，並給予極高生命、10 倍經驗與大範圍撿取。它只看「會不會壞」，數字不可用於平衡。它在記憶體中過濾清單，不會改檔案；模組互相 import 的問題由 `content.test.ts` 檢查。
- 移除檢查只跑一個種子（可用 `--seed` 更換），60 秒內只有部分局會觸發進化（看「進化」欄），進化後武器的執行路徑覆蓋有限。
- 平行執行時毫秒數會偏高，量效能請跑單局。
- `kite` 是簡單的走位程式，不代表真人水準；適合比較改動前後，不適合判定絕對難度。
- `kite` 的避敵距離與撿取意願，是用當時未完成的內容、24 個種子比較 7 組參數後選的（等級最高的一組）。
- 單局模式在本行程執行，沒有逾時；內容若有無窮迴圈需手動中斷。批次每局 20 分鐘、移除檢查每局 3 分鐘逾時。

## 給整合者

- 核心把 NaN 傷害當成 0，不會報錯；模擬器在 `final` 階段最後掛 hook 才抓得到。
- `Director` 的波次定義是 private，報告中的波次 id 是依 `Game` 的挑選規則推得。沒有必要為此修改核心。

## 實際跑過的驗證（2026-12-24，內容仍在變動）

- `src/sim/sim.test.ts` 20/20 通過，自己路徑的型別檢查無錯誤。沒有跑全專案測試。
- 以各子目錄清單組成的 79 個模組做移除檢查：0 個會壞，約 6 秒。
- 決定性檢查：種子 1～3、高生命跑完 15 分鐘加延長時間，各 961 個時間點相同。
- 反向驗證：故意寫的壞模組（拋錯、`process.exit`、`Math.random`）都被抓到並回傳 1；參數錯誤回傳 2。逾時終止沒有實際測過。
