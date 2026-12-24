# verify-collision：覆核 collision 面向的發現

結論：4 項全部重現。collision-1 目前畫面上看不出來（潛在問題），collision-3 目前沒有內容觸發（潛在問題）。
實驗都在 scratchpad 的私有複本執行，共用目錄只新增本報告。未開瀏覽器，未啟動伺服器。

| id | 結果 | 實測 |
|---|---|---|
| collision-1 | 成立（潛在） | max|angle - pangle| = 6.203 弧度（step 78）。但 eternal-scripture 的外觀解析結果是 `orb`（徑向對稱圓），旋轉值跳動在現有佔位圖上看不出來；換成有方向性的書本圖後才會出現一步的倒轉。 |
| collision-2 | 成立 | 1200 步、1858 次命中中有 20 次間隔 1～4 步（約 1.08%），全部在 step % 240 === 1。 |
| collision-3 | 成立（潛在） | 預期 ['tall']，實得 ['ball']。src/content 沒有任何模組使用 hurtbox。 |
| collision-4 | 成立 | 弱怪首次命中步數：冰凍 0/1/5/10 隻為 1/2/6/11；10 隻時之後每 34 步一次（原為 30）；40 隻時 150 步內完全打不到。 |

建議修法（未實作）：
1. 聖典的 orbit 讓 pangle 與 angle 保持連續（例如跨圈時 pangle 減 TAU），或渲染端對角度取最短差。
2. 換批時把舊書的 hits 紀錄帶到新書。
3. sortByReach 對方框受擊框改用實際的掃掠進入時間。
4. stepContact 挑選時略過已被取消資格（凍結）的怪物。
