# build-weapons 報告

## 結論

10 種武器（各 8 級）與 6 把進化武器、6 個進化配方完成，自己的測試全數通過。尚未接到 `src/content/index.ts`，見 `docs/kernel-requests/build-weapons.md`。

## 武器

| id | 形狀 | 行為 | 刻意忽略的數值 |
|---|---|---|---|
| `whip` | 扇形 100° | 面前揮擊，多發前後交替，不限命中數 | duration、projectileSpeed |
| `magic-wand` | 圓，掃掠 | 追最近敵人 | |
| `throwing-knife` | OBB，掃掠 | 朝面向直射、穿透 | |
| `axe` | 旋轉 OBB，掃掠 | 拋物線、穿透 | |
| `cross` | 圓，掃掠 | 折返，去回各命中一次，不限穿透 | |
| `holy-bible` | OBB | 環繞，間隔 0.5 秒可再次命中，結束後才冷卻 | |
| `garlic` | 圓 | 光環，每個冷卻週期傷害一次 | amount、duration、projectileSpeed |
| `holy-water` | 圓 | 預警 0.3 秒後落地，每 0.4 秒傷害 | projectileSpeed |
| `lightning-ring` | 圓 | 隨機落雷，同一輪盡量不重複目標 | duration、projectileSpeed |
| `fire-wand` | 圓，掃掠 | 朝隨機敵人的扇形火球；帶 `fire` 標籤，會觸發燃燒機制 | |

## 進化

| 武器（滿級） | 被動 | 結果 | 特色 |
|---|---|---|---|
| `whip` | `heart-vessel` | `blood-whip` | 前後同時揮擊，命中回血，每次揮擊最多 4 |
| `magic-wand` | `hourglass` | `star-wand` | 每 0.15 秒一發 |
| `throwing-knife` | `hawk-feather` | `blade-storm` | 每 0.1 秒一把，橫向隨機 |
| `axe` | `wide-candle` | `reaper-scythe` | 9 把螺旋飛出，不限穿透 |
| `holy-bible` | `binding-thread` | `eternal-scripture` | 永久環繞 |
| `lightning-ring` | `mirror-ring` | `thunder-judgement` | 每道落雷劈兩次 |

十字架、大蒜、聖水、火杖目前沒有進化。

## 設計取捨

- 斧的重力隨飛行速度同比增加：飛得更高更快，滯空時間不變。
- 飛刀的橫向間距不隨 area 放大，否則範圍越大越打不中同一個目標（測試時發現後修正）。
- 光環與永恆聖典在新一批出現時才移除舊的。原本以壽命控制，換新時畫面會空一幀（測試時發現後修正）。

## 驗證

- `pnpm vitest run src/content/weapons src/content/evolutions`：18 檔 133 項通過。
- `tsc` 在這兩個目錄沒有錯誤。
- 臨時腳本接上當時所有人的模組：無缺漏警告，6 個進化都能以真正的被動開箱觸發。
- 3000 隻打不死的怪、6 把武器（5 把進化加魔杖）、amount +5、area +50%：平均每步 0.66 ms，最高 1.9 ms（M 系列本機，只量 900 步）。

粗略 DPS（120 隻 60 血的怪追逐繞圈走的玩家，60 秒，實際扣血量）：

| 武器 | 1 級 | 8 級 | 進化 |
|---|---|---|---|
| whip | 25 | 512 | 1151 |
| magic-wand | 8 | 210 | 360 |
| throwing-knife | 2 | 39 | 101 |
| axe | 13 | 446 | 1658 |
| cross | 111 | 731 | |
| holy-bible | 13 | 277 | 1000 |
| garlic | 17 | 454 | |
| holy-water | 103 | 611 | |
| lightning-ring | 85 | 612 | 1576 |
| fire-wand | 15 | 235 | |

## 已知缺口

- 數值未經試玩。上表的玩家一直背對怪群走，飛刀因此特別低；十字架、聖水、閃電戒指在 1 級明顯偏強，需由模擬機器人校正。
- 沒有測試擊退的實際位移，只設定了數值；該行為由擊退機制負責。
- `src/content/content.test.ts`（逐一移除模組）要等接上清單後才會涵蓋這些武器，我沒有跑過。
