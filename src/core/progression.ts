// 成長：經驗、升級選項、武器與被動、進化、寶箱。

import type { PassiveInstance, WeaponInstance } from './entities';
import type { Game } from './game';
import type { EvolutionDef } from './modules';
import type { StateValue } from './stateHash';

export interface UpgradeOption {
  /** 'gold' 與 'heal' 是沒有可升級項目時的替代選項。 */
  readonly kind: 'weapon' | 'passive' | 'gold' | 'heal';
  /** 武器或被動的 id；替代選項為空字串。 */
  readonly id: string;
  /** 選擇後的等級；1 為新取得。替代選項為 0。 */
  readonly level: number;
  /** 實得金幣（已含 greed）或回復量，其餘為 0。 */
  readonly amount: number;
}

export type ChestReward =
  | { readonly kind: 'evolution'; readonly id: string; readonly from: string; readonly to: string }
  | { readonly kind: 'weapon' | 'passive'; readonly id: string; readonly level: number }
  /** amount 為實得金幣，已含 greed。 */
  | { readonly kind: 'gold'; readonly amount: number };

type ItemKind = 'weapon' | 'passive';

interface Candidate {
  readonly option: UpgradeOption;
  readonly weight: number;
}

const DEFAULT_WEIGHT = 100;

export class Progression {
  /** 目前的升級選項；只有 state 為 'levelup' 時有內容。 */
  options: readonly UpgradeOption[] = [];
  /** 尚未選擇的升級次數。 */
  pending = 0;
  private readonly game: Game;
  private readonly banned = new Set<string>();
  /** 已經進化掉的武器，不再出現。 */
  private readonly consumed = new Set<string>();
  private readonly used = { reroll: 0, skip: 0, banish: 0 };

  constructor(game: Game) {
    this.game = game;
  }

  /** 供狀態雜湊。放逐與進化清單的加入順序不影響結果，因此先排序。 */
  snapshot(): StateValue[] {
    const { reroll, skip, banish } = this.used;
    return [
      this.pending, reroll, skip, banish,
      this.banned.size, ...[...this.banned].sort(), this.consumed.size, ...[...this.consumed].sort(),
    ];
  }

  // ---- 經驗 ----

  get xpToNext(): number {
    return this.xpNeeded(this.game.player.level);
  }

  /** 給予經驗（會乘上 growth）。升級選單在本步結束時出現。 */
  gainXp(amount: number): void {
    const { game } = this;
    const { player } = game;
    const gained = amount * player.stats.get('growth');
    player.xp += gained;
    game.events.emit('xpGained', { amount: gained });
    while (player.xp >= this.xpNeeded(player.level)) {
      player.xp -= this.xpNeeded(player.level);
      player.level++;
      this.pending++;
      game.applyCharacterModifiers();
      game.events.emit('levelUp', { level: player.level });
    }
  }

  /** 給予金幣（會乘上 greed），回傳實得數量。 */
  gainGold(amount: number): number {
    return this.addGold(this.withGreed(amount));
  }

  private withGreed(amount: number): number {
    return amount * this.game.player.stats.get('greed');
  }

  private addGold(gained: number): number {
    this.game.player.gold += gained;
    this.game.events.emit('goldGained', { amount: gained });
    return gained;
  }

  // ---- 升級選單 ----

  /** 有待選的升級時產生選項並暫停模擬。 */
  offerIfPending(): void {
    if (this.pending <= 0 || this.game.state !== 'running') return;
    this.offer();
    this.game.setState('levelup');
  }

  choose(index: number): boolean {
    const option = this.options[index];
    if (option === undefined || this.game.state !== 'levelup') return false;
    switch (option.kind) {
      case 'weapon':
        this.grantWeapon(option.id);
        break;
      case 'passive':
        this.grantPassive(option.id);
        break;
      case 'gold':
        this.addGold(option.amount); // 選項顯示的數量已含 greed
        break;
      case 'heal':
        this.game.heal(option.amount);
        break;
    }
    this.game.events.emit('upgradeChosen', { option });
    this.finishChoice();
    return true;
  }

  remaining(action: 'reroll' | 'skip' | 'banish'): number {
    return Math.max(0, Math.floor(this.game.player.stats.get(action)) - this.used[action]);
  }

  /** 重抽全部選項。 */
  reroll(): boolean {
    if (!this.spend('reroll')) return false;
    this.offer();
    return true;
  }

  /** 放棄這次升級。 */
  skip(): boolean {
    if (!this.spend('skip')) return false;
    this.finishChoice();
    return true;
  }

  /** 本局不再出現該項目，並只補抽那一格。 */
  banish(index: number): boolean {
    const option = this.options[index];
    if (option === undefined || !isItem(option) || !this.spend('banish')) return false;
    this.banned.add(keyOf(option));
    const rest = this.options.filter((o) => o !== option);
    const shown = new Set(rest.map(keyOf));
    const next = [...rest];
    next.splice(index, 0, ...this.draw(1, shown));
    this.options = next.length > 0 ? next : this.fallbackOptions();
    this.game.events.emit('upgradeOffered', { options: this.options });
    return true;
  }

  private spend(action: 'reroll' | 'skip' | 'banish'): boolean {
    if (this.game.state !== 'levelup' || this.remaining(action) <= 0) return false;
    this.used[action]++;
    return true;
  }

  private finishChoice(): void {
    this.pending--;
    this.options = [];
    if (this.pending > 0) this.offer();
    else this.game.setState('running');
  }

  private offer(): void {
    const { game } = this;
    const luck = game.player.stats.get('luck');
    // luck 1 為 0%，1.5 為 33%，2 為 50%
    const bonus = game.rng('upgrade').chance(1 - 1 / luck) ? 1 : 0;
    const drawn = this.draw(game.config.optionCount + bonus);
    this.options = drawn.length > 0 ? drawn : this.fallbackOptions();
    game.events.emit('upgradeOffered', { options: this.options });
  }

  private fallbackOptions(): UpgradeOption[] {
    const { fallbackGold, fallbackHeal } = this.game.config;
    return [
      { kind: 'gold', id: '', level: 0, amount: this.withGreed(fallbackGold) },
      { kind: 'heal', id: '', level: 0, amount: fallbackHeal },
    ];
  }

  /** 依權重抽出不重複的選項；候選不足時數量較少。 */
  private draw(count: number, exclude?: ReadonlySet<string>): UpgradeOption[] {
    const candidates = this.candidates().filter((c) => !exclude?.has(keyOf(c.option)));
    const rng = this.game.rng('upgrade');
    const out: UpgradeOption[] = [];
    while (out.length < count) {
      const i = rng.weightedIndex(candidates.map((c) => c.weight));
      if (i < 0) break;
      out.push(candidates.splice(i, 1)[0]!.option);
    }
    return out;
  }

  private candidates(): Candidate[] {
    const { registry, player, config } = this.game;
    const out: Candidate[] = [];
    const add = (kind: ItemKind, id: string, owned: number, max: number, full: boolean, weight = DEFAULT_WEIGHT): void => {
      if (owned >= max || (owned === 0 && full) || this.banned.has(`${kind}:${id}`)) return;
      out.push({
        option: { kind, id, level: owned + 1, amount: 0 },
        weight: weight * (owned > 0 ? config.ownedWeightScale : 1),
      });
    };
    const weaponsFull = player.weapons.length >= config.maxWeapons;
    for (const def of registry.list('weapon')) {
      const owned = this.weaponLevel(def.id);
      if (owned === 0 && (def.evolved || this.consumed.has(def.id))) continue;
      add('weapon', def.id, owned, def.levels.length, weaponsFull, def.weight);
    }
    const passivesFull = player.passives.length >= config.maxPassives;
    for (const def of registry.list('passive')) {
      add('passive', def.id, this.passiveLevel(def.id), def.maxLevel, passivesFull, def.weight);
    }
    return out;
  }

  // ---- 武器與被動 ----

  weaponLevel(id: string): number {
    return this.weapon(id)?.level ?? 0;
  }

  passiveLevel(id: string): number {
    return this.passive(id)?.level ?? 0;
  }

  weapon(id: string): WeaponInstance | undefined {
    return this.game.player.weapons.find((w) => w.id === id);
  }

  passive(id: string): PassiveInstance | undefined {
    return this.game.player.passives.find((p) => p.id === id);
  }

  /** 取得或升一級。滿級、格數已滿或 id 不存在時回傳 false。 */
  grantWeapon(id: string): boolean {
    const { game } = this;
    const { weapons } = game.player;
    const owned = this.weapon(id);
    if (owned !== undefined) {
      if (owned.level >= owned.def.levels.length) return false;
      game.weaponSystem.setLevel(owned, owned.level + 1);
      game.events.emit('itemChanged', { kind: 'weapon', id, level: owned.level });
      return true;
    }
    if (weapons.length >= game.config.maxWeapons) return false;
    const def = game.registry.find('weapon', id, '取得武器');
    if (def === undefined) return false;
    this.equip(game.weaponSystem.create(def), weapons.length);
    return true;
  }

  removeWeapon(id: string): boolean {
    const { game } = this;
    const w = this.weapon(id);
    if (w === undefined) return false;
    w.def.onRemove?.(game, w);
    // 場上由它產生的攻擊一併清除，環繞與光環才不會殘留
    for (let i = 0; i < game.attacks.activeCount; i++) {
      const a = game.attacks.at(i);
      if (a.weapon === w) a.alive = false;
    }
    game.player.weapons.splice(game.player.weapons.indexOf(w), 1);
    game.events.emit('itemChanged', { kind: 'weapon', id, level: 0 });
    return true;
  }

  /** 取得或升一級。滿級、格數已滿或 id 不存在時回傳 false。 */
  grantPassive(id: string): boolean {
    const { game } = this;
    const { passives } = game.player;
    let item = this.passive(id);
    if (item === undefined) {
      if (passives.length >= game.config.maxPassives) return false;
      const def = game.registry.find('passive', id, '取得被動');
      if (def === undefined) return false;
      item = { id, def, level: 0 };
      passives.push(item);
    } else if (item.level >= item.def.maxLevel) {
      return false;
    }
    item.level++;
    game.player.stats.setSource(`passive:${id}`, item.def.modifiers(item.level));
    game.syncMaxHp();
    game.events.emit('itemChanged', { kind: 'passive', id, level: item.level });
    return true;
  }

  removePassive(id: string): boolean {
    const { game } = this;
    const item = this.passive(id);
    if (item === undefined) return false;
    game.player.passives.splice(game.player.passives.indexOf(item), 1);
    game.player.stats.removeSource(`passive:${id}`);
    game.syncMaxHp();
    game.events.emit('itemChanged', { kind: 'passive', id, level: 0 });
    return true;
  }

  private equip(w: WeaponInstance, slot: number): void {
    const { game } = this;
    game.player.weapons.splice(slot, 0, w);
    game.weaponSystem.refresh(w);
    w.def.onEquip?.(game, w);
    game.events.emit('itemChanged', { kind: 'weapon', id: w.id, level: w.level });
  }

  // ---- 進化與寶箱 ----

  /** 條件是否已達成：武器滿級、持有被動，且結果武器存在。 */
  canEvolve(evo: EvolutionDef): boolean {
    const w = this.weapon(evo.weapon);
    return (
      w !== undefined &&
      w.level >= w.def.levels.length &&
      this.passive(evo.passive) !== undefined &&
      this.weapon(evo.result) === undefined &&
      this.game.registry.has('weapon', evo.result)
    );
  }

  /** 執行進化：新武器放在原本的格子。條件不符回傳 false。 */
  evolve(evo: EvolutionDef): boolean {
    if (!this.canEvolve(evo)) return false;
    const { game } = this;
    const def = game.registry.find('weapon', evo.result, `進化 ${evo.id}`)!;
    const slot = game.player.weapons.indexOf(this.weapon(evo.weapon)!);
    this.removeWeapon(evo.weapon);
    this.consumed.add(evo.weapon);
    this.equip(game.weaponSystem.create(def), slot);
    game.events.emit('evolved', { evolution: evo.id, from: evo.weapon, to: evo.result });
    return true;
  }

  /** 開寶箱：每箱最多一次進化，其餘獎勵為已有物品升級，沒有可升級的則給金幣。立即生效，不暫停。 */
  openChest(rewardCount = 1): readonly ChestReward[] {
    const { game } = this;
    const rng = game.rng('chest');
    const rewards: ChestReward[] = [];
    const evo = game.registry.list('evolution').find((e) => this.canEvolve(e));
    if (evo !== undefined && this.evolve(evo)) {
      rewards.push({ kind: 'evolution', id: evo.id, from: evo.weapon, to: evo.result });
    }
    while (rewards.length < rewardCount) {
      const pick = rng.pick(this.candidates().filter((c) => c.option.level > 1))?.option;
      if (pick === undefined || !isItem(pick)) {
        rewards.push({ kind: 'gold', amount: this.gainGold(game.config.fallbackGold) });
        continue;
      }
      if (pick.kind === 'weapon') this.grantWeapon(pick.id);
      else this.grantPassive(pick.id);
      rewards.push({ kind: pick.kind, id: pick.id, level: pick.level });
    }
    game.events.emit('chestOpened', { rewards });
    return rewards;
  }

  private xpNeeded(level: number): number {
    return Math.max(1, this.game.config.xpForLevel(level));
  }
}

function isItem(o: UpgradeOption): o is UpgradeOption & { readonly kind: ItemKind } {
  return o.kind === 'weapon' || o.kind === 'passive';
}

function keyOf(o: UpgradeOption): string {
  return `${o.kind}:${o.id}`;
}
