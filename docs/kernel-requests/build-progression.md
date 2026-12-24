# build-progression：核心需求與整合事項

> **狀態（integrate）：全部處理完。** 核心移除內建的護甲、回復、復活，改由 `armor-scaling`、`recovery`、`revival` 機制實作，並新增 `ctx.onPlayerDeath`；新增 `enemy.status` 與 `EnemyStatus`，渲染會染色；清單與字串已接上。下文的「暫時做法」已不存在。

## 核心需求

### 1. 讓護甲、回復、復活可以停用

- 要什麼：核心內建的三項行為能由機制模組開關。
- 為什麼：規格要求護甲減傷、回血、復活都是可停用的機制，但目前寫死在核心（`combat.ts` 的 `applyArmor`、`game.ts` 的 `stepPlayer` 與 `handlePlayerDeath`），內容端無法關閉。
- 建議：核心把三者移出，改由機制安裝。護甲與回復用現有的 `ctx.onDamage('mitigation')`、`ctx.onStep` 就能實作；復活需要新增可攔截的死亡 hook，例如 `ctx.onPlayerDeath(fn: () => boolean)`，回傳 `true` 代表已救回。注意 `stepPlayer` 的回復在導演之前執行，搬移後順序會改變。
- 暫時做法：`armor-scaling`、`recovery`、`revival` 是疊加在核心行為上的額外效果，停用只還原額外效果，**基本的固定護甲、regen、復活仍有效**。

### 2. 怪物的狀態旗標，供渲染使用

- 要什麼：`Enemy.status` 位元旗標（燃燒、中毒、緩速、凍結），生成時歸零。
- 為什麼：狀態記在機制的區域變數，渲染端看不到，無法替燃燒或凍結的怪物變色。
- 暫時做法：無，目前畫面上看不出狀態。

## 整合事項

- `content.test.ts` 的「只引用核心」檢查會掃到子目錄的 `index.ts`，需排除（它只負責彙整同目錄模組）。
- `strings.ts` 不在我的所有權內，請貼上：

```ts
// 被動
'passive.swift-boots.name': '疾風靴',
'passive.swift-boots.desc': '每級移動速度 +10%。',
'passive.iron-plate.name': '鐵甲片',
'passive.iron-plate.desc': '每級護甲 +1。',
'passive.heart-vessel.name': '生命之器',
'passive.heart-vessel.desc': '每級最大生命 +10%。',
'passive.troll-moss.name': '巨魔苔蘚',
'passive.troll-moss.desc': '每級每秒回復 +0.3 生命。',
'passive.hourglass.name': '急促沙漏',
'passive.hourglass.desc': '每級冷卻時間 -7%。',
'passive.wide-candle.name': '擴散燭台',
'passive.wide-candle.desc': '每級攻擊範圍 +10%。',
'passive.hawk-feather.name': '鷹羽',
'passive.hawk-feather.desc': '每級投射物速度 +10%。',
'passive.binding-thread.name': '束縛之線',
'passive.binding-thread.desc': '每級效果持續時間 +10%。',
'passive.mirror-ring.name': '鏡影戒',
'passive.mirror-ring.desc': '第 1、3、5 級投射物數量各 +1；第 2、4 級傷害各 +5%。',
'passive.lodestone.name': '磁石',
'passive.lodestone.desc': '每級撿取範圍 +30%。',
'passive.lucky-clover.name': '幸運草',
'passive.lucky-clover.desc': '每級幸運 +10%。',
'passive.sage-crown.name': '賢者之冠',
'passive.sage-crown.desc': '每級獲得經驗 +8%。',
'passive.golden-mask.name': '黃金面具',
'passive.golden-mask.desc': '每級獲得金幣 +15%。',
'passive.eagle-eye.name': '鷹眼',
'passive.eagle-eye.desc': '每級暴擊率 +5 個百分點。',
'passive.cruel-fang.name': '殘虐之牙',
'passive.cruel-fang.desc': '每級暴擊倍率 +0.2。',
'passive.phoenix-feather.name': '鳳凰羽',
'passive.phoenix-feather.desc': '第 1、5 級復活次數各 +1；每級最大生命 +3%。',
'passive.cursed-skull.name': '詛咒頭骨',
'passive.cursed-skull.desc': '每級詛咒 +10%（怪物更多、血更厚），換取經驗 +5%。',
'passive.blood-pact.name': '血之契約',
'passive.blood-pact.desc': '每級傷害 +15%，但最大生命 -8%。',
'passive.fate-dice.name': '命運骰',
'passive.fate-dice.desc': '每級重抽 +1；第 1、3、5 級略過各 +1；第 2、4 級放逐各 +1。',
// 掉落物
'pickup.gold-coin.name': '金幣',
'pickup.potion.name': '補血藥水',
'pickup.magnet.name': '磁鐵',
'pickup.bomb.name': '炸彈',
'pickup.frost-clock.name': '寒霜懷錶',
'pickup.chest.name': '寶箱',
// 角色
'character.knight.name': '聖騎士',
'character.knight.desc': '生命與護甲高，但移動較慢。',
'character.rogue.name': '毒刃客',
'character.rogue.desc': '快速而脆弱，暴擊率高，攻擊會使敵人中毒。',
// 機制
'mechanic.knockback.name': '擊退',
'mechanic.magnetism.name': '磁吸',
'mechanic.burn.name': '燃燒',
'mechanic.poison.name': '中毒',
'mechanic.freeze.name': '冰凍',
'mechanic.armor-scaling.name': '護甲減傷',
'mechanic.recovery.name': '回血',
'mechanic.revival.name': '復活衝擊波',
'mechanic.level-up-guard.name': '升級保護',
'mechanic.loot-drops.name': '隨機掉落',
```

## 給其他模組的約定

被動 id（供進化配方引用）：`might-charm`、`swift-boots`、`iron-plate`、`heart-vessel`、`troll-moss`、`hourglass`、`wide-candle`、`hawk-feather`、`binding-thread`、`mirror-ring`、`lodestone`、`lucky-clover`、`sage-crown`、`golden-mask`、`eagle-eye`、`cruel-fang`、`phoenix-feather`、`cursed-skull`、`blood-pact`、`fate-dice`。

掉落物 id：`xp-gem`、`gold-coin`、`potion`、`magnet`、`bomb`、`frost-clock`、`chest`。

| 標籤 | 掛在 | 效果 |
|---|---|---|
| `fire`、`poison`、`ice` | 武器 | 命中附加燃燒、中毒、緩速／凍結 |
| `imbue-fire`、`imbue-poison`、`imbue-ice` | 角色 | 該角色所有攻擊都附加 |
| `vacuum` | 掉落物 | 磁鐵會吸 |
| `no-magnet` | 掉落物 | 磁吸機制不吸 |
| `freeze-all` | 掉落物 | 撿取時凍結全場 |

- 寶箱：掉落時指定 `value` 則固定獎勵數，省略則依 luck 擲出 1／3／5。
- 菁英與 Boss 要設 `ignoreCap: true`：炸彈與冰凍以此判斷，否則會被直接清掉或凍結。
- 角色初始武器：獵魔人 `magic-wand`、聖騎士 `whip`、毒刃客 `throwing-knife`。id 不同時請改角色檔。
- `loot-drops` 機制已讓所有怪物有機率掉出金幣與道具，一般怪物不必再設定 `drops`。
