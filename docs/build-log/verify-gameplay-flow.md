# verify-gameplay-flow

結論：4 項發現全部重現，confirmed=true。未修改任何既有程式；實驗在 scratchpad 私有複本進行。

## gameplay-flow-1（長度與難度成反比）：成立
`pnpm sim --seeds 1-12 --character all --bot kite --picks evolve [--minutes N --compress]`

| 長度 | 撐完 | 等級中位 |
|---|---|---|
| 5 | 2/36 | 5 |
| 10 | 2/36 | 13 |
| 15 | 15/36 | 36 |
| 20 | 22/36 | 85 |
| 30 | 28/36 | 117 |
| 5 + might +300%、maxHp +100% | 7/36（hunter 25%、rogue 25%、knight 8.3%） | 9 |

5 分局進化均 0。限制：只有機器人數據，沒有真人試玩。等比例縮放是 `src/content/waves/cellar.ts` 檔頭明載的設計，問題在平衡結果。

## gameplay-flow-2（死亡後同步仍撿取）：成立
事件順序：gameOver(hp=0) → healed(hp=30) → chestOpened → levelUp×3；最後 gameover/defeat、hp=30、level=4、magic-wand 4 級。

## gameplay-flow-3（進化後舊武器 DPS 稀釋）：成立
knight，鞭 8 級 + heart-vessel：t=60 傷害 373.6、6.23 DPS；openChest(1) 進化成 blood-whip；t=300 傷害 373.6、1.25 DPS。`src/sim/runner.ts` 的 heldDps 使用同一算法。

## gameplay-flow-4（獄卒包圍陣生成在畫面內）：成立
seed 1 跑到 211 秒：36 隻 warden 中 24 隻在 |dx|<640 且 |dy|<360。改半徑或改規格屬設計決定。
