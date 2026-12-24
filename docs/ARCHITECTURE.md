# 架構

## 重點

- 模擬與畫面分離。`src/core/` 可以在 Node 內獨立執行，不知道 PixiJS、DOM，也不知道有哪些內容模組。
- 每次 `game.step()` 固定前進 1/60 秒。同一種子加同一輸入序列，得到完全相同的狀態。
- 內容模組只透過核心互動，由 `src/content/index.ts` 一行一個註冊。

## 目錄與依賴方向

```
app ──→ render, ui, strings ──→ core
 │                      ↑
 └──→ content ──────────┘        sim、scripts ──→ core, content
```

| 目錄 | 內容 | 可以引用 |
|---|---|---|
| `src/core/` | 模擬 | 只有自己 |
| `src/content/` | 模組定義、`strings.ts` 字串表 | `core`；模組之間不可互相引用 |
| `src/render/` | 繪圖，只讀 `game` | `core` |
| `src/strings/` | 介面文字 `ui.ts`，以及合併模組文字的統一入口 `index.ts`；換語系時替換這兩張表 | `core`、`content/strings.ts` |
| `src/ui/` | HUD 與選單 | `core`、`strings` |
| `src/app/` | 進入點、輸入、除錯面板 | 全部 |
| `src/sim/`、`scripts/` | 無頭模擬 | `core`、`content` |

`purity.test.ts` 檢查核心的邊界；`content.test.ts` 檢查模組只引用核心，且不使用 `Math.random`、`Date`、`performance`。

### 核心檔案

| 檔案 | 職責 |
|---|---|
| `game.ts` | 狀態機、每步順序、生成實體、具名亂數流 |
| `config.ts` | 步長、碰撞圖層、玩家數值定義、`GameConfig` |
| `entities.ts` | `Player`、`Enemy`、`Attack`、`Pickup` 的欄位 |
| `modules.ts` | 8 種模組定義的型別與 `defineXxx` |
| `registry.ts` | 模組登錄、查詢、缺漏警告 |
| `damage.ts` | 傷害管線與 `DamageInfo` |
| `combat.ts` | 攻擊移動、命中規則、接觸傷害、結算 |
| `enemySystem.ts` | 怪物行為、移動、擊退、空間索引 |
| `separation.ts` | 怪物互推的計算 |
| `weaponSystem.ts` | 武器數值、冷卻、連發 |
| `pickupSystem.ts` | 掉落、合併、吸取、撿取 |
| `progression.ts` | 經驗、升級選項、武器與被動、進化、寶箱 |
| `director.ts` | 波次、陣型、重新定位、時間軸結束 |
| `holdTimer.ts` | 武器實際持有秒數，供結算畫面與模擬報表計算每秒傷害 |
| `mechanics.ts` | 機制的啟用與停用 |
| `gameEvents.ts` | 事件清單 |
| `helpers.ts` | 給內容作者的輔助函式 |
| `stateHash.ts` | `hashState(game)`，比對兩局是否相同 |

其餘（`math`、`rng`、`shapes`、`spatialHash`、`stats`、`events`、`pool`）是不含遊戲規則的基礎元件。

## 使用方式

```ts
import { Game } from './core';
import * as content from './content';

const game = new Game({ content, seed: 42, onWarn: console.warn });

// 固定步長主迴圈
accumulator += Math.min(frameSeconds, 0.25);
while (accumulator >= DT) {
  game.input.moveX = x; // -1..1
  game.input.moveY = y; // 向下為正
  game.step();
  accumulator -= DT;
}
// 內插：prev + (now - prev) * alpha；state 不是 'running' 時 alpha 固定用 1
const alpha = game.state === 'running' ? accumulator / DT : 1;
```

## 狀態機

```
running ──升級──→ levelup ──chooseUpgrade / skipUpgrade（全部選完）──→ running
running ←─resume── paused ←─pause── running
running ──死亡或時間軸結束──→ gameover（result：victory / defeat）
```

- 只有 `running` 時 `step()` 會前進，其他狀態回傳 `false`。
- `levelup` 期間讀 `game.upgradeOptions`，可用 `chooseUpgrade(i)`、`reroll()`、`skipUpgrade()`、`banishUpgrade(i)`；剩餘次數用 `game.progression.remaining('reroll')`。
- 時間軸走完後，若波次表有 `final`，最終怪物登場並停止一般生成。擊敗它，或在此之後死亡，都算 `victory`（已撐完全程）。沒有 `final` 則直接獲勝。
- 本局長度與波次表不同時，時間軸等比例縮放。波次表有 `rescale` 時，湧入速度與重複事件的間隔維持實際秒數，改由擊殺經驗乘上 `director.xpScale` 補償；沒有則整局生成總數不變。

## 每步的系統順序

1. **玩家**：限時加成倒數、最大生命同步、無敵倒數、移動。
2. **導演**：依波次表生成怪物；檢查時間軸結束。
3. **機制**：執行各機制的 `onStep`（回復、緩速、持續傷害都在這裡）。
4. **怪物**：行為函式 → 移動（含擊退）→ 遠離處理 → 互推 → 重建空間索引。
5. **武器**：重算數值、冷卻、發射。
6. **攻擊**：`onStep` → 移動 → 命中 → 壽命。
7. **接觸傷害**。
8. **掉落物**：飛行與撿取。
9. **清除**：歸還死亡的實體到物件池；攻擊歸還前發出 `attackRemoved`。
10. **升級選單**：有待選的升級時進入 `levelup`。

由順序衍生的規則：

- 本局在某個階段結束後，同一步的後續階段（清除除外）不再執行：`gameOver` 之後不會再有命中、擊殺、撿取或升級。
- 死亡的實體在同一步內仍留在池中，走訪時必須檢查 `alive`。
- 物件會重複使用。跨步記住某隻怪物時要連同 `uid` 一起比對。
- 空間索引在第 4 階段更新。之後才生成的怪物，下一步才會被命中。
- 武器發射的攻擊在同一步就會移動與判定；攻擊途中產生的攻擊從下一步開始。
- 空間索引建立後，同一步內不可再改變怪物的座標或形狀。

## 傷害管線

`pre → crit → mitigation → final → apply → post`，然後發出 `hit` 或 `damageTaken`，血量歸零再處理死亡。

- 核心只在 `apply`（`order` 0）扣血。其餘都由機制模組掛上，包括護甲（`armor-scaling`）。
- `info.enemy` 為 `null` 代表受傷的是玩家。
- 在 `apply` 之前設 `info.cancelled = true` 可中止。
- 同時接觸多隻怪物時，每步只由傷害最高的一隻結算。牠被取消仍算用掉這一步與牠的接觸間隔（閃避、格擋）；若是牠本身無法造成傷害（冰凍），再加上 `info.attackerDisabled = true`，就會改由下一隻結算。
- 玩家生命歸零時，依序呼叫機制以 `ctx.onPlayerDeath` 掛上的函式；都沒有救回才結束本局。復活由 `revival` 機制實作。
- hook 內可以再造成傷害；連鎖超過 32 層會中止並警告。大範圍連鎖請改生成攻擊區域。

## 命中規則

| 欄位 | 意義 |
|---|---|
| `attack.mask` | 可命中的圖層：`Layer.EnemyHurt`、`Layer.PlayerHurt` |
| `attack.hitInterval` | 對同一目標再次命中的步數；0 為只命中一次 |
| `attack.pierce` | 額外可命中的目標數；0 為命中一次就消失，`Infinity` 不限 |
| `attack.sweep` | 掃過兩步之間的路徑，避免高速穿透。圓形為精確判定；其他形狀沿路徑分段判定，每步最多 64 段 |
| `attack.delay` | 生效前的預警步數；`attack.owner` 被定住（`enemy.held`）時暫停倒數 |
| `config.playerInvulnSteps` | 玩家受傷後的無敵；期間敵方投射物直接穿過，不會消耗 |
| `config.contactIntervalSteps` | 同一隻怪物的接觸傷害間隔 |

- 穿透有限時依沿途先後命中，以實際形狀的接觸點排序（圓形精確計算，其他形狀在該段路徑上以二分法逼近）；靜止的攻擊依中心距離。還在再次命中間隔內的目標不消耗穿透。被 hook 取消的命中仍會消耗。
- 再次命中間隔以每個攻擊實體分開計算：兩個重疊的區域會各自造成傷害。
- `attack.angle` 只影響方框（OBB）與扇形；膠囊的方向由 `setCapsule` 的兩端點決定，不會跟著轉。
- 擊退初速除以怪物的 `mass`，不累加，只取較強的一次。
- 怪物之間只做軟性互推，擁擠時仍會部分重疊。被推開的怪物，朝反方向的移動會被抵銷一部分，因此外圈會停下來，不會一直往內擠。`mass` 越大越不受影響。
- `Layer.Obstacle` 是為牆壁保留的圖層，目前沒有任何程式使用它。

## 數值

`player.stats` 是 `StatSheet`，三層加成：`flat`、`percent`、`multiply`，可為負值，見 `stats.ts`。來源命名：

| 來源 | sourceId |
|---|---|
| 被動 | `passive:<id>` |
| 角色 | `character:<id>` |
| 機制 | `mechanic:<id>` |

最大生命改變時，目前生命按比例調整。因此加成移除後能還原，也不能藉由反覆增減來回血。

`regen`、`armor`、`revival` 只是數值，效果分別由 `recovery`、`armor-scaling`、`revival` 機制實作；停用機制後數值仍在，但沒有作用。`regen` 為負時會流失生命，但最多流失到 1，不會直接致死。

## 怪物狀態

`enemy.status` 是 `EnemyStatus` 的位元旗標（燃燒、中毒、緩速、凍結），由狀態類機制設定與清除。核心不使用它，渲染層據此染色（`looks.ts` 的 `statusTint`）。

## 決定性

- 亂數一律用 `game.rng('名稱')`。每個名稱是獨立的流，增減模組不會打亂其他模組的抽數。
- `Map`、`Set` 只以字串或數字為鍵，並依加入順序走訪；不要用物件當鍵。
- 登錄依 id 排序，`index.ts` 的順序不影響結果。
- 設定中的畫面大小（`viewHalfWidth`、`viewHalfHeight`）會影響生成位置，不可跟著視窗改變。
- `hashState` 涵蓋實體、數值、導演、升級進度、啟用中的機制與亂數流。機制的區域變數要以 `ctx.exposeState` 公開才會納入；模組定義與攻擊的回呼函式不在內。
- `Math.sin` 等函式的末位精度由 JavaScript 引擎決定，不同瀏覽器之間不保證逐位元相同。

## 效能

目標是 3000 怪 + 1000 投射物 + 2000 寶石時，平均每步低於 8 ms。`stress.test.ts` 會量測並在超標時失敗：

```
pnpm exec vitest run src/core/stress.test.ts --disable-console-intercept --silent=false
```

量測的是實際經過時間，因此機器忙碌時（例如同時跑大量模擬）可能誤報超標；請在閒置時單獨重跑再判斷。

- 空間雜湊將物件依大小分三層（半尺寸至 24、48、96），每個物件只登記一格；更大的逐一檢查。大量半尺寸超過 96 的物件會變慢，少數 Boss 沒有影響。
- 實體、`DamageInfo`、查詢結果都重複使用。每次發射、擊殺、撿取仍會配置少量小物件。
