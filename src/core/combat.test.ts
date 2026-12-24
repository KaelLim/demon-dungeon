import { describe, expect, it } from 'vitest';
import { Layer } from './config';
import type { Attack } from './entities';
import type { Game } from './game';
import { enemyBlast } from './helpers';
import { defineEnemy, defineMechanic, type ModuleDef } from './modules';
import { Rng } from './rng';
import { copyShape, createShape, overlaps, setAabb, setCircle, setObb, setSector } from './shapes';
import { dummy, makeGame, put, run } from './testKit';

function attack(game: Game, x: number, y = 0, r = 10): Attack {
  const a = game.spawnAttack(x, y);
  setCircle(a.shape, x, y, r);
  a.damage = 10;
  a.life = Infinity;
  a.pierce = Infinity;
  return a;
}

const knockback = defineMechanic({
  id: 'knockback',
  install(ctx) {
    ctx.onDamage('post', (info) => {
      if (info.enemy !== null) ctx.game.enemySystem.knockback(info.enemy, info.dirX, info.dirY, info.knockback);
    });
  },
});

describe('傷害管線', () => {
  it('依階段與 order 執行，先登記的不一定先跑', () => {
    const game = makeGame([dummy()]);
    const log: string[] = [];
    for (const s of ['post', 'final', 'mitigation', 'crit', 'apply', 'pre'] as const) {
      game.damage.add(s, () => void log.push(`${s}+`), 1);
      game.damage.add(s, () => void log.push(`${s}-`), -1);
    }
    game.combat.damageEnemy(put(game, 'dummy', 100), 10, 'test');
    expect(log).toEqual(['pre-', 'pre+', 'crit-', 'crit+', 'mitigation-', 'mitigation+', 'final-', 'final+', 'apply-', 'apply+', 'post-', 'post+']);
  });

  it('取消後不扣血、不發事件', () => {
    const game = makeGame([dummy()]);
    const e = put(game, 'dummy', 100);
    let hits = 0;
    game.events.on('hit', () => void hits++);
    const off = game.damage.add('final', (i) => void (i.cancelled = true));
    expect(game.combat.damageEnemy(e, 10, 't')).toBe(0);
    expect([e.hp, hits]).toEqual([1000, 0]);
    off();
    expect(game.combat.damageEnemy(e, 10, 't')).toBe(10);
    expect(hits).toBe(1);
  });

  it('致死只算一次擊殺，dealt 不超過剩餘血量，且即使在 hook 內再次傷害', () => {
    const game = makeGame([dummy({ hp: 5 })]);
    const e = put(game, 'dummy', 100);
    let kills = 0;
    let removed = 0;
    game.events.on('kill', () => void kills++);
    game.events.on('enemyRemoved', () => void removed++);
    game.damage.add('post', (i) => {
      if (i.sourceId === 'outer') game.combat.damageEnemy(i.enemy!, 1, 'inner');
    });
    expect(game.combat.damageEnemy(e, 50, 'outer')).toBe(5);
    expect([kills, removed, game.player.kills, e.alive]).toEqual([1, 1, 1, false]);
  });

  it('巢狀傷害不會破壞外層資訊；無窮連鎖會中止並警告', () => {
    const game = makeGame([dummy({ hp: 1e9 })]);
    const e = put(game, 'dummy', 100);
    const seen: string[] = [];
    game.damage.add('post', () => void game.combat.damageEnemy(e, 1, 'loop'));
    game.events.on('hit', (i) => void seen.push(i.sourceId));
    game.combat.damageEnemy(e, 1, 'first');
    expect(seen.at(-1)).toBe('first');
    expect(game.warnings.some((w) => w.includes('連鎖'))).toBe(true);
  });
});

describe('命中規則', () => {
  it('hitInterval 0 只命中一次；有間隔時依步數再次命中', () => {
    const game = makeGame([dummy()]);
    const once = put(game, 'dummy', 100);
    const repeat = put(game, 'dummy', 300);
    attack(game, 100);
    attack(game, 300).hitInterval = 10;
    run(game, 31);
    expect(once.hp).toBe(990);
    expect(repeat.hp).toBe(1000 - 4 * 10); // 第 1、11、21、31 步
  });

  it('再次命中的紀錄對每個目標獨立', () => {
    const game = makeGame([dummy({ solid: false })]);
    const a = put(game, 'dummy', 100);
    attack(game, 100, 0, 30);
    run(game, 3);
    const b = put(game, 'dummy', 105);
    run(game, 3);
    expect([a.hp, b.hp]).toEqual([990, 990]);
  });

  it('穿透次數：額外命中 pierce 個後消失並呼叫 onExpire 一次', () => {
    const game = makeGame([dummy()]);
    const es = [100, 200, 300, 400].map((x) => put(game, 'dummy', x));
    let expired = 0;
    const a = attack(game, 0, 0, 5);
    a.vx = 600;
    a.pierce = 2;
    a.onExpire = () => void expired++;
    run(game, 60);
    expect(es.map((e) => e.hp)).toEqual([990, 990, 990, 1000]);
    expect([expired, game.attacks.activeCount]).toEqual([1, 0]);
  });

  it('快速投射物不穿過目標，同一步掃到多個時由近到遠命中', () => {
    const game = makeGame([dummy()]);
    // 刻意先放遠的
    const far = put(game, 'dummy', 700);
    const near = put(game, 'dummy', 400);
    const mid = put(game, 'dummy', 550);
    const a = attack(game, 0, 0, 2);
    a.vx = 60 * 1000; // 每步 1000 單位
    a.sweep = true;
    a.pierce = 1;
    run(game, 1);
    expect([near.hp, mid.hp, far.hp]).toEqual([990, 990, 1000]);
  });

  it('壽命 1 步的攻擊仍會命中一次；delay 期間不命中', () => {
    const game = makeGame([dummy()]);
    const e = put(game, 'dummy', 100);
    const a = attack(game, 100);
    a.life = 1;
    a.delay = 5;
    run(game, 5);
    expect(e.hp).toBe(1000);
    run(game, 1);
    expect(e.hp).toBe(990);
    expect(game.attacks.activeCount).toBe(0);
  });

  it('扇形依 angle 轉向', () => {
    const game = makeGame([dummy()]);
    const right = put(game, 'dummy', 50);
    const left = put(game, 'dummy', -50);
    const a = attack(game, 0);
    setSector(a.shape, 0, 0, 80, 0, Math.PI / 2);
    a.angle = Math.PI;
    run(game, 1);
    expect([right.hp, left.hp]).toEqual([1000, 990]);
  });

  it('受擊框與身體分開', () => {
    const game = makeGame([dummy({ hurtbox: { halfWidth: 5, halfHeight: 40 } })]);
    const e = put(game, 'dummy', 100);
    attack(game, 100, 45, 6); // 只碰到較高的受擊框
    run(game, 1);
    expect(e.hp).toBe(990);
    attack(game, 114, 0, 6); // 碰到身體圓但沒碰到窄的受擊框
    run(game, 1);
    expect(e.hp).toBe(990);
  });

  it('遮罩決定打誰', () => {
    const game = makeGame([dummy()]);
    const e = put(game, 'dummy', 0);
    attack(game, 0).mask = Layer.PlayerHurt;
    run(game, 1);
    expect([e.hp, game.player.hp]).toEqual([1000, 90]);
  });
});

describe('玩家受傷', () => {
  const biter = (damage: number, id = 'biter'): ModuleDef => dummy({ id, damage, solid: false });

  it('無敵幀內不再受傷，結束後可再受傷', () => {
    const game = makeGame([biter(10)], { config: { playerInvulnSteps: 20, contactIntervalSteps: 1 } });
    put(game, 'biter', 0);
    run(game, 20);
    expect(game.player.hp).toBe(90);
    run(game, 1);
    expect(game.player.hp).toBe(80);
  });

  it('同一隻怪物遵守接觸間隔，即使無敵已結束', () => {
    const game = makeGame([biter(10)], { config: { playerInvulnSteps: 1, contactIntervalSteps: 30 } });
    put(game, 'biter', 0);
    run(game, 30);
    expect(game.player.hp).toBe(90);
    run(game, 1);
    expect(game.player.hp).toBe(80);
  });

  it('同時接觸多隻時取傷害最高者', () => {
    const game = makeGame([biter(5, 'weak'), biter(25, 'strong')]);
    put(game, 'weak', 0);
    put(game, 'strong', 0);
    run(game, 1);
    expect(game.player.hp).toBe(75);
  });

  it('死亡時依序詢問機制，都未救回才判敗；停用機制即失去攔截', () => {
    const log: string[] = [];
    const saver = (id: string, saves: boolean): ModuleDef => defineMechanic({
      id,
      install: (ctx) => ctx.onPlayerDeath(() => {
        log.push(id);
        if (saves) ctx.game.player.hp = 7;
        return saves;
      }),
    });
    const game = makeGame([saver('a', false), saver('b', true), saver('c', true)]);
    game.combat.damagePlayer(1000, 't');
    expect([game.state, game.player.hp, log]).toEqual(['running', 7, ['a', 'b']]);
    game.mechanics.disable('b');
    game.mechanics.disable('c');
    expect(game.deathHookCount).toBe(1);
    game.player.invuln = 0;
    game.combat.damagePlayer(1000, 't');
    expect([game.state, game.result, log]).toEqual(['gameover', 'defeat', ['a', 'b', 'a']]);
    expect(game.step()).toBe(false);
  });
});

describe('擊退與互推', () => {
  it('擊退距離與重量成反比，無限重不動', () => {
    const game = makeGame([dummy({ id: 'light' }), dummy({ id: 'heavy', mass: 4 }), dummy({ id: 'wall', mass: Infinity }), knockback]);
    const es = ['light', 'heavy', 'wall'].map((id, i) => put(game, id, 100, i * 200));
    for (let i = 0; i < 3; i++) Object.assign(attack(game, 90, i * 200), { knockback: 200 });
    run(game, 60);
    const moved = es.map((e) => e.x - 100);
    expect(moved[0]).toBeGreaterThan(15);
    expect(moved[1]! / moved[0]!).toBeCloseTo(0.25, 1);
    expect(moved[2]).toBe(0);
  });

  it('重疊的怪物會分開，包含完全重合', () => {
    const game = makeGame([dummy()]);
    const a = put(game, 'dummy', 200);
    const b = put(game, 'dummy', 200);
    run(game, 120);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(19);
  });

  it('solid 為 false 的不參與互推', () => {
    const game = makeGame([dummy({ solid: false })]);
    const a = put(game, 'dummy', 200);
    const b = put(game, 'dummy', 200);
    run(game, 60);
    expect([a.x, b.x]).toEqual([200, 200]);
  });

  it('moveScale 只影響當步，為 0 時不執行行為', () => {
    let calls = 0;
    const walker = defineEnemy({ id: 'walker', color: 0, hp: 1, speed: 60, damage: 0, radius: 5, xp: 0, step(_g, e) { calls++; e.vx = 60; } });
    const game = makeGame([walker]);
    const e = put(game, 'walker', 200);
    e.moveScale = 0;
    run(game, 1);
    expect([calls, e.x]).toEqual([0, 200]);
    e.moveScale = 0.5;
    run(game, 1);
    expect(e.x).toBeCloseTo(200.5);
    run(game, 1);
    expect(e.x).toBeCloseTo(201.5);
  });
});

describe('掃掠與命中紀錄', () => {
  it('非圓形的快速投射物也不會穿過目標，且由近到遠命中', () => {
    for (const set of [
      (a: Attack) => setObb(a.shape, 0, 0, 12, 2, 0),
      (a: Attack) => setAabb(a.shape, 0, 0, 3, 3),
      (a: Attack) => setSector(a.shape, 0, 0, 12, 0, 1),
    ]) {
      const game = makeGame([dummy({ radius: 6 })]);
      const far = put(game, 'dummy', 170);
      const near = put(game, 'dummy', 40);
      const mid = put(game, 'dummy', 110);
      const a = attack(game, 0);
      set(a);
      a.vx = 60 * 200; // 每步 200 單位
      a.sweep = true;
      a.pierce = 1;
      run(game, 1);
      expect([near.hp, mid.hp, far.hp]).toEqual([990, 990, 1000]);
    }
  });

  it('任何速度與穿透次數的投射物，恰好命中沿途最先的 pierce + 1 個', () => {
    for (const speed of [120, 700, 5000, 40000]) {
      for (const pierce of [0, 1, 4]) {
        const game = makeGame([dummy({ radius: 5 })]);
        const es = Array.from({ length: 8 }, (_, i) => put(game, 'dummy', 60 + i * 37));
        const a = attack(game, 0, 0, 1);
        a.vx = speed;
        a.sweep = true;
        a.pierce = pierce;
        run(game, 200);
        expect(es.map((e) => (1000 - e.hp) / 10), `${speed}/${pierce}`).toEqual(es.map((_, i) => (i <= pierce ? 1 : 0)));
      }
    }
  });

  it('已命中過的目標不佔用穿透次數，也不影響排序', () => {
    const game = makeGame([dummy({ mass: Infinity })]);
    const first = put(game, 'dummy', 50);
    const a = attack(game, 50, 0, 5);
    a.pierce = 1;
    run(game, 5);
    expect([first.hp, a.pierce, a.alive]).toEqual([990, 0, true]);
  });

  it('大量目標時會清掉過期的命中紀錄，不影響再次命中的間隔', () => {
    const game = makeGame([dummy({ solid: false })]);
    for (let i = 0; i < 400; i++) put(game, 'dummy', 100);
    const a = attack(game, 100);
    a.hitInterval = 10;
    run(game, 64);
    expect(a.hits.size).toBe(400);
    expect(game.enemies.at(0).hp).toBe(1000 - 7 * 10); // 第 1、11、…、61 步
    for (let i = 0; i < 400; i++) game.removeEnemy(game.enemies.at(i));
    run(game, 70);
    expect(a.hits.size).toBe(0);
  });

  it('從物件池取出的攻擊不殘留上一次的形狀', () => {
    const game = makeGame([dummy()]);
    attack(game, 0, 0, 500).life = 1;
    run(game, 2);
    const e = put(game, 'dummy', 100);
    const b = game.spawnAttack(0, 0);
    b.damage = 10;
    expect(b.shape.r).toBe(0);
    run(game, 1);
    expect(e.hp).toBe(1000);
  });

  it('跟隨玩家的攻擊，第一步的前一位置不是玩家中心', () => {
    const game = makeGame();
    const a = attack(game, 0);
    a.follow = true;
    a.onStep = (_g, o) => void (o.offsetX = 90);
    run(game, 1);
    expect([a.x, a.px]).toEqual([90, 90]);
  });

  it('結束後不再傷害玩家', () => {
    const game = makeGame();
    attack(game, 0).mask = Layer.PlayerHurt;
    game.damage.add('pre', () => { throw new Error('不該結算'); });
    game.finish('victory');
    game.combat.stepAttacks();
    expect(game.player.hp).toBe(100);
  });
});

describe('攻擊的擁有者與消失事件', () => {
  it('施放者被定住時預警暫停；死亡或物件被重複使用後照常生效', () => {
    const game = makeGame([dummy({ damage: 10 })]);
    const caster = put(game, 'dummy', 300);
    const blast = enemyBlast(game, caster, 0, 0, 50, 0.5);
    for (let i = 0; i < 100; i++) {
      caster.moveScale = 0;
      game.step();
    }
    expect([blast.delay, game.player.hp]).toEqual([30, 100]);
    run(game, 10);
    expect(blast.delay).toBe(20);
    game.removeEnemy(caster);
    run(game, 1);
    const reused = put(game, 'dummy', 300);
    expect(reused).toBe(caster);
    for (let i = 0; i < 20; i++) {
      reused.moveScale = 0;
      game.step();
    }
    expect(game.player.hp).toBe(90);
  });

  it('attackRemoved：每個攻擊恰好一次，酬載仍保有消失前的欄位；處理函式內可再生成攻擊', () => {
    const game = makeGame();
    const removed: number[] = [];
    game.events.on('attackRemoved', ({ attack: a }) => {
      expect(a.alive).toBe(false);
      removed.push(a.x);
      if (removed.length === 1) attack(game, 99);
    });
    for (let i = 1; i <= 4; i++) attack(game, i * 10).life = i <= 3 ? 1 : 5;
    run(game, 1);
    expect([...removed].sort()).toEqual([10, 20, 30]);
    expect(game.attacks.activeCount).toBe(2);
    run(game, 10);
    expect(removed).toHaveLength(4);
    expect(removed[3]).toBe(40);
  });
});

describe('沿途先後的順序（非圓形受擊框與非圓形攻擊）', () => {
  it('掠過高瘦受擊框的上段時，依實際接觸點排序', () => {
    const game = makeGame([dummy({ id: 'tall', solid: false, hurtbox: { halfWidth: 5, halfHeight: 40 } }), dummy({ id: 'ball', solid: false })]);
    const tall = put(game, 'tall', 50);
    const ball = put(game, 'ball', 57, 35);
    const a = attack(game, 5, 35, 6);
    a.vx = 600;
    a.sweep = true;
    a.pierce = 0;
    run(game, 10); // 彈心在 x=39 碰到 tall、x=41 碰到 ball，同一步內
    expect([tall.hp, ball.hp]).toEqual([990, 1000]);
  });

  it.each(['circle', 'obb', 'sector'] as const)('%s：第一個命中的，與逐點推進找到的相同', (kind) => {
    const game = makeGame([
      dummy({ id: 'tall', solid: false, hurtbox: { halfWidth: 4, halfHeight: 35 } }),
      dummy({ id: 'wide', solid: false, hurtbox: { halfWidth: 30, halfHeight: 5 } }),
      dummy({ id: 'ball', solid: false }),
    ]);
    const rng = new Rng(3);
    let compared = 0;
    for (let round = 0; round < 150; round++) {
      while (game.enemies.activeCount > 0) {
        for (let i = 0; i < game.enemies.activeCount; i++) game.removeEnemy(game.enemies.at(i));
        run(game, 1);
      }
      for (let i = 0; i < 6; i++) put(game, ['tall', 'wide', 'ball'][i % 3]!, rng.range(20, 75), rng.range(-40, 40));
      const angle = rng.range(-0.4, 0.4);
      const a = attack(game, 0, 0, 6);
      if (kind === 'obb') setObb(a.shape, 0, 0, 15, 5, angle);
      if (kind === 'sector') setSector(a.shape, 0, 0, 14, angle, 1);
      a.angle = angle;
      a.vx = Math.cos(angle) * 60 * 60;
      a.vy = Math.sin(angle) * 60 * 60;
      a.sweep = true;
      a.pierce = 0;
      a.life = 1;
      let hit = 0;
      a.onHit = (_g, _a, e) => void (hit = e!.uid);
      const probe = copyShape(createShape(), a.shape);
      run(game, 1);
      // 以 0.05 單位逐點推進，找出最先碰到的目標；相差太近的不比較
      const entries: { uid: number; at: number }[] = [];
      for (let i = 0; i < game.enemies.activeCount; i++) {
        const e = game.enemies.at(i);
        for (let d = 0; d <= 60; d += 0.05) {
          probe.x = Math.cos(angle) * d;
          probe.y = Math.sin(angle) * d;
          if (!overlaps(probe, e.hurt)) continue;
          entries.push({ uid: e.uid, at: d });
          break;
        }
      }
      entries.sort((p, q) => p.at - q.at);
      if (entries.length === 0 || (entries.length > 1 && entries[1]!.at - entries[0]!.at < 0.2)) continue;
      compared++;
      expect(hit, `第 ${round} 輪`).toBe(entries[0]!.uid);
    }
    expect(compared).toBeGreaterThan(80);
  });
});

describe('無法造成傷害的攻擊者', () => {
  it('標記 attackerDisabled 時改由下一隻結算，也不消耗接觸間隔；一般取消則照常消耗', () => {
    const start = (disabled: boolean): Game => {
      const game = makeGame([dummy({ id: 'weak', damage: 5, solid: false }), dummy({ id: 'strong', damage: 20, solid: false })]);
      for (let i = 0; i < 10; i++) put(game, 'strong', 0);
      put(game, 'weak', 0);
      game.damage.add('pre', (info) => {
        if (info.attacker?.def.id !== 'strong') return;
        info.cancelled = true;
        info.attackerDisabled = disabled;
      });
      run(game, 1);
      return game;
    };
    const skip = start(true);
    expect(skip.player.hp).toBe(95);
    for (let i = 0; i < 10; i++) expect(skip.enemies.at(i).contactTimer).toBe(0);
    const dodge = start(false);
    expect(dodge.player.hp).toBe(100);
    expect(dodge.enemies.at(0).contactTimer).toBeGreaterThan(0);
  });
});
