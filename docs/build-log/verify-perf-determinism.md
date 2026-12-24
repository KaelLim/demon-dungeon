# verify-perf-determinism 驗證報告

結論：兩項發現都重現成立（皆 minor）。實驗全在私有複本進行，共用目錄只新增本報告。

## perf-determinism-1（poison.ts 每步配置）— 成立
環境：seed 3、rogue、3000 隻 zombie（超高血量）、玩家超高血量、暖機 600 步後以 HeapProfiler 取樣 600 步（含 minor/major GC 回收物件）。

| 情境（六把 8 級武器） | 每步總配置 | poison.ts | 平均每步 |
|---|---|---|---|
| 原始碼，3000 怪 | 141.8 KB | 133.3 KB | 1.30 ms |
| 停用 poison | 7.8 KB | 0 | 1.53 ms |
| 改走訪 active.values() | 8.5 KB | 不在前八名 | 1.11 ms |
| 原始碼，400 怪 | 54.0 KB | 24.7 KB | 0.18 ms |

另一次只帶三把武器（飛刀 1 級、大蒜 8、鞭 8）：303.9 KB 中 poison.ts 106.9 KB，改寫後 195.5 KB（其餘多在 enemySystem.step，不在本發現範圍）。
絕對值與比例隨情境而異（35% 到 94%），不完全等於回報的 257.5/180.6 KB，但現象與修法效果一致。
burn.ts、freeze.ts 寫法相同（程式碼確認），未單獨量測。

## perf-determinism-2（hashState 漏欄位）— 成立
讀碼確認 stateHash.ts 未納入 director.segmentTimers／eventTimes、啟用中的機制與其內部狀態、progression.banned（以及 used 次數）。
兩局同輸入跑 3000 步雜湊相同後只改其中一局，修改當下雜湊全部仍相同：

| 修改 | 之後幾步才分歧 |
|---|---|
| mechanics.disable('crit') | 8 |
| segmentTimers 各 +0.5 | 60 |
| eventTimes[0] -20 | 600 |
| 全部項目加入 banned | 2244 |

屬檢查工具缺口；未發現遊戲本身不決定。
