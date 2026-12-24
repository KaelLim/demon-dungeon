# 給 AI 助手的工作指引

這份是入口。先讀完這一頁再動手；細節在文末列的文件裡。

## 這是什麼

惡魔地下城：類 Vampire Survivors 的生存遊戲，目標是上架販售。目前是瀏覽器版的程式底子。

- 美術與音效由另一個團隊製作。畫面現在一律用幾何圖形佔位，程式端的重點是機制與數值。
- 技術：TypeScript（strict）、Vite、PixiJS v8（只負責畫）、Vitest、Tweakpane、pnpm。
- 不使用物理引擎、Phaser、ECS 套件。碰撞是自己寫的，在 `src/core/shapes.ts` 與 `spatialHash.ts`。
- 還沒做：局外成長、存檔、音效、正式美術、牆壁（`Layer.Obstacle` 已保留）、Electron 打包。

## 指令

```
pnpm dev                              開發伺服器
pnpm typecheck                        型別檢查
pnpm test                             全部測試
pnpm build                            型別檢查並打包到 dist/
pnpm sim --help                       無頭模擬器的全部選項
pnpm sim --check determinism --seed 1 同種子跑兩次，結果必須相同
pnpm sim --check removal              逐一移除每個模組，確認不會壞
```

## 要改什麼，去哪裡

| 要改的東西 | 檔案 |
|---|---|
| 加入或移除任何模組 | `src/content/index.ts`（一行一個，這是唯一的清單） |
| 武器的數值與行為 | `src/content/weapons/<名稱>.ts` |
| 怪物的數值與行為 | `src/content/enemies/<名稱>.ts` |
| 被動 | `src/content/passives/<名稱>.ts` |
| 角色 | `src/content/characters/<名稱>.ts` |
| 機制（暴擊、擊退、燃燒、磁吸…） | `src/content/mechanics/<名稱>.ts` |
| 掉落物 | `src/content/pickups/<名稱>.ts`；隨機掉落表在 `mechanics/lootDrops.ts` 的 `TABLE` |
| 進化配方 | `src/content/evolutions/<名稱>.ts`；新增後同步更新 `README.md` 的進化表 |
| 波次、出怪節奏、難度曲線 | `src/content/waves/cellar.ts` |
| 玩家基礎數值、格數、無敵幀、經驗曲線 | `src/core/config.ts` 的 `PLAYER_STATS` 與 `DEFAULT_CONFIG` |
| 模組的顯示名稱與說明 | `src/content/strings.ts`（鍵為 `<種類>.<id>.name`、`.desc`） |
| 介面文字 | `src/strings/ui.ts` |
| 外觀、換成正式美術 | `src/render/looks.ts`（規則寫在檔頭；沒登記的模組會套用預設圖形，不會出錯） |
| 按鍵 | `src/app/input.ts` |
| 除錯面板 | `src/app/debugPanel.ts` |
| 傷害公式、命中規則 | `src/core/damage.ts`、`combat.ts`（先讀 `docs/ARCHITECTURE.md`） |

寫模組時常查的地方：

- 每種模組定義的完整欄位：`src/core/modules.ts`
- 可訂閱的事件：`src/core/gameEvents.ts`（擊殺是 `kill`，不是 `enemyRemoved`）
- 給內容作者的輔助函式：`src/core/helpers.ts`；回血用 `game.heal(數量)`
- 新增模組的步驟、範例、範本檔與格式規則：`docs/MODULES.md`，寫模組前一定要讀

## 不可違反的規則

括號內說明有沒有自動檢查。沒有檢查的規則一樣要遵守，只是違反時不會有東西提醒你。

1. **`src/core/` 只能引用 `src/core/` 內的檔案。** 不可引用 pixi、DOM 或 `src` 下的其他目錄，也不可用 `console`、`process`。（`core/purity.test.ts`、`pnpm typecheck`；引用 `strings` 目前不會被擋）
2. **模組只能引用 `'../../core'`，模組之間不可互相引用。** 要互動就透過核心：事件、數值、標籤、用 `id` 查詢。（`content/content.test.ts`）
3. **一個模組一個檔案，由 `index.ts` 的一行註冊。** 拿掉任何一行，甚至拿掉一整個種類，遊戲、型別檢查與測試都必須照常通過。引用到不存在的 `id` 要警告並降級，不可崩潰。`index.ts` 只能匯出模組定義，不可匯出陣列、常數或函式。（`content.test.ts`、`pnpm sim --check removal` 只驗證遊戲能跑；改到共通測試或清單相關型別時，要自己拿掉幾行再跑型別檢查與測試）
4. **機制停用後要完全還原。** 所有影響都經由 `ctx` 掛上；其餘用 `ctx.onDispose` 還原自己造成的部分。（`content.test.ts` 只檢查 hook、訂閱、`ctx` 加成與開局即停用；執行中留在怪物或玩家身上的狀態，要在機制自己的測試檔驗證，範本是 `burn.test.ts`）
5. **結果必須可重現。** `core` 與 `content` 內不可用 `Math.random`、`Date`、`performance`；亂數只用 `game.rng('名稱')`、`weapon.rng`、`ctx.rng`。（`purity.test.ts`、`content.test.ts`）
6. **狀態不可放在模組層級的變數。** 怪物的狀態放 `enemy.state`、`enemy.timer`、`enemy.data`；機制的狀態放 `install` 內的區域變數，並用 `ctx.exposeState` 公開。（沒有靜態檢查。決定性檢查只涵蓋那一局實際用到的內容，而且看不到沒公開的狀態）
7. **`render` 與 `ui` 只讀取 `game`**，要改變遊戲只能呼叫它的公開方法。（慣例，沒有自動檢查）
8. **模組格式。** 一般武器剛好 8 級、進化後的武器剛好 1 級、被動剛好 5 級；`id` 用 kebab-case 且同種類不重複；除了進化配方，每個模組在 `strings.ts` 都要有名稱，武器還要有說明。（`content.test.ts` 與各種類的共通測試。`id` 重複只有武器與角色會被明確擋下；其他種類會忽略後者並警告，新增後要看測試或模擬器印出的警告）
9. **文字不寫死在程式裡。** 遊戲內文字放字串表，之後要做多語系。（慣例，沒有自動檢查）
10. **識別字用英文；註解、文件、遊戲內文字用繁體中文。**（慣例，沒有自動檢查）

## 容易踩的坑

- **時間單位有兩種。** 以秒為單位的只有：武器 `levels`、波次表、`enemyShoot` 與 `enemyBlast` 的時間參數。其餘都是步數（60 步為 1 秒），包括 `Attack` 的 `life`、`delay`、`hitInterval`，數值加成的 `duration`（必須是正整數），`enemy.timer`、`player.invuln`，以及 `config` 裡名稱帶 `Steps` 的欄位。用 `toSteps(秒)` 換算。
- **填的是結果，不是增量。** 武器 `levels` 每級只寫改變的欄位，值是該級的新值；被動 `modifiers(level)` 回傳該等級的總量。
- **基礎值為 0 的數值要用 `flat`。** `regen`、`armor`、`amount`、`revival` 等用 `percent` 不會有效果。
- **讀已套用加成的值。** 武器在 `fire` 裡讀 `weapon.stats`，怪物讀 `enemy.speed`、`enemy.damage`，不要讀定義值。
- **怪物行為只設定 `enemy.vx`、`enemy.vy`**，不要直接改座標。
- **物件會重複使用。** 跨步記住某隻怪物時要連同 `uid` 比對；同一步內死亡的實體還在池中，走訪時要檢查 `alive`。
- **新怪物不會自己出現。** 要加進波次表，或由其他怪物生成。波次表的時間是 15 分鐘局的秒數，本局長度不同時會等比例縮放。
- **`regen`、`armor`、`revival` 只是數值**，效果分別由 `recovery`、`armor-scaling`、`revival` 機制實作，停用機制後數值仍在但沒有作用。
- **兩個機制檔與文件綁在一起。** `mechanics/knockback.ts`、`mechanics/magnetism.ts` 必須與 `docs/MODULES.md` 內的同一段程式碼逐字相同，改其中一邊就要改另一邊。（`content/docs.test.ts`）
- **在核心的 `Enemy`、`Attack`、`Pickup` 加欄位時**，要在 `entities.ts` 對應的 reset 函式還原，並加進 `stateHash.ts`。新增事件時，要補進 `content.test.ts` 與 `mechanics.test.ts` 的 `EVENTS` 清單。
- **`config` 的 `viewHalfWidth`、`viewHalfHeight` 是模擬設定**，會影響生成位置與索敵範圍，不可跟著視窗或螢幕大小改變。
- **已知的測試缺口**：只用 `ctx.onStep`、沒有其他 hook 或加成的機制，會讓 `mechanics.test.ts` 的「啟用後計數改變」失敗。遇到時應修正該測試，把 `onStep` 納入計數，不要為了過關加無用的訂閱。

## 說「完成」之前

每次都要跑，並回報實際輸出：

```
pnpm typecheck
pnpm test
pnpm sim --check determinism --seed 1
pnpm sim --check removal
```

這四項通過不代表新內容被驗證到，要注意三件事：

- **決定性檢查跑到機器人死亡就結束**，常常只有 4 到 12 分鐘。改到中後期才出現的內容時，加 `--god --minutes <涵蓋出場時間的分鐘數>`；新模組可用 `--picks list:<id>` 指定它一定被選到，並換幾個種子與角色。
- **移除檢查每個模組只跑約一分鐘**，只確認不會崩潰。行為要靠模組自己的測試。
- **`src/core/stress.test.ts` 量的是實際經過時間**，機器忙碌時會誤報超標。單獨重跑仍超標才算失敗。

依改動再加：

- **新增或修改模組**要有測試：
  - 武器：旁邊加 `<名稱>.test.ts`，用 `weapons/weaponTestKit.ts` 的 `bench`，範本是 `magicWand.test.ts`。
  - 怪物：旁邊加 `<名稱>.test.ts`，直接用 `new Game({ content: [模組], seed })` 與 `game.spawnEnemy`，範本是 `charger.test.ts`。
  - 機制：旁邊加 `<名稱>.test.ts`，用 `src/core/testKit.ts` 的 `makeGame`、`dummy`、`put`、`run`，範本是 `burn.test.ts`。
  - 被動、角色：在 `passives.test.ts`、`characters.test.ts` 的 `EXPECTED` 補一列，不補會失敗。
  - 掉落物、進化：有特殊行為時加進該種類的共通測試檔。
- **改了數值、波次，或新增、移除模組**（升級選項或怪物組成變了，都算）：比較修改前後的模擬結果。
  - **動手之前先存基準**：`pnpm sim --seeds 1-24 --character all --bot kite --picks evolve --out <檔案>`。改完之後工作目錄裡就是新數值，先存一份比事後切回舊提交重跑省事。
  - 24 局時單一角色的撐完率會隨機波動 20 個百分點以上。看到落差時，把種子加到 `--seeds 1-96` 以上再下結論。
  - 改波次表還要加跑各長度：同一條指令後面加 `--minutes 5 --compress`，以及 `--minutes 30 --compress`。
- **改了 `src/render`、`src/ui`、`src/app` 內的檔案**：`pnpm build`，並實際在瀏覽器操作過。標題畫面按 Enter 或點角色卡就開局。

不可用刪除測試或放寬斷言的方式讓檢查通過。但有意改變設計時，更新測試裡寫死的預期值是應該的：例如改了武器的數量、穿透、冷卻、範圍，或波次表的事件時間，旁邊的測試要一併更新。只改武器傷害不必改測試。

## 在這台機器上

- **版本控制。** 專案是 git 倉庫，遠端 `origin` 是 GitHub 上的公開倉庫 `KaelLim/demon-dungeon`，推上去的內容任何人都看得到，不要提交密鑰、個人資料或其他專案的資訊。只有使用者要求時才提交或推送。大幅修改前先用 `git status` 確認工作目錄是乾淨的，改壞了才還原得回來。
- **推送固定用 `KaelLim` 帳號。** 這台機器的 `gh` 同時登入了另一個帳號。這個倉庫的 `.git/config` 設了專用的 credential helper，不論 `gh` 目前啟用哪個帳號，`git push`、`git pull` 都用 `KaelLim`，不要移除這個設定。`gh` 指令本身（例如 `gh pr create`）仍然看啟用中的帳號，執行前先用 `gh auth status` 確認。
- **不可關閉別人的行程。** 同時有其他專案的開發伺服器在跑。不可用 `pkill`、`killall`，也不可清掉佔用某個埠的行程。只關閉自己啟動且記下 PID 的行程。
- **Vite 8 同一個專案的 `vite dev` 與 `vite preview` 各只允許一個，換埠也不行。** 已經有人開著就直接用它的網址，或另開時加 `--bypass-lock`，例如 `pnpm dev --port <沒人用的埠> --strictPort --bypass-lock`。
- **`window.app` 只在 `pnpm dev` 存在**，可在主控台用 `app.session.game` 讀取遊戲狀態。正式建置沒有。

## 文件

- `README.md`：怎麼跑、怎麼玩、按鍵、進化表、模擬器用法
- `docs/MODULES.md`：加減模組的步驟、各種類的範例或範本檔、標籤、調整平衡
- `docs/ARCHITECTURE.md`：目錄與依賴方向、每步的系統順序、傷害管線、命中規則、決定性
- `docs/build-log/`、`docs/kernel-requests/`：建置過程的歷史紀錄，裡面的需求都已處理完，內容可能已過時，不要照做
