import type { SceneId } from './GameTypes';

export const GAME_NAME = '星河奇兵';
export const CURRENCY_NAME = '晶核';

export type MaterialCategory = 'energy' | 'mechanical' | 'crystal' | 'circuit' | 'relic';
export type MaterialQuality = 'common' | 'uncommon' | 'rare' | 'legendary' | 'epic';
export type ItemType = 'material' | 'prop' | 'booster' | 'stamina_pack';
export type PropId = 'undo' | 'shuffle' | 'extra_slot' | 'magnet';
export type BoosterId = 'booster_overclock' | 'booster_build_speedup';
export type StaminaPackId = 'stamina_pack_small' | 'stamina_pack_medium';
export type BuildingId =
    | 'energy_core'
    | 'research_lab'
    | 'supply_workshop'
    | 'comms_tower'
    | 'mother_matrix'
    | 'trade_station'
    | 'relic_institute'
    | 'expedition_hub'
    | 'mech_hangar';

export type AdScene =
    | 'stamina_refill'
    | 'prop_undo'
    | 'prop_shuffle'
    | 'prop_extra_slot'
    | 'prop_magnet'
    | 'booster_overclock'
    | 'revive_clear'
    | 'unlock_scene'
    | 'unlock_level'
    | 'endless_refresh';

export interface ResourceCost {
    itemType: ItemType;
    itemId: string;
    quantity: number;
}

export interface StaminaRules {
    baseMax: number;
    regenSeconds: number;
    levelCost: number;
    failRefund: number;
    freeMaxLevel: number;
}

export interface AdRuleDef {
    scene: AdScene;
    dailyLimit: number;
    cooldownSeconds: number;
    staminaAmount?: number;
    propId?: PropId;
    boosterId?: BoosterId;
    description?: string;
}

export interface CraftRecipeDef {
    id: string;
    buildingId: 'research_lab' | 'supply_workshop';
    minBuildingLevel: number;
    name: string;
    output: ResourceCost;
    costCores: number;
    costMaterials: ResourceCost[];
    durationSeconds: number;
    dailyLimit: number;
}

export interface MaterialDef {
    id: string;
    name: string;
    category: MaterialCategory;
    quality: MaterialQuality;
    description: string;
    dropLevels: number[];
    sourceScenes: SceneId[];
    sourceAllCampaign?: boolean;
    sourceEndless?: boolean;
    pityCurve: number[];
    enabled: boolean;
}

export interface BuildingLevelDef {
    level: number;
    requiredClearedLevels?: number;
    buildDurationSeconds?: number;
    upgradeCores: number;
    upgradeMaterials: ResourceCost[];
    staminaMax?: number;
    coresPerHour?: number;
    coresStorageCap?: number;
    staminaPackIntervalSeconds?: number;
    staminaPackStorageCap?: number;
    queueSlots?: number;
    craftTimeMultiplier?: number;
    dailyMissionSlots?: number;
    missionRewardMultiplier?: number;
}

export interface BuildingDef {
    id: BuildingId;
    name: string;
    enabled: boolean;
    initialLevel: number;
    maxLevel: number;
    unlockMinClearedLevels: number;
    unlockDescription: string;
    description: string;
    levels: BuildingLevelDef[];
}

export interface StaminaPackDef {
    id: StaminaPackId;
    name: string;
    staminaAmount: number;
    description: string;
}

export interface BoosterDef {
    id: BoosterId;
    name: string;
    description: string;
    coreMultiplier?: number;
    dropRateBonus?: number;
    speedMultiplier?: number;
    buildSpeedupSeconds?: number;
}

export let V2_CONFIG_VERSION = '2.2.0-phase1';

export let MAX_DROP_CHANCE = 0.90;
export let BUILDING_SPEEDUP_CORES_PER_MINUTE = 10;

export let ENDLESS_DAILY_FREE_REFRESHES = 2;
export let ENDLESS_MISSION_APPEAR_CURVE: number[] = [0.35, 0.55, 0.72, 0.85, 0.90];
export let SPACE_EVENT_UNLOCK_LEVEL = 40;
export let SPACE_EVENT_DURATION_SECONDS = 24 * 3600;
export let SPACE_EVENT_TRIGGER_CURVE: number[] = [0.50, 0.80, 0.90];
export let BASE_SHIELD_MAX = 100;
export let BASE_SHIELD_CHARGE_PER_COMMON = 25;

// V1.0 星域征服度里程碑（每星域 20 关 / 满星 60）
export const SCENE_MILESTONE_TIERS: number[] = [20, 40, 60];
const MILESTONE_CAT_PREFIX: Record<string, string> = { energy: 'energy', mechanical: 'mech', crystal: 'crystal', circuit: 'circuit' };

export interface SceneMilestoneReward {
    cores: number;
    items: ResourceCost[];
}

export interface MotherMatrixPassives {
    shieldChargePerCommon: number;
    craftTimeMultiplier: number;
    dropRateBonus: number;
    freeUndo: number;
    coreRewardMultiplier: number;
}

export function getMotherMatrixPassives(level: number): MotherMatrixPassives {
    const lv = Math.max(0, Math.floor(Number(level) || 0));
    return {
        shieldChargePerCommon: lv >= 1 ? 35 : BASE_SHIELD_CHARGE_PER_COMMON,
        craftTimeMultiplier: lv >= 2 ? 0.85 : 1.0,
        dropRateBonus: lv >= 3 ? 0.05 : 0,
        freeUndo: lv >= 4 ? 3 : 2,
        coreRewardMultiplier: lv >= 5 ? 1.15 : 1.0,
    };
}

export const COMMON_POOL_PITY_KEY = 'pool_common';
export let COMMON_POOL_PITY_CURVE: number[] = [0.50, 0.72, 0.90];

export let ITEM_INVENTORY_CAPS: Record<string, number> = {
    'stamina_pack:stamina_pack_small': 5,
    'stamina_pack:stamina_pack_medium': 3,
    'booster:booster_overclock': 3,
    'booster:booster_build_speedup': 3,
    'prop:undo': 3,
    'prop:magnet': 3,
    'prop:extra_slot': 3,
    'prop:shuffle': 3,
};

export let ITEM_OVERFLOW_CORES: Record<string, number> = {
    'stamina_pack:stamina_pack_small': 120,
    'stamina_pack:stamina_pack_medium': 240,
    'booster:booster_overclock': 50,
    'booster:booster_build_speedup': 60,
    'prop:undo': 70,
    'prop:magnet': 110,
    'prop:extra_slot': 160,
    'prop:shuffle': 250,
};

export const SCENE_COMMON_BIAS: Record<SceneId, Exclude<MaterialCategory, 'relic'>> = {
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

export let V2_STAMINA_RULES: StaminaRules = {
    baseMax: 30,
    regenSeconds: 480,
    levelCost: 5,
    failRefund: 0,
    freeMaxLevel: 3,
};

export let V2_MATERIALS: MaterialDef[] = [
    // ================= 能源系 (energy) =================
    {
        id: 'mat_energy_common',
        name: '基础能源电池',
        category: 'energy',
        quality: 'common',
        description: '所有主线关卡均有概率掉落的基础供电单元（深空实验室、双星回廊、视界边缘偏向更高）。',
        dropLevels: [],
        sourceScenes: [],
        sourceAllCampaign: true,
        pityCurve: [0.50, 0.72, 0.90],
        enabled: true,
    },
    {
        id: 'mat_energy_uncommon',
        name: '核能胶囊',
        category: 'energy',
        quality: 'uncommon',
        description: '高密度储能胶囊，可于指定常规关刷取，或在能源研究站由基础能源电池合成。',
        dropLevels: [15, 45, 85, 125, 165],
        sourceScenes: ['star_mine', 'deep_lab', 'luminous_nebula', 'pulsar_abyss', 'event_horizon'],
        pityCurve: [0.35, 0.55, 0.75, 0.90],
        enabled: true,
    },
    {
        id: 'mat_energy_rare',
        name: '量子充能芯',
        category: 'energy',
        quality: 'rare',
        description: '星域攻坚关产出的稳定量子能芯，也可通过能源研究站合成获取。',
        dropLevels: [10, 50, 90, 130, 170],
        sourceScenes: ['star_mine', 'deep_lab', 'luminous_nebula', 'pulsar_abyss', 'event_horizon'],
        pityCurve: [0.25, 0.45, 0.68, 0.90],
        enabled: true,
    },

    // ================= 机械系 (mechanical) =================
    {
        id: 'mat_mech_common',
        name: '合金齿轮组',
        category: 'mechanical',
        quality: 'common',
        description: '所有主线关卡均有概率掉落的高强度基础齿轮（星际要塞、失落星穹偏向更高）。',
        dropLevels: [],
        sourceScenes: [],
        sourceAllCampaign: true,
        pityCurve: [0.50, 0.72, 0.90],
        enabled: true,
    },
    {
        id: 'mat_mech_uncommon',
        name: '精密伺服组件',
        category: 'mechanical',
        quality: 'uncommon',
        description: '用于精密加工与扩容坞位制造，可于指定常规关掉落或由合金齿轮组合成。',
        dropLevels: [5, 65, 105, 145, 185],
        sourceScenes: ['star_mine', 'star_fortress', 'binary_corridor', 'lost_ruins', 'genesis_singularity'],
        pityCurve: [0.35, 0.55, 0.75, 0.90],
        enabled: true,
    },
    {
        id: 'mat_mech_rare',
        name: '智脑中枢元件',
        category: 'mechanical',
        quality: 'rare',
        description: '搭载高频逻辑阵列的高阶控制元件，产自星域攻坚关或能源研究站合成。',
        dropLevels: [20, 70, 110, 150, 190],
        sourceScenes: ['star_mine', 'star_fortress', 'binary_corridor', 'lost_ruins', 'genesis_singularity'],
        pityCurve: [0.25, 0.45, 0.68, 0.90],
        enabled: true,
    },

    // ================= 晶矿系 (crystal) =================
    {
        id: 'mat_crystal_common',
        name: '粗制晶矿簇',
        category: 'crystal',
        quality: 'common',
        description: '所有主线关卡均有概率掉落的原生态晶矿簇（星际矿场、流光星云、创世奇点偏向更高）。',
        dropLevels: [],
        sourceScenes: [],
        sourceAllCampaign: true,
        pityCurve: [0.50, 0.72, 0.90],
        enabled: true,
    },
    {
        id: 'mat_crystal_uncommon',
        name: '星尘折射棱镜',
        category: 'crystal',
        quality: 'uncommon',
        description: '能折射高能星尘波段的精良晶质棱镜，产自指定常规关或由粗制晶矿簇合成。',
        dropLevels: [25, 75, 95, 135, 175],
        sourceScenes: ['cyber_city', 'star_fortress', 'luminous_nebula', 'pulsar_abyss', 'event_horizon'],
        pityCurve: [0.35, 0.55, 0.75, 0.90],
        enabled: true,
    },
    {
        id: 'mat_crystal_rare',
        name: '高纯量子魔方',
        category: 'crystal',
        quality: 'rare',
        description: '结构完美的稀有晶格立方体，产自星域攻坚关或能源研究站合成。',
        dropLevels: [30, 80, 100, 140, 180],
        sourceScenes: ['cyber_city', 'star_fortress', 'luminous_nebula', 'pulsar_abyss', 'event_horizon'],
        pityCurve: [0.25, 0.45, 0.68, 0.90],
        enabled: true,
    },

    // ================= 电路系 (circuit) =================
    {
        id: 'mat_circuit_common',
        name: '基础电路板',
        category: 'circuit',
        quality: 'common',
        description: '所有主线关卡均有概率掉落的基础导电基板（星环天区、脉冲星渊偏向更高）。',
        dropLevels: [],
        sourceScenes: [],
        sourceAllCampaign: true,
        pityCurve: [0.50, 0.72, 0.90],
        enabled: true,
    },
    {
        id: 'mat_circuit_uncommon',
        name: '全息光导模组',
        category: 'circuit',
        quality: 'uncommon',
        description: '承载高速通讯与光路调制的核心模组，产自指定常规关或由基础电路板合成。',
        dropLevels: [35, 55, 115, 155, 195],
        sourceScenes: ['cyber_city', 'deep_lab', 'binary_corridor', 'lost_ruins', 'genesis_singularity'],
        pityCurve: [0.35, 0.55, 0.75, 0.90],
        enabled: true,
    },
    {
        id: 'mat_circuit_rare',
        name: '星核矩阵芯片',
        category: 'circuit',
        quality: 'rare',
        description: '驱动重排信标与顶级通讯阵列的稀有芯片，产自星域攻坚关或能源研究站合成。',
        dropLevels: [40, 60, 120, 160, 200],
        sourceScenes: ['cyber_city', 'deep_lab', 'binary_corridor', 'lost_ruins', 'genesis_singularity'],
        pityCurve: [0.25, 0.45, 0.68, 0.90],
        enabled: true,
    },

    // ================= 传说遗物系 (relic · 仅无尽裂隙 · 不可合成) =================
    {
        id: 'mat_rift_shard',
        name: '裂隙星晶',
        category: 'relic',
        quality: 'legendary',
        description: '仅无尽裂隙析出的传说时空结晶，蕴含跃迁能量，不可合成。',
        dropLevels: [],
        sourceScenes: [],
        sourceEndless: true,
        pityCurve: [0.35, 0.62, 0.90],
        enabled: true,
    },
    {
        id: 'mat_void_core',
        name: '虚空核心碎片',
        category: 'relic',
        quality: 'legendary',
        description: '仅无尽裂隙遗留的奇点核心碎片，极难获取，不可合成。',
        dropLevels: [],
        sourceScenes: [],
        sourceEndless: true,
        pityCurve: [0.35, 0.62, 0.90],
        enabled: true,
    },
    {
        id: 'mat_astral_essence',
        name: '星渊暗质',
        category: 'relic',
        quality: 'legendary',
        description: '仅裂隙潮汐凝聚的罕见暗物质样本，可用于高阶委托，不可合成。',
        dropLevels: [],
        sourceScenes: [],
        sourceEndless: true,
        pityCurve: [0.35, 0.62, 0.90],
        enabled: true,
    },
    {
        id: 'mat_genesis_relic',
        name: '创世奇点印',
        category: 'relic',
        quality: 'legendary',
        description: '仅深空裂隙尽头现世的源初圣印，传说至宝，不可合成。',
        dropLevels: [],
        sourceScenes: [],
        sourceEndless: true,
        pityCurve: [0.35, 0.62, 0.90],
        enabled: true,
    },
];

export let V2_BUILDINGS: BuildingDef[] = [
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
];

export function getSceneMilestoneReward(sceneId: SceneId, targetStars: number): SceneMilestoneReward | null {
    const tier = SCENE_MILESTONE_TIERS.indexOf(targetStars);
    if (tier < 0) return null;
    const order: SceneId[] = ['star_mine', 'cyber_city', 'deep_lab', 'star_fortress', 'luminous_nebula', 'binary_corridor', 'pulsar_abyss', 'lost_ruins', 'event_horizon', 'genesis_singularity'];
    const idx = Math.max(0, order.indexOf(sceneId));
    const prefix = MILESTONE_CAT_PREFIX[SCENE_COMMON_BIAS[sceneId]] || 'energy';
    const mat = (q: string, n: number): ResourceCost => ({ itemType: 'material', itemId: `mat_${prefix}_${q}`, quantity: n });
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

export let V2_STAMINA_PACKS: Record<StaminaPackId, StaminaPackDef> = {
    stamina_pack_small: {
        id: 'stamina_pack_small',
        name: '小型能量包',
        staminaAmount: 10,
        description: '使用后立即恢复 10 点能量。',
    },
    stamina_pack_medium: {
        id: 'stamina_pack_medium',
        name: '中型能量包',
        staminaAmount: 20,
        description: '使用后立即恢复 20 点能量。',
    },
};

export let V2_BOOSTERS: Record<BoosterId, BoosterDef> = {
    booster_overclock: {
        id: 'booster_overclock',
        name: '超频模块',
        description: '开启后默认 2× 极速（可点切 3×/1×）、派空即释槽，结算材料掉率 +20%（不增加额外晶核）。',
        coreMultiplier: 1.0,
        dropRateBonus: 0.2,
        speedMultiplier: 3,
    },
    booster_build_speedup: {
        id: 'booster_build_speedup',
        name: '工坊加速卡',
        description: '立即缩短建筑建造/升级或工坊生产 30 分钟等待时间。',
        buildSpeedupSeconds: 1800,
    },
};

export let V2_AD_RULES: Record<AdScene, AdRuleDef> = {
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

export let V2_CRAFT_RECIPES: CraftRecipeDef[] = [
    // ================= 能源研究站 · Lv.1 普通 → 精良（4 条） =================
    { id: 'synth_energy_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成核能胶囊', output: { itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 1 }, costCores: 160, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },
    { id: 'synth_mech_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成精密伺服组件', output: { itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 1 }, costCores: 160, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },
    { id: 'synth_crystal_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成星尘折射棱镜', output: { itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 1 }, costCores: 160, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },
    { id: 'synth_circuit_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成全息光导模组', output: { itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 1 }, costCores: 160, costMaterials: [{ itemType: 'material', itemId: 'mat_circuit_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },

    // ================= 能源研究站 · Lv.2 精良 → 稀有（4 条） =================
    { id: 'synth_energy_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成量子充能芯', output: { itemType: 'material', itemId: 'mat_energy_rare', quantity: 1 }, costCores: 450, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },
    { id: 'synth_mech_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成智脑中枢元件', output: { itemType: 'material', itemId: 'mat_mech_rare', quantity: 1 }, costCores: 450, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },
    { id: 'synth_crystal_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成高纯量子魔方', output: { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 1 }, costCores: 450, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },
    { id: 'synth_circuit_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成星核矩阵芯片', output: { itemType: 'material', itemId: 'mat_circuit_rare', quantity: 1 }, costCores: 450, costMaterials: [{ itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },

    // ================= 能源研究站 · Lv.3 普通直合稀有（4 条） =================
    { id: 'synth_energy_rare_direct', buildingId: 'research_lab', minBuildingLevel: 3, name: '直合量子充能芯', output: { itemType: 'material', itemId: 'mat_energy_rare', quantity: 1 }, costCores: 880, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 10 }], durationSeconds: 4500, dailyLimit: 0 },
    { id: 'synth_mech_rare_direct', buildingId: 'research_lab', minBuildingLevel: 3, name: '直合智脑中枢元件', output: { itemType: 'material', itemId: 'mat_mech_rare', quantity: 1 }, costCores: 880, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 10 }], durationSeconds: 4500, dailyLimit: 0 },
    { id: 'synth_crystal_rare_direct', buildingId: 'research_lab', minBuildingLevel: 3, name: '直合高纯量子魔方', output: { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 1 }, costCores: 880, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 10 }], durationSeconds: 4500, dailyLimit: 0 },
    { id: 'synth_circuit_rare_direct', buildingId: 'research_lab', minBuildingLevel: 3, name: '直合星核矩阵芯片', output: { itemType: 'material', itemId: 'mat_circuit_rare', quantity: 1 }, costCores: 880, costMaterials: [{ itemType: 'material', itemId: 'mat_circuit_common', quantity: 10 }], durationSeconds: 4500, dailyLimit: 0 },

    // ================= 战术补给工坊 · 严格按 超频 < 回溯 < 磁铁 < 扩槽 < 洗牌 =================
    { id: 'craft_booster_overclock', buildingId: 'supply_workshop', minBuildingLevel: 1, name: '制造超频模块', output: { itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }, costCores: 120, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }], durationSeconds: 180, dailyLimit: 3 },
    { id: 'craft_prop_undo', buildingId: 'supply_workshop', minBuildingLevel: 1, name: '制造回溯单元', output: { itemType: 'prop', itemId: 'undo', quantity: 1 }, costCores: 180, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 1 }, { itemType: 'material', itemId: 'mat_circuit_common', quantity: 1 }], durationSeconds: 300, dailyLimit: 3 },
    { id: 'craft_prop_magnet', buildingId: 'supply_workshop', minBuildingLevel: 2, name: '制造磁吸核心', output: { itemType: 'prop', itemId: 'magnet', quantity: 1 }, costCores: 280, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }], durationSeconds: 600, dailyLimit: 2 },
    { id: 'craft_prop_extra_slot', buildingId: 'supply_workshop', minBuildingLevel: 3, name: '制造扩容坞位', output: { itemType: 'prop', itemId: 'extra_slot', quantity: 1 }, costCores: 420, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 1 }, { itemType: 'material', itemId: 'mat_circuit_uncommon', quantity: 1 }], durationSeconds: 900, dailyLimit: 2 },
    { id: 'craft_prop_shuffle', buildingId: 'supply_workshop', minBuildingLevel: 4, name: '制造重排信标', output: { itemType: 'prop', itemId: 'shuffle', quantity: 1 }, costCores: 620, costMaterials: [{ itemType: 'material', itemId: 'mat_circuit_rare', quantity: 1 }], durationSeconds: 1500, dailyLimit: 1 },
];

export function applyRemoteConfigSummary(summary: any): void {
    if (!summary || typeof summary !== 'object') return;
    if (typeof summary.configVersion === 'string') {
        V2_CONFIG_VERSION = summary.configVersion;
    }
    if (summary.stamina && typeof summary.stamina === 'object') {
        V2_STAMINA_RULES = { ...V2_STAMINA_RULES, ...summary.stamina };
    }
    if (Array.isArray(summary.materials) && summary.materials.length > 0) {
        V2_MATERIALS = summary.materials.filter((m: MaterialDef) => m && m.id);
        dailyDropCache.clear();
    }
    if (Array.isArray(summary.buildings) && summary.buildings.length > 0) {
        V2_BUILDINGS = summary.buildings.filter((b: BuildingDef) => b && b.enabled);
    }
    if (summary.staminaPacks && typeof summary.staminaPacks === 'object') {
        V2_STAMINA_PACKS = { ...V2_STAMINA_PACKS, ...summary.staminaPacks };
    }
    if (summary.boosters && typeof summary.boosters === 'object') {
        V2_BOOSTERS = { ...V2_BOOSTERS, ...summary.boosters };
    }
    if (summary.adRules && typeof summary.adRules === 'object') {
        V2_AD_RULES = { ...V2_AD_RULES, ...summary.adRules };
    }
    const remoteRecipes = Array.isArray(summary.craftRecipes)
        ? summary.craftRecipes
        : Array.isArray(summary.recipes)
            ? summary.recipes
            : null;
    if (remoteRecipes && remoteRecipes.length > 0) {
        V2_CRAFT_RECIPES = remoteRecipes.filter((r: CraftRecipeDef) => r && r.id);
    }
    if (typeof summary.maxDropChance === 'number' && summary.maxDropChance > 0 && summary.maxDropChance <= 1) {
        MAX_DROP_CHANCE = summary.maxDropChance;
    }
    if (Array.isArray(summary.commonPoolPityCurve) && summary.commonPoolPityCurve.length > 0) {
        COMMON_POOL_PITY_CURVE = summary.commonPoolPityCurve.slice();
    }
    if (summary.itemInventoryCaps && typeof summary.itemInventoryCaps === 'object') {
        ITEM_INVENTORY_CAPS = { ...ITEM_INVENTORY_CAPS, ...summary.itemInventoryCaps };
    }
    if (summary.itemOverflowCores && typeof summary.itemOverflowCores === 'object') {
        ITEM_OVERFLOW_CORES = { ...ITEM_OVERFLOW_CORES, ...summary.itemOverflowCores };
    }
    if (typeof summary.buildingSpeedupCoresPerMinute === 'number' && summary.buildingSpeedupCoresPerMinute > 0) {
        BUILDING_SPEEDUP_CORES_PER_MINUTE = Math.floor(summary.buildingSpeedupCoresPerMinute);
    }
    if (typeof summary.endlessDailyFreeRefreshes === 'number' && summary.endlessDailyFreeRefreshes >= 0) {
        ENDLESS_DAILY_FREE_REFRESHES = Math.floor(summary.endlessDailyFreeRefreshes);
    }
    if (Array.isArray(summary.endlessMissionAppearCurve) && summary.endlessMissionAppearCurve.length > 0) {
        ENDLESS_MISSION_APPEAR_CURVE = summary.endlessMissionAppearCurve.slice();
    }
    if (typeof summary.spaceEventUnlockLevel === 'number' && summary.spaceEventUnlockLevel > 0) {
        SPACE_EVENT_UNLOCK_LEVEL = Math.floor(summary.spaceEventUnlockLevel);
    }
    if (typeof summary.spaceEventDurationSeconds === 'number' && summary.spaceEventDurationSeconds > 0) {
        SPACE_EVENT_DURATION_SECONDS = Math.floor(summary.spaceEventDurationSeconds);
    }
    if (Array.isArray(summary.spaceEventTriggerCurve) && summary.spaceEventTriggerCurve.length > 0) {
        SPACE_EVENT_TRIGGER_CURVE = summary.spaceEventTriggerCurve.slice();
    }
    if (typeof summary.baseShieldMax === 'number' && summary.baseShieldMax > 0) {
        BASE_SHIELD_MAX = Math.floor(summary.baseShieldMax);
    }
    if (typeof summary.baseShieldChargePerCommon === 'number' && summary.baseShieldChargePerCommon > 0) {
        BASE_SHIELD_CHARGE_PER_COMMON = Math.floor(summary.baseShieldChargePerCommon);
    }
}

export function getItemInventoryCap(itemType: ItemType, itemId: string): number | null {
    const cap = ITEM_INVENTORY_CAPS[`${itemType}:${itemId}`];
    return typeof cap === 'number' && cap > 0 ? cap : null;
}

export function getItemOverflowCores(itemType: ItemType, itemId: string): number {
    const v = ITEM_OVERFLOW_CORES[`${itemType}:${itemId}`];
    return typeof v === 'number' && v > 0 ? v : 50;
}

export function getDropSignalHint(effectiveChance: number): {
    levelLabel: string;
    hintText: string;
    colorHex: string;
} {
    if (effectiveChance >= 0.75) {
        return {
            levelLabel: '极强信号',
            hintText: '探测信号极强 · 随时可能有所收获',
            colorHex: '#FDE047',
        };
    }
    if (effectiveChance >= 0.55) {
        return {
            levelLabel: '信号增强',
            hintText: '探测信号增强 · 距离发现越来越近',
            colorHex: '#6EE7B7',
        };
    }
    if (effectiveChance >= 0.35) {
        return {
            levelLabel: '稳定信号',
            hintText: '探测信号稳定 · 附近存在该材料踪迹',
            colorHex: '#7DD3FC',
        };
    }
    return {
        levelLabel: '微弱信号',
        hintText: '探测信号微弱 · 持续探索有望发现',
        colorHex: '#94A3B8',
    };
}

export function getRecipesByBuilding(buildingId: 'research_lab' | 'supply_workshop'): CraftRecipeDef[] {
    return V2_CRAFT_RECIPES.filter((r) => r.buildingId === buildingId);
}

export function getAdRule(scene: AdScene): AdRuleDef | undefined {
    return V2_AD_RULES[scene];
}

export function getMaterialDef(materialId: string): MaterialDef | undefined {
    return V2_MATERIALS.find((m) => m.id === materialId);
}

export function getCommonMaterials(): MaterialDef[] {
    return V2_MATERIALS.filter((m) => m.enabled && m.quality === 'common');
}

const SCENE_ORDER: SceneId[] = [
    'star_mine',
    'cyber_city',
    'deep_lab',
    'star_fortress',
    'luminous_nebula',
    'binary_corridor',
    'pulsar_abyss',
    'lost_ruins',
    'event_horizon',
    'genesis_singularity',
];

interface DailyDropSchedule {
    dayKey: string;
    levelToMats: Map<number, MaterialDef[]>;
    matToLevels: Map<string, number[]>;
}

const dailyDropCache = new Map<string, DailyDropSchedule>();

function hashString32(str: string): number {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function createSeededRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pickUniqueOffset(pool: number[], used: Set<number>, rng: () => number): number {
    const candidates = pool.filter((n) => !used.has(n));
    const chosen = candidates.length > 0
        ? candidates[Math.floor(rng() * candidates.length) % candidates.length]
        : pool[0];
    used.add(chosen);
    return chosen;
}

export function getShanghaiDayKey(date: Date = new Date()): string {
    return new Date(date.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function getDailyDropSchedule(dayKey?: string): DailyDropSchedule {
    const dk = dayKey || getShanghaiDayKey();
    const cached = dailyDropCache.get(dk);
    if (cached) return cached;

    const levelToMats = new Map<number, MaterialDef[]>();
    const matToLevels = new Map<string, number[]>();
    const byId = (a: MaterialDef, b: MaterialDef) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

    for (let scIdx = 0; scIdx < SCENE_ORDER.length; scIdx++) {
        const scId = SCENE_ORDER[scIdx];
        const startLv = scIdx * 20 + 1;
        const uncommonMats = V2_MATERIALS
            .filter((m) => m.enabled && !m.sourceAllCampaign && !m.sourceEndless && m.quality === 'uncommon' && m.sourceScenes.includes(scId))
            .sort(byId);
        const rareMats = V2_MATERIALS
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

        const used = new Set<number>();
        const earlyUncommonPool = scIdx === 0 ? [3, 4, 5, 6, 7, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9];
        const midRarePool = [6, 7, 8, 9, 10, 11, 12];
        const latePool = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
        const lateRarePool = [13, 14, 15, 16, 17, 18, 19, 20];

        const assignments: Array<{ mat: MaterialDef; offset: number }> = [];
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

    const schedule: DailyDropSchedule = { dayKey: dk, levelToMats, matToLevels };
    if (dailyDropCache.size >= 8) {
        const oldest = dailyDropCache.keys().next().value;
        if (oldest) dailyDropCache.delete(oldest);
    }
    dailyDropCache.set(dk, schedule);
    return schedule;
}

export function getMaterialDropLevels(materialId: string, dayKey?: string): number[] {
    const levels = getDailyDropSchedule(dayKey).matToLevels.get(materialId);
    return levels ? levels.slice() : [];
}

export function getLevelDropMaterials(level: number, dayKey?: string): MaterialDef[] {
    const mats = getDailyDropSchedule(dayKey).levelToMats.get(level);
    return mats ? mats.slice() : [];
}

export function getCampaignStaminaCost(levelNumber: number, clearCount = 0): number {
    const lv = Math.max(0, Math.floor(levelNumber || 0));
    if (lv === 0) return 0;
    if (lv % 10 === 0) {
        return lv % 20 === 0 ? 15 : 10;
    }
    const isFreeFirstClear = lv <= V2_STAMINA_RULES.freeMaxLevel && clearCount === 0;
    return isFreeFirstClear ? 0 : V2_STAMINA_RULES.levelCost;
}

export function getEndlessStaminaCost(tier?: string): number {
    if (tier === 'nightmare') return 12;
    if (tier === 'hard') return 10;
    if (tier === 'normal') return 8;
    return V2_STAMINA_RULES.levelCost;
}

export function getSceneClearRewards(
    sceneId: SceneId,
    levelNumber?: number
): { baseClearCores: number; firstClearBonusCores: number } {
    const idx = Math.max(0, SCENE_ORDER.indexOf(sceneId));
    const base = 28 + idx * 10;
    const first = 45 + idx * 15;
    if (levelNumber && levelNumber > 0 && levelNumber % 10 === 0) {
        const mult = levelNumber % 20 === 0 ? 5 : 3;
        return {
            baseClearCores: base * mult,
            firstClearBonusCores: first * 2,
        };
    }
    return {
        baseClearCores: base,
        firstClearBonusCores: first,
    };
}

export function getSceneTargetedMaterials(sceneId: SceneId, dayKey?: string): Array<{ level: number; material: MaterialDef }> {
    const idx = SCENE_ORDER.indexOf(sceneId);
    const startLv = idx >= 0 ? idx * 20 + 1 : 1;
    const endLv = startLv + 19;
    const out: Array<{ level: number; material: MaterialDef }> = [];
    for (let lv = startLv; lv <= endLv; lv++) {
        for (const m of getLevelDropMaterials(lv, dayKey)) {
            out.push({ level: lv, material: m });
        }
    }
    return out;
}

export function getBuildingDef(buildingId: string): BuildingDef | undefined {
    return V2_BUILDINGS.find((b) => b.id === buildingId);
}

export function normalizeQuality(quality: MaterialQuality): 'common' | 'uncommon' | 'rare' | 'legendary' {
    if (quality === 'epic' || quality === 'legendary') return 'legendary';
    if (quality === 'rare') return 'rare';
    if (quality === 'uncommon') return 'uncommon';
    return 'common';
}

export function getQualityLabel(quality: MaterialQuality): string {
    const norm = normalizeQuality(quality);
    const map: Record<'common' | 'uncommon' | 'rare' | 'legendary', string> = {
        common: '普通',
        uncommon: '精良',
        rare: '稀有',
        legendary: '传说',
    };
    return map[norm];
}

export function getQualityColor(quality: MaterialQuality): string {
    const norm = normalizeQuality(quality);
    const map: Record<'common' | 'uncommon' | 'rare' | 'legendary', string> = {
        common: '#94A3B8',
        uncommon: '#34D399',
        rare: '#C084FC',
        legendary: '#FACC15',
    };
    return map[norm];
}

export function getPropDisplayName(propId: string): string {
    const map: Record<string, string> = {
        undo: '回溯单元',
        shuffle: '重排信标',
        extra_slot: '扩容坞位',
        magnet: '磁吸核心',
    };
    return map[propId] || propId;
}

export function getItemDisplayName(itemType: ItemType, itemId: string): string {
    if (itemType === 'material') return getMaterialDef(itemId)?.name || itemId;
    if (itemType === 'prop') return getPropDisplayName(itemId);
    if (itemType === 'stamina_pack') return (V2_STAMINA_PACKS as Record<string, StaminaPackDef>)[itemId]?.name || itemId;
    if (itemType === 'booster') return (V2_BOOSTERS as Record<string, BoosterDef>)[itemId]?.name || itemId;
    return itemId;
}
