# build-enemies：核心需求與整合事項

> **狀態（integrate）：全部處理完。** 時間壓縮依建議不改；預警加上 `attack.owner`，施放者被凍結時暫停；必掉改用 `chance: 'always'`（取代建議的 `guaranteed` 欄位）；清單與字串已接上。

沒有阻擋性的核心需求，全部怪物都以現有 API 完成。

## 建議（非必要）

- **時間壓縮不影響怪物內部計時**：本局長度縮短時，波次表等比例縮放，但衝鋒蓄力、射擊間隔、獄卒 15 秒消散仍是實際秒數。這是刻意的，不必修改。
- **爆炸預警與本體脫鉤**：自爆者、巨魔的預警是獨立的 `Attack`。本體被冰凍時引信不會停，爆炸仍準時發生。若希望凍結能中斷，核心需要「攻擊隨擁有者暫停或取消」的欄位，例如 `attack.owner` 加 `ownerUid`。
- **寶箱機率會乘 luck**：菁英的 `chance: 1` 在 luck 低於 1 時不再必掉。目前沒有降低 luck 的內容。建議 `DropDef` 加 `guaranteed`。

## 整合事項

- 清單為 `src/content/enemies/index.ts` 的 `enemies`、`src/content/waves/index.ts` 的 `waves`，都是陣列。根 `index.ts` 若繼續給 `import * as content` 使用，不可直接匯出陣列（`Registry` 會把陣列當成模組）。
- `content.test.ts` 的「只引用核心」檢查需排除子目錄的 `index.ts`，目前每個子目錄的 `index.ts` 都會因此失敗。
- 根 `index.ts` 目前只有殭屍；接上全部怪物前，波次表會對其他 14 種印出缺漏警告，屬正常降級。
- `strings.ts` 不在我的所有權內，請貼上（`enemy.zombie.name`、`wave.cellar.name` 已存在）：

```ts
// 怪物
'enemy.bat.name': '蝙蝠',
'enemy.hound.name': '獵犬',
'enemy.golem.name': '石像',
'enemy.spitter.name': '噴吐者',
'enemy.charger.name': '衝鋒者',
'enemy.bomber.name': '自爆者',
'enemy.slime.name': '史萊姆',
'enemy.slimelet.name': '小史萊姆',
'enemy.warden.name': '獄卒',
'enemy.wraith.name': '怨靈',
'enemy.ogre.name': '巨魔',
'enemy.necromancer.name': '死靈法師',
'enemy.demon-lord.name': '惡魔領主',
'enemy.reaper.name': '死神',
```
