// 傷害管線：pre → crit → mitigation → final → apply → post，各階段可掛 hook。

import type { Enemy, Attack } from './entities';
import type { Unsubscribe } from './events';
import type { Game } from './game';

/**
 * - pre：加減基礎傷害、取消命中。
 * - crit：暴擊判定。
 * - mitigation：護甲（armor-scaling 機制，order 0）與其他減傷。
 * - final：最後調整與上下限。
 * - apply：扣血（核心，order 0）；護盾在負的 order 吸收。
 * - post：已扣血後的反應，例如擊退、吸血。
 */
export type DamageStage = 'pre' | 'crit' | 'mitigation' | 'final' | 'apply' | 'post';

export type DamageHook = (info: DamageInfo, game: Game) => void;

const NO_TAGS: readonly string[] = [];

/** 一次傷害的全部資訊。會重複使用，hook 不可保留其參考。 */
export class DamageInfo {
  /** 受傷的怪物；null 代表受傷的是玩家。 */
  enemy: Enemy | null = null;
  /** 造成傷害的攻擊；接觸傷害與直接傷害為 null。 */
  attack: Attack | null = null;
  /** 以接觸造成傷害的怪物。 */
  attacker: Enemy | null = null;
  sourceId = '';
  tags: readonly string[] = NO_TAGS;
  /** 進入管線前的傷害。 */
  base = 0;
  /** 目前傷害，hook 直接修改。 */
  amount = 0;
  crit = false;
  /** 已含玩家數值與武器加成；是否擲骰由暴擊機制決定。 */
  critChance = 0;
  critMult = 1;
  knockback = 0;
  /** 命中方向，單位向量。 */
  dirX = 0;
  dirY = 0;
  /** 在 apply 之前設為 true 會中止這次傷害。 */
  cancelled = false;
  /**
   * 與 cancelled 一起設為 true，代表 attacker 此刻無法造成傷害（例如冰凍），而不是這一擊被擋下。
   * 接觸傷害會改由下一隻接觸中的怪物結算，也不消耗牠的接觸間隔。
   */
  attackerDisabled = false;
  /** 實際扣除的血量，apply 之後有效。 */
  dealt = 0;

  reset(): void {
    this.enemy = null;
    this.attack = null;
    this.attacker = null;
    this.sourceId = '';
    this.tags = NO_TAGS;
    this.base = 0;
    this.amount = 0;
    this.crit = false;
    this.critChance = 0;
    this.critMult = 1;
    this.knockback = 0;
    this.dirX = 0;
    this.dirY = 0;
    this.cancelled = false;
    this.attackerDisabled = false;
    this.dealt = 0;
  }
}

interface HookEntry {
  readonly fn: DamageHook;
  readonly order: number;
  active: boolean;
}

export class DamagePipeline {
  private readonly hooks: Record<DamageStage, readonly HookEntry[]> = {
    pre: [], crit: [], mitigation: [], final: [], apply: [], post: [],
  };

  /** order 小的先執行，相同則依註冊順序。回傳移除函式。 */
  add(stage: DamageStage, fn: DamageHook, order = 0): Unsubscribe {
    const entry: HookEntry = { fn, order, active: true };
    // 整份換新而不原地修改，管線執行途中增減才安全
    this.hooks[stage] = [...this.hooks[stage], entry].sort((a, b) => a.order - b.order);
    return () => {
      entry.active = false;
      this.hooks[stage] = this.hooks[stage].filter((h) => h !== entry);
    };
  }

  run(stage: DamageStage, info: DamageInfo, game: Game): void {
    const list = this.hooks[stage];
    for (let i = 0; i < list.length && !info.cancelled; i++) {
      const hook = list[i]!;
      if (hook.active) hook.fn(info, game);
    }
  }

  count(stage: DamageStage): number {
    return this.hooks[stage].length;
  }
}
