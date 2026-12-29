import type { SceneId } from './GameTypes';

export const GAME_NAME = '星河奇兵';
export const CURRENCY_NAME = '晶核';

export type MaterialCategory = 'energy' | 'mechanical' | 'crystal' | 'relic';
export type MaterialQuality = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type ItemType = 'material' | 'prop' | 'booster' | 'stamina_pack';
export type PropId = 'undo' | 'shuffle' | 'extra_slot' | 'magnet';
export type BoosterId = 'booster_overclock' | 'booster_build_speedup';
export type StaminaPackId = 'stamina_pack_small' | 'stamina_pack_medium';
export type BuildingId =
    | 'energy_core'
    | 'research_lab'
    | 'supply_workshop'
    | 'comms_tower'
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
    sourceEndless?: boolean;
    pityCurve: number[];
    enabled: boolean;
}

export interface BuildingLevelDef {
    level: number;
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

export let V2_CONFIG_VERSION = '2.0.0-phase1';

export let V2_STAMINA_RULES: StaminaRules = {
    baseMax: 30,
    regenSeconds: 360,
    levelCost: 5,
    failRefund: 0,
    freeMaxLevel: 3,
};

export let V2_MATERIALS: MaterialDef[] = [
    {
        id: 'mat_energy_common',
        name: '基础能源电池',
        category: 'energy',
        quality: 'common',
        description: '从矿场能源电池阵列回收的基础供电单元。',
        dropLevels: [6, 8],
        sourceScenes: ['star_mine'],
        pityCurve: [0.55, 0.85, 1.0],
        enabled: true,
    },
    {
        id: 'mat_energy_uncommon',
        name: '核能胶囊',
        category: 'energy',
        quality: 'uncommon',
        description: '高密度储能胶囊，支撑中型建筑扩容与能源合成。',
        dropLevels: [20, 24, 35],
        sourceScenes: ['star_mine', 'cyber_city'],
        pityCurve: [0.35, 0.60, 0.85, 1.0],
        enabled: true,
    },
    {
        id: 'mat_energy_rare',
        name: '量子充能芯',
        category: 'energy',
        quality: 'rare',
        description: '深空实验室与要塞产出的稳定量子能芯。',
        dropLevels: [50, 68, 77],
        sourceScenes: ['deep_lab', 'star_fortress'],
        pityCurve: [0.20, 0.40, 0.65, 1.0],
        enabled: true,
    },
    {
        id: 'mat_mech_common',
        name: '合金齿轮组',
        category: 'mechanical',
        quality: 'common',
        description: '矿场机械装备拆解获得的高强度基础齿轮组件。',
        dropLevels: [5, 11, 15],
        sourceScenes: ['star_mine'],
        pityCurve: [0.55, 0.85, 1.0],
        enabled: true,
    },
    {
        id: 'mat_mech_uncommon',
        name: '精密伺服组件',
        category: 'mechanical',
        quality: 'uncommon',
        description: '用于升级精密加工设备与通讯伺服机构的组件。',
        dropLevels: [17, 29, 38],
        sourceScenes: ['star_mine', 'cyber_city'],
        pityCurve: [0.35, 0.60, 0.85, 1.0],
        enabled: true,
    },
    {
        id: 'mat_mech_rare',
        name: '智脑中枢元件',
        category: 'mechanical',
        quality: 'rare',
        description: '搭载高频逻辑阵列的高阶控制核心元件。',
        dropLevels: [52, 64, 80],
        sourceScenes: ['deep_lab', 'star_fortress'],
        pityCurve: [0.20, 0.40, 0.65, 1.0],
        enabled: true,
    },
    {
        id: 'mat_crystal_common',
        name: '粗制晶矿簇',
        category: 'crystal',
        quality: 'common',
        description: '星际矿场表层开采的原生态晶核矿簇。',
        dropLevels: [1, 10, 19],
        sourceScenes: ['star_mine'],
        pityCurve: [0.55, 0.85, 1.0],
        enabled: true,
    },
    {
        id: 'mat_crystal_uncommon',
        name: '星尘折射棱镜',
        category: 'crystal',
        quality: 'uncommon',
        description: '能折射高能星尘波段的优良晶质棱镜。',
        dropLevels: [25, 34, 47],
        sourceScenes: ['cyber_city', 'deep_lab'],
        pityCurve: [0.35, 0.60, 0.85, 1.0],
        enabled: true,
    },
    {
        id: 'mat_crystal_rare',
        name: '高纯量子魔方',
        category: 'crystal',
        quality: 'rare',
        description: '结构完美的稀有晶格立方体，用于高阶基地建设。',
        dropLevels: [60, 72, 73],
        sourceScenes: ['deep_lab', 'star_fortress'],
        pityCurve: [0.20, 0.40, 0.65, 1.0],
        enabled: true,
    },
    {
        id: 'mat_rift_shard',
        name: '裂隙星晶',
        category: 'relic',
        quality: 'epic',
        description: '无尽裂隙中析出的高能时空结晶，蕴含跃迁能量。',
        dropLevels: [],
        sourceScenes: [],
        sourceEndless: true,
        pityCurve: [0.40, 0.70, 1.0],
        enabled: true,
    },
    {
        id: 'mat_void_core',
        name: '虚空核心碎片',
        category: 'relic',
        quality: 'epic',
        description: '深渊裂隙遗留的奇点核心碎片，极难获取。',
        dropLevels: [],
        sourceScenes: [],
        sourceEndless: true,
        pityCurve: [0.40, 0.70, 1.0],
        enabled: true,
    },
    {
        id: 'mat_astral_essence',
        name: '星渊暗质',
        category: 'relic',
        quality: 'epic',
        description: '裂隙潮汐凝聚的罕见暗物质样本，可用于高阶委托。',
        dropLevels: [],
        sourceScenes: [],
        sourceEndless: true,
        pityCurve: [0.40, 0.70, 1.0],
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
            { level: 1, upgradeCores: 0, upgradeMaterials: [], staminaMax: 30, coresPerHour: 15, coresStorageCap: 180, staminaPackIntervalSeconds: 4 * 3600, staminaPackStorageCap: 2 },
            { level: 2, upgradeCores: 180, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_common', quantity: 2 }], staminaMax: 35, coresPerHour: 22, coresStorageCap: 264, staminaPackIntervalSeconds: 3.5 * 3600, staminaPackStorageCap: 2 },
            { level: 3, upgradeCores: 420, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 2 }, { itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 2 }], staminaMax: 40, coresPerHour: 30, coresStorageCap: 360, staminaPackIntervalSeconds: 3 * 3600, staminaPackStorageCap: 3 },
            { level: 4, upgradeCores: 780, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 3 }, { itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 3 }], staminaMax: 45, coresPerHour: 40, coresStorageCap: 480, staminaPackIntervalSeconds: 2.5 * 3600, staminaPackStorageCap: 3 },
            { level: 5, upgradeCores: 1280, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_rare', quantity: 2 }, { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 2 }], staminaMax: 50, coresPerHour: 52, coresStorageCap: 624, staminaPackIntervalSeconds: 2 * 3600, staminaPackStorageCap: 4 },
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
        description: '将低品质材料加工合成为更高品质材料，消化溢出库存。',
        levels: [
            { level: 1, upgradeCores: 120, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 2 }], queueSlots: 1, craftTimeMultiplier: 1.0 },
            { level: 2, upgradeCores: 260, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 3 }, { itemType: 'material', itemId: 'mat_mech_common', quantity: 2 }], queueSlots: 1, craftTimeMultiplier: 0.9 },
            { level: 3, upgradeCores: 520, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 2 }], queueSlots: 2, craftTimeMultiplier: 0.8 },
            { level: 4, upgradeCores: 920, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 3 }, { itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 3 }], queueSlots: 2, craftTimeMultiplier: 0.7 },
            { level: 5, upgradeCores: 1500, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_rare', quantity: 2 }, { itemType: 'material', itemId: 'mat_mech_rare', quantity: 2 }], queueSlots: 3, craftTimeMultiplier: 0.6 },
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
        description: '消耗多余晶核与基础材料，每日限量制造局内道具与超频模块。',
        levels: [
            { level: 1, upgradeCores: 160, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }], queueSlots: 1, craftTimeMultiplier: 1.0 },
            { level: 2, upgradeCores: 320, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 3 }, { itemType: 'material', itemId: 'mat_crystal_common', quantity: 3 }], queueSlots: 2, craftTimeMultiplier: 0.9 },
            { level: 3, upgradeCores: 600, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 2 }], queueSlots: 2, craftTimeMultiplier: 0.8 },
            { level: 4, upgradeCores: 1020, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 4 }, { itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 2 }], queueSlots: 3, craftTimeMultiplier: 0.7 },
            { level: 5, upgradeCores: 1600, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_rare', quantity: 2 }, { itemType: 'material', itemId: 'mat_energy_rare', quantity: 2 }], queueSlots: 3, craftTimeMultiplier: 0.6 },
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
            { level: 1, upgradeCores: 200, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 2 }, { itemType: 'material', itemId: 'mat_mech_common', quantity: 2 }], dailyMissionSlots: 3, missionRewardMultiplier: 1.0 },
            { level: 2, upgradeCores: 380, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 3 }, { itemType: 'material', itemId: 'mat_crystal_common', quantity: 3 }], dailyMissionSlots: 4, missionRewardMultiplier: 1.1 },
            { level: 3, upgradeCores: 680, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 2 }, { itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 2 }], dailyMissionSlots: 4, missionRewardMultiplier: 1.2 },
            { level: 4, upgradeCores: 1120, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 3 }, { itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 3 }], dailyMissionSlots: 5, missionRewardMultiplier: 1.3 },
            { level: 5, upgradeCores: 1750, upgradeMaterials: [{ itemType: 'material', itemId: 'mat_crystal_rare', quantity: 2 }, { itemType: 'material', itemId: 'mat_mech_rare', quantity: 2 }], dailyMissionSlots: 5, missionRewardMultiplier: 1.4 },
        ],
    },
];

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
        description: '本关搬运 3 倍极速、派空即释槽，结算晶核 +20%、材料掉率 +20%。',
        coreMultiplier: 1.2,
        dropRateBonus: 0.2,
        speedMultiplier: 3,
    },
    booster_build_speedup: {
        id: 'booster_build_speedup',
        name: '工坊加速卡',
        description: '立即缩短当前研究/合成队列 30 分钟等待时间。',
        buildSpeedupSeconds: 1800,
    },
};

export let V2_AD_RULES: Record<AdScene, AdRuleDef> = {
    stamina_refill: { scene: 'stamina_refill', dailyLimit: 5, cooldownSeconds: 120, staminaAmount: 15, description: '观看激励视频恢复 15 点能量' },
    prop_undo: { scene: 'prop_undo', dailyLimit: 5, cooldownSeconds: 30, propId: 'undo', description: '领取 1 个回溯道具' },
    prop_shuffle: { scene: 'prop_shuffle', dailyLimit: 5, cooldownSeconds: 30, propId: 'shuffle', description: '领取 1 个重排道具' },
    prop_extra_slot: { scene: 'prop_extra_slot', dailyLimit: 5, cooldownSeconds: 30, propId: 'extra_slot', description: '领取 1 个加槽道具' },
    prop_magnet: { scene: 'prop_magnet', dailyLimit: 5, cooldownSeconds: 30, propId: 'magnet', description: '领取 1 个磁吸道具' },
    booster_overclock: { scene: 'booster_overclock', dailyLimit: 5, cooldownSeconds: 30, boosterId: 'booster_overclock', description: '领取 1 个超频模块（或局内立即开启超频）' },
    revive_clear: { scene: 'revive_clear', dailyLimit: 10, cooldownSeconds: 15, description: '局内续命清空槽位继续挑战' },
    unlock_scene: { scene: 'unlock_scene', dailyLimit: 2, cooldownSeconds: 60, description: '提前永久解锁指定星域' },
    unlock_level: { scene: 'unlock_level', dailyLimit: 5, cooldownSeconds: 30, description: '永久提前开放已解锁星域中的指定后续关卡' },
    endless_refresh: { scene: 'endless_refresh', dailyLimit: 5, cooldownSeconds: 30, description: '刷新未开始的无尽挑战组' },
};

export let V2_CRAFT_RECIPES: CraftRecipeDef[] = [
    { id: 'synth_energy_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成核能胶囊', output: { itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 1 }, costCores: 80, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },
    { id: 'synth_mech_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成精密伺服组件', output: { itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 1 }, costCores: 80, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },
    { id: 'synth_crystal_uncommon', buildingId: 'research_lab', minBuildingLevel: 1, name: '合成星尘折射棱镜', output: { itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 1 }, costCores: 80, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 3 }], durationSeconds: 1200, dailyLimit: 0 },
    { id: 'synth_energy_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成量子充能芯', output: { itemType: 'material', itemId: 'mat_energy_rare', quantity: 1 }, costCores: 220, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },
    { id: 'synth_mech_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成智脑中枢元件', output: { itemType: 'material', itemId: 'mat_mech_rare', quantity: 1 }, costCores: 220, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },
    { id: 'synth_crystal_rare', buildingId: 'research_lab', minBuildingLevel: 2, name: '合成高纯量子魔方', output: { itemType: 'material', itemId: 'mat_crystal_rare', quantity: 1 }, costCores: 220, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_uncommon', quantity: 3 }], durationSeconds: 2700, dailyLimit: 0 },
    { id: 'craft_prop_undo', buildingId: 'supply_workshop', minBuildingLevel: 1, name: '制造回溯单元', output: { itemType: 'prop', itemId: 'undo', quantity: 1 }, costCores: 90, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 1 }], durationSeconds: 300, dailyLimit: 2 },
    { id: 'craft_prop_shuffle', buildingId: 'supply_workshop', minBuildingLevel: 1, name: '制造重排信标', output: { itemType: 'prop', itemId: 'shuffle', quantity: 1 }, costCores: 110, costMaterials: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 1 }], durationSeconds: 300, dailyLimit: 2 },
    { id: 'craft_prop_magnet', buildingId: 'supply_workshop', minBuildingLevel: 1, name: '制造磁吸核心', output: { itemType: 'prop', itemId: 'magnet', quantity: 1 }, costCores: 140, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }], durationSeconds: 600, dailyLimit: 2 },
    { id: 'craft_prop_extra_slot', buildingId: 'supply_workshop', minBuildingLevel: 2, name: '制造扩容坞位', output: { itemType: 'prop', itemId: 'extra_slot', quantity: 1 }, costCores: 180, costMaterials: [{ itemType: 'material', itemId: 'mat_mech_uncommon', quantity: 1 }], durationSeconds: 600, dailyLimit: 2 },
    { id: 'craft_booster_overclock', buildingId: 'supply_workshop', minBuildingLevel: 1, name: '制造超频模块', output: { itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }, costCores: 120, costMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }, { itemType: 'material', itemId: 'mat_crystal_common', quantity: 1 }], durationSeconds: 600, dailyLimit: 2 },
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

export function getLevelDropMaterials(level: number): MaterialDef[] {
    return V2_MATERIALS.filter((m) => m.enabled && m.dropLevels.includes(level));
}

export function getBuildingDef(buildingId: string): BuildingDef | undefined {
    return V2_BUILDINGS.find((b) => b.id === buildingId);
}

export function getQualityLabel(quality: MaterialQuality): string {
    const map: Record<MaterialQuality, string> = {
        common: '普通',
        uncommon: '优秀',
        rare: '稀有',
        epic: '史诗',
        legendary: '传说',
    };
    return map[quality] || '普通';
}

export function getQualityColor(quality: MaterialQuality): string {
    const map: Record<MaterialQuality, string> = {
        common: '#94A3B8',
        uncommon: '#34D399',
        rare: '#38BDF8',
        epic: '#C084FC',
        legendary: '#FACC15',
    };
    return map[quality] || '#94A3B8';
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
