# kernel-1-primitives 報告

## 結論

專案骨架與 `src/core/` 的 7 個基礎元件已完成。型別檢查通過，136 個測試全數通過，正式建置成功。
沒有寫 Game、實體、戰鬥、內容。`pnpm sim` 目前只是佔位，會以結束碼 1 離開。

## 需要使用者知道的意外

驗證頁面時，我選用的埠已被這台機器上另一個專案的開發伺服器使用。我用 `pkill -f` 比對指令列的方式收尾，誤把那個伺服器關掉了，沒有改動它的任何檔案。

那個專案有兩個目錄都使用這個埠，我無法判斷原本跑的是哪一個，因此沒有代為重啟。請在原本的那個目錄重新執行 `pnpm dev`。

後續 agent：請用空埠，並只以自己記下的 PID 關閉行程。

## 骨架

| 套件 | 版本 |
|---|---|
| pixi.js | 8.24.0 |
| tweakpane / @tweakpane/core（型別） | 4.0.5 / 2.0.5 |
| typescript | 7.1.2 |
| vite / vitest | 8.4.6 / 5.1.2 |
| tsx | 4.23.16 |

- `pnpm typecheck` 跑兩次 tsc。第二次用 `tsconfig.core.json`，核心拿不到 DOM 與 Node 型別，所以**核心內不能用 `console`**；模組降級警告要由外部注入記錄函式。
- `purity.test.ts` 掃描核心原始碼，出現 `Math.random`、`Date.now`、`performance`、pixi、DOM 或引用外層目錄就失敗。它是文字比對，不是完整的語法分析。
- 開啟了 `noUncheckedIndexedAccess`（陣列取值可能為 undefined）與 `erasableSyntaxOnly`（不可用 `enum`、建構子參數屬性）。
- `src/app/main.ts` 只畫一個圓，`scripts/sim.ts` 只印出未實作；兩者都等後續 agent 取代。

## 匯出的 API（皆由 `src/core/index.ts` 匯出）

### math.ts
- 型別 `Vec2 { x, y }`；常數 `TAU`
- 純量：`clamp` `lerp` `approach(v, target, maxDelta)` `wrapAngle` → [-π, π) `angleDelta(from, to)` `lerpAngle`
- 向量，第一個參數是 `out` 並回傳它，可與輸入相同：`vset` `vcopy` `vadd` `vsub` `vscale` `vaddScaled` `vlerp` `vnormalize` `vlimit` `vrotate` `vfromAngle(out, angle, length?)`
- 回傳純量：`vdot` `vcross` `vlength` `vlengthSq` `vdistance` `vdistanceSq` `vangle`
- `vec2(x?, y?)` 會配置物件，只在初始化時使用

### rng.ts
- `new Rng(seed: number | string)`；型別 `RngState`
- `fork(label)` 只由種子與 label 決定，不受父流進度影響。每個系統各分一條流，增減模組才不會互相干擾。**同一個 label 會得到相同的流**，請分一次後保留
- `nextU32()` `next()` `range(min, max)` `int(min, max)`（含兩端）`chance(p)` `sign()` `angle()`
- `pick(items)`（空陣列為 undefined）`weightedIndex(weights)`（無有效權重為 -1）`shuffle(items)`
- `getState()` `setState(state)`

### shapes.ts
- `Shape`（單一類別涵蓋所有種類）`ShapeKind` `Bounds` `CONTACT_SLOP`（1e-6）
- `createShape()` `copyShape(out, s)` `createBounds()`
- `setCircle(s, x, y, r)`
- `setAabb(s, x, y, hw, hh)`、`setObb(s, x, y, hw, hh, angle)`：中心與**半**寬高
- `setCapsule(s, x1, y1, x2, y2, r)`：掃掠時以前後兩步的位置為兩端
- `setSector(s, x, y, r, angle, arc)`：`arc` 是**總**張角
- `setRing(s, x, y, inner, outer)`
- `setShapeAngle(s, angle)`：僅 OBB 與扇形
- `overlaps(a, b)`、`containsPoint(s, px, py)`、`distanceToPoint(s, px, py)`、`maxDistanceToPoint(s, px, py)`
- `computeBounds(s, out)`、`boundsOverlap(a, b)`
- 相切算重疊；零尺寸合法；平移可直接改 `x`、`y`，其他欄位一律用 set 函式

### spatialHash.ts
- `new SpatialHash(cellSize, bucketCount = 4096, initialItems = 1024)`；常數 `ALL_LAYERS`
- `clear()` `size` `cellSize`
- `insertShape(id, shape, layer = 1)`：保留形狀參考，下次 `clear` 前不可移動它
- `insertBounds(id, minX, minY, maxX, maxY, layer = 1)`
- `queryShape(shape, out, layerMask?)`：已包含精確判定，不必再呼叫 `overlaps`
- `queryBounds(minX, minY, maxX, maxY, out, layerMask?)`
- 查詢回傳數量 n，只有 `out[0..n)` 有效；`out` 不會截短。巢狀查詢要用不同的 `out`
- 圖層是位元旗標；不同圖層可使用相同 id，但一起查詢時無法分辨來自哪一層

### stats.ts
- `new StatSheet(defs)`；型別 `StatDef` `StatDefs` `Modifier` `ModifierLayer` `ModifierHandle` `ActiveModifierView`
- 最終值 = clamp((base + Σflat) × max(0, 1 + Σpercent) × Πmultiply, min, max)
- `get(stat)` `getBase` `setBase` `version` `modifiers`
- `add(mod)` → 代號、`remove(handle)`、`removeSource(sourceId, stat?)`、`hasSource`、`setSource(sourceId, mods)`（整組取代，適合升級與刷新時間）
- `tick(steps = 1)`、`reset()`
- `duration` 的單位是**步數**，60 為 1 秒
- 未定義的數值、NaN、負的乘算、非正整數的持續時間會拋 `RangeError`
- 規格列出的 maxHp、regen 等數值定義**尚未建立**，由下一個 agent 決定基礎值與上下限

### events.ts
- `new EventBus<Events>()`；型別 `EventHandler` `Unsubscribe`
- `on(type, fn)` → 取消函式、`once`、`emit`、`listenerCount`、`clear`
- 依訂閱順序呼叫，沒有優先序；處理函式拋錯會中斷該次派送並往外傳
- 傷害管線的有序階段需要另外實作

### pool.ts
- `new Pool(create, reset?, prewarm = 0)`；物件須有 `poolIndex: number`（型別 `Poolable`）
- `acquire()` `release(item)`（重複歸還回傳 false）`releaseWhere(predicate)` `releaseAll()` `isActive(item)` `prewarm(count)` `capacity`
- 走訪：`for (i < pool.activeCount) pool.at(i)`。走訪中不要 `release`，先標記，步驟結尾再 `releaseWhere`
- 歸還會改變順序；結果仍可重現，但不要依賴生成順序

## 驗證

### pnpm typecheck（結束碼 0）

```
> tsc -p tsconfig.json && tsc -p tsconfig.core.json
```

### pnpm test

```
 Test Files  8 passed (8)
      Tests  136 passed (136)
   Duration  861ms
```

- 形狀的 21 種組合都有相切、分離 0.001、重疊 0.001 三種情況，並檢查對調順序。
- 21 種組合各有 400 組隨機形狀，與另一套獨立寫法的撒點結果比對；另有 5000 組平移與旋轉不變性檢查。
- 空間雜湊以 1000 次隨機查詢與暴力法比對，結果一致。
- 第一次執行時有 1 個失敗（環對環的隨機樣本幾乎都重疊，未達分離樣本門檻）。修正的是測試的樣本產生器，門檻沒有放寬。

### 突變檢查（故意改壞程式，看測試會不會失敗）

形狀 8 處、空間雜湊 3 處，第一輪抓到 9 處。
- 查詢右側容差沒被抓到，已補測試；之後四個方向逐一移除都會失敗。
- 扇形 `halfAngle >= π` 的提前判斷移除後測試仍通過。它只防浮點捨入，予以保留。

### pnpm build

成功。

### 頁面

在無頭 Chrome 開啟開發伺服器，圓形有畫出，主控台沒有錯誤。沒有測試其他瀏覽器。

### 寬階段效能（臨時腳本，未納入專案）

每步插入 3000 怪與 2000 寶石，並以 1000 個掃掠膠囊與 3000 隻怪查詢怪物圖層（含精確判定），物件散布於 2000×1400：
- 單獨執行三次：每步 2.12～2.24 ms。
- 600 步後 heap 多約 1.9 MB，平均每步約 3 KB。來源沒有追查，因此不能宣稱完全零配置。

這只是寬階段的成本，不代表整個遊戲已達到每步 < 8ms。

## 已知缺口與注意事項

- 沒有命中時間點（time of impact）。高速投射物同一步掃到多個目標時，若穿透次數有限，需自行依沿途距離排序。
- 沒有推開向量。怪物互推可用圓心距離自行計算。
- `Math.sin`、`Math.cos` 的末位精度由 JavaScript 引擎決定。同一引擎內結果相同，跨瀏覽器重播不保證逐位元一致。
- tweakpane 已安裝，尚未使用。
