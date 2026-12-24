// 單局統計，供結算畫面使用。只聽事件，不影響模擬。

import { HoldTimer, type Game } from '../core';

export class RunStats {
  damageTaken = 0;
  /** sourceId → 累計傷害。 */
  readonly damage = new Map<string, number>();
  readonly held: HoldTimer;

  constructor(game: Game) {
    this.held = new HoldTimer(game);
    game.events.on('hit', (info) => {
      this.damage.set(info.sourceId, (this.damage.get(info.sourceId) ?? 0) + info.dealt);
    });
    game.events.on('damageTaken', (info) => void (this.damageTaken += info.dealt));
  }
}
