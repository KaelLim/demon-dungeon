// 遊戲內文字，集中於此以便日後多語系。
// 模組的鍵為 <種類>.<id>.name 與 <種類>.<id>.desc，可用核心的 textKey 產生。

const strings: Readonly<Record<string, string>> = {
  // 武器
  'weapon.whip.name': '鞭',
  'weapon.whip.desc': '朝面前揮出扇形攻擊，命中範圍內所有敵人。',
  'weapon.magic-wand.name': '魔杖',
  'weapon.magic-wand.desc': '朝最近的敵人發射魔法彈。',
  'weapon.throwing-knife.name': '飛刀',
  'weapon.throwing-knife.desc': '朝面向射出可穿透的飛刀。',
  'weapon.axe.name': '斧',
  'weapon.axe.desc': '向上拋出後落下，傷害高且可穿透。',
  'weapon.cross.name': '十字架',
  'weapon.cross.desc': '飛向最近的敵人後折返，來回各命中一次。',
  'weapon.holy-bible.name': '聖經',
  'weapon.holy-bible.desc': '環繞身邊，擊退靠近的敵人。',
  'weapon.garlic.name': '大蒜',
  'weapon.garlic.desc': '持續傷害身邊的敵人。',
  'weapon.holy-water.name': '聖水',
  'weapon.holy-water.desc': '在敵人腳下形成持續傷害的區域。',
  'weapon.lightning-ring.name': '閃電戒指',
  'weapon.lightning-ring.desc': '對隨機的敵人降下落雷。',
  'weapon.fire-wand.name': '火杖',
  'weapon.fire-wand.desc': '朝隨機的敵人射出一排大型火球。',
  'weapon.blood-whip.name': '血鞭',
  'weapon.blood-whip.desc': '前後同時揮擊，命中時回復生命。',
  'weapon.star-wand.name': '星辰法杖',
  'weapon.star-wand.desc': '不間斷地朝最近的敵人發射魔法彈。',
  'weapon.blade-storm.name': '千刃風暴',
  'weapon.blade-storm.desc': '朝面向連續射出大量飛刀。',
  'weapon.reaper-scythe.name': '死神鐮',
  'weapon.reaper-scythe.desc': '巨鐮向四周螺旋飛出，貫穿一切。',
  'weapon.eternal-scripture.name': '永恆聖典',
  'weapon.eternal-scripture.desc': '書本永不停歇地環繞身邊。',
  'weapon.thunder-judgement.name': '雷霆審判',
  'weapon.thunder-judgement.desc': '落雷之後，原地再降下更大的一擊。',

  // 怪物
  'enemy.zombie.name': '殭屍',
  'enemy.bat.name': '蝙蝠',
  'enemy.hound.name': '獵犬',
  'enemy.golem.name': '石像',
  'enemy.spitter.name': '噴吐者',
  'enemy.charger.name': '衝鋒者',
  'enemy.bomber.name': '自爆者',
  'enemy.slime.name': '史萊姆',
  'enemy.slimelet.name': '小史萊姆',
  'enemy.warden.name': '獄卒',
  'enemy.wraith.name': '怨靈',
  'enemy.ogre.name': '巨魔',
  'enemy.necromancer.name': '死靈法師',
  'enemy.demon-lord.name': '惡魔領主',
  'enemy.reaper.name': '死神',

  // 被動
  'passive.might-charm.name': '力量護符',
  'passive.might-charm.desc': '每級傷害 +10%。',
  'passive.swift-boots.name': '疾風靴',
  'passive.swift-boots.desc': '每級移動速度 +10%。',
  'passive.iron-plate.name': '鐵甲片',
  'passive.iron-plate.desc': '每級護甲 +1。',
  'passive.heart-vessel.name': '生命之器',
  'passive.heart-vessel.desc': '每級最大生命 +10%。',
  'passive.troll-moss.name': '巨魔苔蘚',
  'passive.troll-moss.desc': '每級每秒回復 +0.3 生命。',
  'passive.hourglass.name': '急促沙漏',
  'passive.hourglass.desc': '每級冷卻時間 -7%。',
  'passive.wide-candle.name': '擴散燭台',
  'passive.wide-candle.desc': '每級攻擊範圍 +10%。',
  'passive.hawk-feather.name': '鷹羽',
  'passive.hawk-feather.desc': '每級投射物速度 +10%。',
  'passive.binding-thread.name': '束縛之線',
  'passive.binding-thread.desc': '每級效果持續時間 +10%。',
  'passive.mirror-ring.name': '鏡影戒',
  'passive.mirror-ring.desc': '第 1、3、5 級投射物數量各 +1；第 2、4 級傷害各 +5%。',
  'passive.lodestone.name': '磁石',
  'passive.lodestone.desc': '每級撿取範圍 +30%。',
  'passive.lucky-clover.name': '幸運草',
  'passive.lucky-clover.desc': '每級幸運 +10%。',
  'passive.sage-crown.name': '賢者之冠',
  'passive.sage-crown.desc': '每級獲得經驗 +8%。',
  'passive.golden-mask.name': '黃金面具',
  'passive.golden-mask.desc': '每級獲得金幣 +15%。',
  'passive.eagle-eye.name': '鷹眼',
  'passive.eagle-eye.desc': '每級暴擊率 +5 個百分點。',
  'passive.cruel-fang.name': '殘虐之牙',
  'passive.cruel-fang.desc': '每級暴擊倍率 +0.2。',
  'passive.phoenix-feather.name': '鳳凰羽',
  'passive.phoenix-feather.desc': '第 1、5 級復活次數各 +1；每級最大生命 +3%。',
  'passive.cursed-skull.name': '詛咒頭骨',
  'passive.cursed-skull.desc': '每級詛咒 +10%（怪物更多、血更厚），換取經驗 +5%。',
  'passive.blood-pact.name': '血之契約',
  'passive.blood-pact.desc': '每級傷害 +15%，但最大生命 -8%。',
  'passive.fate-dice.name': '命運骰',
  'passive.fate-dice.desc': '每級重抽 +1；第 1、3、5 級略過各 +1；第 2、4 級放逐各 +1。',

  // 掉落物
  'pickup.xp-gem.name': '經驗寶石',
  'pickup.gold-coin.name': '金幣',
  'pickup.potion.name': '補血藥水',
  'pickup.magnet.name': '磁鐵',
  'pickup.bomb.name': '炸彈',
  'pickup.frost-clock.name': '寒霜懷錶',
  'pickup.chest.name': '寶箱',

  // 角色
  'character.hunter.name': '獵魔人',
  'character.hunter.desc': '體格強健，傷害隨等級提升。',
  'character.knight.name': '聖騎士',
  'character.knight.desc': '生命與護甲高，但移動較慢。',
  'character.rogue.name': '毒刃客',
  'character.rogue.desc': '快速而脆弱，暴擊率高，攻擊會使敵人中毒。',

  // 波次
  'wave.cellar.name': '地窖',

  // 機制
  'mechanic.crit.name': '暴擊',
  'mechanic.knockback.name': '擊退',
  'mechanic.magnetism.name': '磁吸',
  'mechanic.burn.name': '燃燒',
  'mechanic.poison.name': '中毒',
  'mechanic.freeze.name': '冰凍',
  'mechanic.armor-scaling.name': '護甲減傷',
  'mechanic.recovery.name': '回血',
  'mechanic.revival.name': '復活',
  'mechanic.level-up-guard.name': '升級保護',
  'mechanic.loot-drops.name': '隨機掉落',
};

/** 查詢文字；沒有對應時回傳鍵本身，畫面上一眼就能看出缺漏。 */
export function t(key: string): string {
  return strings[key] ?? key;
}

export function hasText(key: string): boolean {
  return Object.hasOwn(strings, key);
}
