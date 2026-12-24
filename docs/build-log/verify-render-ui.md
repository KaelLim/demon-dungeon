# verify-render-ui：覆核 render-ui 面向的發現

結論：8 項全部重現成立。改檔實驗都在私有複本進行，共用工作目錄只新增本報告。

| id | 結果 | 實測 |
|---|---|---|
| render-ui-1 | 成立 | 1920x1080、DPR 2，demon-lord 半徑 38：圖集格 112 px、unit 37.33，圖實際只分到 74.7 px，畫面直徑 228 px（放大約 3.05 倍）。1024 px 條紋圖在場上糊成近乎素色方塊。`Look` 沒有解析度欄位。條紋是偏極端的測試圖。 |
| render-ui-2 | 成立 | `weapon:whip` 換成 image 後 3 秒：`shots.add` 0 次、`drawVector` 37 次。 |
| render-ui-3 | 成立 | 勾「無敵」後焦點在 checkbox；按 D、Esc、F2 後 x 仍為 0、state running、hitboxes false；blur 後按 D 可移動。select 未實測，但同一段 `closest('input, select, textarea')`。 |
| render-ui-4 | 成立 | `tsc -p tsconfig.json`：atlas.ts(163,35) TS2339，rc=2。`build` 腳本先跑 typecheck。 |
| render-ui-5 | 成立 | 鞭 10 秒時進化、模擬到 100 秒：結算列「鞭」6192 傷害、seconds=100、每秒 61.9（應約 619）。 |
| render-ui-6 | 成立 | greed=2：提示「25 金幣」實得 50；卡片「獲得 25 金幣」按下後 gold +50。 |
| render-ui-7 | 成立 | pending 8，按住 Enter（首次 + 5 次重複 keydown）後剩 2。 |
| render-ui-8 | 成立 | 倍率 0 時「前進一步」stepCount +0；暫停時 +1，但截圖中場景被遮到很暗，選單按鈕蓋住玩家。按鈕文字已註明「（暫停時）」，主要問題是遮罩。 |

截圖：`/private/tmp/claude-501/s/744614291297/scratchpad/verify-render-ui/pw/`（boss.png、paused.png）。
自行啟動的 vite（埠 47741）已依 PID 關閉。
