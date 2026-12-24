# 核心需求：build-render-ui

> **狀態（integrate）：已處理。** 核心新增 `attackRemoved` 事件，`gameView.ts` 改為訂閱它，讀取物件池閒置區的做法已刪除。

## 1. 攻擊消失事件

- **要什麼**：`attackRemoved: { attack: Attack }`，在攻擊被清除之前發出。
- **為什麼**：爆炸、落雷這類攻擊只存活 1 步，生成、命中、清除都在同一次 `step()` 內完成，渲染層在兩幀之間讀狀態永遠看不到，需要在消失時留下殘影。
- **建議介面**：在 `Game.removeDead()` 歸還攻擊時發出；沒有訂閱者時 `emit` 幾乎零成本。
- **暫時做法**：`src/render/gameView.ts` 的 `afterStep()` 讀取物件池閒置區（`attacks.at(i)`，`i >= activeCount`），依賴「剛歸還的排在最前面」這個實作細節。`Pool` 若改變歸還方式，殘影會漏掉或畫錯，但不影響模擬。有事件後可直接刪除這段。
