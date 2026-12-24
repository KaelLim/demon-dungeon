# 審查：可加可減（review-modularity）

結論：從 `index.ts` 拿掉「任何單一一行」確實成立；拿掉「某種類的全部」時型別檢查與建置會失敗。新增模組大致順暢，但新增波次會取代整局或無法遊玩，且文件漏寫數個會讓測試失敗的規則。

所有改檔實驗都在私有複本進行，沒有動共用目錄的程式。`stress.test.ts`（效能測試）全程排除，未執行。

## 實際跑過

| 項目 | 結果 |
|---|---|
| 逐行刪除 `index.ts`（79 行，各跑兩份 tsc、完整測試、3 分鐘壓縮模擬） | 79／79 全過 |
| 隨機刪掉約四成模組（6 組，tsc＋測試＋模擬） | 6／6 全過 |
| 刪掉某種類的全部（8 種） | 模擬 8／8 可跑；tsc 6 種失敗，測試 3 種失敗 |
| 11 個機制在正式內容中反覆停用／啟用（各 20000 步） | 不崩潰、加成無殘留 |
| content 模組互相 import | 無（非測試檔只引用核心） |
| 核心寫死內容 id | 無 |
| 照文件新增武器 2、怪物 1、被動 1、機制 1、進化 1 | 型別檢查過、遊戲中有作用；測試 5 項失敗（見 modularity-3） |

## 發現

### modularity-1（major）刪掉某種類的全部，`pnpm build` 失敗
`Object.values(content).filter((m) => m.kind === 'evolution')` 在該種類不存在時觸發 TS2367。武器、進化、被動、掉落物、角色、機制皆如此，錯誤都在各種類的共通測試檔。`pnpm build` 會先跑 typecheck，因此無法建置。另外角色、武器清空時共通測試檔報 "No test suite found"，機制清空時 `content.test.ts` 報 "No test found in suite 機制停用後還原"。遊戲本身可跑，`MODULES.md` 也寫「全部角色、武器或波次：仍可執行」。
重現：`grep -v "'./evolutions/" src/content/index.ts` 的結果覆寫回去，執行 `pnpm build`，結束碼 2。
備註：怪物與波次清空時沒有問題。

### modularity-2（major）新增波次會取代整局，或完全玩不到
`app.ts` 的 `startGame` 沒有傳 `waveId`，也沒有選擇介面；`Game.pick` 取 id 排序最前者。完整內容加一張 60 秒的波次：id 為 `attic` 時本局長度由 900 變 60；id 為 `dungeon` 時仍是 900，永遠用不到。沒有警告，`MODULES.md` 未提。

### modularity-3（minor）文件步驟漏寫，範例照抄會讓測試失敗
照 `MODULES.md` 新增 orbit-book、acid-pool、holy-wand 後 5 項測試失敗：
- 一般武器必須剛好 8 級、進化武器 1 級；範例只有 1～3 級。
- 武器的 `.desc` 必填；文件寫「需要說明時再加」。
- 同一把武器只能有一個進化配方；範例 holy-wand 與現有的 evolveStarWand 衝突，`result` 也不存在。
- 新掉落物要列入怪物 `drops` 或 `lootDrops.ts` 的表才會出現，文件沒寫（讀碼所得）。

### modularity-4（minor）文件的機制範例與實際檔案不同，且會留下殘留
標示為 `mechanics/magnetism.ts`、`knockback.ts` 的範例換進專案後 4 項測試失敗：磁吸範例會吸寶箱（無視同份文件的 `no-magnet`），停用時放開所有掉落物；擊退範例停用後怪物繼續滑行。

### modularity-5（minor）停用磁吸會放開磁鐵道具吸住的寶石
寶石先被磁吸吸起、再撿磁鐵，之後停用磁吸，寶石停下。`pulled` 仍含該 uid。檔內註解明言不影響磁鐵吸起的。

### modularity-6（minor）停用復活後，它給的無敵仍在
復活後立刻停用，`player.invuln` 仍為 120（2 秒）。`levelUpGuard` 有收回自己給的無敵，`revival` 的 `onDispose` 只清衝擊波。
