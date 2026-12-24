// 模組清單。一行一個模組；刪掉任何一行即移除該模組，不需改其他地方。
// 使用方式：import * as content from '../content'; new Game({ content, seed });
// 這個檔案只能匯出模組定義。順序不影響遊戲結果。

export {}; // 清單全空時，這個檔案仍是模組

// 武器
export { whip } from './weapons/whip';
export { magicWand } from './weapons/magicWand';
export { throwingKnife } from './weapons/throwingKnife';
export { axe } from './weapons/axe';
export { cross } from './weapons/cross';
export { holyBible } from './weapons/holyBible';
export { garlic } from './weapons/garlic';
export { holyWater } from './weapons/holyWater';
export { lightningRing } from './weapons/lightningRing';
export { fireWand } from './weapons/fireWand';
// 武器（進化後）
export { bloodWhip } from './weapons/bloodWhip';
export { starWand } from './weapons/starWand';
export { bladeStorm } from './weapons/bladeStorm';
export { reaperScythe } from './weapons/reaperScythe';
export { eternalScripture } from './weapons/eternalScripture';
export { thunderJudgement } from './weapons/thunderJudgement';

// 進化
export { evolveBloodWhip } from './evolutions/evolveBloodWhip';
export { evolveStarWand } from './evolutions/evolveStarWand';
export { evolveBladeStorm } from './evolutions/evolveBladeStorm';
export { evolveReaperScythe } from './evolutions/evolveReaperScythe';
export { evolveEternalScripture } from './evolutions/evolveEternalScripture';
export { evolveThunderJudgement } from './evolutions/evolveThunderJudgement';

// 被動
export { mightCharm } from './passives/mightCharm';
export { swiftBoots } from './passives/swiftBoots';
export { ironPlate } from './passives/ironPlate';
export { heartVessel } from './passives/heartVessel';
export { trollMoss } from './passives/trollMoss';
export { hourglass } from './passives/hourglass';
export { wideCandle } from './passives/wideCandle';
export { hawkFeather } from './passives/hawkFeather';
export { bindingThread } from './passives/bindingThread';
export { mirrorRing } from './passives/mirrorRing';
export { lodestone } from './passives/lodestone';
export { luckyClover } from './passives/luckyClover';
export { sageCrown } from './passives/sageCrown';
export { goldenMask } from './passives/goldenMask';
export { eagleEye } from './passives/eagleEye';
export { cruelFang } from './passives/cruelFang';
export { phoenixFeather } from './passives/phoenixFeather';
export { cursedSkull } from './passives/cursedSkull';
export { bloodPact } from './passives/bloodPact';
export { fateDice } from './passives/fateDice';

// 怪物
export { zombie } from './enemies/zombie';
export { bat } from './enemies/bat';
export { hound } from './enemies/hound';
export { golem } from './enemies/golem';
export { spitter } from './enemies/spitter';
export { charger } from './enemies/charger';
export { bomber } from './enemies/bomber';
export { slime } from './enemies/slime';
export { slimelet } from './enemies/slimelet';
export { warden } from './enemies/warden';
export { wraith } from './enemies/wraith';
export { ogre } from './enemies/ogre';
export { necromancer } from './enemies/necromancer';
export { demonLord } from './enemies/demonLord';
export { reaper } from './enemies/reaper';

// 掉落物
export { xpGem } from './pickups/xpGem';
export { goldCoin } from './pickups/goldCoin';
export { potion } from './pickups/potion';
export { magnet } from './pickups/magnet';
export { bomb } from './pickups/bomb';
export { frostClock } from './pickups/frostClock';
export { chest } from './pickups/chest';

// 角色
export { hunter } from './characters/hunter';
export { knight } from './characters/knight';
export { rogue } from './characters/rogue';

// 波次
export { cellar } from './waves/cellar';

// 機制
export { crit } from './mechanics/crit';
export { knockback } from './mechanics/knockback';
export { magnetism } from './mechanics/magnetism';
export { burn } from './mechanics/burn';
export { poison } from './mechanics/poison';
export { freeze } from './mechanics/freeze';
export { armorScaling } from './mechanics/armorScaling';
export { recovery } from './mechanics/recovery';
export { revival } from './mechanics/revival';
export { levelUpGuard } from './mechanics/levelUpGuard';
export { lootDrops } from './mechanics/lootDrops';
