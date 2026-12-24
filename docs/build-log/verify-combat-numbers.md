# verify-combat-numbers

結論：三項發現全部重現，均成立。未修改任何原始碼；實驗在私有複本執行
（`/private/tmp/claude-501/s/744614291297/scratchpad/verify-combat-numbers/proj`，
指令 `pnpm exec vitest run src/review --reporter=verbose`，沿用審查者的測試檔；7 過 3 敗，3 敗即重現斷言）。

## combat-numbers-1（成立，major）
- `weaponSystem.step()` 在 `shotsLeft > 0` 時不開新一輪；interval 0.03 秒取整為 2 步，amount 4 需 7 步，大於冷卻 6 步。
- 3600 步發射數：沙漏0/鏡影戒5 = 2057；沙漏5/鏡影戒5 = 2057；沙漏5/鏡影戒4 = 2160。
- 星辰法杖 amount +3：cooldown -35% 由 1600 到 2057（+29%）；鞭等為 250 到 385（+54%）。

## combat-numbers-2（成立，minor）
- `stepContact()` 先選傷害最高者並設 `contactTimer`，freeze 在 `pre` 取消後不改選他者。
- 3 隻石像圍繞加 1 蝙蝠：首次受傷第 4 步；石像 damage 0 對照組第 1 步。
- 重疊木樁：凍結 0/1/10/29/30/40 隻，首傷步 1/2/11/30/無/無（240 步）。
- 圍一圈 6、10 隻時沒有延遲，實戰影響有限。

## combat-numbers-3（成立，minor）
- 選項 `{kind:'gold',amount:25}`，實得 43.75；`openChest(1)` 回報 25，實得 43.75。
- `src/ui/screens.ts` 的 describeOption 與 `src/ui/hud.ts` 寶箱提示直接顯示該數字。
