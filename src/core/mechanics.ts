// 機制模組的啟用與停用。機制經由 MechanicContext 做的每件事都登記撤銷動作，停用時反向執行。

import type { Unsubscribe } from './events';
import type { Game } from './game';
import type { MechanicContext, MechanicDef } from './modules';
import type { StateValue } from './stateHash';

interface ActiveMechanic {
  readonly undo: Unsubscribe[];
  readonly steps: (() => void)[];
  readonly states: (() => readonly StateValue[])[];
}

export class Mechanics {
  private readonly game: Game;
  private readonly active = new Map<string, ActiveMechanic>();

  constructor(game: Game) {
    this.game = game;
  }

  isEnabled(id: string): boolean {
    return this.active.has(id);
  }

  /** 啟用；已啟用或 id 不存在時回傳 false。 */
  enable(id: string): boolean {
    if (this.active.has(id)) return false;
    const def = this.game.registry.find('mechanic', id, '啟用機制');
    if (def === undefined) return false;
    this.install(def);
    return true;
  }

  /** 停用並撤銷它的所有影響；未啟用時回傳 false。 */
  disable(id: string): boolean {
    const mechanic = this.active.get(id);
    if (mechanic === undefined) return false;
    this.active.delete(id);
    mechanic.steps.length = 0;
    for (let i = mechanic.undo.length - 1; i >= 0; i--) mechanic.undo[i]!();
    this.game.syncMaxHp();
    return true;
  }

  step(): void {
    for (const mechanic of this.active.values()) {
      for (let i = 0; i < mechanic.steps.length; i++) mechanic.steps[i]!();
    }
  }

  /** 機制以 exposeState 公開的內部狀態；未啟用時為空。 */
  stateOf(id: string): readonly StateValue[] {
    return this.active.get(id)?.states.flatMap((fn) => fn()) ?? [];
  }

  /** 供狀態雜湊：啟用中的機制（依執行順序）與其內部狀態。 */
  snapshot(): StateValue[] {
    return [...this.active.keys()].flatMap((id) => [id, ...this.stateOf(id)]);
  }

  private install(def: MechanicDef): void {
    const { game } = this;
    const sourceId = `mechanic:${def.id}`;
    const undo: Unsubscribe[] = [() => game.player.stats.removeSource(sourceId)];
    const steps: (() => void)[] = [];
    const states: (() => readonly StateValue[])[] = [];
    const ctx: MechanicContext = {
      game,
      get rng() {
        return game.rng(sourceId);
      },
      on: (event, fn) => void undo.push(game.events.on(event, fn)),
      onDamage: (stage, fn, order) => void undo.push(game.damage.add(stage, fn, order)),
      onStep: (fn) => void steps.push(fn),
      onPlayerDeath: (fn) => void undo.push(game.onPlayerDeath(fn)),
      addModifier: (mod) => game.player.stats.add({ ...mod, sourceId }),
      exposeState: (fn) => void states.push(fn),
      onDispose: (fn) => void undo.push(fn),
    };
    this.active.set(def.id, { undo, steps, states });
    def.install(ctx);
    game.syncMaxHp();
  }
}
