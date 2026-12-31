'use strict';

const GAME_NAME = '星河奇兵';
const CURRENCY_NAME = '晶核';
const CONFIG_VERSION = '2.2.0-cloudbase';

const LEVELS_PER_SCENE = 20;
const TOTAL_CAMPAIGN_LEVELS = 200;
const SCENE_UNLOCK_PREV_CLEARED = 20; // 与客户端 GameTypes / LocalGameEngine 保持同值：前一星域全通才解锁
const ENDLESS_UNLOCK_LEVEL = 20;
const ENDLESS_DAILY_FREE_REFRESHES = 2;
const ENDLESS_MISSION_APPEAR_CURVE = [0.35, 0.55, 0.72, 0.85, 0.9];
const SPACE_EVENT_UNLOCK_LEVEL = 40;
const SPACE_EVENT_DURATION_SECONDS = 24 * 3600;
const SPACE_EVENT_TRIGGER_CURVE = [0.5, 0.8, 0.9];
const BASE_SHIELD_MAX = 100;
const BASE_SHIELD_CHARGE_PER_COMMON = 25;

// V1.0 星域征服度里程碑（每星域 20 关 / 满星 60）
const SCENE_MILESTONE_TIERS = [20, 40, 60];
const MILESTONE_CAT_PREFIX = { energy: 'energy', mechanical: 'mech', crystal: 'crystal', circuit: 'circuit' };

const INITIAL_CORES = 120;
const BASE_STAMINA_MAX = 30;
const STAMINA_REGEN_SECONDS = 480;
const LEVEL_STAMINA_COST = 5;
const FAIL_STAMINA_REFUND = 0;
const FREE_STAMINA_MAX_LEVEL = 3;
const MAX_OFFLINE_PROD_SECONDS = 12 * 3600;
const SPEEDUP_CORES_PER_MINUTE = 4;
const BUILDING_SPEEDUP_CORES_PER_MINUTE = 10;
const OVERCLOCK_CORE_MULTIPLIER = 1.0;
const OVERCLOCK_DROP_BONUS = 0.2;
const MAX_DROP_CHANCE = 0.9;

const COMMON_POOL_PITY_KEY = 'pool_common';
const COMMON_POOL_PITY_CURVE = [0.5, 0.72, 0.9];

const ITEM_INVENTORY_CAPS = {
  'stamina_pack:stamina_pack_small': 5,
  'stamina_pack:stamina_pack_medium': 3,
  'booster:booster_overclock': 3,
  'booster:booster_build_speedup': 3,
  'prop:undo': 3,
  'prop:magnet': 3,
  'prop:extra_slot': 3,
  'prop:shuffle': 3,
};

const ITEM_OVERFLOW_CORES = {
  'stamina_pack:stamina_pack_small': 120,
  'stamina_pack:stamina_pack_medium': 240,
  'booster:booster_overclock': 50,
  'booster:booster_build_speedup': 60,
  'prop:undo': 70,
  'prop:magnet': 110,
  'prop:extra_slot': 160,
  'prop:shuffle': 250,
};

const SCENE_COMMON_BIAS = {
  star_mine: 'crystal',
  cyber_city: 'circuit',
  deep_lab: 'energy',
  star_fortress: 'mechanical',
  luminous_nebula: 'crystal',
  binary_corridor: 'energy',
  pulsar_abyss: 'circuit',
  lost_ruins: 'mechanical',
  event_horizon: 'energy',
  genesis_singularity: 'crystal',
};

const SCENES = [
  { id: 'star_mine', index: 0, name: '星际矿场', startLevel: 1, endLevel: 20, unlockPrevSceneId: null, unlockPrevCleared: 0, baseClearCores: 28, firstClearBonusCores: 45 },
  { id: 'cyber_city', index: 1, name: '星环天区', startLevel: 21, endLevel: 40, unlockPrevSceneId: 'star_mine', unlockPrevCleared: SCENE_UNLOCK_PREV_CLEARED, baseClearCores: 38, firstClearBonusCores: 60 },
  { id: 'deep_lab', index: 2, name: '深空实验室', startLevel: 41, endLevel: 60, unlockPrevSceneId: 'cyber_city', unlockPrevCleared: SCENE_UNLOCK_PREV_CLEARED, baseClearCores: 48, firstClearBonusCores: 75 },
  { id: 'star_fortress', index: 3, name: '星际要塞', startLevel: 61, endLevel: 80, unlockPrevSceneId: 'deep_lab', unlockPrevCleared: SCENE_UNLOCK_PREV_CLEARED, baseClearCores: 58, firstClearBonusCores: 90 },
  { id: 'luminous_nebula', index: 4, name: '流光星云', startLevel: 81, endLevel: 100, unlockPrevSceneId: 'star_fortress', unlockPrevCleared: SCENE_UNLOCK_PREV_CLEARED, baseClearCores: 68, firstClearBonusCores: 105 },
  { id: 'binary_corridor', index: 5, name: '双星回廊', startLevel: 101, endLevel: 120, unlockPrevSceneId: 'luminous_nebula', unlockPrevCleared: SCENE_UNLOCK_PREV_CLEARED, baseClearCores: 78, firstClearBonusCores: 120 },
  { id: 'pulsar_abyss', index: 6, name: '脉冲星渊', startLevel: 121, endLevel: 140, unlockPrevSceneId: 'binary_corridor', unlockPrevCleared: SCENE_UNLOCK_PREV_CLEARED, baseClearCores: 88, firstClearBonusCores: 135 },
  { id: 'lost_ruins', index: 7, name: '失落星穹', startLevel: 141, endLevel: 160, unlockPrevSceneId: 'pulsar_abyss', unlockPrevCleared: SCENE_UNLOCK_PREV_CLEARED, baseClearCores: 98, firstClearBonusCores: 150 },
  { id: 'event_horizon', index: 8, name: '视界边缘', startLevel: 161, endLevel: 180, unlockPrevSceneId: 'lost_ruins', unlockPrevCleared: SCENE_UNLOCK_PREV_CLEARED, baseClearCores: 108, firstClearBonusCores: 165 },
  { id: 'genesis_singularity', index: 9, name: '创世奇点', startLevel: 181, endLevel: 200, unlockPrevSceneId: 'event_horizon', unlockPrevCleared: SCENE_UNLOCK_PREV_CLEARED, baseClearCores: 118, firstClearBonusCores: 180 },
];

const MATERIALS = [
  // 能源系 (energy)
  { id: 'mat_energy_common', name: '基础能源电池', category: 'energy', quality: 'common', description: '所有主线关卡均有概率掉落的基础供电单元（深空实验室、双星回廊、视界边缘偏向更高）。', dropLevels: [], sourceScenes: [], sourceAllCampaign: true, pityCurve: [0.5, 0.72, 0.9], enabled: true },
  { id: 'mat_energy_uncommon', name: '核能胶囊', category: 'energy', quality: 'uncommon', description: '高密度储能胶囊，可于指定常规关刷取，或在能源研究站由基础能源电池合成。', dropLevels: [15, 45, 85, 125, 165], sourceScenes: ['star_mine', 'deep_lab', 'luminous_nebula', 'pulsar_abyss', 'event_horizon'], pityCurve: [0.35, 0.55, 0.75, 0.9], enabled: true },
  { id: 'mat_energy_rare', name: '量子充能芯', category: 'energy', quality: 'rare', description: '星域攻坚关产出的稳定量子能芯，也可通过能源研究站合成获取。', dropLevels: [10, 50, 90, 130, 170], sourceScenes: ['star_mine', 'deep_lab', 'luminous_nebula', 'pulsar_abyss', 'event_horizon'], pityCurve: [0.25, 0.45, 0.68, 0.9], enabled: true },

  // 机械系 (mechanical)
  { id: 'mat_mech_common', name: '合金齿轮组', category: 'mechanical', quality: 'common', description: '所有主线关卡均有概率掉落的高强度基础齿轮（星际要塞、失落星穹偏向更高）。', dropLevels: [], sourceScenes: [], sourceAllCampaign: true, pityCurve: [0.5, 0.72, 0.9], enabled: true },
  { id: 'mat_mech_uncommon', name: '精密伺服组件', category: 'mechanical', quality: 'uncommon', description: '用于精密加工与扩容坞位制造，可于指定常规关掉落或由合金齿轮组合成。', dropLevels: [5, 65, 105, 145, 185], sourceScenes: ['star_mine', 'star_fortress', 'binary_corridor', 'lost_ruins', 'genesis_singularity'], pityCurve: [0.35, 0.55, 0.75, 0.9], enabled: true },
  { id: 'mat_mech_rare', name: '智脑中枢元件', category: 'mechanical', quality: 'rare', description: '搭载高频逻辑阵列的高阶控制元件，产自星域攻坚关或能源研究站合成。', dropLevels: [20, 70, 110, 150, 190], sourceScenes: ['star_mine', 'star_fortress', 'binary_corridor', 'lost_ruins', 'genesis_singularity'], pityCurve: [0.25, 0.45, 0.68, 0.9], enabled: true },

  // 晶矿系 (crystal)
  { id: 'mat_crystal_common', name: '粗制晶矿簇', category: 'crystal', quality: 'common', description: '所有主线关卡均有概率掉落的原生态晶矿簇（星际矿场、流光星云、创世奇点偏向更高）。', dropLevels: [], sourceScenes: [], sourceAllCampaign: true, pityCurve: [0.5, 0.72, 0.9], enabled: true },
  { id: 'mat_crystal_uncommon', name: '星尘折射棱镜', category: 'crystal', quality: 'uncommon', description: '能折射高能星尘波段的精良晶质棱镜，产自指定常规关或由粗制晶矿簇合成。', dropLevels: [25, 75, 95, 135, 175], sourceScenes: ['cyber_city', 'star_fortress', 'luminous_nebula', 'pulsar_abyss', 'event_horizon'], pityCurve: [0.35, 0.55, 0.75, 0.9], enabled: true },
  { id: 'mat_crystal_rare', name: '高纯量子魔方', category: 'crystal', quality: 'rare', description: '结构完美的稀有晶格立方体，产自星域攻坚关或能源研究站合成。', dropLevels: [30, 80, 100, 140, 180], sourceScenes: ['cyber_city', 'star_fortress', 'luminous_nebula', 'pulsar_abyss', 'event_horizon'], pityCurve: [0.25, 0.45, 0.68, 0.9], enabled: true },

  // 电路系 (circuit)
  { id: 'mat_circuit_common', name: '基础电路板', category: 'circuit', quality: 'common', description: '所有主线关卡均有概率掉落的基础导电基板（星环天区、脉冲星渊偏向更高）。', dropLevels: [], sourceScenes: [], sourceAllCampaign: true, pityCurve: [0.5, 0.72, 0.9], enabled: true },
  { id: 'mat_circuit_uncommon', name: '全息光导模组', category: 'circuit', quality: 'uncommon', description: '承载高速通讯与光路调制的核心模组，产自指定常规关或由基础电路板合成。', dropLevels: [35, 55, 115, 155, 195], sourceScenes: ['cyber_city', 'deep_lab', 'binary_corridor', 'lost_ruins', 'genesis_singularity'], pityCurve: [0.35, 0.55, 0.75, 0.9], enabled: true },
  { id: 'mat_circuit_rare', name: '星核矩阵芯片', category: 'circuit', quality: 'rare', description: '驱动重排信标与顶级通讯阵列的稀有芯片，产自星域攻坚关或能源研究站合成。', dropLevels: [40, 60, 120, 160, 200], sourceScenes: ['cyber_city', 'deep_lab', 'binary_corridor', 'lost_ruins', 'genesis_singularity'], pityCurve: [0.25, 0.45, 0.68, 0.9], enabled: true },

  // 传说遗物系 (relic · 仅无尽裂隙 · 不可合成)
  { id: 'mat_rift_shard', name: '裂隙星晶', category: 'relic', quality: 'legendary', description: '仅无尽裂隙析出的传说时空结晶，蕴含跃迁能量，不可合成。', dropLevels: [], sourceScenes: [], sourceEndless: true, pityCurve: [0.35, 0.62, 0.9], enabled: true },
  { id: 'mat_void_core', name: '虚空核心碎片', category: 'relic', quality: 'legendary', description: '仅无尽裂隙遗留的奇点核心碎片，极难获取，不可合成。', dropLevels: [], sourceScenes: [], sourceEndless: true, pityCurve: [0.35, 0.62, 0.9], enabled: true },
  { id: 'mat_astral_essence', name: '星渊暗质', category: 'relic', quality: 'legendary', description: '仅裂隙潮汐凝聚的罕见暗物质样本，可用于高阶委托，不可合成。', dropLevels: [], sourceScenes: [], sourceEndless: true, pityCurve: [0.35, 0.62, 0.9], enabled: true },
  { id: 'mat_genesis_relic', name: '创世奇点印', category: 'relic', quality: 'legendary', description: '仅深空裂隙尽头现世的源初圣印，传说至宝，不可合成。', dropLevels: [], sourceScenes: [], sourceEndless: true, pityCurve: [0.35, 0.62, 0.9], enabled: true },
];

const ENDLESS_TIER_CONFIGS = {
  normal: {
    tier: 'normal',
    label: '普通裂隙',
    gridSize: 28,
    initialSlots: 5,
    variants: [
      { gridSize: 28, initialSlots: 5, weight: 70 },
      { gridSize: 28, initialSlots: 4, weight: 30 },
    ],
    mysteryRatio: 0.15,
    iceRatio: 0.1,
    linkedPairs: 1,
    rewardCores: 140,
    staminaCost: 8,
    normalPool: 'uncommon',
    normalChance: 0.45,
    specialChance: 0.25,
  },
  hard: {
    tier: 'hard',
    label: '困难裂隙',
    gridSize: 32,
    initialSlots: 4,
    variants: [
      { gridSize: 32, initialSlots: 4, weight: 60 },
      { gridSize: 32, initialSlots: 5, weight: 40 },
    ],
    mysteryRatio: 0.22,
    iceRatio: 0.15,
    linkedPairs: 2,
    rewardCores: 200,
    staminaCost: 10,
    normalPool: 'uncommon_or_rare',
    normalChance: 0.4,
    specialChance: 0.4,
  },
  nightmare: {
    tier: 'nightmare',
    label: '深渊裂隙',
    gridSize: 36,
    initialSlots: 4,
    variants: [
      { gridSize: 36, initialSlots: 4, weight: 80 },
      { gridSize: 36, initialSlots: 5, weight: 20 },
    ],
    mysteryRatio: 0.3,
    iceRatio: 0.2,
    linkedPairs: 3,
    rewardCores: 280,
    staminaCost: 12,
    normalPool: 'rare',
    normalChance: 0.4,
    specialChance: 0.55,
  },
};

const STAMINA_PACK_ITEMS = {
  stamina_pack_small: { id: 'stamina_pack_small', name: '小型能量包', staminaAmount: 10, description: '使用后立即恢复 10 点能量。' },
  stamina_pack_medium: { id: 'stamina_pack_medium', name: '中型能量包', staminaAmount: 20, description: '使用后立即恢复 20 点能量。' },
};

const BOOSTER_ITEMS = {
  booster_overclock: { id: 'booster_overclock', name: '超频模块', description: '开启后默认 2× 极速（可点切 3×/1×）、派空即释槽，结算材料掉率 +20%（不增加额外晶核）。', coreMultiplier: OVERCLOCK_CORE_MULTIPLIER, dropRateBonus: OVERCLOCK_DROP_BONUS, speedMultiplier: 3 },
  booster_build_speedup: { id: 'booster_build_speedup', name: '工坊加速卡', description: '立即缩短建筑建造/升级或工坊生产 30 分钟等待时间。', buildSpeedupSeconds: 1800 },
};

const BUILDINGS = [
  {
    id: 'energy_core',
    name: '中央能源核心',
    enabled: true,
    initialLevel: 1,
    maxLevel: 5,
    unlockMinClearedLevels: 0,
    unlockDescription: '基地初始核心建筑',
    description: '提升能量上限，并离线自动生成备用能量包与基础晶核。',
    levels: [
      { level: 1, buildDurationSeconds: 0, upgradeCores: 0, upgradeMaterials: [], staminaMax: 30, coresPerHour: 15, coresStorageCap: 180, staminaPackIntervalSeconds: 0, staminaPackStorageCap: 0 },
      { level: 2, buildDurationSeconds: 300, upgradeCores: 300, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_common', quantity: 2 }], staminaMax: 35, coresPerHour: 22, coresStorageCap: 264, staminaPackIntervalSeconds: 0, staminaPackStorageCap: 0 },
      { level: 3, buildDurationSeconds: 900, upgradeCores: 750, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 2 }, { itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 2 }], staminaMax: 40, coresPerHour: 30, coresStorageCap: 360, staminaPackIntervalSeconds: 12 * 3600, staminaPackStorageCap: 1 },
      { level: 4, buildDurationSeconds: 1800, upgradeCores: 1500, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 3 }, { itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 3 }], staminaMax: 45, coresPerHour: 40, coresStorageCap: 480, staminaPackIntervalSeconds: 10 * 3600, staminaPackStorageCap: 1 },
      { level: 5, buildDurationSeconds: 3600, upgradeCores: 2800, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_rare', quantity: 2 }, { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 2 }], staminaMax: 50, coresPerHour: 52, coresStorageCap: 624, staminaPackIntervalSeconds: 8 * 3600, staminaPackStorageCap: 2 },
    ],
  },
  {
    id: 'research_lab',
    name: '能源研究站',
    enabled: true,
    initialLevel: 0,
    maxLevel: 5,
    unlockMinClearedLevels: 3,
    unlockDescription: '通关 3 关后开放建造',
    description: '将低品质材料加工合成为精良或稀有材料（传说材料不可合成）。',
    levels: [
      { level: 1, buildDurationSeconds: 60, upgradeCores: 200, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 2 }], queueSlots: 1, craftTimeMultiplier: 1.0 },
      { level: 2, buildDurationSeconds: 300, upgradeCores: 500, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 3 }, { itemType: 'material', itemId: 'mat_mech_common', quantity: 2 }], queueSlots: 1, craftTimeMultiplier: 0.9 },
      { level: 3, buildDurationSeconds: 900, upgradeCores: 1100, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 2 }], queueSlots: 2, craftTimeMultiplier: 0.8 },
      { level: 4, buildDurationSeconds: 1800, upgradeCores: 2100, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 3 }, { itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 3 }], queueSlots: 2, craftTimeMultiplier: 0.7 },
      { level: 5, buildDurationSeconds: 3600, upgradeCores: 3600, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_circuit_rare', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_rare', quantity: 2 }], queueSlots: 3, craftTimeMultiplier: 0.6 },
    ],
  },
  {
    id: 'supply_workshop',
    name: '战术补给工坊',
    enabled: true,
    initialLevel: 0,
    maxLevel: 5,
    unlockMinClearedLevels: 6,
    unlockDescription: '通关 6 关后开放建造',
    description: '按强度阶梯限量制造超频、回溯、磁吸、扩槽与重排信标（洗牌）。',
    levels: [
      { level: 1, buildDurationSeconds: 120, upgradeCores: 260, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }], queueSlots: 1, craftTimeMultiplier: 1.0 },
      { level: 2, buildDurationSeconds: 300, upgradeCores: 600, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 3 }, { itemType: 'material', itemId: 'mat_crystal_common', quantity: 3 }], queueSlots: 2, craftTimeMultiplier: 0.9 },
      { level: 3, buildDurationSeconds: 900, upgradeCores: 1250, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 2 }], queueSlots: 2, craftTimeMultiplier: 0.8 },
      { level: 4, buildDurationSeconds: 1800, upgradeCores: 2300, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 4 }, { itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 2 }], queueSlots: 3, craftTimeMultiplier: 0.7 },
      { level: 5, buildDurationSeconds: 3600, upgradeCores: 3900, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_rare', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_rare', quantity: 2 }], queueSlots: 3, craftTimeMultiplier: 0.6 },
    ],
  },
  {
    id: 'comms_tower',
    name: '星际通讯塔',
    enabled: true,
    initialLevel: 0,
    maxLevel: 5,
    unlockMinClearedLevels: 10,
    unlockDescription: '通关 10 关后开放建造',
    description: '扩展每日任务与委托槽位，并提升任务奖励倍率。',
    levels: [
      { level: 1, buildDurationSeconds: 180, upgradeCores: 320, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_circuit_common', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_common', quantity: 2 }], dailyMissionSlots: 3, missionRewardMultiplier: 1.0 },
      { level: 2, buildDurationSeconds: 300, upgradeCores: 700, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_circuit_common', quantity: 3 }, { itemType: 'material', itemId: 'mat_mech_common', quantity: 3 }], dailyMissionSlots: 4, missionRewardMultiplier: 1.1 },
      { level: 3, buildDurationSeconds: 900, upgradeCores: 1350, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 2 }, { itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 2 }], dailyMissionSlots: 4, missionRewardMultiplier: 1.2 },
      { level: 4, buildDurationSeconds: 1800, upgradeCores: 2450, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 3 }, { itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 3 }], dailyMissionSlots: 5, missionRewardMultiplier: 1.3 },
      { level: 5, buildDurationSeconds: 3600, upgradeCores: 4100, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_circuit_rare', quantity: 2 }, { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 2 }], dailyMissionSlots: 5, missionRewardMultiplier: 1.4 },
    ],
  },
  {
    id: 'mother_matrix',
    name: '母星核心矩阵',
    enabled: true,
    initialLevel: 0,
    maxLevel: 5,
    unlockMinClearedLevels: 20,
    unlockDescription: '通关 20 关解锁终局奇观工程',
    description: '拯救母星的终局奇观：消耗传说与稀有材料逐阶修复，获得永久策略加成。',
    levels: [
      { level: 1, requiredClearedLevels: 20, buildDurationSeconds: 900, upgradeCores: 2500, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_rift_shard', quantity: 1 }, { itemType: 'material', itemId: 'mat_energy_rare', quantity: 2 }] },
      { level: 2, requiredClearedLevels: 40, buildDurationSeconds: 1800, upgradeCores: 4000, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_void_core', quantity: 1 }, { itemType: 'material', itemId: 'mat_mech_rare', quantity: 2 }] },
      { level: 3, requiredClearedLevels: 60, buildDurationSeconds: 3600, upgradeCores: 6000, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_astral_essence', quantity: 2 }, { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 3 }] },
      { level: 4, requiredClearedLevels: 80, buildDurationSeconds: 5400, upgradeCores: 8500, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_genesis_relic', quantity: 2 }, { itemType: 'material', itemId: 'mat_circuit_rare', quantity: 3 }] },
      { level: 5, requiredClearedLevels: 100, buildDurationSeconds: 7200, upgradeCores: 12000, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_rift_shard', quantity: 2 }, { itemType: 'material', itemId: 'mat_void_core', quantity: 2 }, { itemType: 'material', itemId: 'mat_astral_essence', quantity: 2 }, { itemType: 'material', itemId: 'mat_genesis_relic', quantity: 2 }] },
    ],
  },
  { id: 'trade_station', name: '星际交易站', enabled: false, initialLevel: 0, maxLevel: 5, unlockMinClearedLevels: 40, unlockDescription: '后续版本开放', description: '材料兑换与星际补给市场。', levels: [] },
  { id: 'relic_institute', name: '星际遗迹研究所', enabled: false, initialLevel: 0, maxLevel: 5, unlockMinClearedLevels: 60, unlockDescription: '后续版本开放', description: '高级遗迹研究与图鉴收藏。', levels: [] },
  { id: 'expedition_hub', name: '星际探索中心', enabled: false, initialLevel: 0, maxLevel: 5, unlockMinClearedLevels: 20, unlockDescription: '后续版本开放', description: '无尽远征情报与高难挑战管理。', levels: [] },
  { id: 'mech_hangar', name: '机甲整备库', enabled: false, initialLevel: 0, maxLevel: 5, unlockMinClearedLevels: 80, unlockDescription: '后续版本开放', description: '预留扩展位。', levels: [] },
];

const CRAFT_RECIPES = [
  // 能源研究站 · Lv.1 普通 → 精良（4 条）
  { id: 'synth_energy_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成核能胶囊', output: { itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 1 }, costCores: 160, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },
  { id: 'synth_mech_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成精密伺服组件', output: { itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 1 }, costCores: 160, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },
  { id: 'synth_crystal_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成星尘折射棱镜', output: { itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 1 }, costCores: 160, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },
  { id: 'synth_circuit_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成全息光导模组', output: { itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 1 }, costCores: 160, costMaterials: [{ itemType: 'material', itemId: 'mat_circuit_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },

  // 能源研究站 · Lv.2 精良 → 稀有（4 条）
  { id: 'synth_energy_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成量子充能芯', output: { itemType: 'material', itemId: 'mat_energy_rare', quantity: 1 }, costCores: 450, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },
  { id: 'synth_mech_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成智脑中枢元件', output: { itemType: 'material', itemId: 'mat_mech_rare', quantity: 1 }, costCores: 450, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },
  { id: 'synth_crystal_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成高纯量子魔方', output: { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 1 }, costCores: 450, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },
  { id: 'synth_circuit_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成星核矩阵芯片', output: { itemType: 'material', itemId: 'mat_circuit_rare', quantity: 1 }, costCores: 450, costMaterials: [{ itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },

  // 能源研究站 · Lv.3 普通直合稀有（4 条）
  { id: 'synth_energy_rare_direct', buildingId: 'research_lab', minBuildingLevel: 3, name: '直合量子充能芯', output: { itemType: 'material', itemId: 'mat_energy_rare', quantity: 1 }, costCores: 880, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 10 }], durationSeconds: 4500, dailyLimit: 0 },
  { id: 'synth_mech_rare_direct', buildingId: 'research_lab', minBuildingLevel: 3, name: '直合智脑中枢元件', output: { itemType: 'material', itemId: 'mat_mech_rare', quantity: 1 }, costCores: 880, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 10 }], durationSeconds: 4500, dailyLimit: 0 },
  { id: 'synth_crystal_rare_direct', buildingId: 'research_lab', minBuildingLevel: 3, name: '直合高纯量子魔方', output: { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 1 }, costCores: 880, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 10 }], durationSeconds: 4500, dailyLimit: 0 },
  { id: 'synth_circuit_rare_direct', buildingId: 'research_lab', minBuildingLevel: 3, name: '直合星核矩阵芯片', output: { itemType: 'material', itemId: 'mat_circuit_rare', quantity: 1 }, costCores: 880, costMaterials: [{ itemType: 'material', itemId: 'mat_circuit_common', quantity: 10 }], durationSeconds: 4500, dailyLimit: 0 },

  // 战术补给工坊 · 严格按 超频 < 回溯 < 磁铁 < 扩槽 < 洗牌
  { id: 'craft_booster_overclock', buildingId: 'supply_workshop', minBuildingLevel: 1, name: '制造超频模块', output: { itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }, costCores: 120, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }], durationSeconds: 180, dailyLimit: 3 },
  { id: 'craft_prop_undo', buildingId: 'supply_workshop', minBuildingLevel: 1, name: '制造回溯单元', output: { itemType: 'prop', itemId: 'undo', quantity: 1 }, costCores: 180, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 1 }, { itemType: 'material', itemId: 'mat_circuit_common', quantity: 1 }], durationSeconds: 300, dailyLimit: 3 },
  { id: 'craft_prop_magnet', buildingId: 'supply_workshop', minBuildingLevel: 2, name: '制造磁吸核心', output: { itemType: 'prop', itemId: 'magnet', quantity: 1 }, costCores: 280, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }], durationSeconds: 600, dailyLimit: 2 },
  { id: 'craft_prop_extra_slot', buildingId: 'supply_workshop', minBuildingLevel: 3, name: '制造扩容坞位', output: { itemType: 'prop', itemId: 'extra_slot', quantity: 1 }, costCores: 420, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 1 }, { itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 1 }], durationSeconds: 900, dailyLimit: 2 },
  { id: 'craft_prop_shuffle', buildingId: 'supply_workshop', minBuildingLevel: 4, name: '制造重排信标', output: { itemType: 'prop', itemId: 'shuffle', quantity: 1 }, costCores: 620, costMaterials: [{ itemType: 'material', itemId: 'mat_circuit_rare', quantity: 1 }], durationSeconds: 1500, dailyLimit: 1 },
];

const CONSTRUCTION_MISSIONS = [
  // Tier 1：仅晶核 / 普通材料（仅研究站里程碑送 1 小能量包）
  { id: 'con_clear_3', category: 'construction', tier: 1, title: '星域先遣勘探', description: '完成 3 个星域关卡，解锁能源研究站蓝图。', eventType: 'clear_level', target: 3, rewardCores: 120, rewardItems: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 2 }], jumpTarget: { view: 'mainline' } },
  { id: 'con_build_research_lab', category: 'construction', tier: 1, title: '建造能源研究站', description: '在星际基地建造「能源研究站」，开启材料加工合成。', eventType: 'build_or_upgrade', target: 1, targetBuildingId: 'research_lab', targetBuildingLevel: 1, rewardCores: 150, rewardItems: [{ itemType: 'stamina_pack', itemId: 'stamina_pack_small', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'research_lab' } },
  { id: 'con_upgrade_energy_core_2', category: 'construction', tier: 1, title: '扩容中央能源核心', description: '收集粗制晶矿簇与基础能源电池，将中央能源核心升至 2 级。', eventType: 'build_or_upgrade', target: 2, targetBuildingId: 'energy_core', targetBuildingLevel: 2, rewardCores: 200, rewardItems: [{ itemType: 'material', itemId: 'mat_circuit_common', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_common', quantity: 2 }], jumpTarget: { view: 'base', buildingId: 'energy_core' } },

  // Tier 2：超频 / 回溯 / 精良材料（仅通讯塔里程碑送 1 小能量包）
  { id: 'con_build_supply_workshop', category: 'construction', tier: 2, title: '建造战术补给工坊', description: '通关 6 关后建造「战术补给工坊」，可限量制造超频与回溯。', eventType: 'build_or_upgrade', target: 1, targetBuildingId: 'supply_workshop', targetBuildingLevel: 1, rewardCores: 220, rewardItems: [{ itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'supply_workshop' } },
  { id: 'con_build_comms_tower', category: 'construction', tier: 2, title: '建造星际通讯塔', description: '通关 10 关后建造「星际通讯塔」，扩展每日委托槽位并提升奖励。', eventType: 'build_or_upgrade', target: 1, targetBuildingId: 'comms_tower', targetBuildingLevel: 1, rewardCores: 260, rewardItems: [{ itemType: 'stamina_pack', itemId: 'stamina_pack_small', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'comms_tower' } },
  { id: 'con_clear_20', category: 'construction', tier: 2, title: '征服星际矿场', description: '累计通关 20 个星域关卡，解锁无尽裂隙模式。', eventType: 'clear_level', target: 20, rewardCores: 280, rewardItems: [{ itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }, { itemType: 'prop', itemId: 'undo', quantity: 1 }], jumpTarget: { view: 'scene', sceneId: 'star_mine' } },
  { id: 'con_upgrade_research_lab_2', category: 'construction', tier: 2, title: '升级能源研究站', description: '将能源研究站升至 2 级，解锁精良→稀有合成。', eventType: 'build_or_upgrade', target: 2, targetBuildingId: 'research_lab', targetBuildingLevel: 2, rewardCores: 320, rewardItems: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 1 }, { itemType: 'prop', itemId: 'undo', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'research_lab' } },
  { id: 'con_upgrade_workshop_2', category: 'construction', tier: 2, title: '扩建战术补给工坊', description: '将战术补给工坊升至 2 级，解锁磁吸核心制造。', eventType: 'build_or_upgrade', target: 2, targetBuildingId: 'supply_workshop', targetBuildingLevel: 2, rewardCores: 360, rewardItems: [{ itemType: 'prop', itemId: 'magnet', quantity: 1 }, { itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'supply_workshop' } },
  { id: 'con_upgrade_energy_core_3', category: 'construction', tier: 2, title: '三级能源中枢', description: '将中央能源核心升至 3 级，能量上限提升至 40 并解锁离线能量包凝结。', eventType: 'build_or_upgrade', target: 3, targetBuildingId: 'energy_core', targetBuildingLevel: 3, rewardCores: 400, rewardItems: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 2 }], jumpTarget: { view: 'base', buildingId: 'energy_core' } },

  // Tier 3：精良/稀有材料 + 磁吸/扩容坞位
  { id: 'con_clear_40', category: 'construction', tier: 3, title: '进军星环天区', description: '累计通关 40 个星域关卡。', eventType: 'clear_level', target: 40, rewardCores: 450, rewardItems: [{ itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 2 }, { itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }], jumpTarget: { view: 'scene', sceneId: 'cyber_city' } },
  { id: 'con_upgrade_comms_tower_3', category: 'construction', tier: 3, title: '升级星际通讯塔', description: '将星际通讯塔升至 3 级，每日晶核奖励提升至 ×1.2。', eventType: 'build_or_upgrade', target: 3, targetBuildingId: 'comms_tower', targetBuildingLevel: 3, rewardCores: 480, rewardItems: [{ itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 1 }, { itemType: 'prop', itemId: 'undo', quantity: 2 }], jumpTarget: { view: 'base', buildingId: 'comms_tower' } },
  { id: 'con_clear_60', category: 'construction', tier: 3, title: '深入深空实验室', description: '累计通关 60 个星域关卡。', eventType: 'clear_level', target: 60, rewardCores: 560, rewardItems: [{ itemType: 'material', itemId: 'mat_energy_rare', quantity: 1 }, { itemType: 'prop', itemId: 'magnet', quantity: 1 }], jumpTarget: { view: 'scene', sceneId: 'deep_lab' } },
  { id: 'con_clear_80', category: 'construction', tier: 3, title: '攻克星际要塞', description: '累计通关 80 个星域关卡。', eventType: 'clear_level', target: 80, rewardCores: 660, rewardItems: [{ itemType: 'material', itemId: 'mat_mech_rare', quantity: 1 }, { itemType: 'prop', itemId: 'extra_slot', quantity: 1 }], jumpTarget: { view: 'scene', sceneId: 'star_fortress' } },

  // Tier 4：稀有材料 + 扩容坞位 / 重排信标（仅能源核心满级送 1 中能量包）
  { id: 'con_upgrade_energy_core_5', category: 'construction', tier: 4, title: '满载能源核心', description: '将中央能源核心升至满级 5 级，能量上限达 50。', eventType: 'build_or_upgrade', target: 5, targetBuildingId: 'energy_core', targetBuildingLevel: 5, rewardCores: 750, rewardItems: [{ itemType: 'stamina_pack', itemId: 'stamina_pack_medium', quantity: 1 }, { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 1 }, { itemType: 'prop', itemId: 'extra_slot', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'energy_core' } },
  { id: 'con_clear_120', category: 'construction', tier: 4, title: '远征深空星域', description: '累计通关 120 个星域关卡。', eventType: 'clear_level', target: 120, rewardCores: 800, rewardItems: [{ itemType: 'material', itemId: 'mat_circuit_rare', quantity: 1 }, { itemType: 'prop', itemId: 'shuffle', quantity: 1 }], jumpTarget: { view: 'mainline' } },
];

const DAILY_MISSION_POOL = [
  // Tier 1：仅晶核 / 普通材料（移除能量包）
  { id: 'daily_clear_2', category: 'daily', tier: 1, title: '日常巡航闯关', description: '今日成功通关任意 2 个星域关卡。', eventType: 'clear_level', target: 2, rewardCores: 80, rewardItems: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 1 }], jumpTarget: { view: 'mainline' } },
  { id: 'daily_earn_cores_100', category: 'daily', tier: 1, title: '收集晶核资源', description: '今日累计获取 100 晶核。', eventType: 'earn_cores', target: 100, rewardCores: 95, rewardItems: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }], jumpTarget: { view: 'mainline' } },
  { id: 'daily_claim_prod', category: 'daily', tier: 1, title: '基地产出巡检', description: '前往基地领取 1 次中央能源核心离线产出。', eventType: 'claim_base_prod', target: 1, rewardCores: 60, jumpTarget: { view: 'base', buildingId: 'energy_core' } },
  { id: 'daily_collect_energy_common', category: 'daily', tier: 1, title: '回收能源电池', description: '通关任意主线关卡收集 1 个基础能源电池。', eventType: 'collect_material', target: 1, targetMaterialId: 'mat_energy_common', requiredMinClearedLevels: 2, requiredSceneId: 'star_mine', rewardCores: 90, rewardItems: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 1 }], jumpTarget: { view: 'mainline' } },
  { id: 'daily_collect_mech_common', category: 'daily', tier: 1, title: '补给合金齿轮', description: '通关任意主线关卡收集 1 个合金齿轮组。', eventType: 'collect_material', target: 1, targetMaterialId: 'mat_mech_common', requiredMinClearedLevels: 2, requiredSceneId: 'star_mine', rewardCores: 90, rewardItems: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }], jumpTarget: { view: 'mainline' } },
  { id: 'daily_collect_circuit_common', category: 'daily', tier: 1, title: '采集基础电路板', description: '通关任意主线关卡收集 1 个基础电路板。', eventType: 'collect_material', target: 1, targetMaterialId: 'mat_circuit_common', requiredMinClearedLevels: 3, requiredSceneId: 'star_mine', rewardCores: 95, rewardItems: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 1 }], jumpTarget: { view: 'mainline' } },

  // Tier 2：超频 / 回溯 / 精良材料（移除能量包）
  { id: 'daily_craft_1', category: 'daily', tier: 2, title: '工坊加工委托', description: '在能源研究站或战术补给工坊完成 1 次加工/制造。', eventType: 'craft_item', target: 1, requiredBuildingId: 'research_lab', rewardCores: 120, rewardItems: [{ itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'research_lab' } },
  { id: 'daily_use_overclock', category: 'daily', tier: 2, title: '极速超频调度', description: '今日在局内激活 1 次「超频」模块。', eventType: 'use_overclock', target: 1, requiredBuildingId: 'supply_workshop', rewardCores: 145, rewardItems: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 1 }], jumpTarget: { view: 'mainline' } },
  { id: 'daily_clear_4_mid', category: 'daily', tier: 2, title: '深度星域推进', description: '今日成功通关任意 4 个星域关卡。', eventType: 'clear_level', target: 4, requiredMinClearedLevels: 15, rewardCores: 140, rewardItems: [{ itemType: 'prop', itemId: 'undo', quantity: 1 }], jumpTarget: { view: 'mainline' } },
  { id: 'daily_collect_uncommon', category: 'daily', tier: 2, title: '采集精良材料', description: '今日通关获取任意 1 个精良品质材料。', eventType: 'collect_material', targetQuality: 'uncommon', target: 1, requiredMinClearedLevels: 18, rewardCores: 150, rewardItems: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 1 }], jumpTarget: { view: 'quality_drop', quality: 'uncommon' } },

  // Tier 3：精良/稀有材料 / 磁吸 / 扩容坞位（移除能量包）
  { id: 'daily_clear_6_high', category: 'daily', tier: 3, title: '星域强袭行动', description: '今日成功通关任意 6 个星域关卡。', eventType: 'clear_level', target: 6, requiredMinClearedLevels: 35, rewardCores: 190, rewardItems: [{ itemType: 'prop', itemId: 'magnet', quantity: 1 }], jumpTarget: { view: 'mainline' } },
  { id: 'daily_collect_rare', category: 'daily', tier: 3, title: '回收稀有战略品', description: '今日通关攻坚关获取任意 1 个稀有品质材料。', eventType: 'collect_material', targetQuality: 'rare', target: 1, requiredMinClearedLevels: 45, rewardCores: 230, rewardItems: [{ itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 1 }], jumpTarget: { view: 'quality_drop', quality: 'rare' } },
  { id: 'daily_endless_1', category: 'daily', tier: 3, title: '无尽裂隙试炼', description: '今日在无尽裂隙中通关任意 1 个裂隙关卡。', eventType: 'endless_clear', target: 1, requiredMinClearedLevels: ENDLESS_UNLOCK_LEVEL, requiredEndlessUnlocked: true, rewardCores: 180, rewardItems: [{ itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 1 }], jumpTarget: { view: 'endless' } },
  { id: 'daily_collect_rift_shard', category: 'daily', tier: 3, title: '裂隙星晶采集', description: '前往无尽裂隙收集 1 个裂隙星晶。', eventType: 'collect_material', target: 1, targetMaterialId: 'mat_rift_shard', requiredMinClearedLevels: ENDLESS_UNLOCK_LEVEL, requiredEndlessUnlocked: true, rewardCores: 250, rewardItems: [{ itemType: 'material', itemId: 'mat_energy_rare', quantity: 1 }], jumpTarget: { view: 'endless', materialId: 'mat_rift_shard' } },
  { id: 'daily_collect_void_core', category: 'daily', tier: 3, title: '虚空碎片回收', description: '前往无尽裂隙收集 1 个虚空核心碎片。', eventType: 'collect_material', target: 1, targetMaterialId: 'mat_void_core', requiredMinClearedLevels: ENDLESS_UNLOCK_LEVEL, requiredEndlessUnlocked: true, rewardCores: 240, rewardItems: [{ itemType: 'prop', itemId: 'magnet', quantity: 1 }], jumpTarget: { view: 'endless', materialId: 'mat_void_core' } },
  { id: 'daily_collect_astral_essence', category: 'daily', tier: 3, title: '星渊暗质采样', description: '前往无尽裂隙收集 1 个星渊暗质。', eventType: 'collect_material', target: 1, targetMaterialId: 'mat_astral_essence', requiredMinClearedLevels: ENDLESS_UNLOCK_LEVEL, requiredEndlessUnlocked: true, rewardCores: 240, rewardItems: [{ itemType: 'prop', itemId: 'extra_slot', quantity: 1 }], jumpTarget: { view: 'endless', materialId: 'mat_astral_essence' } },
  { id: 'daily_collect_genesis_relic', category: 'daily', tier: 3, title: '创世奇点探索', description: '前往无尽裂隙收集 1 个创世奇点印。', eventType: 'collect_material', target: 1, targetMaterialId: 'mat_genesis_relic', requiredMinClearedLevels: ENDLESS_UNLOCK_LEVEL, requiredEndlessUnlocked: true, rewardCores: 260, rewardItems: [{ itemType: 'prop', itemId: 'extra_slot', quantity: 1 }], jumpTarget: { view: 'endless', materialId: 'mat_genesis_relic' } },
];

const DAILY_BONUS_TIERS = [
  {
    tier: 1,
    minSceneIndex: 0,
    rewardCores: 100,
    fixedItems: [{ itemType: 'stamina_pack', itemId: 'stamina_pack_small', quantity: 1 }],
    randomPool: ['booster:booster_overclock', 'prop:undo', 'material:mat_energy_common', 'material:mat_circuit_common'],
  },
  {
    tier: 2,
    minSceneIndex: 1,
    rewardCores: 160,
    fixedItems: [
      { itemType: 'stamina_pack', itemId: 'stamina_pack_small', quantity: 1 },
      { itemType: 'booster', itemId: 'booster_overclock', quantity: 1 },
    ],
    randomPool: ['material:mat_energy_uncommon', 'material:mat_mech_uncommon', 'material:mat_crystal_uncommon', 'material:mat_circuit_uncommon', 'prop:magnet'],
  },
  {
    tier: 3,
    minSceneIndex: 3,
    rewardCores: 260,
    fixedItems: [
      { itemType: 'stamina_pack', itemId: 'stamina_pack_medium', quantity: 1 },
      { itemType: 'booster', itemId: 'booster_overclock', quantity: 1 },
    ],
    randomPool: ['material:mat_energy_rare', 'material:mat_mech_rare', 'material:mat_crystal_rare', 'material:mat_circuit_rare', 'prop:extra_slot', 'prop:shuffle'],
  },
];

const AD_SCENE_RULES = {
  stamina_refill: { scene: 'stamina_refill', dailyLimit: 3, cooldownSeconds: 180, staminaAmount: 10, description: '观看激励视频恢复 10 点能量' },
  prop_undo: { scene: 'prop_undo', dailyLimit: 5, cooldownSeconds: 30, propId: 'undo', description: '领取 1 个回溯道具' },
  prop_shuffle: { scene: 'prop_shuffle', dailyLimit: 5, cooldownSeconds: 30, propId: 'shuffle', description: '领取 1 个重排道具' },
  prop_extra_slot: { scene: 'prop_extra_slot', dailyLimit: 5, cooldownSeconds: 30, propId: 'extra_slot', description: '领取 1 个加槽道具' },
  prop_magnet: { scene: 'prop_magnet', dailyLimit: 5, cooldownSeconds: 30, propId: 'magnet', description: '领取 1 个磁吸道具' },
  booster_overclock: { scene: 'booster_overclock', dailyLimit: 5, cooldownSeconds: 30, boosterId: 'booster_overclock', description: '领取 1 个超频模块（或局内立即开启超频）' },
  revive_clear: { scene: 'revive_clear', dailyLimit: 10, cooldownSeconds: 15, description: '观看激励视频回溯 1 个槽位继续挑战' },
  unlock_scene: { scene: 'unlock_scene', dailyLimit: 2, cooldownSeconds: 60, description: '提前永久解锁指定星域' },
  unlock_level: { scene: 'unlock_level', dailyLimit: 5, cooldownSeconds: 30, description: '永久提前开放已解锁星域中的指定后续关卡' },
  endless_refresh: { scene: 'endless_refresh', dailyLimit: 0, cooldownSeconds: 30, description: '刷新未开始的无尽挑战组（不限次数，含冷却）' },
};

const MATERIAL_MAP = new Map(MATERIALS.map((m) => [m.id, m]));
const BUILDING_MAP = new Map(BUILDINGS.map((b) => [b.id, b]));
const RECIPE_MAP = new Map(CRAFT_RECIPES.map((r) => [r.id, r]));
const MISSION_MAP = new Map([...CONSTRUCTION_MISSIONS, ...DAILY_MISSION_POOL].map((m) => [m.id, m]));

function getSceneForLevel(level) {
  const clamped = Math.max(1, Math.min(TOTAL_CAMPAIGN_LEVELS, Math.floor(level || 1)));
  const idx = Math.min(SCENES.length - 1, Math.floor((clamped - 1) / LEVELS_PER_SCENE));
  return SCENES[idx];
}

function getSceneById(sceneId) {
  return SCENES.find((s) => s.id === sceneId) || null;
}

function getCommonMaterials() {
  return MATERIALS.filter((m) => m.enabled && m.quality === 'common');
}

const SCENE_ORDER = SCENES.map((s) => s.id);
const dailyDropCache = new Map();

function hashString32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickUniqueOffset(pool, used, rng) {
  const candidates = pool.filter((n) => !used.has(n));
  const chosen =
    candidates.length > 0
      ? candidates[Math.floor(rng() * candidates.length) % candidates.length]
      : pool[0];
  used.add(chosen);
  return chosen;
}

function getShanghaiDayKey(date = new Date()) {
  return new Date(date.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function getDailyDropSchedule(dayKey) {
  const dk = dayKey || getShanghaiDayKey();
  const cached = dailyDropCache.get(dk);
  if (cached) return cached;

  const levelToMats = new Map();
  const matToLevels = new Map();
  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  for (let scIdx = 0; scIdx < SCENE_ORDER.length; scIdx++) {
    const scId = SCENE_ORDER[scIdx];
    const startLv = scIdx * 20 + 1;
    const uncommonMats = MATERIALS
      .filter((m) => m.enabled && !m.sourceAllCampaign && !m.sourceEndless && m.quality === 'uncommon' && m.sourceScenes.includes(scId))
      .sort(byId);
    const rareMats = MATERIALS
      .filter((m) => m.enabled && !m.sourceAllCampaign && !m.sourceEndless && m.quality === 'rare' && m.sourceScenes.includes(scId))
      .sort(byId);

    const rng = createSeededRng(hashString32(`daily_mat_drops_v1:${dk}:${scId}`));
    if (uncommonMats.length === 2 && rng() < 0.5) {
      const tmp = uncommonMats[0];
      uncommonMats[0] = uncommonMats[1];
      uncommonMats[1] = tmp;
    }
    if (rareMats.length === 2 && rng() < 0.5) {
      const tmp = rareMats[0];
      rareMats[0] = rareMats[1];
      rareMats[1] = tmp;
    }

    const used = new Set();
    const earlyUncommonPool = scIdx === 0 ? [3, 4, 5, 6, 7, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const midRarePool = [6, 7, 8, 9, 10, 11, 12];
    const latePool = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    const lateRarePool = [13, 14, 15, 16, 17, 18, 19, 20];

    const assignments = [];
    if (uncommonMats[0]) assignments.push({ mat: uncommonMats[0], offset: pickUniqueOffset(earlyUncommonPool, used, rng) });
    if (rareMats[0]) assignments.push({ mat: rareMats[0], offset: pickUniqueOffset(midRarePool, used, rng) });
    if (rareMats[1]) assignments.push({ mat: rareMats[1], offset: pickUniqueOffset(lateRarePool, used, rng) });
    if (uncommonMats[1]) assignments.push({ mat: uncommonMats[1], offset: pickUniqueOffset(latePool, used, rng) });

    for (const a of assignments) {
      const lv = startLv + a.offset - 1;
      const lList = levelToMats.get(lv);
      if (lList) lList.push(a.mat);
      else levelToMats.set(lv, [a.mat]);

      const mList = matToLevels.get(a.mat.id);
      if (mList) mList.push(lv);
      else matToLevels.set(a.mat.id, [lv]);
    }
  }

  for (const arr of matToLevels.values()) {
    arr.sort((a, b) => a - b);
  }

  const schedule = { dayKey: dk, levelToMats, matToLevels };
  if (dailyDropCache.size >= 8) {
    const oldest = dailyDropCache.keys().next().value;
    if (oldest) dailyDropCache.delete(oldest);
  }
  dailyDropCache.set(dk, schedule);
  return schedule;
}

function getMaterialDropLevels(materialId, dayKey) {
  const levels = getDailyDropSchedule(dayKey).matToLevels.get(materialId);
  return levels ? levels.slice() : [];
}

function getLevelDropMaterials(level, dayKey) {
  const mats = getDailyDropSchedule(dayKey).levelToMats.get(level);
  return mats ? mats.slice() : [];
}

function getMotherMatrixPassives(level) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  return {
    shieldChargePerCommon: lv >= 1 ? 35 : BASE_SHIELD_CHARGE_PER_COMMON,
    craftTimeMultiplier: lv >= 2 ? 0.85 : 1.0,
    dropRateBonus: lv >= 3 ? 0.05 : 0,
    freeUndo: lv >= 4 ? 3 : 2,
    coreRewardMultiplier: lv >= 5 ? 1.15 : 1.0,
  };
}

function getSceneMilestoneReward(sceneId, targetStars) {
  const tier = SCENE_MILESTONE_TIERS.indexOf(targetStars);
  if (tier < 0) return null;
  const idx = Math.max(0, SCENES.findIndex((s) => s.id === sceneId));
  const prefix = MILESTONE_CAT_PREFIX[SCENE_COMMON_BIAS[sceneId]] || 'energy';
  const mat = (q, n) => ({ itemType: 'material', itemId: `mat_${prefix}_${q}`, quantity: n });
  if (tier === 0) {
    return { cores: 220 + idx * 60, items: [mat('uncommon', 1), { itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }] };
  }
  if (tier === 1) {
    return {
      cores: 450 + idx * 90,
      items: [mat('rare', 1), { itemType: 'prop', itemId: idx % 2 === 0 ? 'magnet' : 'extra_slot', quantity: 1 }, { itemType: 'stamina_pack', itemId: 'stamina_pack_small', quantity: 1 }],
    };
  }
  return {
    cores: 850 + idx * 130,
    items: [mat('rare', 2), { itemType: 'prop', itemId: 'shuffle', quantity: 1 }, { itemType: 'stamina_pack', itemId: idx < 3 ? 'stamina_pack_small' : 'stamina_pack_medium', quantity: 1 }],
  };
}

function getPublicConfigSummary() {
  return {
    gameName: GAME_NAME,
    currencyName: CURRENCY_NAME,
    configVersion: CONFIG_VERSION,
    stamina: {
      baseMax: BASE_STAMINA_MAX,
      regenSeconds: STAMINA_REGEN_SECONDS,
      levelCost: LEVEL_STAMINA_COST,
      failRefund: FAIL_STAMINA_REFUND,
      freeMaxLevel: FREE_STAMINA_MAX_LEVEL,
    },
    scenes: SCENES,
    materials: MATERIALS,
    buildings: BUILDINGS,
    craftRecipes: CRAFT_RECIPES,
    staminaPacks: STAMINA_PACK_ITEMS,
    boosters: BOOSTER_ITEMS,
    adRules: AD_SCENE_RULES,
    dailyBonusTiers: DAILY_BONUS_TIERS,
    commonPoolPityKey: COMMON_POOL_PITY_KEY,
    commonPoolPityCurve: COMMON_POOL_PITY_CURVE,
    sceneCommonBias: SCENE_COMMON_BIAS,
    maxDropChance: MAX_DROP_CHANCE,
    endlessDailyFreeRefreshes: ENDLESS_DAILY_FREE_REFRESHES,
    endlessMissionAppearCurve: ENDLESS_MISSION_APPEAR_CURVE,
    spaceEventUnlockLevel: SPACE_EVENT_UNLOCK_LEVEL,
    spaceEventDurationSeconds: SPACE_EVENT_DURATION_SECONDS,
    spaceEventTriggerCurve: SPACE_EVENT_TRIGGER_CURVE,
    baseShieldMax: BASE_SHIELD_MAX,
    baseShieldChargePerCommon: BASE_SHIELD_CHARGE_PER_COMMON,
    itemInventoryCaps: ITEM_INVENTORY_CAPS,
    itemOverflowCores: ITEM_OVERFLOW_CORES,
    buildingSpeedupCoresPerMinute: BUILDING_SPEEDUP_CORES_PER_MINUTE,
  };
}

function getItemInventoryCap(itemType, itemId) {
  const cap = ITEM_INVENTORY_CAPS[`${itemType}:${itemId}`];
  return typeof cap === 'number' && cap > 0 ? cap : null;
}

function getItemOverflowCores(itemType, itemId) {
  const v = ITEM_OVERFLOW_CORES[`${itemType}:${itemId}`];
  return typeof v === 'number' && v > 0 ? v : 50;
}

module.exports = {
  GAME_NAME,
  CURRENCY_NAME,
  CONFIG_VERSION,
  LEVELS_PER_SCENE,
  TOTAL_CAMPAIGN_LEVELS,
  SCENE_UNLOCK_PREV_CLEARED,
  ENDLESS_UNLOCK_LEVEL,
  ENDLESS_DAILY_FREE_REFRESHES,
  ENDLESS_MISSION_APPEAR_CURVE,
  SPACE_EVENT_UNLOCK_LEVEL,
  SPACE_EVENT_DURATION_SECONDS,
  SPACE_EVENT_TRIGGER_CURVE,
  BASE_SHIELD_MAX,
  BASE_SHIELD_CHARGE_PER_COMMON,
  INITIAL_CORES,
  BASE_STAMINA_MAX,
  STAMINA_REGEN_SECONDS,
  LEVEL_STAMINA_COST,
  FAIL_STAMINA_REFUND,
  FREE_STAMINA_MAX_LEVEL,
  MAX_OFFLINE_PROD_SECONDS,
  SPEEDUP_CORES_PER_MINUTE,
  BUILDING_SPEEDUP_CORES_PER_MINUTE,
  OVERCLOCK_CORE_MULTIPLIER,
  OVERCLOCK_DROP_BONUS,
  MAX_DROP_CHANCE,
  COMMON_POOL_PITY_KEY,
  COMMON_POOL_PITY_CURVE,
  ITEM_INVENTORY_CAPS,
  ITEM_OVERFLOW_CORES,
  SCENE_COMMON_BIAS,
  SCENES,
  MATERIALS,
  ENDLESS_TIER_CONFIGS,
  STAMINA_PACK_ITEMS,
  BOOSTER_ITEMS,
  BUILDINGS,
  CRAFT_RECIPES,
  CONSTRUCTION_MISSIONS,
  DAILY_MISSION_POOL,
  DAILY_BONUS_TIERS,
  AD_SCENE_RULES,
  MATERIAL_MAP,
  BUILDING_MAP,
  RECIPE_MAP,
  MISSION_MAP,
  getSceneForLevel,
  getSceneById,
  getCommonMaterials,
  getShanghaiDayKey,
  getMaterialDropLevels,
  getLevelDropMaterials,
  getItemInventoryCap,
  getItemOverflowCores,
  getPublicConfigSummary,
  SCENE_MILESTONE_TIERS,
  getMotherMatrixPassives,
  getSceneMilestoneReward,
};
