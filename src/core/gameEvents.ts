// 遊戲事件。傷害相關的酬載會重複使用，處理函式不可保留其參考。

import type { DamageInfo } from './damage';
import type { Attack, Enemy, Pickup, WeaponInstance } from './entities';
import type { GameResult, GameState } from './game';
import type { ChestReward, UpgradeOption } from './progression';

export interface GameEvents {
  stateChanged: { from: GameState; to: GameState };
  gameOver: { result: GameResult };
  /** 時間軸走完，死神出現前。 */
  timelineEnd: { time: number };

  /** 怪物受到傷害（含致死的一擊），info.enemy 必不為 null。 */
  hit: DamageInfo;
  /** 怪物死亡，info.enemy 必不為 null。 */
  kill: DamageInfo;
  /** 玩家受到傷害。 */
  damageTaken: DamageInfo;
  healed: { amount: number };
  revived: { remaining: number };

  enemySpawned: { enemy: Enemy };
  /** 死亡或消失，兩者都會發出；適合清除以 uid 記錄的狀態。 */
  enemyRemoved: { enemy: Enemy };
  /** 攻擊即將歸還物件池（每步結尾），欄位仍可讀取。供渲染留下殘影；酬載會重複使用。 */
  attackRemoved: { attack: Attack };
  weaponFired: { weapon: WeaponInstance };
  pickupCollected: { pickup: Pickup };

  xpGained: { amount: number };
  goldGained: { amount: number };
  levelUp: { level: number };
  upgradeOffered: { options: readonly UpgradeOption[] };
  upgradeChosen: { option: UpgradeOption };
  itemChanged: { kind: 'weapon' | 'passive'; id: string; level: number };
  evolved: { evolution: string; from: string; to: string };
  chestOpened: { rewards: readonly ChestReward[] };
}
