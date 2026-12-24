# build-weapons：整合事項

> **狀態（integrate）：全部處理完。** 清單逐行接到根 `index.ts`，子目錄的 `index.ts` 與 `weapons/strings.ts` 已移除；`content.test.ts` 不需要放寬；`MODULES.md` 的光環寫法已改。

沒有核心 API 需求，現有介面足夠。

1. **接上清單**：`src/content/weapons/index.ts` 匯出 `weapons`（16 把）、`src/content/evolutions/index.ts` 匯出 `evolutions`（6 個）。若直接 `import * as content` 使用，清單內不可混入陣列，請逐行匯出各模組或先展開。
2. **`content.test.ts` 的「只引用核心」檢查**：會掃到子目錄的 `index.ts` 而失敗，需排除 `index.ts`。
3. **字串**：把 `src/content/weapons/strings.ts` 的 `weaponStrings` 併入 `src/content/strings.ts`（魔杖兩行與既有內容相同）。若改放別處，`weapons.test.ts` 的「有名稱與說明」要改讀新位置。
4. **文件**：`docs/MODULES.md` 建議光環用 `duration` 等於 `cooldown`。這種寫法在換新的前一步，畫面上會有一幀沒有光環。改用 `garlic.ts` 的寫法（新的出現時舊的才消失）。
