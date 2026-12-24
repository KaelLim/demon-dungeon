// 武器持有時間：供結算畫面與模擬報表計算「持有期間的每秒傷害」。只聽事件，不影響模擬。

import type { Game } from './game';

export class HoldTimer {
  /** 武器 id → 第一次取得的時間（秒）。 */
  readonly acquired = new Map<string, number>();
  private readonly game: Game;
  /** 目前持有的武器 → 這次取得的時間。 */
  private readonly since = new Map<string, number>();
  /** 已結束的持有時間；移除後可能再次取得，因此累加。 */
  private readonly past = new Map<string, number>();

  constructor(game: Game) {
    this.game = game;
    for (const w of game.player.weapons) this.start(w.id);
    game.events.on('itemChanged', ({ kind, id, level }) => {
      if (kind !== 'weapon') return;
      if (level > 0) this.start(id);
      else this.stop(id);
    });
  }

  /** 累計持有秒數；進化或移除後不再增加。 */
  seconds(id: string): number {
    const since = this.since.get(id);
    return (this.past.get(id) ?? 0) + (since === undefined ? 0 : this.game.time - since);
  }

  private start(id: string): void {
    if (this.since.has(id)) return;
    this.since.set(id, this.game.time);
    if (!this.acquired.has(id)) this.acquired.set(id, this.game.time);
  }

  private stop(id: string): void {
    this.past.set(id, this.seconds(id));
    this.since.delete(id);
  }
}
