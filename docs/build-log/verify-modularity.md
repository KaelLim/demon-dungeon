# verify-modularity：modularity 面向發現的覆核

結論：6 項全部重現，皆成立。所有改檔實驗都在私有複本進行，共用目錄只新增本報告。

| id | 結果 | 實測 |
|---|---|---|
| modularity-1 | 成立 | 清空 weapons／evolutions／passives／pickups／characters／mechanics 任一類，`pnpm build` 結束碼 2（共通測試檔 TS2367 等）；enemies、waves 為 0。`vitest run`：weapons、characters 報 No test suite found，mechanics 報 No test found in suite「機制停用後還原」；evolutions、passives、pickups 測試通過。 |
| modularity-2 | 成立 | 加第二張 60 秒波次：id `attic` 時 director.duration = 60，`dungeon` 時仍 900，`game.warnings` 皆為空。`src/app`、`src/ui` 沒有任何 waveId（只有 sim/runner 與 core）。 |
| modularity-3 | 成立 | 照文件原樣加 orbitBook、acidPool、holyWand（strings 只加 .name）：5 failed / 868 passed。MODULES.md 未提 8 級規則，.desc 寫成選填；lootDrops 的 TABLE 也未提。 |
| modularity-4 | 成立 | 用文件的 magnetism、knockback 覆寫實檔，`vitest run src/content/mechanics`：4 failed / 51 passed。 |
| modularity-5 | 成立 | 磁吸吸起寶石後再撿磁鐵，disable('magnetism') 後 attracted=false、speed=0。 |
| modularity-6 | 成立（影響小） | 復活後 disable('revival')，player.invuln 仍為 120（一般受傷無敵 24）。 |

## 嚴重度補充

- modularity-1：清空整個種類需要刪多行；規格字面是「拿掉任何一行」。遊戲本身與 `vite build` 不經 tsc 的部分未受此型別錯誤影響（未另外實跑 vite build），問題在共通測試檔。嚴重度可議。
- modularity-2：目前內容只有一張波次表，新增第二張時才會發生。
- 原發現中「單獨移除任何一行全過（79/79）」本次未覆核。
