# 如何加入與移除模組

## 共通步驟

1. 在 `src/content/<種類>/` 新增一個檔案，用 `defineXxx` 匯出一個定義。只能引用 `'../../core'`。
2. 在 `src/content/index.ts` 加一行 `export { 名稱 } from './路徑';`。
3. 在 `src/content/strings.ts` 加上 `<種類>.<id>.name`（進化不需要）。武器還必須有 `.desc`；其他種類需要說明時再加。
4. 確認符合下表的規則，並讓它真的會出現在遊戲中。
5. 執行 `pnpm typecheck && pnpm test`。`content.test.ts` 會自動涵蓋新模組，不必修改。

| 種類 | 測試會檢查的規則 | 出現在遊戲中的條件 |
|---|---|---|
| 武器 | 一般武器剛好 8 級，`evolved: true` 的剛好 1 級，每級都有變化；滿級總傷害高於 1 級；有 `.desc` | 自動進入升級選項；進化後的武器需要一個配方 |
| 被動 | 剛好 5 級；在 `passives.test.ts` 的 `EXPECTED` 補一列 | 自動進入升級選項 |
| 進化 | 同一把武器、同一個結果都只能出現在一個配方 | 自動 |
| 怪物 | 無 | 加進波次表，或由其他怪物生成 |
| 掉落物 | 碰到才撿取，撿取後消失 | 加進怪物的 `drops`，或 `mechanics/lootDrops.ts` 的 `TABLE`（隨機掉落）；帶 `'xp'` 標籤的由擊殺產生 |
| 角色 | 在 `characters.test.ts` 的 `EXPECTED` 補一列 | 自動出現在標題畫面 |

本文件中標了檔名的範例由 `src/content/docs.test.ts` 檢查：檔案存在的必須與實檔相同，其餘是虛構的模組，可以照抄。

模組專屬的測試寫在模組旁邊（例如 `mechanics/crit.test.ts`），只引用自己的模組與核心，不可引用 `index.ts` 或其他模組。範本是 `crit.test.ts`。

種類的共通測試檔（與目錄同名，例如 `weapons/weapons.test.ts`）是例外，它以 `../testKit` 的 `modulesOf('<種類>')` 讀取清單，因此新模組會自動納入。不要直接過濾 `Object.values(content)`：整個種類被移除時會無法通過型別檢查。其中被動與角色的共通測試有一張預期數值表，新增時要補上一列。

`index.ts` 與 `strings.ts` 是所有人共用的檔案：只加自己的那幾行，不要整份覆寫。

`id` 用 kebab-case，同種類內不可重複。除了檔名與匯出名稱，其他地方一律以 `id` 引用。

## 移除

刪掉 `src/content/index.ts` 的那一行即可，檔案可留可刪（要刪就連同旁邊的 `.test.ts`）。其他模組引用到它時會警告並降級：

| 缺少的東西 | 結果 |
|---|---|
| 進化的武器、被動或結果 | 該進化不會發生 |
| 波次表中的怪物 | 不生成，其餘照常 |
| 角色的初始武器 | 改用第一個非進化武器（依 id 排序） |
| 怪物的掉落物 | 不掉落 |
| 帶 `'xp'` 標籤的掉落物 | 擊殺直接給經驗 |
| 某個種類全部移除 | 仍可執行，只是沒有該項內容；型別檢查、測試與建置也會通過 |

警告存在 `game.warnings`，跑測試時也會印出，可用來找出打錯的 `id`。

`src/content/index.ts` 是唯一的清單，子目錄沒有自己的 `index.ts`。各種類的共通測試（例如 `passives/passives.test.ts`）也讀這份清單。

機制可以在執行中切換：`game.mechanics.disable('crit')`、`game.mechanics.enable('crit')`。

## 武器

```ts
// src/content/weapons/boneDart.ts
import { defineWeapon, fireProjectile } from '../../core';

export const boneDart = defineWeapon({
  id: 'bone-dart',
  color: 0xd0d8e0,
  tags: ['projectile'],
  levels: [
    { damage: 7, cooldown: 1, amount: 1, interval: 0.08, speed: 600, duration: 1.5, radius: 5 },
    { amount: 2 },
    { damage: 12, pierce: 1 },
    { amount: 3 },
    { cooldown: 0.85 },
    { damage: 18 },
    { pierce: 2 },
    { amount: 4, damage: 24 },
  ],
  fire(game, weapon) {
    fireProjectile(game, weapon, game.player.facing);
  },
});
```

- `levels` 一般武器必須剛好 8 級。每級只寫**改變的欄位**，填新值而不是增量。時間單位是秒。省略的欄位使用 `DEFAULT_WEAPON_STATS`。
- 在 `fire` 裡讀 `weapon.stats`（已套用玩家數值），不要讀 `weapon.base`。
- 每輪呼叫 `fire` 共 `amount` 次，`index` 由 0 起算；`interval` 為 0 時同一步全部呼叫。一輪放不進冷卻時間時，核心會自動壓縮間隔（最快每步一發），因此數量與冷卻加成都有效。
- 第 0 發回傳 `false` 代表沒有目標，不進入冷卻。
- 不想受某個玩家數值影響時用 `ignores: ['amount']`。暴擊率與暴擊倍率不適用。
- 冷卻從發射當下起算。環繞類武器加上 `cooldownAfterDuration: true`，改為持續時間結束後才起算。
- 進化後的武器加上 `evolved: true` 且只有 1 級，就不會出現在升級選項。
- 亂數用 `weapon.rng`。

輔助函式都回傳 `Attack`，可接著改任何欄位：

```ts
// 扇形揮擊
const a = spawnArea(game, weapon);
a.angle = game.player.facingX > 0 ? 0 : Math.PI;
a.follow = true;
setSector(a.shape, a.x, a.y, weapon.stats.range, a.angle, Math.PI / 2);

// 拋物線
const axe = fireProjectile(game, weapon, -Math.PI / 2);
axe.ay = 900;
axe.spin = 10;

// 快速的方形投射物：fireProjectile 已開啟 sweep，直接換形狀即可
const blade = fireProjectile(game, weapon, angle);
setObb(blade.shape, blade.x, blade.y, 20, 4, angle);

// 回力鏢：折返時清掉命中紀錄，回程才能再次命中
cross.onStep = turnBack; // 在 turnBack 內反轉 a.vx、a.vy 並呼叫 a.hits.clear()
```

環繞：

```ts
// src/content/weapons/orbitBook.ts
import { TAU, defineWeapon, spawnArea, type Attack, type Game } from '../../core';

function orbit(_game: Game, a: Attack): void {
  const { speed, range } = a.weapon!.stats;
  const angle = a.data[0]! + (a.age / 60) * speed; // 這把武器的 speed 當作弧度／秒
  a.offsetX = Math.cos(angle) * range;
  a.offsetY = Math.sin(angle) * range;
}

export const orbitBook = defineWeapon({
  id: 'orbit-book',
  color: 0xf0e6c0,
  cooldownAfterDuration: true,
  levels: [
    { damage: 10, cooldown: 3, duration: 3, amount: 1, speed: 3, range: 90, radius: 14, hitInterval: 0.5, knockback: 60 },
    { amount: 2 },
    { damage: 14 },
    { range: 105, speed: 3.5 },
    { amount: 3 },
    { damage: 20 },
    { duration: 4 },
    { amount: 4, damage: 28 },
  ],
  fire(game, weapon, index, count) {
    const a = spawnArea(game, weapon);
    a.follow = true;
    a.data[0] = (index / count) * TAU;
    a.onStep = orbit;
  },
});
```

地面區域：

```ts
// src/content/weapons/acidPool.ts
import { defineWeapon, randomEnemy, spawnArea, toSteps } from '../../core';

export const acidPool = defineWeapon({
  id: 'acid-pool',
  color: 0x66aaff,
  levels: [
    { damage: 5, cooldown: 4, duration: 2, amount: 2, interval: 0.2, radius: 60, hitInterval: 0.5 },
    { radius: 70 },
    { damage: 7 },
    { amount: 3 },
    { duration: 2.5 },
    { damage: 10 },
    { radius: 85 },
    { amount: 4, damage: 14 },
  ],
  fire(game, weapon) {
    const target = randomEnemy(game, weapon.rng);
    if (target === null) return false;
    const a = spawnArea(game, weapon, target.x, target.y);
    a.delay = toSteps(0.3); // 落地前的預警
  },
});
```

`hitInterval` 為 0 時每個目標只命中一次，持續傷害一定要設定。光環類照 `garlic.ts` 的寫法：`life` 設為 `Infinity`，每個冷卻週期生成新的光環，舊的在同一步的判定前消失。這樣不會重複傷害、畫面不閃爍，半徑也會跟著 `area` 更新。若攻擊本身另有 `hitInterval`（例如永遠環繞的書本），換新時要沿用舊的 `hits`，否則正在接觸的目標會提早再受傷，範本是 `eternalScripture.ts`。不要用 `duration` 等於 `cooldown` 的寫法，換新時會有一幀沒有光環。

`attack.angle` 要連續變化，不要取 2π 的餘數：渲染會直接內插前後兩步的角度，跳回 0 的那一步會倒轉一圈。

`Attack` 的 `life`、`delay`、`hitInterval` 單位是**步數**，用 `toSteps(秒)` 換算。`onStep`、`onHit`、`onExpire` 寫成檔案內的具名函式，可避免每次發射都配置閉包。

| 函式 | 用途 |
|---|---|
| `fireProjectile(game, weapon, angle, x?, y?)` | 直線投射物 |
| `spawnArea(game, weapon, x?, y?)` | 停在原地的區域，命中數不限 |
| `nearestEnemy(game, from)`、`randomEnemy(game, rng)` | 畫面內找目標，沒有則為 `null` |
| `angleTo(from, to)`、`isOnScreen(game, point)` | 幾何 |
| `moveToward(enemy, target, speed?)` | 怪物移動 |
| `enemyShoot(game, enemy, angle, speed, radius?, seconds?)` | 怪物投射物 |
| `enemyBlast(game, enemy, x, y, radius, delaySeconds?)` | 怪物範圍攻擊，可預警 |
| `game.combat.damageEnemy(enemy, amount, sourceId, tags?)` | 直接傷害，預設不會暴擊 |
| `game.enemySystem.query(shape, out)` | 查詢與形狀重疊的怪物，回傳數量 |

## 怪物

```ts
// src/content/enemies/imp.ts
import { angleTo, defineEnemy, enemyShoot, moveToward } from '../../core';

export const imp = defineEnemy({
  id: 'imp',
  color: 0xa05cff,
  hp: 15,
  speed: 45,
  damage: 6,
  radius: 11,
  mass: 1,
  xp: 2,
  step(game, enemy) {
    moveToward(enemy, game.player);
    if (++enemy.timer < 180) return;
    enemy.timer = 0;
    enemyShoot(game, enemy, angleTo(enemy, game.player), 160);
  },
});
```

- 行為只設定 `enemy.vx`、`enemy.vy`，不要直接改座標。
- 狀態存在 `enemy.state`、`enemy.timer`、`enemy.data`。不可用模組層級的變數，否則多局之間會互相影響。
- 速度與傷害讀 `enemy.speed`、`enemy.damage`（已含時間成長），不要讀定義值。
- 自爆：`enemyBlast(...)` 後呼叫 `game.removeEnemy(enemy)`。
- 分裂：在 `onDeath` 呼叫 `game.spawnEnemy(id, x, y, enemy.hpScale)`，`hpScale` 會把波次指定的額外血量傳給下一代。id 不存在或達數量上限時回傳 `null`，必須檢查。
- 衝鋒與 Boss 的 `mass` 要設大一點，否則會被怪群擋住。
- 亂數用 `game.rng('enemy:<id>')`。
- 掉落：`drops: [{ pickup: 'chest', chance: 0.1 }]`，機率會乘上 luck；必掉用 `chance: 'always'`。Boss 與菁英加 `ignoreCap: true`，炸彈與冰凍以此判斷，不會直接清掉或凍結牠。
- `enemyBlast` 的預警在施放者被定住（冰凍）時會暫停；施放者死亡則照常生效。
- 要出現在遊戲中，還需在波次表加入它的 `id`。波次表只在畫面外生成；要以陣型貼近玩家的怪物，由牠自己移動就位，範本是 `warden.ts`。

## 被動

```ts
// src/content/passives/windCloak.ts
import { definePassive } from '../../core';

export const windCloak = definePassive({
  id: 'wind-cloak',
  color: 0x7de0a0,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'moveSpeed', layer: 'percent', value: 0.1 * level }],
});
```

`modifiers` 回傳該等級的**總量**。可用的數值見 `config.ts` 的 `PLAYER_STATS`。倍率類（基礎值為 1）與 `moveSpeed` 用 `percent`；基礎值為 0 的（`regen`、`armor`、`amount`、`revival` 等）必須用 `flat`，因為 0 乘任何百分比仍是 0。

## 機制

```ts
// src/content/mechanics/knockback.ts
import { defineMechanic } from '../../core';

export const knockback = defineMechanic({
  id: 'knockback',
  install(ctx) {
    ctx.onDamage('post', (info) => {
      if (info.enemy === null || info.knockback <= 0) return;
      ctx.game.enemySystem.knockback(info.enemy, info.dirX, info.dirY, info.knockback);
    });
    // 停用時讓滑行中的怪物立即停下
    ctx.onDispose(() => {
      const { enemies } = ctx.game;
      for (let i = 0; i < enemies.activeCount; i++) {
        const e = enemies.at(i);
        e.kvx = e.kvy = 0;
      }
    });
  },
});
```

- 所有影響都要經由 `ctx`：`on`、`onDamage`、`onStep`、`onPlayerDeath`、`addModifier`，停用時自動撤銷。
- 攔截死亡（復活類）用 `ctx.onPlayerDeath(fn)`：先把 `player.hp` 設為大於 0，再回傳 `true`。
- 其他改動（例如記在實體上的狀態、給玩家的無敵）用 `ctx.onDispose` 還原，且只還原自己造成的部分。無敵的範本是 `revival.ts`。
- `ctx.rng` 在用到時才讀取，不要在 `install` 開頭先取出；否則「停用」與「未安裝」的狀態雜湊會不同，測試會失敗。
- 緩速與冰凍：在 `onStep` 每步設定 `enemy.moveScale`。它每步自動還原為 1，停用後不留痕跡。
- 以 `enemy.uid` 為鍵記錄狀態，並在 `enemyRemoved` 事件時清除。每步走訪時用 `map.values()`，不要用 `for (const [key, value] of map)`，後者每一筆都會配置一個陣列。
- 想讓畫面顯示狀態，就設定 `enemy.status` 的旗標（`EnemyStatus`），結束與 `onDispose` 時清除。範本是 `burn.ts`。
- `ctx.addModifier` 回傳代號；要在停用之前先移除單筆時，用 `ctx.game.player.stats.remove(代號)`。
- 狀態（計時、疊層）放在 `install` 的區域變數，不可放在模組層級，並用 `ctx.exposeState(() => [計時, 疊層])` 公開，否則決定性檢查看不到它。範本是 `burn.ts`。
- 讓怪物暫時沒有接觸傷害：在 `pre` 同時設 `info.cancelled` 與 `info.attackerDisabled`，牠就不會替其他怪物擋傷害。範本是 `freeze.ts`。

磁吸（核心負責飛行與撿取，機制只決定誰被吸）：

```ts
// src/content/mechanics/magnetism.ts
import { defineMechanic } from '../../core';

export const magnetism = defineMechanic({
  id: 'magnetism',
  install(ctx) {
    const { player, pickups } = ctx.game;
    /** 由此機制吸起的掉落物 uid；停用時只放開這些，且不含已被磁鐵道具接手的（vacuumed）。 */
    const pulled = new Set<number>();
    ctx.exposeState(() => [...pulled]);

    ctx.onStep(() => {
      const range = player.stats.get('pickupRange');
      for (let i = 0; i < pickups.activeCount; i++) {
        const p = pickups.at(i);
        if (p.attracted) continue;
        const dx = p.x - player.x;
        const dy = p.y - player.y;
        if (dx * dx + dy * dy > range * range || p.def.tags?.includes('no-magnet')) continue;
        p.attracted = true;
        pulled.add(p.uid);
      }
    });
    ctx.on('pickupCollected', ({ pickup }) => void pulled.delete(pickup.uid));
    ctx.onDispose(() => {
      for (let i = 0; i < pickups.activeCount; i++) {
        const p = pickups.at(i);
        if (!pulled.has(p.uid) || p.vacuumed) continue;
        p.attracted = false;
        p.speed = 0;
      }
    });
  },
});
```

## 標籤

模組之間不互相 import，靠標籤溝通：

| 標籤 | 掛在 | 效果 |
|---|---|---|
| `fire`、`poison`、`ice` | 武器 | 命中附加燃燒、中毒、緩速／凍結 |
| `imbue-fire`、`imbue-poison`、`imbue-ice` | 角色 | 該角色所有攻擊都附加 |
| `ignore-armor` | 武器或直接傷害 | 不受護甲影響 |
| `xp` | 掉落物 | 怪物死亡時用它給經驗 |
| `vacuum` | 掉落物 | 磁鐵會吸 |
| `no-magnet` | 掉落物 | 磁吸機制不吸 |
| `freeze-all` | 掉落物 | 撿取時凍結全場 |
| `elite`、`boss` | 怪物 | 顯示血條與預設外觀 |

## 調整平衡

- 武器改 `levels`，怪物改定義值，整局節奏改 `waves/cellar.ts` 的表，全域設定改 `core/config.ts`。
- 武器測試的傷害由 `levels` 推得，改傷害不必改測試；改數量、穿透、冷卻、範圍則要一併更新該武器的測試。
- 改完用模擬器比較前後，同一批種子至少 20 局：`pnpm sim --seeds 1-24 --character all --bot kite --picks evolve`。

## 波次表

範本是 `waves/cellar.ts`。清單上超過一張時，角色選擇畫面會多出「關卡」列，預選 id 排序最前的一張；也可用網址參數 `?wave=<id>` 指定。

- 介面的「本局長度」會把整張表等比例縮放，表內的 `duration` 只在建立 `Game` 時沒有指定 `duration` 才是實際長度。
- 縮放時預設整局的生成總數不變，因此越短的局越密集、越難。設定 `rescale: { xpExponent }` 則改為湧入速度與重複事件的間隔不變，由擊殺經驗補償；`cellar.ts` 用 1.3。改動波次表後，請用 `--minutes 5 --compress` 與 `--minutes 30 --compress` 確認各長度的撐完率仍相近。
- `'ring'` 事件的 `radius` 若小於畫面，怪物會在畫面內憑空出現；省略則在畫面外圍一圈。
- 直接建立 `Game` 而有多張波次表時，請傳 `waveId`；省略會使用 id 排序最前的一張並警告。模擬器用 `--wave <id>`。

## 其他種類

範本：掉落物 `pickups/xpGem.ts`（`mergeAt` 限制同種數量，超過時合併，總值不變）、角色 `characters/hunter.ts`。進化如下：

```ts
// src/content/weapons/acidSea.ts
import { defineWeapon, spawnArea } from '../../core';

export const acidSea = defineWeapon({
  id: 'acid-sea',
  color: 0x3388ff,
  evolved: true,
  levels: [{ damage: 20, cooldown: 3, duration: 2.5, radius: 180, hitInterval: 0.5 }],
  fire(game, weapon) {
    spawnArea(game, weapon);
  },
});
```

```ts
// src/content/evolutions/evolveAcidSea.ts
import { defineEvolution } from '../../core';

export const evolveAcidSea = defineEvolution({
  id: 'acid-sea', // 慣例：配方的 id 與結果武器相同，檔名才加 evolve 前綴
  weapon: 'acid-pool',
  passive: 'wind-cloak',
  result: 'acid-sea',
});
```

`result` 是另一個武器模組的 `id`。同一把武器與同一個結果都只能用在一個配方。條件為武器滿級、持有被動，再由寶箱呼叫 `game.progression.openChest(獎勵數)` 觸發。
