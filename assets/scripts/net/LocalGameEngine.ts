/**
 * 单机正式游戏状态机引擎（零 cc 依赖，与云函数 xhqb-api/engine.js 保持 100% 规则同构）
 * - 完整实现全部 14 个 ServiceAction
 * - 支持双备份容灾存档、单调时钟水位线防回拨、请求幂等去重、过期历史修剪
 * - 存档 Schema 与云端 players 集合一致，预留 meta.migratedToCloudAt 供二期上云迁移
 */
import { getSceneById, getSceneForLevel, SCENES, TOTAL_CAMPAIGN_LEVELS, ENDLESS_UNLOCK_LEVEL } from '../data/GameTypes';
import {
    BASE_SHIELD_CHARGE_PER_COMMON,
    BASE_SHIELD_MAX,
    BUILDING_SPEEDUP_CORES_PER_MINUTE,
    COMMON_POOL_PITY_CURVE,
    COMMON_POOL_PITY_KEY,
    ENDLESS_DAILY_FREE_REFRESHES,
    ENDLESS_MISSION_APPEAR_CURVE,
    getCommonMaterials,
    getItemInventoryCap,
    getItemOverflowCores,
    getLevelDropMaterials,
    ITEM_INVENTORY_CAPS,
    ITEM_OVERFLOW_CORES,
    MAX_DROP_CHANCE,
    SCENE_COMMON_BIAS,
    SPACE_EVENT_DURATION_SECONDS,
    SPACE_EVENT_TRIGGER_CURVE,
    SPACE_EVENT_UNLOCK_LEVEL,
    V2_AD_RULES,
    V2_BOOSTERS,
    V2_BUILDINGS,
    V2_CONFIG_VERSION,
    V2_CRAFT_RECIPES,
    V2_MATERIALS,
    V2_STAMINA_PACKS,
    V2_STAMINA_RULES,
    SCENE_MILESTONE_TIERS,
    getMotherMatrixPassives,
    getSceneMilestoneReward,
    type AdScene,
    type ItemType,
    type StaminaPackId,
} from '../data/V2Config';
import {
    createClientSaveId,
    ensureSaveMeta,
    LocalSaveStore,
    resolveEffectiveNow,
    STANDALONE_SCHEMA_VERSION,
} from './LocalSaveStore';
import type { ServiceAction, ServiceEnvelope } from './ServiceContract';

const INITIAL_CORES = 120;
const BASE_STAMINA_MAX = 30;
const STAMINA_REGEN_SECONDS = 480;
const LEVEL_STAMINA_COST = 5;
const FAIL_STAMINA_REFUND = 0;
const FREE_STAMINA_MAX_LEVEL = 3;
const MAX_OFFLINE_PROD_SECONDS = 12 * 3600;
const SPEEDUP_CORES_PER_MINUTE = 4;
const OVERCLOCK_CORE_MULTIPLIER = 1.0;
const OVERCLOCK_DROP_BONUS = 0.2;
const SCENE_UNLOCK_PREV_CLEARED = 20; // 与 GameTypes / 云函数 config.js 保持同值：前一星域全通才解锁

const ENDLESS_TIER_CONFIGS: Record<
    'normal' | 'hard' | 'nightmare',
    {
        tier: 'normal' | 'hard' | 'nightmare';
        label: string;
        gridSize: number;
        initialSlots: number;
        variants: Array<{ gridSize: number; initialSlots: number; weight: number }>;
        mysteryRatio: number;
        iceRatio: number;
        linkedPairs: number;
        rewardCores: number;
        staminaCost: number;
        normalPool: 'uncommon' | 'uncommon_or_rare' | 'rare';
        normalChance: number;
        specialChance: number;
    }
> = {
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
        iceRatio: 0.10,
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
        mysteryRatio: 0.30,
        iceRatio: 0.20,
        linkedPairs: 3,
        rewardCores: 280,
        staminaCost: 12,
        normalPool: 'rare',
        normalChance: 0.4,
        specialChance: 0.55,
    },
};

interface MissionTemplate {
    id: string;
    category: 'construction' | 'daily';
    tier: number;
    title: string;
    description: string;
    eventType:
        | 'clear_level'
        | 'build_or_upgrade'
        | 'earn_cores'
        | 'claim_base_prod'
        | 'collect_material'
        | 'craft_item'
        | 'endless_clear'
        | 'use_overclock';
    target: number;
    targetBuildingId?: string;
    targetBuildingLevel?: number;
    targetMaterialId?: string;
    targetQuality?: string;
    requiredMinClearedLevels?: number;
    requiredEndlessUnlocked?: boolean;
    requiredSceneId?: string;
    requiredBuildingId?: string;
    rewardCores: number;
    rewardItems?: Array<{ itemType: string; itemId: string; quantity: number }>;
    jumpTarget: Record<string, unknown>;
}

const CONSTRUCTION_MISSIONS: MissionTemplate[] = [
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

const DAILY_MISSION_POOL: MissionTemplate[] = [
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

const MATERIAL_MAP = new Map(V2_MATERIALS.map((m) => [m.id, m]));

function stableHash(str: string): number {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function getCutoffDayKey(date: Date, daysBack: number): string {
    return getDayKey(new Date(date.getTime() - daysBack * 86400 * 1000));
}

const MISSION_MAP = new Map<string, MissionTemplate>(
    [...CONSTRUCTION_MISSIONS, ...DAILY_MISSION_POOL].map((m) => [m.id, m])
);

const SCENE_PREV_MAP = new Map<string, string | null>(
    SCENES.map((sc, idx) => [sc.id, idx === 0 ? null : SCENES[idx - 1].id])
);

function getDayKey(date: Date): string {
    const shanghaiMs = date.getTime() + 8 * 3600 * 1000;
    const d = new Date(shanghaiMs);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function getNextMidnightShanghaiIso(date: Date): string {
    const shanghaiMs = date.getTime() + 8 * 3600 * 1000;
    const d = new Date(shanghaiMs);
    const nextUtcMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0) - 8 * 3600 * 1000;
    return new Date(nextUtcMs).toISOString();
}

function genId(prefix: string): string {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function getBuildingDef(buildingId: string) {
    return V2_BUILDINGS.find((b) => b.id === buildingId && b.enabled);
}

function getRecipeDef(recipeId: string) {
    return V2_CRAFT_RECIPES.find((r) => r.id === recipeId);
}

function getSceneRewards(
    sceneId: string,
    levelNumber?: number
): { baseClearCores: number; firstClearBonusCores: number } {
    const idx = Math.max(0, SCENES.findIndex((s) => s.id === sceneId));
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

function createInitialDoc(now: Date): any {
    const nowIso = now.toISOString();
    const nowMs = now.getTime();
    const clientSaveId = createClientSaveId(nowMs);
    const buildings: Record<string, any> = {};
    for (const cfg of V2_BUILDINGS) {
        if (!cfg.enabled) continue;
        buildings[cfg.id] = {
            level: cfg.initialLevel,
            status: cfg.initialLevel > 0 ? 'idle' : 'locked',
            upgradeEndAt: null,
            prodLastClaimAt: cfg.id === 'energy_core' ? nowIso : null,
            craftQueue: [],
            dailyCraft: { dayKey: getDayKey(now), counts: {} },
        };
    }
    return {
        meta: {
            schemaVersion: STANDALONE_SCHEMA_VERSION,
            clientSaveId,
            lastSeenTimeMs: nowMs,
            migratedToCloudAt: null,
        },
        user: {
            id: clientSaveId,
            nickName: '星河队长',
            avatarUrl: '',
        },
        account: {
            cores: INITIAL_CORES,
            stamina: BASE_STAMINA_MAX,
            staminaMax: BASE_STAMINA_MAX,
            staminaUpdatedAt: nowIso,
            currentLevel: 1,
            maxClearedLevel: 0,
            totalStars: 0,
            endlessBestWave: 0,
            endlessCurrentWave: 1,
            tutorialCompleted: false,
            trackedMissionId: null,
        },
        sceneUnlocks: {
            star_mine: { unlockMethod: 'progress', unlockedAt: nowIso },
        },
        levels: {},
        inventory: {},
        dropPities: {},
        buildings,
        missions: {},
        adQuotas: {},
        baseShield: { charge: 0 },
        sceneMilestones: {},
        spaceEvent: null,
        spaceEventMeta: {
            lastCheckedDayKey: '',
            lastTriggeredDayKey: '',
            consecutiveQuietDays: 0,
        },
        sessions: {},
        idempotency: {},
        createdAt: nowIso,
        updatedAt: nowIso,
    };
}

function ensureDocShape(rawDoc: any, now: Date): any {
    if (!rawDoc) return createInitialDoc(now);
    const nowIso = now.toISOString();
    const meta = ensureSaveMeta(rawDoc, now.getTime());
    rawDoc.user = rawDoc.user || { id: meta.clientSaveId, nickName: '星河队长', avatarUrl: '' };
    if (!rawDoc.user.id) rawDoc.user.id = meta.clientSaveId;
    rawDoc.account = rawDoc.account || createInitialDoc(now).account;
    rawDoc.sceneUnlocks = rawDoc.sceneUnlocks || { star_mine: { unlockMethod: 'progress', unlockedAt: nowIso } };
    if (!rawDoc.sceneUnlocks.star_mine) {
        rawDoc.sceneUnlocks.star_mine = { unlockMethod: 'progress', unlockedAt: nowIso };
    }
    rawDoc.levels = rawDoc.levels || {};
    rawDoc.inventory = rawDoc.inventory || {};
    rawDoc.dropPities = rawDoc.dropPities || {};
    rawDoc.buildings = rawDoc.buildings || {};
    rawDoc.missions = rawDoc.missions || {};
    rawDoc.adQuotas = rawDoc.adQuotas || {};
    rawDoc.baseShield = rawDoc.baseShield || { charge: 0 };
    rawDoc.sceneMilestones = rawDoc.sceneMilestones || {};
    if (rawDoc.spaceEvent === undefined) rawDoc.spaceEvent = null;
    rawDoc.spaceEventMeta = rawDoc.spaceEventMeta || {
        lastCheckedDayKey: '',
        lastTriggeredDayKey: '',
        consecutiveQuietDays: 0,
    };
    rawDoc.sessions = rawDoc.sessions || {};
    rawDoc.idempotency = rawDoc.idempotency || {};
    for (const cfg of V2_BUILDINGS) {
        if (!cfg.enabled) continue;
        if (!rawDoc.buildings[cfg.id]) {
            rawDoc.buildings[cfg.id] = {
                level: cfg.initialLevel,
                status: cfg.initialLevel > 0 ? 'idle' : 'locked',
                upgradeEndAt: null,
                prodLastClaimAt: cfg.id === 'energy_core' ? nowIso : null,
                craftQueue: [],
                dailyCraft: { dayKey: getDayKey(now), counts: {} },
            };
        }
    }
    return rawDoc;
}

class LocalEngineError extends Error {
    public readonly code: string;

    constructor(code: string, message: string) {
        super(message);
        this.code = code;
    }
}

export interface LocalGameEngineOptions {
    store?: LocalSaveStore;
    nowFn?: () => Date;
    rngFn?: () => number;
}

export class LocalGameEngine {
    private readonly store: LocalSaveStore;
    private readonly nowFn: () => Date;
    private readonly rngFn: () => number;
    private doc: any = null;

    constructor(options?: LocalGameEngineOptions) {
        this.store = options?.store ?? new LocalSaveStore();
        this.nowFn = options?.nowFn ?? (() => new Date());
        this.rngFn = options?.rngFn ?? Math.random;
    }

    public resetCache(): void {
        this.doc = null;
    }

    public getSnapshotDoc(): any {
        const now = this.loadAndResolveNow();
        return this.formatStatePayload(this.doc, now);
    }

    private loadAndResolveNow(): Date {
        const rawNow = this.nowFn();
        if (!this.doc) {
            const loaded = this.store.load();
            this.doc = ensureDocShape(loaded ? loaded.doc : null, rawNow);
        }
        return resolveEffectiveNow(this.doc, rawNow);
    }

    private persist(now: Date): void {
        this.doc.updatedAt = now.toISOString();
        this.store.save(this.doc, getDayKey(now));
    }

    private getInvKey(itemType: string, itemId: string): string {
        return `${itemType}:${itemId}`;
    }

    private getInvQty(doc: any, itemType: string, itemId: string): number {
        return Math.max(0, Number(doc.inventory[this.getInvKey(itemType, itemId)] || 0));
    }

    private addInvQty(doc: any, itemType: string, itemId: string, delta: number): number {
        const key = this.getInvKey(itemType, itemId);
        const next = this.getInvQty(doc, itemType, itemId) + delta;
        if (next < 0) {
            throw new LocalEngineError('INSUFFICIENT_ITEM', `Insufficient ${itemId}`);
        }
        doc.inventory[key] = next;
        return next;
    }

    private grantItemWithCap(
        doc: any,
        itemType: string,
        itemId: string,
        qty: number
    ): { grantedQty: number; overflowQty: number; convertedCores: number; newQty: number; cap: number | null } {
        const cur = this.getInvQty(doc, itemType, itemId);
        const cap = getItemInventoryCap(itemType as ItemType, itemId);
        if (cap === null) {
            const newQty = this.addInvQty(doc, itemType, itemId, qty);
            return { grantedQty: qty, overflowQty: 0, convertedCores: 0, newQty, cap: null };
        }
        const room = Math.max(0, cap - cur);
        const grantedQty = Math.min(qty, room);
        const overflowQty = qty - grantedQty;
        const newQty = grantedQty > 0 ? this.addInvQty(doc, itemType, itemId, grantedQty) : cur;
        const convertedCores = overflowQty > 0 ? overflowQty * getItemOverflowCores(itemType as ItemType, itemId) : 0;
        if (convertedCores > 0) {
            doc.account.cores += convertedCores;
        }
        return { grantedQty, overflowQty, convertedCores, newQty, cap };
    }

    private getQueuedOutputQty(doc: any, itemType: string, itemId: string): number {
        let total = 0;
        for (const bid of ['research_lab', 'supply_workshop']) {
            const q = doc.buildings?.[bid]?.craftQueue;
            if (!Array.isArray(q)) continue;
            for (const entry of q) {
                if (entry?.output?.itemType === itemType && entry?.output?.itemId === itemId) {
                    total += Number(entry.output.quantity) || 0;
                }
            }
        }
        return total;
    }

    private syncStamina(doc: any, now: Date): number {
        const acc = doc.account;
        const regenSec = Math.max(1, V2_STAMINA_RULES.regenSeconds || STAMINA_REGEN_SECONDS);
        if (acc.stamina >= acc.staminaMax) {
            acc.staminaUpdatedAt = now.toISOString();
            return 0;
        }
        const updatedMs = Date.parse(acc.staminaUpdatedAt || now.toISOString());
        const elapsedSec = Math.floor((now.getTime() - updatedMs) / 1000);
        if (elapsedSec <= 0) {
            if (elapsedSec < -60) acc.staminaUpdatedAt = now.toISOString();
            return regenSec;
        }
        const gained = Math.floor(elapsedSec / regenSec);
        if (gained <= 0) {
            return regenSec - elapsedSec;
        }
        acc.stamina = Math.min(acc.staminaMax, acc.stamina + gained);
        if (acc.stamina >= acc.staminaMax) {
            acc.staminaUpdatedAt = now.toISOString();
            return 0;
        }
        const rem = elapsedSec % regenSec;
        acc.staminaUpdatedAt = new Date(updatedMs + gained * regenSec * 1000).toISOString();
        return regenSec - rem;
    }

    private getTotalClearedLevels(doc: any): number {
        let count = 0;
        for (const key of Object.keys(doc.levels)) {
            if ((doc.levels[key]?.bestStars || 0) > 0) count += 1;
        }
        return count;
    }

    private getSceneClearedCount(doc: any, sceneId: string): number {
        const sc = SCENES.find((s) => s.id === sceneId);
        if (!sc) return 0;
        let count = 0;
        for (let lv = sc.startLevel; lv <= sc.endLevel; lv++) {
            if ((doc.levels[String(lv)]?.bestStars || 0) > 0) count += 1;
        }
        return count;
    }

    private isSceneUnlocked(doc: any, sceneId: string): boolean {
        if (!SCENES.some((s) => s.id === sceneId)) return false;
        const prevSceneId = SCENE_PREV_MAP.get(sceneId) ?? null;
        if (!prevSceneId) return true;
        if (doc.sceneUnlocks[sceneId]) return true;
        return this.getSceneClearedCount(doc, prevSceneId) >= SCENE_UNLOCK_PREV_CLEARED;
    }

    private areAllPriorLevelsInSceneCleared(doc: any, level: number): boolean {
        const sc = getSceneForLevel(level);
        for (let lv = sc.startLevel; lv < level; lv++) {
            if (((doc.levels[String(lv)]?.bestStars) || 0) <= 0) return false;
        }
        return true;
    }

    private isLevelUnlocked(doc: any, level: number): boolean {
        if (level < 1 || level > TOTAL_CAMPAIGN_LEVELS) return false;
        const sc = getSceneForLevel(level);
        if (!this.isSceneUnlocked(doc, sc.id)) return false;
        if (level === sc.startLevel) return true;
        const cur = doc.levels[String(level)];
        if (Boolean(cur?.adUnlocked || (cur?.bestStars || 0) > 0)) return true;
        return this.areAllPriorLevelsInSceneCleared(doc, level);
    }

    private computeMainlineLevel(doc: any): number {
        for (let lv = 1; lv <= TOTAL_CAMPAIGN_LEVELS; lv++) {
            const sc = getSceneForLevel(lv);
            if (
                this.isSceneUnlocked(doc, sc.id)
                && this.areAllPriorLevelsInSceneCleared(doc, lv)
                && ((doc.levels[String(lv)]?.bestStars) || 0) <= 0
            ) {
                return lv;
            }
        }
        for (let lv = 1; lv <= TOTAL_CAMPAIGN_LEVELS; lv++) {
            if (this.isLevelUnlocked(doc, lv) && ((doc.levels[String(lv)]?.bestStars) || 0) <= 0) {
                return lv;
            }
        }
        return this.getTotalClearedLevels(doc) >= TOTAL_CAMPAIGN_LEVELS ? TOTAL_CAMPAIGN_LEVELS : 1;
    }

    private ensureDailyOverclockGift(doc: any, now: Date): boolean {
        const dk = getDayKey(now);
        if (doc.account.dailyOverclockGiftDayKey === dk) return false;
        doc.account.dailyOverclockGiftDayKey = dk;
        const g = this.grantItemWithCap(doc, 'booster', 'booster_overclock', 1);
        doc.account.dailyOverclockGift = {
            dayKey: dk,
            grantedQty: g.grantedQty,
            overflowConvertedCores: g.convertedCores,
        };
        return true;
    }

    private completeBuildingUpgrade(doc: any, buildingId: string, now: Date): string[] {
        const cfg = getBuildingDef(buildingId);
        const st = doc.buildings[buildingId];
        if (!cfg || !st) return [];
        const targetLv = Math.min(cfg.maxLevel, Number(st.upgradeTargetLevel) || (st.level + 1));
        const nextCfg = cfg.levels.find((l) => l.level === targetLv);
        st.level = targetLv;
        st.status = 'idle';
        st.upgradeTargetLevel = null;
        st.upgradeStartedAt = null;
        st.upgradeFinishAt = null;
        st.upgradeEndAt = null;
        if (buildingId === 'energy_core') {
            if (nextCfg?.staminaMax) doc.account.staminaMax = nextCfg.staminaMax;
            if (!st.prodLastClaimAt) st.prodLastClaimAt = now.toISOString();
        }
        this.ensureMissions(doc, now);
        return this.advanceMissions(
            doc,
            { type: 'build_or_upgrade', buildingId, buildingLevel: targetLv },
            now
        );
    }

    private syncBuildingUpgrades(doc: any, now: Date): boolean {
        let changed = false;
        const nowMs = now.getTime();
        for (const cfg of V2_BUILDINGS) {
            if (!cfg.enabled) continue;
            const st = doc.buildings[cfg.id];
            if (!st) continue;
            const finIso = st.upgradeFinishAt || st.upgradeEndAt;
            if (st.status === 'upgrading' && finIso && Date.parse(finIso) <= nowMs) {
                this.completeBuildingUpgrade(doc, cfg.id, now);
                changed = true;
            }
        }
        return changed;
    }

    private syncBuildingUnlocks(doc: any): void {
        const cleared = this.getTotalClearedLevels(doc);
        for (const cfg of V2_BUILDINGS) {
            if (!cfg.enabled) continue;
            const st = doc.buildings[cfg.id];
            if (st && st.level === 0 && st.status === 'locked' && cleared >= cfg.unlockMinClearedLevels) {
                st.status = 'idle';
            }
        }
    }

    private isBuildingDamagedByEvent(doc: any, buildingId: string): boolean {
        const ev = doc.spaceEvent;
        return Boolean(
            ev && ev.status === 'active' && !ev.shieldIntercepted && ev.type === 'meteor_storm' && ev.targetBuildingId === buildingId
        );
    }

    private isSceneBlockadedByEvent(doc: any, sceneId: string): boolean {
        const ev = doc.spaceEvent;
        return Boolean(
            ev && ev.status === 'active' && !ev.shieldIntercepted && ev.type === 'alien_blockade' && ev.targetSceneId === sceneId
        );
    }

    private syncSpaceEvent(doc: any, now: Date): any {
        if (doc.spaceEvent) {
            const expMs = Date.parse(doc.spaceEvent.expiresAt || '');
            if (!Number.isFinite(expMs) || now.getTime() >= expMs) {
                // 过期自动结束；海盗劫掠扣押的普通材料已预先扣除，过期后正式损失
                doc.spaceEvent = null;
            } else {
                return doc.spaceEvent;
            }
        }
        if ((doc.account?.maxClearedLevel || 0) < SPACE_EVENT_UNLOCK_LEVEL) {
            return null;
        }
        const dayKey = getDayKey(now);
        const meta = doc.spaceEventMeta || (doc.spaceEventMeta = {
            lastCheckedDayKey: '',
            lastTriggeredDayKey: '',
            consecutiveQuietDays: 0,
        });
        if (meta.lastCheckedDayKey === dayKey) {
            return null;
        }
        meta.lastCheckedDayKey = dayKey;

        const curve = SPACE_EVENT_TRIGGER_CURVE.length > 0 ? SPACE_EVENT_TRIGGER_CURVE : [0.5, 0.8, 0.9];
        const quietDays = Math.max(0, Number(meta.consecutiveQuietDays) || 0);
        const prob = Math.min(MAX_DROP_CHANCE, curve[Math.min(quietDays, curve.length - 1)]);
        if (this.rngFn() >= prob) {
            meta.consecutiveQuietDays = quietDays + 1;
            return null;
        }
        meta.consecutiveQuietDays = 0;
        meta.lastTriggeredDayKey = dayKey;

        const commonMats = getCommonMaterials();
        const builtBuildings = V2_BUILDINGS.filter((b) => b.enabled && b.id !== 'mother_matrix' && (doc.buildings[b.id]?.level || 0) >= 1);
        const unlockedSceneList = SCENES.filter((sc) => this.isSceneUnlocked(doc, sc.id));
        const totalCommonQty = commonMats.reduce((s, m) => s + this.getInvQty(doc, 'material', m.id), 0);

        const eligible: Array<'meteor_storm' | 'alien_blockade' | 'pirate_raid'> = [];
        if (builtBuildings.length > 0) eligible.push('meteor_storm');
        if (unlockedSceneList.length >= 2) eligible.push('alien_blockade');
        if (totalCommonQty >= 3) eligible.push('pirate_raid');
        if (eligible.length === 0) return null;

        const evType = eligible[Math.floor(this.rngFn() * eligible.length) % eligible.length];
        const createdAt = now.toISOString();
        const expiresAt = new Date(now.getTime() + SPACE_EVENT_DURATION_SECONDS * 1000).toISOString();
        const evId = genId('ev');

        doc.baseShield = doc.baseShield || { charge: 0 };
        if ((doc.baseShield.charge || 0) >= BASE_SHIELD_MAX) {
            doc.baseShield.charge = 0;
            doc.spaceEvent = {
                id: evId,
                type: evType,
                status: 'shield_intercepted',
                dayKey,
                title: '护盾拦截捷报',
                description: '基地防御护盾成功拦下深空危机，所有设施与物资安然无恙！',
                effectText: '全额拦截 · 可免费回收残骸战利品',
                createdAt,
                expiresAt,
                seizedMaterials: [],
                repairCostCores: 0,
                repairCostMaterials: [],
                rewardPreview: { cores: 60, rewardText: '随机精良材料 ×1 + 60 晶核' },
                shieldIntercepted: true,
            };
            return doc.spaceEvent;
        }

        if (evType === 'meteor_storm') {
            const target = builtBuildings[Math.floor(this.rngFn() * builtBuildings.length) % builtBuildings.length];
            const themeMatMap: Record<string, string> = {
                energy_core: 'mat_energy_common',
                research_lab: 'mat_crystal_common',
                supply_workshop: 'mat_mech_common',
                comms_tower: 'mat_circuit_common',
            };
            const effectMap: Record<string, string> = {
                energy_core: '离线晶核产速暂降至 50%',
                research_lab: '新排程合成耗时增加 30%',
                supply_workshop: '新排程制造耗时增加 30%',
                comms_tower: '每日委托晶核加成暂回 1.0×',
            };
            const matId = themeMatMap[target.id] || 'mat_mech_common';
            doc.spaceEvent = {
                id: evId,
                type: 'meteor_storm',
                status: 'active',
                dayKey,
                title: '陨石磁暴来袭',
                description: `高能陨石磁暴波及了【${target.name}】，需要紧急抢修！`,
                effectText: effectMap[target.id] || '建筑运转效率受损',
                createdAt,
                expiresAt,
                targetBuildingId: target.id,
                seizedMaterials: [],
                repairCostCores: 100,
                repairCostMaterials: [{ itemType: 'material', itemId: matId, quantity: 3 }],
                rewardPreview: { cores: 40, rewardText: '随机精良材料 ×1 + 40 晶核' },
                shieldIntercepted: false,
            };
            return doc.spaceEvent;
        }

        if (evType === 'alien_blockade') {
            const highestIdx = Math.max(...unlockedSceneList.map((s) => s.index));
            const nonFrontier = unlockedSceneList.filter((s) => s.index < highestIdx);
            const targetScene = nonFrontier[Math.floor(this.rngFn() * nonFrontier.length) % nonFrontier.length];
            const pool = commonMats.slice();
            const picked: string[] = [];
            while (picked.length < 2 && pool.length > 0) {
                const i = Math.floor(this.rngFn() * pool.length) % pool.length;
                picked.push(pool.splice(i, 1)[0].id);
            }
            doc.spaceEvent = {
                id: evId,
                type: 'alien_blockade',
                status: 'active',
                dayKey,
                title: '外星舰队封锁',
                description: `未知舰队封锁了【${targetScene.name}】航道，24 小时内暂不可抵达。`,
                effectText: `【${targetScene.name}】航道受阻（主线最新星域不受影响）`,
                createdAt,
                expiresAt,
                targetSceneId: targetScene.id,
                seizedMaterials: [],
                repairCostCores: 180,
                repairCostMaterials: picked.map((id) => ({ itemType: 'material', itemId: id, quantity: 2 })),
                rewardPreview: { cores: 60, rewardText: '精良/稀有材料 ×1 + 60 晶核' },
                shieldIntercepted: false,
            };
            return doc.spaceEvent;
        }

        // pirate_raid：临时扣押持有最多的 2~3 个普通材料（绝不碰精良/稀有/传说/道具/能量包）
        const seizeTarget = Math.min(totalCommonQty, this.rngFn() < 0.5 ? 2 : 3);
        const stockList = commonMats
            .map((m) => ({ id: m.id, qty: this.getInvQty(doc, 'material', m.id) }))
            .filter((x) => x.qty > 0)
            .sort((a, b) => b.qty - a.qty);
        let remain = seizeTarget;
        const seizedMap = new Map<string, number>();
        for (const entry of stockList) {
            if (remain <= 0) break;
            const take = Math.min(entry.qty, remain);
            if (take > 0) {
                this.addInvQty(doc, 'material', entry.id, -take);
                seizedMap.set(entry.id, (seizedMap.get(entry.id) || 0) + take);
                remain -= take;
            }
        }
        const seizedMaterials = Array.from(seizedMap.entries()).map(([itemId, quantity]) => ({
            itemType: 'material',
            itemId,
            quantity,
        }));
        const otherWithStock = commonMats.find((m) => !seizedMap.has(m.id) && this.getInvQty(doc, 'material', m.id) >= 1);
        const repairCostCores = otherWithStock ? 120 : 150;
        const repairCostMaterials = otherWithStock
            ? [{ itemType: 'material', itemId: otherWithStock.id, quantity: 1 }]
            : [];
        doc.spaceEvent = {
            id: evId,
            type: 'pirate_raid',
            status: 'active',
            dayKey,
            title: '星际海盗劫掠',
            description: '海盗突袭并劫持了一批基础材料，24 小时内未追回将永久丢失！',
            effectText: `被劫 ${seizeTarget} 个普通材料（稀有/传说与能量包安全）`,
            createdAt,
            expiresAt,
            seizedMaterials,
            repairCostCores,
            repairCostMaterials,
            rewardPreview: { cores: 0, rewardText: '全额追回被劫材料 + 随机精良材料 ×1' },
            shieldIntercepted: false,
        };
        return doc.spaceEvent;
    }

    private formatSpaceEventPayload(doc: any, now: Date): any {
        const ev = this.syncSpaceEvent(doc, now);
        if (!ev) return null;
        const remainingSeconds = Math.max(0, Math.floor((Date.parse(ev.expiresAt) - now.getTime()) / 1000));
        return { ...ev, remainingSeconds };
    }

    private computeEnergyCorePendingYield(bState: any, now: Date, damaged = false) {
        const cfg = getBuildingDef('energy_core');
        const lvlCfg = cfg?.levels.find((l) => l.level === Math.max(1, bState.level));
        if (!lvlCfg || !bState.prodLastClaimAt) {
            return { pendingCores: 0, pendingStaminaPacks: 0, elapsedSeconds: 0, capped: false };
        }
        const rawElapsed = Math.floor((now.getTime() - Date.parse(bState.prodLastClaimAt)) / 1000);
        if (rawElapsed <= 0) {
            return { pendingCores: 0, pendingStaminaPacks: 0, elapsedSeconds: 0, capped: false };
        }
        const elapsedSeconds = Math.min(rawElapsed, MAX_OFFLINE_PROD_SECONDS);
        const capped = rawElapsed >= MAX_OFFLINE_PROD_SECONDS;
        const coresPerHour = lvlCfg.coresPerHour || 15;
        const coresCap = lvlCfg.coresStorageCap || 180;
        const packInterval = lvlCfg.staminaPackIntervalSeconds ?? 0;
        const packCap = lvlCfg.staminaPackStorageCap ?? 0;
        const pendingStaminaPacks =
            packInterval > 0 && packCap > 0
                ? Math.min(packCap, Math.floor(elapsedSeconds / packInterval))
                : 0;
        const rawCores = Math.min(coresCap, Math.floor((elapsedSeconds / 3600) * coresPerHour));
        return {
            pendingCores: damaged ? Math.floor(rawCores * 0.5) : rawCores,
            pendingStaminaPacks,
            elapsedSeconds,
            capped,
        };
    }

    private getMissionKey(missionId: string, periodKey: string): string {
        return `${periodKey}::${missionId}`;
    }

    private ensureMissions(doc: any, now: Date): void {
        const dk = getDayKey(now);
        const cutoffDk = getCutoffDayKey(now, 3);
        const cleared = this.getTotalClearedLevels(doc);

        for (const [k, m] of Object.entries(doc.missions) as Array<[string, any]>) {
            if (m && m.category === 'daily' && m.periodKey && m.periodKey !== dk && m.periodKey < cutoffDk) {
                delete doc.missions[k];
            }
        }
        doc.dailyBonuses = doc.dailyBonuses || {};
        for (const key of Object.keys(doc.dailyBonuses)) {
            if (key !== dk && key < cutoffDk) {
                delete doc.dailyBonuses[key];
            }
        }

        for (const tmpl of CONSTRUCTION_MISSIONS) {
            const k = this.getMissionKey(tmpl.id, 'permanent');
            if (doc.missions[k]) continue;
            let progress = 0;
            if (tmpl.eventType === 'clear_level') {
                progress = Math.min(tmpl.target, cleared);
            } else if (tmpl.eventType === 'build_or_upgrade' && tmpl.targetBuildingId) {
                progress = Math.min(tmpl.target, doc.buildings[tmpl.targetBuildingId]?.level || 0);
            }
            doc.missions[k] = {
                missionId: tmpl.id,
                periodKey: 'permanent',
                category: tmpl.category,
                progress,
                target: tmpl.target,
                status: progress >= tmpl.target ? 'claimable' : 'active',
            };
        }

        const commsLevel = doc.buildings.comms_tower?.level || 0;
        const commsCfg = getBuildingDef('comms_tower');
        const dailySlots = commsCfg?.levels.find((l) => l.level === commsLevel)?.dailyMissionSlots || 3;

        const existingDaily = Object.values(doc.missions).filter(
            (m: any) => m.category === 'daily' && m.periodKey === dk
        ) as any[];
        if (existingDaily.length >= dailySlots) return;

        const existingIds = new Set(existingDaily.map((m) => m.missionId));
        const usedTypes = new Set(
            existingDaily.map((m) => MISSION_MAP.get(m.missionId)?.eventType).filter(Boolean)
        );
        const seedBase = `${doc.user?.id || 'local'}:${dk}`;
        const reachable = DAILY_MISSION_POOL.filter((m) => {
            if (existingIds.has(m.id)) return false;
            if (m.requiredMinClearedLevels !== undefined && cleared < m.requiredMinClearedLevels) return false;
            if (m.requiredEndlessUnlocked && this.getSceneClearedCount(doc, 'star_mine') < ENDLESS_UNLOCK_LEVEL) return false;
            if (m.requiredSceneId && !this.isSceneUnlocked(doc, m.requiredSceneId)) return false;
            if (m.requiredBuildingId && (doc.buildings[m.requiredBuildingId]?.level || 0) < 1) return false;
            return true;
        }).sort((a, b) => {
            const diff = (b.tier || 1) - (a.tier || 1);
            if (diff !== 0) return diff;
            return stableHash(`${seedBase}:${a.id}`) - stableHash(`${seedBase}:${b.id}`);
        });

        const need = dailySlots - existingDaily.length;
        const picked: MissionTemplate[] = [];
        const pickedIds = new Set<string>();
        for (const tmpl of reachable) {
            if (picked.length >= need) break;
            if (usedTypes.has(tmpl.eventType)) continue;
            picked.push(tmpl);
            pickedIds.add(tmpl.id);
            usedTypes.add(tmpl.eventType);
        }
        for (const tmpl of reachable) {
            if (picked.length >= need) break;
            if (pickedIds.has(tmpl.id)) continue;
            picked.push(tmpl);
            pickedIds.add(tmpl.id);
        }

        for (const tmpl of picked) {
            const k = this.getMissionKey(tmpl.id, dk);
            doc.missions[k] = {
                missionId: tmpl.id,
                periodKey: dk,
                category: tmpl.category,
                progress: 0,
                target: tmpl.target,
                status: 'active',
            };
        }
    }

    private computeDailyBonusState(doc: any, now: Date): any {
        const dk = getDayKey(now);
        const todayDaily = (Object.values(doc.missions) as any[]).filter(
            (m) => m.category === 'daily' && m.periodKey === dk
        );
        const total = todayDaily.length;
        const completed = todayDaily.filter((m) => m.status === 'claimable' || m.status === 'claimed').length;
        let maxSceneIdx = 0;
        for (const sc of SCENES) {
            if (this.isSceneUnlocked(doc, sc.id) && sc.index > maxSceneIdx) {
                maxSceneIdx = sc.index;
            }
        }
        let tierDef = DAILY_BONUS_TIERS[0];
        for (const t of DAILY_BONUS_TIERS) {
            if (maxSceneIdx >= t.minSceneIndex) tierDef = t;
        }
        const rewardItems = tierDef.fixedItems.map((it) => ({ ...it }));
        if (tierDef.randomPool.length > 0) {
            const idx = stableHash(`${doc.user?.id || 'local'}:${dk}:bonus`) % tierDef.randomPool.length;
            const raw = tierDef.randomPool[idx];
            const sep = raw.indexOf(':');
            if (sep > 0) {
                rewardItems.push({ itemType: raw.slice(0, sep), itemId: raw.slice(sep + 1), quantity: 1 });
            }
        }
        const claimed = Boolean(doc.dailyBonuses && doc.dailyBonuses[dk]?.claimed);
        const status = claimed ? 'claimed' : (total > 0 && completed >= total ? 'claimable' : 'active');
        return { dayKey: dk, tier: tierDef.tier, completed, total, status, rewardCores: tierDef.rewardCores, rewardItems };
    }

    private advanceMissions(
        doc: any,
        event: {
            type: MissionTemplate['eventType'];
            amount?: number;
            materialId?: string;
            buildingId?: string;
            buildingLevel?: number;
        },
        now: Date
    ): string[] {
        const dk = getDayKey(now);
        const delta = event.amount === undefined ? 1 : event.amount;
        const newlyClaimable: string[] = [];

        for (const m of Object.values(doc.missions) as any[]) {
            if (m.status !== 'active') continue;
            if (m.periodKey !== 'permanent' && m.periodKey !== dk) continue;
            const tmpl = MISSION_MAP.get(m.missionId);
            if (!tmpl || tmpl.eventType !== event.type) continue;

            let nextProgress = m.progress;
            if (event.type === 'collect_material') {
                if (tmpl.targetMaterialId && tmpl.targetMaterialId !== event.materialId) continue;
                if (tmpl.targetQuality) {
                    const matDef = event.materialId ? MATERIAL_MAP.get(event.materialId) : undefined;
                    if (!matDef || matDef.quality !== tmpl.targetQuality) continue;
                }
                nextProgress = Math.min(m.target, m.progress + delta);
            } else if (event.type === 'build_or_upgrade') {
                if (tmpl.targetBuildingId && tmpl.targetBuildingId !== event.buildingId) continue;
                nextProgress = Math.min(m.target, Math.max(m.progress, event.buildingLevel || delta));
            } else {
                nextProgress = Math.min(m.target, m.progress + delta);
            }

            if (nextProgress === m.progress) continue;
            m.progress = nextProgress;
            if (m.progress >= m.target) {
                m.status = 'claimable';
                newlyClaimable.push(m.missionId);
            }
        }
        return newlyClaimable;
    }

    private getActiveEndlessTargetMaterials(doc: any, dayKey: string): string[] {
        const targets: string[] = [];
        for (const m of Object.values(doc.missions || {}) as any[]) {
            if (!m || m.category !== 'daily' || m.periodKey !== dayKey || m.status !== 'active') continue;
            const tmpl = MISSION_MAP.get(m.missionId);
            if (!tmpl || tmpl.eventType !== 'collect_material' || !tmpl.targetMaterialId) continue;
            const mat = MATERIAL_MAP.get(tmpl.targetMaterialId);
            if (mat && mat.sourceEndless && !targets.includes(mat.id)) {
                targets.push(mat.id);
            }
        }
        return targets;
    }

    private getActiveDailyMissionTargets(doc: any, dayKey: string): { materialIds: Set<string>; qualities: Set<string> } {
        const materialIds = new Set<string>();
        const qualities = new Set<string>();
        for (const m of Object.values(doc.missions || {}) as any[]) {
            if (!m || m.category !== 'daily' || m.periodKey !== dayKey || m.status !== 'active') continue;
            const tmpl = MISSION_MAP.get(m.missionId);
            if (!tmpl || tmpl.eventType !== 'collect_material') continue;
            if (tmpl.targetMaterialId) materialIds.add(tmpl.targetMaterialId);
            if (tmpl.targetQuality) qualities.add(tmpl.targetQuality);
        }
        return { materialIds, qualities };
    }

    private rollEndlessNodeStage(
        doc: any,
        slotIndex: number,
        tierKey: 'normal' | 'hard' | 'nightmare',
        dayKey: string,
        roundIndex: number,
        refreshCount: number,
        usedPatterns: Set<number>
    ): any {
        const cfg = ENDLESS_TIER_CONFIGS[tierKey] || ENDLESS_TIER_CONFIGS.normal;
        const LARGE_GALLERY_COUNT = 50;
        let patternLevel = 1 + (Math.floor(this.rngFn() * LARGE_GALLERY_COUNT) % LARGE_GALLERY_COUNT);
        let guard = 0;
        while (usedPatterns.has(patternLevel) && guard < 40) {
            patternLevel = 1 + (Math.floor(this.rngFn() * LARGE_GALLERY_COUNT) % LARGE_GALLERY_COUNT);
            guard += 1;
        }
        usedPatterns.add(patternLevel);

        const uncommonMats = V2_MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'uncommon');
        const rareMats = V2_MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'rare');
        const specialMats = V2_MATERIALS.filter((m) => m.enabled && m.sourceEndless);

        const normalPool = cfg.normalPool === 'rare'
            ? rareMats
            : cfg.normalPool === 'uncommon_or_rare'
                ? [...uncommonMats, ...rareMats]
                : uncommonMats;

        const drops: Array<{ materialId: string; baseChance: number; isSpecial: boolean }> = [];
        if (normalPool.length > 0) {
            const nMat = normalPool[Math.floor(this.rngFn() * normalPool.length) % normalPool.length];
            drops.push({ materialId: nMat.id, baseChance: cfg.normalChance, isSpecial: false });
        }
        if (specialMats.length > 0) {
            const sMat = specialMats[Math.floor(this.rngFn() * specialMats.length) % specialMats.length];
            drops.push({ materialId: sMat.id, baseChance: cfg.specialChance, isSpecial: true });
        }

        const nodeId = `${dayKey}_r${roundIndex}_f${refreshCount}_s${slotIndex}`;
        const variants = cfg.variants || [{ gridSize: cfg.gridSize, initialSlots: cfg.initialSlots, weight: 100 }];
        const totalWeight = variants.reduce((s, v) => s + v.weight, 0);
        let pickW = this.rngFn() * totalWeight;
        let chosen = variants[0];
        for (const v of variants) {
            pickW -= v.weight;
            if (pickW <= 0) {
                chosen = v;
                break;
            }
        }
        const safeLinkedPairs = chosen.initialSlots <= 3 ? 0 : cfg.linkedPairs;
        return {
            slotIndex,
            nodeId,
            patternLevel,
            seed: stableHash(`${doc.user?.id || 'local'}:${nodeId}:${patternLevel}`),
            tier: cfg.tier,
            gridSize: chosen.gridSize,
            initialSlots: chosen.initialSlots,
            mysteryRatio: cfg.mysteryRatio,
            iceRatio: cfg.iceRatio,
            linkedPairs: safeLinkedPairs,
            rewardCores: cfg.rewardCores,
            drops,
            cleared: false,
            clearedAt: null,
        };
    }

    private applyEndlessMissionTargetChance(doc: any, group: any, dayKey: string): void {
        const targets = this.getActiveEndlessTargetMaterials(doc, dayKey);
        if (targets.length === 0) return;
        const uncleared = (group.stages as any[]).filter((s) => !s.cleared);
        if (uncleared.length === 0) return;

        if (!doc.endlessMissionMiss || doc.endlessMissionMiss.dayKey !== dayKey) {
            doc.endlessMissionMiss = { dayKey, counts: {} };
        }
        const counts: Record<string, number> =
            doc.endlessMissionMiss.counts || (doc.endlessMissionMiss.counts = {});
        const curve =
            ENDLESS_MISSION_APPEAR_CURVE.length > 0
                ? ENDLESS_MISSION_APPEAR_CURVE
                : [0.35, 0.55, 0.72, 0.85, 0.9];
        const specialMats = V2_MATERIALS.filter((m) => m.enabled && m.sourceEndless);

        // 对每个进行中的任务目标材料仅判定一次，受 MAX_DROP_CHANCE (90%) 硬顶限制
        const selectedTargets = new Set<string>();
        const deniedTargets = new Set<string>();
        for (const matId of targets) {
            const miss = Math.max(0, Number(counts[matId] || 0));
            const p = Math.min(MAX_DROP_CHANCE, curve[Math.min(miss, curve.length - 1)]);
            if (this.rngFn() < p) {
                selectedTargets.add(matId);
                counts[matId] = 0;
            } else {
                deniedTargets.add(matId);
                counts[matId] = miss + 1;
            }
        }

        // 未命中的目标材料：替换掉自然随到的同 ID 掉落，保证总出现概率严格等于 p（最高 90%）
        if (deniedTargets.size > 0) {
            const fallbackPool = specialMats.filter(
                (m) => !deniedTargets.has(m.id) && !targets.includes(m.id)
            );
            const safePool =
                fallbackPool.length > 0
                    ? fallbackPool
                    : specialMats.filter((m) => !deniedTargets.has(m.id));
            if (safePool.length > 0) {
                for (const st of uncleared) {
                    const drops = st.drops || [];
                    for (let i = 0; i < drops.length; i++) {
                        const d = drops[i];
                        if (d.isSpecial && deniedTargets.has(d.materialId)) {
                            const repl =
                                safePool[Math.floor(this.rngFn() * safePool.length) % safePool.length];
                            drops[i] = { ...d, materialId: repl.id };
                        }
                    }
                }
            }
        }

        // 命中的目标材料：确保至少 1 个未通关节点包含它
        for (const matId of selectedTargets) {
            const already = uncleared.some((s) =>
                (s.drops || []).some((d: any) => d.materialId === matId)
            );
            if (already) continue;
            const candidates = uncleared.filter(
                (s) => !(s.drops || []).some((d: any) => d.isSpecial && selectedTargets.has(d.materialId))
            );
            const pool = candidates.length > 0 ? candidates : uncleared;
            const picked = pool[Math.floor(this.rngFn() * pool.length) % pool.length];
            const cfg =
                ENDLESS_TIER_CONFIGS[picked.tier as 'normal' | 'hard' | 'nightmare'] ||
                ENDLESS_TIER_CONFIGS.normal;
            const spIdx = (picked.drops || []).findIndex((d: any) => d.isSpecial);
            if (spIdx >= 0) {
                picked.drops[spIdx] = { materialId: matId, baseChance: cfg.specialChance, isSpecial: true };
            } else {
                picked.drops.push({ materialId: matId, baseChance: cfg.specialChance, isSpecial: true });
            }
        }
    }

    private generateFreshEndlessGroup(doc: any, dayKey: string, roundIndex: number): any {
        const restTiers: Array<'normal' | 'hard'> = ['hard', 'hard', 'normal', 'normal'];
        for (let i = restTiers.length - 1; i > 0; i--) {
            const j = Math.floor(this.rngFn() * (i + 1)) % (i + 1);
            const tmp = restTiers[i];
            restTiers[i] = restTiers[j];
            restTiers[j] = tmp;
        }
        const slotTiers: Array<'normal' | 'hard' | 'nightmare'> = ['nightmare', ...restTiers];
        const usedPatterns = new Set<number>();
        const stages = slotTiers.map((tierKey, idx) =>
            this.rollEndlessNodeStage(doc, idx, tierKey, dayKey, roundIndex, 0, usedPatterns)
        );
        const group = { dayKey, roundIndex, refreshCount: 0, stages };
        this.applyEndlessMissionTargetChance(doc, group, dayKey);
        return group;
    }

    private ensureEndlessGroup(doc: any, now: Date): any {
        const dk = getDayKey(now);
        if (
            !doc.endlessGroup ||
            doc.endlessGroup.dayKey !== dk ||
            !Array.isArray(doc.endlessGroup.stages) ||
            doc.endlessGroup.stages.length !== 5
        ) {
            doc.endlessGroup = this.generateFreshEndlessGroup(doc, dk, 1);
            return doc.endlessGroup;
        }
        return doc.endlessGroup;
    }

    private getEndlessFreeRefreshState(doc: any, now: Date): {
        dayKey: string;
        usedCount: number;
        limit: number;
        remaining: number;
    } {
        const dayKey = getDayKey(now);
        const limit = Math.max(0, Math.floor(Number(ENDLESS_DAILY_FREE_REFRESHES) || 0));
        const raw = doc.endlessFreeRefresh;
        const usedCount = raw && raw.dayKey === dayKey ? Math.max(0, Math.floor(Number(raw.usedCount) || 0)) : 0;
        return {
            dayKey,
            usedCount,
            limit,
            remaining: Math.max(0, limit - usedCount),
        };
    }

    private refreshUnclearedEndlessStages(
        doc: any,
        group: any
    ): { refreshCount: number; refreshedCount: number } {
        if ((group.stages as any[]).every((s) => s.cleared)) {
            throw new LocalEngineError('ENDLESS_ALL_CLEARED', '本轮 5 关已全通，请免费开启新一轮');
        }
        const nextRefresh = (group.refreshCount || 0) + 1;
        const usedPatterns = new Set<number>(
            (group.stages as any[]).filter((s) => s.cleared).map((s) => s.patternLevel)
        );
        let refreshedCount = 0;
        group.stages = (group.stages as any[]).map((st) => {
            if (st.cleared) return st;
            refreshedCount += 1;
            return this.rollEndlessNodeStage(doc, st.slotIndex, st.tier, group.dayKey, group.roundIndex, nextRefresh, usedPatterns);
        });
        group.refreshCount = nextRefresh;
        this.applyEndlessMissionTargetChance(doc, group, group.dayKey);
        return { refreshCount: nextRefresh, refreshedCount };
    }

    private formatEndlessGroupPayload(doc: any, now: Date): any {
        const group = this.ensureEndlessGroup(doc, now);
        const dk = getDayKey(now);
        const freeState = this.getEndlessFreeRefreshState(doc, now);
        const { materialIds, qualities } = this.getActiveDailyMissionTargets(doc, dk);
        const stages = (group.stages as any[]).map((st) => ({
            slotIndex: st.slotIndex,
            nodeId: st.nodeId,
            patternLevel: st.patternLevel,
            seed: st.seed,
            tier: st.tier,
            gridSize: st.gridSize,
            initialSlots: st.initialSlots,
            mysteryRatio: st.mysteryRatio,
            iceRatio: st.iceRatio,
            linkedPairs: st.linkedPairs,
            rewardCores: st.rewardCores,
            cleared: Boolean(st.cleared),
            clearedAt: st.clearedAt || null,
            drops: (st.drops || []).map((d: any) => {
                const mat = MATERIAL_MAP.get(d.materialId);
                const curve = mat?.pityCurve || [0.35, 0.62, 0.9];
                const missCount = doc.dropPities[`0:${d.materialId}`] || 0;
                const curveChance = curve[Math.min(missCount, curve.length - 1)];
                const effectiveChance = Math.min(MAX_DROP_CHANCE, Math.max(d.baseChance || 0, curveChance));
                const isTaskTarget = Boolean(
                    materialIds.has(d.materialId) || (mat && qualities.has(mat.quality))
                );
                return {
                    materialId: d.materialId,
                    name: mat?.name || d.materialId,
                    quality: mat?.quality || 'legendary',
                    isSpecial: Boolean(d.isSpecial),
                    baseChance: d.baseChance,
                    missCount,
                    effectiveChance,
                    guaranteedIn: Math.max(1, curve.length - missCount),
                    isTaskTarget,
                };
            }),
        }));
        return {
            dayKey: group.dayKey,
            roundIndex: group.roundIndex,
            refreshCount: group.refreshCount || 0,
            freeRefreshLimit: freeState.limit,
            freeRefreshUsed: freeState.usedCount,
            freeRefreshRemaining: freeState.remaining,
            allCleared: stages.every((s) => s.cleared),
            nextAutoRefreshAt: getNextMidnightShanghaiIso(now),
            stages,
        };
    }

    private getMatrixPassivesForDoc(doc: any) {
        return getMotherMatrixPassives(doc.buildings?.mother_matrix?.level || 0);
    }

    private getSceneStarsFromDoc(doc: any, sc: { startLevel: number; endLevel: number }): number {
        let sum = 0;
        for (let lv = sc.startLevel; lv <= sc.endLevel; lv++) {
            sum += doc.levels[String(lv)]?.bestStars || 0;
        }
        return sum;
    }

    private formatSceneMilestones(doc: any): any[] {
        const claimedMap = doc.sceneMilestones || {};
        return SCENES.map((sc) => {
            const stars = this.getSceneStarsFromDoc(doc, sc);
            const claimed: number[] = Array.isArray(claimedMap[sc.id]) ? claimedMap[sc.id] : [];
            return {
                sceneId: sc.id,
                stars,
                tiers: SCENE_MILESTONE_TIERS.map((t) => ({
                    targetStars: t,
                    status: claimed.includes(t) ? 'claimed' : stars >= t ? 'claimable' : 'locked',
                })),
            };
        });
    }

    private formatStatePayload(doc: any, now: Date): any {
        this.syncBuildingUnlocks(doc);
        this.ensureMissions(doc, now);
        const nextRegenInSeconds = this.syncStamina(doc, now);
        const dk = getDayKey(now);

        const unlockedScenes: string[] = [];
        for (const sc of SCENES) {
            if (this.isSceneUnlocked(doc, sc.id)) unlockedScenes.push(sc.id);
        }
        const sceneUnlocks = Object.keys(doc.sceneUnlocks).map((sceneId) => ({
            sceneId,
            unlockMethod: doc.sceneUnlocks[sceneId].unlockMethod,
            unlockedAt: doc.sceneUnlocks[sceneId].unlockedAt,
        }));

        const levels = Object.keys(doc.levels)
            .map((k) => Number(k))
            .sort((a, b) => a - b)
            .map((lv) => {
                const r = doc.levels[String(lv)];
                return {
                    level: lv,
                    bestStars: r.bestStars || 0,
                    clearCount: r.clearCount || 0,
                    adUnlocked: Boolean(r.adUnlocked),
                    firstCleared: Boolean(r.firstClearedAt),
                };
            });

        const inventory = Object.keys(doc.inventory)
            .filter((k) => doc.inventory[k] > 0)
            .map((k) => {
                const idx = k.indexOf(':');
                return {
                    itemType: k.slice(0, idx),
                    itemId: k.slice(idx + 1),
                    quantity: doc.inventory[k],
                };
            });

        const dropPities = Object.keys(doc.dropPities).map((k) => {
            const idx = k.indexOf(':');
            return {
                level: Number(k.slice(0, idx)),
                materialId: k.slice(idx + 1),
                missCount: doc.dropPities[k] || 0,
            };
        });

        const spaceEvent = this.formatSpaceEventPayload(doc, now);
        const buildings = V2_BUILDINGS.filter((b) => b.enabled).map((cfg) => {
            const st = doc.buildings[cfg.id];
            const queue = Array.isArray(st.craftQueue) ? st.craftQueue : [];
            const pendingYield =
                cfg.id === 'energy_core'
                    ? this.computeEnergyCorePendingYield(st, now, this.isBuildingDamagedByEvent(doc, 'energy_core'))
                    : null;
            const readyCraftCount = queue.filter((q: any) => Date.parse(q.finishAt) <= now.getTime()).length;
            const dailyCraftCounts = st.dailyCraft && st.dailyCraft.dayKey === dk ? { ...(st.dailyCraft.counts || {}) } : {};
            return {
                buildingId: cfg.id,
                level: st.level,
                status: st.status,
                upgradeEndAt: st.upgradeFinishAt || st.upgradeEndAt || null,
                upgradeTargetLevel: st.upgradeTargetLevel || null,
                upgradeStartedAt: st.upgradeStartedAt || null,
                upgradeFinishAt: st.upgradeFinishAt || st.upgradeEndAt || null,
                prodLastClaimAt: st.prodLastClaimAt || null,
                pendingYield,
                craftQueue: queue,
                readyCraftCount,
                dailyCraftCounts,
            };
        });

        const missions = (Object.values(doc.missions) as any[])
            .filter((m) => m.periodKey === 'permanent' || m.periodKey === dk)
            .sort((a, b) =>
                a.category === b.category
                    ? a.missionId.localeCompare(b.missionId)
                    : a.category.localeCompare(b.category)
            )
            .map((m) => ({
                missionId: m.missionId,
                periodKey: m.periodKey,
                category: m.category,
                progress: m.progress,
                target: m.target,
                status: m.status,
                config: MISSION_MAP.get(m.missionId) || {},
            }));

        const adQuotas = Object.keys(doc.adQuotas)
            .filter((k) => doc.adQuotas[k] && doc.adQuotas[k].dayKey === dk)
            .map((k) => ({
                adScene: doc.adQuotas[k].adScene,
                dayKey: doc.adQuotas[k].dayKey,
                usedCount: doc.adQuotas[k].usedCount,
                lastUsedAt: doc.adQuotas[k].lastUsedAt,
            }));

        const dailyBonus = this.computeDailyBonusState(doc, now);
        const endlessGroup = this.formatEndlessGroupPayload(doc, now);
        const baseShield = {
            charge: Math.max(0, Math.min(BASE_SHIELD_MAX, Number(doc.baseShield?.charge || 0))),
            maxCharge: BASE_SHIELD_MAX,
            chargePerCommon: this.getMatrixPassivesForDoc(doc).shieldChargePerCommon,
        };
        const sceneMilestones = this.formatSceneMilestones(doc);
        const hasMilestoneClaimable = sceneMilestones.some((s: any) => s.tiers.some((t: any) => t.status === 'claimable'));
        const claimableMissionCount =
            missions.filter((m) => m.status === 'claimable').length + (dailyBonus.status === 'claimable' ? 1 : 0);
        const coreSt = buildings.find((b) => b.buildingId === 'energy_core');
        const hasBaseClaimable =
            Boolean(
                coreSt?.pendingYield
                && (coreSt.pendingYield.pendingCores >= 15 || coreSt.pendingYield.pendingStaminaPacks >= 1)
            )
            || buildings.some((b) => b.readyCraftCount > 0);

        return {
            user: doc.user,
            account: {
                cores: doc.account.cores,
                stamina: doc.account.stamina,
                staminaMax: doc.account.staminaMax,
                nextRegenInSeconds,
                currentLevel: doc.account.currentLevel,
                maxClearedLevel: doc.account.maxClearedLevel,
                totalStars: doc.account.totalStars,
                endlessBestWave: doc.account.endlessBestWave,
                endlessCurrentWave: doc.account.endlessCurrentWave,
                tutorialCompleted: Boolean(doc.account.tutorialCompleted),
                trackedMissionId: doc.account.trackedMissionId || null,
                endlessUnlocked: this.getSceneClearedCount(doc, 'star_mine') >= ENDLESS_UNLOCK_LEVEL,
            },
            unlockedScenes,
            sceneUnlocks,
            levels,
            inventory,
            dropPities,
            buildings,
            missions,
            dailyBonus,
            dailyLoginGift: doc.account.dailyOverclockGift || null,
            endlessGroup,
            baseShield,
            spaceEvent,
            sceneMilestones,
            adQuotas,
            redDots: {
                base: hasBaseClaimable,
                mission: claimableMissionCount > 0,
                claimableMissionCount,
                event: Boolean(spaceEvent),
                sceneMilestone: hasMilestoneClaimable,
            },
        };
    }

    private runIdempotent<T>(
        doc: any,
        requestId: string,
        action: string,
        now: Date,
        handler: () => T
    ): { result: T; replayed: boolean } {
        if (!requestId) {
            return { result: handler(), replayed: false };
        }
        doc.idempotency = doc.idempotency || {};
        const existing = doc.idempotency[requestId];
        if (existing) {
            return { result: existing.response as T, replayed: true };
        }
        const result = handler();
        doc.idempotency[requestId] = {
            action,
            response: result,
            ts: now.getTime(),
        };
        return { result, replayed: false };
    }

    public async dispatch<T = any>(
        action: ServiceAction | string,
        rawPayload?: Record<string, unknown>
    ): Promise<ServiceEnvelope<T>> {
        const payload = rawPayload && typeof rawPayload === 'object' ? rawPayload : {};
        const now = this.loadAndResolveNow();
        const doc = this.doc;

        try {
            const data = this.handleAction(action, payload, doc, now);
            return {
                ok: true,
                serverTime: now.toISOString(),
                data: data as T,
            };
        } catch (err: any) {
            if (err instanceof LocalEngineError) {
                return {
                    ok: false,
                    serverTime: now.toISOString(),
                    code: err.code,
                    message: err.message,
                };
            }
            return {
                ok: false,
                serverTime: now.toISOString(),
                code: 'INTERNAL_ERROR',
                message: String(err?.message || '本地引擎执行异常'),
            };
        }
    }

    private handleAction(action: string, payload: any, doc: any, now: Date): any {
        if (action === 'health') {
            return { status: 'healthy', mode: 'standalone', configVersion: V2_CONFIG_VERSION };
        }

        if (action === 'config/summary') {
            return {
                gameName: '星河奇兵',
                currencyName: '晶核',
                configVersion: V2_CONFIG_VERSION,
                stamina: {
                    baseMax: BASE_STAMINA_MAX,
                    regenSeconds: STAMINA_REGEN_SECONDS,
                    levelCost: LEVEL_STAMINA_COST,
                    failRefund: FAIL_STAMINA_REFUND,
                    freeMaxLevel: FREE_STAMINA_MAX_LEVEL,
                },
                scenes: SCENES,
                materials: V2_MATERIALS,
                buildings: V2_BUILDINGS,
                craftRecipes: V2_CRAFT_RECIPES,
                staminaPacks: V2_STAMINA_PACKS,
                boosters: V2_BOOSTERS,
                adRules: V2_AD_RULES,
                dailyBonusTiers: DAILY_BONUS_TIERS,
                commonPoolPityKey: COMMON_POOL_PITY_KEY,
                commonPoolPityCurve: COMMON_POOL_PITY_CURVE,
                sceneCommonBias: SCENE_COMMON_BIAS,
                maxDropChance: MAX_DROP_CHANCE,
                itemInventoryCaps: ITEM_INVENTORY_CAPS,
                itemOverflowCores: ITEM_OVERFLOW_CORES,
                buildingSpeedupCoresPerMinute: BUILDING_SPEEDUP_CORES_PER_MINUTE,
            };
        }

        if (action === 'player/state') {
            this.syncBuildingUpgrades(doc, now);
            this.ensureDailyOverclockGift(doc, now);
            doc.account.currentLevel = this.computeMainlineLevel(doc);
            const state = this.formatStatePayload(doc, now);
            this.persist(now);
            return { configVersion: V2_CONFIG_VERSION, state };
        }

        if (action === 'player/profile') {
            if (typeof payload.nickName === 'string' && payload.nickName.trim()) {
                doc.user.nickName = payload.nickName.trim().slice(0, 40);
            }
            if (typeof payload.avatarUrl === 'string') {
                doc.user.avatarUrl = payload.avatarUrl.trim().slice(0, 500);
            }
            this.persist(now);
            return doc.user;
        }

        if (action === 'battle/start') {
            this.syncBuildingUpgrades(doc, now);
            const mode: 'campaign' | 'endless' | 'event' =
                payload.mode === 'endless' ? 'endless' : payload.mode === 'event' ? 'event' : 'campaign';
            const levelOrWave = Number(payload.levelOrWave);
            const boosterId = mode === 'event'
                ? null
                : payload.boosterId === 'booster_overclock'
                    ? 'booster_overclock'
                    : null;
            const requestId = String(payload.requestId || '');
            if (!Number.isInteger(levelOrWave) || levelOrWave < 0 || requestId.length < 4) {
                throw new LocalEngineError('VALIDATION_ERROR', '无效的进关参数');
            }

            const existing = Object.values(doc.sessions).find(
                (s: any) => s && s.requestId === requestId
            ) as any;
            if (existing) {
                const nextRegenInSeconds = this.syncStamina(doc, now);
                const rec = existing.mode === 'campaign' && existing.levelOrWave > 0
                    ? doc.levels[String(existing.levelOrWave)]
                    : null;
                return {
                    sessionId: existing._id,
                    mode: existing.mode,
                    sceneId: existing.sceneId,
                    levelOrWave: existing.levelOrWave,
                    endlessNodeId: existing.endlessNodeId || undefined,
                    eventId: existing.eventId || undefined,
                    eventType: existing.eventType || undefined,
                    eventTitle: existing.eventTitle || undefined,
                    staminaCost: existing.staminaCost,
                    boosterId: existing.boosterId || null,
                    remainingStamina: doc.account.stamina,
                    nextRegenInSeconds,
                    clearCount: rec?.clearCount || 0,
                    seedOffset: rec?.clearCount || 0,
                    replayed: true,
                };
            }

            let sceneId = 'star_mine';
            let staminaCost = LEVEL_STAMINA_COST;
            let clearCount = 0;
            let endlessNodeId: string | null = null;
            let endlessSlotIndex: number | null = null;
            let eventId: string | null = null;
            let eventType: string | null = null;
            let eventTitle: string | null = null;

            if (mode === 'campaign') {
                if (levelOrWave > TOTAL_CAMPAIGN_LEVELS) {
                    throw new LocalEngineError('INVALID_LEVEL', '关卡编号超出范围');
                }
                if (levelOrWave === 0) {
                    staminaCost = 0;
                } else {
                    if (!this.isLevelUnlocked(doc, levelOrWave)) {
                        throw new LocalEngineError('LEVEL_LOCKED', '该关卡尚未解锁');
                    }
                    sceneId = getSceneForLevel(levelOrWave).id;
                    this.syncSpaceEvent(doc, now);
                    if (this.isSceneBlockadedByEvent(doc, sceneId)) {
                        throw new LocalEngineError('SCENE_EVENT_BLOCKED', '该星域正被外星舰队封锁，请先解除危机');
                    }
                    clearCount = doc.levels[String(levelOrWave)]?.clearCount || 0;
                    const isFreeFirstClear = levelOrWave <= FREE_STAMINA_MAX_LEVEL && clearCount === 0;
                    staminaCost =
                        levelOrWave % 10 === 0
                            ? levelOrWave % 20 === 0
                                ? 15
                                : 10
                            : isFreeFirstClear
                                ? 0
                                : LEVEL_STAMINA_COST;
                }
            } else if (mode === 'event') {
                const ev = this.syncSpaceEvent(doc, now);
                if (!ev || ev.shieldIntercepted || (payload.eventId && ev.id !== String(payload.eventId))) {
                    throw new LocalEngineError('EVENT_NOT_FOUND', '当前危机事件不存在或已过期');
                }
                const costCores = Math.max(0, Number(ev.repairCostCores || 0));
                if (doc.account.cores < costCores) {
                    throw new LocalEngineError('INSUFFICIENT_CORES', '晶核不足，请先通过闯关或领取产出获取');
                }
                for (const mat of ev.repairCostMaterials || []) {
                    if (this.getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
                        throw new LocalEngineError('INSUFFICIENT_ITEM', '修复所需材料不足');
                    }
                }
                staminaCost = 0;
                sceneId = ev.targetSceneId || getSceneForLevel(doc.account.currentLevel || 1).id;
                eventId = ev.id;
                eventType = ev.type;
                eventTitle = ev.title;
            } else {
                if (levelOrWave < 1) throw new LocalEngineError('INVALID_WAVE', '无尽波次必须 >= 1');
                if (this.getSceneClearedCount(doc, 'star_mine') < ENDLESS_UNLOCK_LEVEL) {
                    throw new LocalEngineError('ENDLESS_LOCKED', '请先通关星际矿场全部 20 关');
                }
                this.ensureMissions(doc, now);
                const group = this.ensureEndlessGroup(doc, now);
                const reqNodeId = payload.endlessNodeId ? String(payload.endlessNodeId) : '';
                const targetStage = reqNodeId
                    ? group.stages.find((s: any) => s.nodeId === reqNodeId)
                    : group.stages.find((s: any) => s.slotIndex === levelOrWave - 1 && !s.cleared)
                        || group.stages.find((s: any) => !s.cleared);
                if (!targetStage) {
                    throw new LocalEngineError('ENDLESS_NODE_NOT_FOUND', '裂隙关卡不存在或已刷新');
                }
                if (targetStage.cleared) {
                    throw new LocalEngineError('ENDLESS_NODE_CLEARED', '本轮该裂隙已通关，请挑战其他节点');
                }
                endlessNodeId = targetStage.nodeId;
                endlessSlotIndex = targetStage.slotIndex;
                const tierCfg =
                    ENDLESS_TIER_CONFIGS[targetStage.tier as 'normal' | 'hard' | 'nightmare'] ||
                    ENDLESS_TIER_CONFIGS.normal;
                staminaCost = tierCfg.staminaCost || LEVEL_STAMINA_COST;
            }

            this.syncStamina(doc, now);
            if (doc.account.stamina < staminaCost) {
                throw new LocalEngineError('INSUFFICIENT_STAMINA', '能量不足');
            }
            if (staminaCost > 0) {
                if (doc.account.stamina >= doc.account.staminaMax) {
                    doc.account.staminaUpdatedAt = now.toISOString();
                }
                doc.account.stamina -= staminaCost;
            }
            if (boosterId) {
                this.addInvQty(doc, 'booster', boosterId, -1);
                if (boosterId === 'booster_overclock') {
                    this.ensureMissions(doc, now);
                    this.advanceMissions(doc, { type: 'use_overclock', amount: 1 }, now);
                }
            }

            const sessionId = genId('bs');
            doc.sessions[sessionId] = {
                _id: sessionId,
                mode,
                sceneId,
                levelOrWave,
                endlessNodeId,
                endlessSlotIndex,
                eventId,
                eventType,
                eventTitle,
                staminaCost,
                boosterId,
                status: 'playing',
                requestId,
                createdAt: now.toISOString(),
                finishedAt: null,
            };
            const nextRegenInSeconds = this.syncStamina(doc, now);
            this.persist(now);

            return {
                sessionId,
                mode,
                sceneId,
                levelOrWave,
                endlessNodeId: endlessNodeId || undefined,
                eventId: eventId || undefined,
                eventType: eventType || undefined,
                eventTitle: eventTitle || undefined,
                staminaCost,
                boosterId,
                remainingStamina: doc.account.stamina,
                nextRegenInSeconds,
                clearCount,
                seedOffset: clearCount,
                replayed: false,
            };
        }

        if (action === 'battle/activate_booster') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'battle_activate_booster', now, () => {
                const sessionId = String(payload.sessionId || '');
                const boosterId = String(payload.boosterId || '');
                if (boosterId !== 'booster_overclock') {
                    throw new LocalEngineError('INVALID_BOOSTER', '不支持的战局模块');
                }
                const session = doc.sessions[sessionId];
                if (!session) throw new LocalEngineError('SESSION_NOT_FOUND', '战斗会话不存在');
                if (session.status !== 'playing') throw new LocalEngineError('SESSION_ALREADY_SETTLED', '战斗会话已结算');
                if (session.boosterId === boosterId) throw new LocalEngineError('BOOSTER_ALREADY_ACTIVE', '本局超频已开启');
                const remainingQuantity = this.addInvQty(doc, 'booster', boosterId, -1);
                session.boosterId = boosterId;
                this.ensureMissions(doc, now);
                const claimableMissions = this.advanceMissions(doc, { type: 'use_overclock', amount: 1 }, now);
                this.persist(now);
                return { sessionId, boosterId, remainingQuantity, claimableMissions };
            });
            return result;
        }

        if (action === 'battle/finish') {
            this.syncBuildingUpgrades(doc, now);
            const sessionId = String(payload.sessionId || '');
            const resultType =
                payload.result === 'abandoned'
                    ? 'abandoned'
                    : payload.result === 'failed'
                        ? 'failed'
                        : 'won';
            const session = doc.sessions[sessionId];
            if (!session) {
                throw new LocalEngineError('SESSION_NOT_FOUND', '战斗会话不存在');
            }
            if (session.status !== 'playing') {
                throw new LocalEngineError('SESSION_ALREADY_SETTLED', '战斗会话已结算');
            }
            session.status = resultType;
            session.finishedAt = now.toISOString();

            this.syncStamina(doc, now);
            this.ensureMissions(doc, now);

            if (resultType === 'failed' || resultType === 'abandoned') {
                this.persist(now);
                return {
                    result: resultType,
                    staminaRefunded: 0,
                    currentStamina: doc.account.stamina,
                    coresAwarded: 0,
                    firstClearBonus: 0,
                    materialsDropped: [],
                    pityUpdates: [],
                    claimableMissions: [],
                };
            }

            const hasOverclock = session.boosterId === 'booster_overclock';
            const matrixPassives = this.getMatrixPassivesForDoc(doc);
            const dropBonus = (hasOverclock ? (V2_BOOSTERS.booster_overclock.dropRateBonus || OVERCLOCK_DROP_BONUS) : 0) + matrixPassives.dropRateBonus;
            const coreMult = (hasOverclock ? (V2_BOOSTERS.booster_overclock.coreMultiplier || OVERCLOCK_CORE_MULTIPLIER) : 1.0) * matrixPassives.coreRewardMultiplier;
            const starsEarned = Math.max(1, Math.min(3, Number(payload.stars) || 3));

            let baseCores = 0;
            let firstClearBonus = 0;
            let perfBonus = 0;
            let isFirstClear = false;
            const materialsDropped: Array<{ materialId: string; name: string; quantity: number }> = [];
            const pityUpdates: Array<{
                materialId: string;
                name: string;
                missCount: number;
                nextChance: number;
                guaranteedIn: number;
            }> = [];
            const claimableMissions: string[] = [];

            if (session.mode === 'campaign') {
                if (session.levelOrWave === 0) {
                    baseCores = 30;
                    doc.account.tutorialCompleted = true;
                    doc.account.cores += baseCores;
                    this.persist(now);
                    return {
                        result: 'won',
                        isTutorial: true,
                        coresAwarded: baseCores,
                        firstClearBonus: 0,
                        performanceBonus: 0,
                        starsEarned: 3,
                        materialsDropped,
                        pityUpdates,
                        claimableMissions,
                    };
                }

                const sc = getSceneForLevel(session.levelOrWave);
                const rewards = getSceneRewards(sc.id, session.levelOrWave);
                const lvKey = String(session.levelOrWave);
                const rec = doc.levels[lvKey] || { bestStars: 0, clearCount: 0, firstClearedAt: null, adUnlocked: false };
                isFirstClear = !rec.firstClearedAt;
                const prevStars = rec.bestStars || 0;
                const newBestStars = Math.max(prevStars, starsEarned);
                const starsDelta = Math.max(0, newBestStars - prevStars);
                rec.bestStars = newBestStars;
                rec.clearCount = (rec.clearCount || 0) + 1;
                if (isFirstClear) rec.firstClearedAt = now.toISOString();
                doc.levels[lvKey] = rec;

                baseCores = rewards.baseClearCores;
                firstClearBonus = isFirstClear ? rewards.firstClearBonusCores : 0;
                perfBonus = (payload.usedRevive ? 0 : 12) + (payload.highEfficiency ? 8 : 0);

                doc.account.totalStars += starsDelta;
                if (session.levelOrWave > doc.account.maxClearedLevel) {
                    doc.account.maxClearedLevel = session.levelOrWave;
                }
                doc.account.currentLevel = this.computeMainlineLevel(doc);

                // 1) 普通材料通用底池（所有主线关共享全局保底 0:pool_common；命中后按星域偏向抽取 1 种）
                const commonMats = getCommonMaterials();
                if (commonMats.length > 0) {
                    const poolPityKey = `0:${COMMON_POOL_PITY_KEY}`;
                    const poolMiss = doc.dropPities[poolPityKey] || 0;
                    const poolCurve = COMMON_POOL_PITY_CURVE;
                    const poolBase = poolCurve[Math.min(poolMiss, poolCurve.length - 1)];
                    const poolEff = Math.min(MAX_DROP_CHANCE, poolBase + dropBonus);
                    if (this.rngFn() < poolEff) {
                        const biasCat = SCENE_COMMON_BIAS[sc.id];
                        const weights = commonMats.map((m) => (m.category === biasCat ? 0.4 : 0.2));
                        const totalW = weights.reduce((a, b) => a + b, 0);
                        let pick = this.rngFn() * totalW;
                        let picked = commonMats[commonMats.length - 1];
                        for (let i = 0; i < commonMats.length; i++) {
                            pick -= weights[i];
                            if (pick <= 0) {
                                picked = commonMats[i];
                                break;
                            }
                        }
                        this.addInvQty(doc, 'material', picked.id, 1);
                        materialsDropped.push({ materialId: picked.id, name: picked.name, quantity: 1 });
                        doc.dropPities[poolPityKey] = 0;
                        pityUpdates.push({
                            materialId: COMMON_POOL_PITY_KEY,
                            name: '普通材料',
                            missCount: 0,
                            nextChance: poolCurve[0],
                            guaranteedIn: poolCurve.length,
                        });
                        claimableMissions.push(
                            ...this.advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: picked.id }, now)
                        );
                    } else {
                        const nextMiss = poolMiss + 1;
                        doc.dropPities[poolPityKey] = nextMiss;
                        const nextChance = poolCurve[Math.min(nextMiss, poolCurve.length - 1)];
                        pityUpdates.push({
                            materialId: COMMON_POOL_PITY_KEY,
                            name: '普通材料',
                            missCount: nextMiss,
                            nextChance,
                            guaranteedIn: Math.max(1, poolCurve.length - nextMiss),
                        });
                    }
                }

                // 2) 指定常规关精良材料 / 攻坚关稀有材料（每日 0 点轮换掉落位置；全局材料保底 0:<matId>，5~10 星域额外掉率加成）
                const dropDefs = getLevelDropMaterials(session.levelOrWave, getDayKey(now));
                for (const mat of dropDefs) {
                    const pityKey = `0:${mat.id}`;
                    const missCount = doc.dropPities[pityKey] || 0;
                    const curve = mat.pityCurve;
                    const tierBonus = sc.index >= 4 ? (mat.quality === 'rare' ? 0.1 : 0.05) : 0;
                    const baseChance = curve[Math.min(missCount, curve.length - 1)];
                    const effChance = Math.min(MAX_DROP_CHANCE, baseChance + tierBonus + dropBonus);
                    if (this.rngFn() < effChance) {
                        this.addInvQty(doc, 'material', mat.id, 1);
                        materialsDropped.push({ materialId: mat.id, name: mat.name, quantity: 1 });
                        doc.dropPities[pityKey] = 0;
                        pityUpdates.push({
                            materialId: mat.id,
                            name: mat.name,
                            missCount: 0,
                            nextChance: Math.min(MAX_DROP_CHANCE, curve[0] + tierBonus),
                            guaranteedIn: curve.length,
                        });
                        claimableMissions.push(
                            ...this.advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: mat.id }, now)
                        );
                    } else {
                        const nextMiss = missCount + 1;
                        doc.dropPities[pityKey] = nextMiss;
                        const nextChance = Math.min(MAX_DROP_CHANCE, curve[Math.min(nextMiss, curve.length - 1)] + tierBonus);
                        pityUpdates.push({
                            materialId: mat.id,
                            name: mat.name,
                            missCount: nextMiss,
                            nextChance,
                            guaranteedIn: Math.max(1, curve.length - nextMiss),
                        });
                    }
                }
                claimableMissions.push(...this.advanceMissions(doc, { type: 'clear_level', amount: 1 }, now));
            } else if (session.mode === 'event') {
                const ev = this.syncSpaceEvent(doc, now);
                if (!ev || ev.id !== session.eventId) {
                    this.persist(now);
                    return {
                        result: 'won',
                        eventExpired: true,
                        coresAwarded: 0,
                        firstClearBonus: 0,
                        performanceBonus: 0,
                        materialsDropped: [],
                        pityUpdates: [],
                        claimableMissions: [],
                    };
                }
                const costCores = Math.max(0, Number(ev.repairCostCores || 0));
                if (doc.account.cores < costCores) {
                    throw new LocalEngineError('INSUFFICIENT_CORES', '晶核不足，请先通过闯关或领取产出获取');
                }
                for (const mat of ev.repairCostMaterials || []) {
                    if (this.getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
                        throw new LocalEngineError('INSUFFICIENT_ITEM', '修复所需材料不足');
                    }
                }
                doc.account.cores -= costCores;
                for (const mat of ev.repairCostMaterials || []) {
                    this.addInvQty(doc, mat.itemType, mat.itemId, -mat.quantity);
                }
                const restoredMaterials: Array<{ itemType: string; itemId: string; quantity: number }> = [];
                for (const sm of ev.seizedMaterials || []) {
                    this.addInvQty(doc, sm.itemType, sm.itemId, sm.quantity);
                    restoredMaterials.push({ ...sm });
                }
                const evCoresAwarded = Math.max(0, Number(ev.rewardPreview?.cores || 0));
                if (evCoresAwarded > 0) {
                    doc.account.cores += evCoresAwarded;
                    claimableMissions.push(...this.advanceMissions(doc, { type: 'earn_cores', amount: evCoresAwarded }, now));
                }
                const uncommonMats = V2_MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'uncommon');
                const rareMats = V2_MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'rare');
                const rewardPool =
                    ev.type === 'alien_blockade' && this.rngFn() < 0.45 && rareMats.length > 0
                        ? rareMats
                        : uncommonMats;
                if (rewardPool.length > 0) {
                    const pick = rewardPool[Math.floor(this.rngFn() * rewardPool.length) % rewardPool.length];
                    this.addInvQty(doc, 'material', pick.id, 1);
                    materialsDropped.push({ materialId: pick.id, name: pick.name, quantity: 1 });
                    claimableMissions.push(
                        ...this.advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: pick.id }, now)
                    );
                }
                doc.spaceEvent = null;
                this.persist(now);
                return {
                    result: 'won',
                    coresAwarded: evCoresAwarded,
                    firstClearBonus: 0,
                    performanceBonus: 0,
                    materialsDropped,
                    pityUpdates: [],
                    claimableMissions: Array.from(new Set(claimableMissions)),
                    eventResolution: {
                        resolved: true,
                        eventType: ev.type,
                        eventTitle: ev.title,
                        coresSpent: costCores,
                        materialsSpent: (ev.repairCostMaterials || []).map((m: any) => ({ ...m })),
                        coresAwarded: evCoresAwarded,
                        restoredMaterials,
                        rewardMaterials: materialsDropped.slice(),
                    },
                };
            } else {
                const group = this.ensureEndlessGroup(doc, now);
                const stage = session.endlessNodeId
                    ? group.stages.find((s: any) => s.nodeId === session.endlessNodeId)
                    : group.stages.find((s: any) => s.slotIndex === session.endlessSlotIndex);
                baseCores = stage ? stage.rewardCores : 100;
                perfBonus = payload.usedRevive ? 0 : 15;
                if (stage && !stage.cleared) {
                    stage.cleared = true;
                    stage.clearedAt = now.toISOString();
                }
                const drops = stage?.drops || [];
                for (const d of drops) {
                    const mat = MATERIAL_MAP.get(d.materialId);
                    if (!mat) continue;
                    const pityKey = `0:${mat.id}`;
                    const missCount = doc.dropPities[pityKey] || 0;
                    const curve = mat.pityCurve || [0.35, 0.62, 0.9];
                    const baseRoll = Math.max(d.baseChance || 0, curve[Math.min(missCount, curve.length - 1)]);
                    const effChance = Math.min(MAX_DROP_CHANCE, baseRoll + dropBonus);
                    if (this.rngFn() < effChance) {
                        this.addInvQty(doc, 'material', mat.id, 1);
                        materialsDropped.push({ materialId: mat.id, name: mat.name, quantity: 1 });
                        doc.dropPities[pityKey] = 0;
                        pityUpdates.push({
                            materialId: mat.id,
                            name: mat.name,
                            missCount: 0,
                            nextChance: Math.max(d.baseChance || 0, curve[0]),
                            guaranteedIn: curve.length,
                        });
                        claimableMissions.push(
                            ...this.advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: mat.id }, now)
                        );
                    } else {
                        const nextMiss = missCount + 1;
                        doc.dropPities[pityKey] = nextMiss;
                        const nextChance = Math.max(d.baseChance || 0, curve[Math.min(nextMiss, curve.length - 1)]);
                        pityUpdates.push({
                            materialId: mat.id,
                            name: mat.name,
                            missCount: nextMiss,
                            nextChance,
                            guaranteedIn: Math.max(1, curve.length - nextMiss),
                        });
                    }
                }
                doc.account.endlessBestWave = (doc.account.endlessBestWave || 0) + 1;
                doc.account.endlessCurrentWave = doc.account.endlessBestWave + 1;
                claimableMissions.push(...this.advanceMissions(doc, { type: 'endless_clear', amount: 1 }, now));
            }

            const coresAwarded = Math.round((baseCores + firstClearBonus + perfBonus) * coreMult);
            doc.account.cores += coresAwarded;
            doc.account.tutorialCompleted = true;
            claimableMissions.push(...this.advanceMissions(doc, { type: 'earn_cores', amount: coresAwarded }, now));
            this.syncBuildingUnlocks(doc);
            this.persist(now);

            return {
                result: 'won',
                isFirstClear,
                starsEarned,
                coresAwarded,
                baseCores,
                firstClearBonus,
                performanceBonus: perfBonus,
                overclockApplied: hasOverclock,
                materialsDropped,
                pityUpdates,
                claimableMissions: Array.from(new Set(claimableMissions)),
            };
        }

        if (action === 'base/building/upgrade') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'building_upgrade', now, () => {
                this.syncBuildingUpgrades(doc, now);
                const buildingId = String(payload.buildingId || '');
                const cfg = getBuildingDef(buildingId);
                if (!cfg || !cfg.enabled) throw new LocalEngineError('BUILDING_NOT_AVAILABLE', '该建筑暂未开放');
                this.syncBuildingUnlocks(doc);
                this.ensureMissions(doc, now);

                const st = doc.buildings[buildingId];
                if (!st) throw new LocalEngineError('BUILDING_NOT_FOUND', '建筑状态未初始化');
                if (st.status === 'upgrading') throw new LocalEngineError('BUILDING_UPGRADING', '该建筑正在施工中');
                if (st.level === 0 && this.getTotalClearedLevels(doc) < cfg.unlockMinClearedLevels) {
                    throw new LocalEngineError('BUILDING_LOCKED', cfg.unlockDescription);
                }
                const nextLevel = st.level + 1;
                if (nextLevel > cfg.maxLevel) throw new LocalEngineError('MAX_LEVEL_REACHED', '建筑已达最高等级');
                const nextCfg = cfg.levels.find((l) => l.level === nextLevel);
                if (!nextCfg) throw new LocalEngineError('MAX_LEVEL_REACHED', '建筑已达最高等级');
                if (nextCfg.requiredClearedLevels && this.getTotalClearedLevels(doc) < nextCfg.requiredClearedLevels) {
                    throw new LocalEngineError('BUILDING_LOCKED', `通关 ${nextCfg.requiredClearedLevels} 关后可修复下一阶`);
                }
                if (doc.account.cores < nextCfg.upgradeCores) throw new LocalEngineError('INSUFFICIENT_CORES', '晶核不足');
                for (const mat of nextCfg.upgradeMaterials) {
                    if (this.getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
                        throw new LocalEngineError('INSUFFICIENT_ITEM', '升级材料不足');
                    }
                }
                doc.account.cores -= nextCfg.upgradeCores;
                for (const mat of nextCfg.upgradeMaterials) {
                    this.addInvQty(doc, mat.itemType, mat.itemId, -mat.quantity);
                }
                const durationSec = Math.max(0, Number(nextCfg.buildDurationSeconds) || 0);
                if (durationSec <= 0) {
                    st.upgradeTargetLevel = nextLevel;
                    const claimableMissions = this.completeBuildingUpgrade(doc, buildingId, now);
                    this.persist(now);
                    return {
                        buildingId,
                        status: 'idle',
                        level: st.level,
                        targetLevel: st.level,
                        durationSeconds: 0,
                        spentCores: nextCfg.upgradeCores,
                        spentMaterials: nextCfg.upgradeMaterials,
                        claimableMissions,
                    };
                }
                const finishIso = new Date(now.getTime() + durationSec * 1000).toISOString();
                st.status = 'upgrading';
                st.upgradeTargetLevel = nextLevel;
                st.upgradeStartedAt = now.toISOString();
                st.upgradeFinishAt = finishIso;
                st.upgradeEndAt = finishIso;
                this.persist(now);
                return {
                    buildingId,
                    status: 'upgrading',
                    level: st.level,
                    targetLevel: nextLevel,
                    durationSeconds: durationSec,
                    upgradeStartedAt: st.upgradeStartedAt,
                    upgradeFinishAt: st.upgradeFinishAt,
                    spentCores: nextCfg.upgradeCores,
                    spentMaterials: nextCfg.upgradeMaterials,
                    claimableMissions: [],
                };
            });
            return result;
        }

        if (action === 'base/building/speedup') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'building_speedup', now, () => {
                this.syncBuildingUpgrades(doc, now);
                const buildingId = String(payload.buildingId || '');
                const st = doc.buildings[buildingId];
                if (!st) throw new LocalEngineError('BUILDING_NOT_FOUND', '建筑不存在');
                if (st.status !== 'upgrading' || !(st.upgradeFinishAt || st.upgradeEndAt)) {
                    return {
                        buildingId,
                        completed: true,
                        alreadyCompleted: true,
                        level: st.level,
                        usedCard: false,
                        speedupCoresSpent: 0,
                        remainingSeconds: 0,
                        claimableMissions: [],
                    };
                }
                const finishIso = st.upgradeFinishAt || st.upgradeEndAt;
                const remainingMs = Math.max(0, Date.parse(finishIso) - now.getTime());
                if (payload.useCard) {
                    if (this.getInvQty(doc, 'booster', 'booster_build_speedup') < 1) {
                        throw new LocalEngineError('INSUFFICIENT_ITEM', '工坊加速卡不足');
                    }
                    this.addInvQty(doc, 'booster', 'booster_build_speedup', -1);
                    const reduceSec = V2_BOOSTERS.booster_build_speedup.buildSpeedupSeconds || 1800;
                    const newFinishMs = Date.parse(finishIso) - reduceSec * 1000;
                    if (newFinishMs <= now.getTime()) {
                        const claimableMissions = this.completeBuildingUpgrade(doc, buildingId, now);
                        this.persist(now);
                        return {
                            buildingId,
                            completed: true,
                            level: st.level,
                            usedCard: true,
                            speedupCoresSpent: 0,
                            remainingSeconds: 0,
                            claimableMissions,
                        };
                    }
                    const nextIso = new Date(newFinishMs).toISOString();
                    st.upgradeFinishAt = nextIso;
                    st.upgradeEndAt = nextIso;
                    this.persist(now);
                    return {
                        buildingId,
                        completed: false,
                        level: st.level,
                        targetLevel: st.upgradeTargetLevel,
                        upgradeFinishAt: nextIso,
                        remainingSeconds: Math.ceil((newFinishMs - now.getTime()) / 1000),
                        usedCard: true,
                        speedupCoresSpent: 0,
                        claimableMissions: [],
                    };
                }
                if (payload.speedupWithCores) {
                    const cost = Math.max(1, Math.ceil(remainingMs / 60000)) * BUILDING_SPEEDUP_CORES_PER_MINUTE;
                    if (doc.account.cores < cost) {
                        throw new LocalEngineError('INSUFFICIENT_CORES', '晶核不足，无法加速');
                    }
                    doc.account.cores -= cost;
                    const claimableMissions = this.completeBuildingUpgrade(doc, buildingId, now);
                    this.persist(now);
                    return {
                        buildingId,
                        completed: true,
                        level: st.level,
                        usedCard: false,
                        speedupCoresSpent: cost,
                        remainingSeconds: 0,
                        claimableMissions,
                    };
                }
                throw new LocalEngineError('INVALID_SPEEDUP_MODE', '请指定加速方式');
            });
            return result;
        }

        if (action === 'base/building/claim') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'building_claim', now, () => {
                this.syncBuildingUpgrades(doc, now);
                const buildingId = payload.buildingId;
                if (buildingId !== 'energy_core') {
                    throw new LocalEngineError('INVALID_BUILDING', '仅中央能源核心支持离线产出领取');
                }
                const st = doc.buildings.energy_core;
                if (!st || st.level < 1) {
                    throw new LocalEngineError('BUILDING_NOT_BUILT', '中央能源核心未激活');
                }
                this.ensureMissions(doc, now);

                this.syncSpaceEvent(doc, now);
                const pending = this.computeEnergyCorePendingYield(
                    st,
                    now,
                    this.isBuildingDamagedByEvent(doc, 'energy_core')
                );
                if (pending.pendingCores <= 0 && pending.pendingStaminaPacks <= 0) {
                    throw new LocalEngineError('NOTHING_TO_CLAIM', '暂无可领取的离线产出');
                }
                if (pending.pendingCores > 0) doc.account.cores += pending.pendingCores;
                let claimedStaminaPacks = 0;
                let overflowConvertedCores = 0;
                if (pending.pendingStaminaPacks > 0) {
                    const g = this.grantItemWithCap(doc, 'stamina_pack', 'stamina_pack_small', pending.pendingStaminaPacks);
                    claimedStaminaPacks = g.grantedQty;
                    overflowConvertedCores = g.convertedCores;
                }
                st.prodLastClaimAt = now.toISOString();

                const claimableMissions = this.advanceMissions(doc, { type: 'claim_base_prod', amount: 1 }, now);
                if (pending.pendingCores > 0) {
                    claimableMissions.push(
                        ...this.advanceMissions(doc, { type: 'earn_cores', amount: pending.pendingCores }, now)
                    );
                }
                this.persist(now);
                return {
                    buildingId,
                    claimedCores: pending.pendingCores,
                    claimedStaminaPacks,
                    overflowConvertedCores,
                    elapsedSeconds: pending.elapsedSeconds,
                    wasCapped: pending.capped,
                    claimableMissions: Array.from(new Set(claimableMissions)),
                };
            });
            return result;
        }

        if (action === 'base/craft/start') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'craft_start', now, () => {
                this.syncBuildingUpgrades(doc, now);
                const dk = getDayKey(now);
                const recipe = getRecipeDef(String(payload.recipeId || ''));
                if (!recipe) throw new LocalEngineError('RECIPE_NOT_FOUND', '配方不存在');
                const bCfg = getBuildingDef(recipe.buildingId);
                const st = doc.buildings[recipe.buildingId];
                if (!bCfg || !st || st.level < recipe.minBuildingLevel) {
                    throw new LocalEngineError(
                        'BUILDING_LEVEL_TOO_LOW',
                        `需要 ${bCfg?.name || recipe.buildingId} 达到 Lv.${recipe.minBuildingLevel}`
                    );
                }
                const lvlCfg = bCfg.levels.find((l) => l.level === st.level);
                st.craftQueue = Array.isArray(st.craftQueue) ? st.craftQueue : [];
                if (st.craftQueue.length >= (lvlCfg?.queueSlots || 1)) {
                    throw new LocalEngineError('QUEUE_FULL', '当前制造队列已满');
                }
                if (!st.dailyCraft || st.dailyCraft.dayKey !== dk) {
                    st.dailyCraft = { dayKey: dk, counts: {} };
                }
                const usedToday = st.dailyCraft.counts[recipe.id] || 0;
                if (recipe.dailyLimit > 0 && usedToday >= recipe.dailyLimit) {
                    throw new LocalEngineError('DAILY_CRAFT_LIMIT', '今日该配方制造次数已达上限');
                }
                const outCap = getItemInventoryCap(recipe.output.itemType, recipe.output.itemId);
                if (outCap !== null) {
                    const ownedOut = this.getInvQty(doc, recipe.output.itemType, recipe.output.itemId);
                    const queuedOut = this.getQueuedOutputQty(doc, recipe.output.itemType, recipe.output.itemId);
                    if (ownedOut + queuedOut + recipe.output.quantity > outCap) {
                        throw new LocalEngineError('ITEM_CAP_REACHED', `该物品已达持有上限（${outCap}），请先使用后再制造`);
                    }
                }
                if (doc.account.cores < recipe.costCores) {
                    throw new LocalEngineError('INSUFFICIENT_CORES', '晶核不足');
                }
                for (const mat of recipe.costMaterials) {
                    if (this.getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
                        throw new LocalEngineError('INSUFFICIENT_ITEM', '合成材料不足');
                    }
                }
                doc.account.cores -= recipe.costCores;
                for (const mat of recipe.costMaterials) {
                    this.addInvQty(doc, mat.itemType, mat.itemId, -mat.quantity);
                }
                this.syncSpaceEvent(doc, now);
                const damageMult = this.isBuildingDamagedByEvent(doc, recipe.buildingId) ? 1.3 : 1.0;
                const durationSec = Math.max(
                    30,
                    Math.round(recipe.durationSeconds * (lvlCfg?.craftTimeMultiplier || 1.0) * damageMult * this.getMatrixPassivesForDoc(doc).craftTimeMultiplier)
                );
                const entry = {
                    id: genId('craft'),
                    recipeId: recipe.id,
                    output: recipe.output,
                    startedAt: now.toISOString(),
                    finishAt: new Date(now.getTime() + durationSec * 1000).toISOString(),
                };
                st.craftQueue.push(entry);
                st.dailyCraft.counts[recipe.id] = usedToday + 1;
                this.persist(now);
                return {
                    buildingId: recipe.buildingId,
                    entry,
                    dailyUsed: st.dailyCraft.counts[recipe.id],
                    dailyLimit: recipe.dailyLimit,
                };
            });
            return result;
        }

        if (action === 'base/craft/claim') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'craft_claim', now, () => {
                this.syncBuildingUpgrades(doc, now);
                const buildingId = payload.buildingId;
                const entryId = String(payload.entryId || '');
                const st = doc.buildings[buildingId];
                if (!st || (buildingId !== 'research_lab' && buildingId !== 'supply_workshop')) {
                    throw new LocalEngineError('BUILDING_NOT_FOUND', '建筑不存在');
                }
                this.ensureMissions(doc, now);
                const queue = Array.isArray(st.craftQueue) ? st.craftQueue : [];
                const idx = queue.findIndex((q: any) => q.id === entryId);
                if (idx < 0) throw new LocalEngineError('QUEUE_ENTRY_NOT_FOUND', '制造任务不存在');
                const entry = queue[idx];
                const remainingMs = Date.parse(entry.finishAt) - now.getTime();
                let speedupCoresSpent = 0;
                if (remainingMs > 0) {
                    if (!payload.speedupWithCores) {
                        throw new LocalEngineError('CRAFT_NOT_READY', '制造尚未完成');
                    }
                    speedupCoresSpent = Math.ceil(remainingMs / 60000) * SPEEDUP_CORES_PER_MINUTE;
                    if (doc.account.cores < speedupCoresSpent) {
                        throw new LocalEngineError('INSUFFICIENT_CORES', '晶核不足，无法加速');
                    }
                    doc.account.cores -= speedupCoresSpent;
                }
                const outCap = getItemInventoryCap(entry.output.itemType, entry.output.itemId);
                if (outCap !== null) {
                    const ownedOut = this.getInvQty(doc, entry.output.itemType, entry.output.itemId);
                    if (ownedOut + entry.output.quantity > outCap) {
                        throw new LocalEngineError('ITEM_CAP_REACHED', `该物品已达持有上限（${outCap}），成品已保留在队列中`);
                    }
                }
                queue.splice(idx, 1);
                const newQuantity = this.addInvQty(doc, entry.output.itemType, entry.output.itemId, entry.output.quantity);
                const claimableMissions = this.advanceMissions(doc, { type: 'craft_item', amount: 1 }, now);
                this.persist(now);
                return { buildingId, entryId, output: entry.output, newQuantity, speedupCoresSpent, claimableMissions };
            });
            return result;
        }

        if (action === 'mission/track') {
            doc.account.trackedMissionId = payload.missionId ? String(payload.missionId) : null;
            this.persist(now);
            return { trackedMissionId: doc.account.trackedMissionId };
        }

        if (action === 'mission/claim') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'mission_claim', now, () => {
                this.syncBuildingUpgrades(doc, now);
                this.ensureMissions(doc, now);
                const missionId = String(payload.missionId || '');
                const periodKey = String(payload.periodKey || 'permanent');
                const m = doc.missions[this.getMissionKey(missionId, periodKey)];
                if (!m) throw new LocalEngineError('MISSION_NOT_FOUND', '任务不存在');
                if (m.status === 'claimed') throw new LocalEngineError('MISSION_ALREADY_CLAIMED', '任务奖励已领取');
                if (m.status !== 'claimable') throw new LocalEngineError('MISSION_NOT_COMPLETE', '任务尚未完成');
                const tmpl = MISSION_MAP.get(missionId)!;
                this.syncSpaceEvent(doc, now);
                const commsLv = doc.buildings.comms_tower?.level || 0;
                const commsMult =
                    (m.category === 'daily' && !this.isBuildingDamagedByEvent(doc, 'comms_tower')
                        ? getBuildingDef('comms_tower')?.levels.find((l) => l.level === commsLv)?.missionRewardMultiplier || 1.0
                        : 1.0) * (m.category === 'daily' ? this.getMatrixPassivesForDoc(doc).coreRewardMultiplier : 1.0);
                const coresReward = Math.round(tmpl.rewardCores * commsMult);
                m.status = 'claimed';
                doc.account.cores += coresReward;
                const itemsGranted: Array<{ itemType: string; itemId: string; quantity: number }> = [];
                let overflowConvertedCores = 0;
                for (const it of tmpl.rewardItems || []) {
                    const g = this.grantItemWithCap(doc, it.itemType, it.itemId, it.quantity);
                    if (g.grantedQty > 0) itemsGranted.push({ itemType: it.itemType, itemId: it.itemId, quantity: g.grantedQty });
                    overflowConvertedCores += g.convertedCores;
                }
                this.persist(now);
                return { missionId, periodKey, coresReward, rewardMultiplier: commsMult, itemsGranted, overflowConvertedCores };
            });
            return result;
        }

        if (action === 'mission/claim_daily_bonus') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'mission_claim_daily_bonus', now, () => {
                this.ensureMissions(doc, now);
                const bonus = this.computeDailyBonusState(doc, now);
                if (bonus.status === 'claimed') throw new LocalEngineError('BONUS_ALREADY_CLAIMED', '今日宝箱已领取');
                if (bonus.status !== 'claimable') throw new LocalEngineError('BONUS_NOT_READY', '请先完成全部每日委托');
                doc.dailyBonuses = doc.dailyBonuses || {};
                doc.dailyBonuses[bonus.dayKey] = { claimed: true, claimedAt: now.toISOString() };
                doc.account.cores += bonus.rewardCores;
                const itemsGranted: Array<{ itemType: string; itemId: string; quantity: number }> = [];
                let overflowConvertedCores = 0;
                for (const it of bonus.rewardItems) {
                    const g = this.grantItemWithCap(doc, it.itemType, it.itemId, it.quantity);
                    if (g.grantedQty > 0) itemsGranted.push({ itemType: it.itemType, itemId: it.itemId, quantity: g.grantedQty });
                    overflowConvertedCores += g.convertedCores;
                }
                this.persist(now);
                return { dayKey: bonus.dayKey, tier: bonus.tier, coresReward: bonus.rewardCores, itemsGranted, overflowConvertedCores };
            });
            return result;
        }

        if (action === 'mission/claim_all') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'mission_claim_all', now, () => {
                this.syncBuildingUpgrades(doc, now);
                this.ensureMissions(doc, now);
                const dk = getDayKey(now);
                this.syncSpaceEvent(doc, now);
                const commsLv = doc.buildings.comms_tower?.level || 0;
                const dailyMult = (this.isBuildingDamagedByEvent(doc, 'comms_tower')
                    ? 1.0
                    : getBuildingDef('comms_tower')?.levels.find((l) => l.level === commsLv)?.missionRewardMultiplier || 1.0)
                    * this.getMatrixPassivesForDoc(doc).coreRewardMultiplier;

                let totalCoresReward = 0;
                const claimedMissionIds: string[] = [];
                const itemAgg = new Map<string, { itemType: string; itemId: string; quantity: number }>();
                let overflowConvertedCores = 0;
                const pushItem = (it: { itemType: string; itemId: string; quantity: number }) => {
                    const g = this.grantItemWithCap(doc, it.itemType, it.itemId, it.quantity);
                    overflowConvertedCores += g.convertedCores;
                    if (g.grantedQty <= 0) return;
                    const k = `${it.itemType}:${it.itemId}`;
                    const prev = itemAgg.get(k);
                    if (prev) prev.quantity += g.grantedQty;
                    else itemAgg.set(k, { itemType: it.itemType, itemId: it.itemId, quantity: g.grantedQty });
                };

                for (const m of Object.values(doc.missions) as any[]) {
                    if (m.status !== 'claimable') continue;
                    if (m.periodKey !== 'permanent' && m.periodKey !== dk) continue;
                    const tmpl = MISSION_MAP.get(m.missionId);
                    if (!tmpl) continue;
                    const mult = m.category === 'daily' ? dailyMult : 1.0;
                    totalCoresReward += Math.round(tmpl.rewardCores * mult);
                    m.status = 'claimed';
                    claimedMissionIds.push(m.missionId);
                    for (const it of tmpl.rewardItems || []) pushItem(it);
                }

                let dailyBonusClaimed = false;
                const bonus = this.computeDailyBonusState(doc, now);
                if (bonus.status === 'claimable') {
                    doc.dailyBonuses = doc.dailyBonuses || {};
                    doc.dailyBonuses[bonus.dayKey] = { claimed: true, claimedAt: now.toISOString() };
                    totalCoresReward += bonus.rewardCores;
                    for (const it of bonus.rewardItems) pushItem(it);
                    dailyBonusClaimed = true;
                }

                if (claimedMissionIds.length === 0 && !dailyBonusClaimed) {
                    throw new LocalEngineError('NOTHING_TO_CLAIM', '暂无可领取任务');
                }
                doc.account.cores += totalCoresReward;
                this.persist(now);
                return {
                    claimedCount: claimedMissionIds.length + (dailyBonusClaimed ? 1 : 0),
                    claimedMissionIds,
                    dailyBonusClaimed,
                    totalCoresReward,
                    overflowConvertedCores,
                    itemsGranted: Array.from(itemAgg.values()),
                };
            });
            return result;
        }

        if (action === 'item/use') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'item_use', now, () => {
                const itemId = String(payload.itemId || '') as StaminaPackId;
                const quantity = Math.max(1, Math.min(10, Math.floor(Number(payload.quantity) || 1)));
                const pack = V2_STAMINA_PACKS[itemId];
                if (!pack) throw new LocalEngineError('INVALID_ITEM', '不支持的能量包类型');
                const remainingQuantity = this.addInvQty(doc, 'stamina_pack', itemId, -quantity);
                this.syncStamina(doc, now);
                const staminaGained = pack.staminaAmount * quantity;
                doc.account.stamina = Math.min(doc.account.staminaMax + 100, doc.account.stamina + staminaGained);
                this.persist(now);
                return {
                    itemId,
                    usedQuantity: quantity,
                    remainingQuantity,
                    staminaGained,
                    currentStamina: doc.account.stamina,
                    staminaMax: doc.account.staminaMax,
                };
            });
            return result;
        }

        if (action === 'ad/reward') {
            const dk = getDayKey(now);
            const adScene = String(payload.adScene || '') as AdScene;
            const requestId = String(payload.requestId || '');
            const rule = V2_AD_RULES[adScene];
            if (!rule || requestId.length < 4) {
                throw new LocalEngineError('VALIDATION_ERROR', '无效的广告发奖参数');
            }

            const { result, replayed } = this.runIdempotent(doc, requestId, `ad_${adScene}`, now, () => {
                const qKey = `${adScene}:${dk}`;
                const log = doc.adQuotas[qKey];
                if (rule.dailyLimit > 0 && log && log.usedCount >= rule.dailyLimit) {
                    throw new LocalEngineError('AD_DAILY_LIMIT', '今日该广告次数已达上限，请明天再来');
                }
                if (log && rule.cooldownSeconds > 0) {
                    const elapsed = (now.getTime() - Date.parse(log.lastUsedAt)) / 1000;
                    if (elapsed < rule.cooldownSeconds) {
                        throw new LocalEngineError('AD_COOLDOWN', `冷却中，请 ${Math.ceil(rule.cooldownSeconds - elapsed)} 秒后再试`);
                    }
                }
                let grant: Record<string, unknown> = {};
                if (adScene === 'stamina_refill') {
                    this.syncStamina(doc, now);
                    const gain = rule.staminaAmount || 10;
                    doc.account.stamina = Math.min(doc.account.staminaMax + 50, doc.account.stamina + gain);
                    grant = { staminaGained: gain, currentStamina: doc.account.stamina };
                } else if (rule.propId) {
                    if (payload.consumeImmediately) {
                        grant = {
                            propId: rule.propId,
                            consumedImmediately: true,
                            quantity: this.getInvQty(doc, 'prop', rule.propId),
                        };
                    } else {
                        const cap = getItemInventoryCap('prop', rule.propId);
                        const cur = this.getInvQty(doc, 'prop', rule.propId);
                        if (cap !== null && cur >= cap) {
                            throw new LocalEngineError('ITEM_CAP_REACHED', `该道具已达持有上限（${cap}），请先使用`);
                        }
                        const qty = this.addInvQty(doc, 'prop', rule.propId, 1);
                        grant = { propId: rule.propId, quantity: qty };
                    }
                } else if (rule.boosterId) {
                    if (payload.consumeImmediately) {
                        const sessionId = String(payload.sessionId || '');
                        const session = sessionId ? doc.sessions[sessionId] : null;
                        if (!session) throw new LocalEngineError('SESSION_NOT_FOUND', '战斗会话不存在');
                        if (session.status !== 'playing') throw new LocalEngineError('SESSION_ALREADY_SETTLED', '战斗会话已结算');
                        if (session.boosterId === rule.boosterId) throw new LocalEngineError('BOOSTER_ALREADY_ACTIVE', '本局超频已开启');
                        session.boosterId = rule.boosterId;
                        this.ensureMissions(doc, now);
                        const claimableMissions = this.advanceMissions(doc, { type: 'use_overclock', amount: 1 }, now);
                        grant = {
                            boosterId: rule.boosterId,
                            consumedImmediately: true,
                            sessionId,
                            quantity: this.getInvQty(doc, 'booster', rule.boosterId),
                            claimableMissions,
                        };
                    } else {
                        const cap = getItemInventoryCap('booster', rule.boosterId);
                        const cur = this.getInvQty(doc, 'booster', rule.boosterId);
                        if (cap !== null && cur >= cap) {
                            throw new LocalEngineError('ITEM_CAP_REACHED', `该道具已达持有上限（${cap}），请先使用`);
                        }
                        const qty = this.addInvQty(doc, 'booster', rule.boosterId, 1);
                        grant = { boosterId: rule.boosterId, quantity: qty };
                    }
                } else if (adScene === 'revive_clear') {
                    grant = { revived: true };
                } else if (adScene === 'endless_refresh') {
                    this.ensureMissions(doc, now);
                    const group = this.ensureEndlessGroup(doc, now);
                    const { refreshCount, refreshedCount } = this.refreshUnclearedEndlessStages(doc, group);
                    grant = { refreshed: true, refreshCount, refreshedCount };
                } else if (adScene === 'unlock_scene') {
                    const sc = getSceneById(String(payload.targetSceneId || ''));
                    if (!sc || !SCENES.some((s) => s.id === payload.targetSceneId)) {
                        throw new LocalEngineError('INVALID_SCENE_ID', '未知的星域 ID');
                    }
                    doc.sceneUnlocks[sc.id] = { unlockMethod: 'ad', unlockedAt: now.toISOString() };
                    grant = { unlockedSceneId: sc.id, permanent: true };
                } else if (adScene === 'unlock_level') {
                    const lv = Number(payload.targetLevel);
                    if (!Number.isInteger(lv) || lv < 1 || lv > TOTAL_CAMPAIGN_LEVELS) {
                        throw new LocalEngineError('INVALID_LEVEL', '无效的关卡编号');
                    }
                    const sc = getSceneForLevel(lv);
                    if (!this.isSceneUnlocked(doc, sc.id)) {
                        throw new LocalEngineError('SCENE_LOCKED', '请先解锁该星域');
                    }
                    const lvKey = String(lv);
                    doc.levels[lvKey] = doc.levels[lvKey] || {
                        bestStars: 0,
                        clearCount: 0,
                        firstClearedAt: null,
                        adUnlocked: false,
                    };
                    doc.levels[lvKey].adUnlocked = true;
                    grant = { unlockedLevel: lv, sceneId: sc.id, permanent: true };
                }

                doc.adQuotas[qKey] = {
                    adScene,
                    dayKey: dk,
                    usedCount: (log ? log.usedCount : 0) + 1,
                    lastUsedAt: now.toISOString(),
                };
                this.persist(now);
                return {
                    adScene,
                    usedCount: doc.adQuotas[qKey].usedCount,
                    dailyLimit: rule.dailyLimit,
                    grant,
                };
            });
            return { ...result, replayed };
        }

        if (action === 'scene/milestone/claim') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'scene_milestone_claim', now, () => {
                const sceneId = String(payload.sceneId || '');
                const targetStars = Math.floor(Number(payload.targetStars));
                const sc = SCENES.find((s) => s.id === sceneId);
                const reward = sc ? getSceneMilestoneReward(sc.id, targetStars) : null;
                if (!sc || !reward) throw new LocalEngineError('INVALID_MILESTONE', '无效的星域里程碑');
                doc.sceneMilestones = doc.sceneMilestones || {};
                const claimed: number[] = Array.isArray(doc.sceneMilestones[sceneId]) ? doc.sceneMilestones[sceneId] : [];
                if (claimed.includes(targetStars)) throw new LocalEngineError('MILESTONE_ALREADY_CLAIMED', '该里程碑奖励已领取');
                if (this.getSceneStarsFromDoc(doc, sc) < targetStars) {
                    throw new LocalEngineError('MILESTONE_NOT_READY', '该星域星数尚未达标');
                }
                this.ensureMissions(doc, now);
                claimed.push(targetStars);
                doc.sceneMilestones[sceneId] = claimed;
                doc.account.cores += reward.cores;
                const itemsGranted: Array<{ itemType: string; itemId: string; quantity: number }> = [];
                let overflowConvertedCores = 0;
                for (const it of reward.items) {
                    const g = this.grantItemWithCap(doc, it.itemType, it.itemId, it.quantity);
                    if (g.grantedQty > 0) itemsGranted.push({ itemType: it.itemType, itemId: it.itemId, quantity: g.grantedQty });
                    overflowConvertedCores += g.convertedCores;
                }
                const claimableMissions = this.advanceMissions(doc, { type: 'earn_cores', amount: reward.cores }, now);
                this.persist(now);
                return { sceneId, targetStars, coresReward: reward.cores, itemsGranted, overflowConvertedCores, claimableMissions };
            });
            return result;
        }

        if (action === 'event/shield_charge') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'event_shield_charge', now, () => {
                const materialId = String(payload.materialId || '');
                const mat = MATERIAL_MAP.get(materialId);
                if (!mat || !mat.enabled || mat.quality !== 'common') {
                    throw new LocalEngineError('INVALID_ITEM', '仅支持使用普通材料为基地护盾充能');
                }
                doc.baseShield = doc.baseShield || { charge: 0 };
                const curCharge = Math.max(0, Math.min(BASE_SHIELD_MAX, Number(doc.baseShield.charge || 0)));
                if (curCharge >= BASE_SHIELD_MAX) {
                    throw new LocalEngineError('SHIELD_ALREADY_FULL', '基地护盾已充能至 100%');
                }
                const perCommon = this.getMatrixPassivesForDoc(doc).shieldChargePerCommon;
                const maxNeed = Math.ceil((BASE_SHIELD_MAX - curCharge) / perCommon);
                const requestedQty = Math.max(1, Math.min(10, Math.floor(Number(payload.quantity) || 1)));
                const usedQuantity = Math.min(requestedQty, maxNeed);
                const remainingMaterialQuantity = this.addInvQty(doc, 'material', materialId, -usedQuantity);
                const nextCharge = Math.min(BASE_SHIELD_MAX, curCharge + usedQuantity * perCommon);
                doc.baseShield.charge = nextCharge;
                this.persist(now);
                return {
                    charge: nextCharge,
                    maxCharge: BASE_SHIELD_MAX,
                    materialId,
                    usedQuantity,
                    remainingMaterialQuantity,
                };
            });
            return result;
        }

        if (action === 'event/resolve') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'event_resolve', now, () => {
                this.ensureMissions(doc, now);
                const ev = this.syncSpaceEvent(doc, now);
                if (!ev || (payload.eventId && ev.id !== String(payload.eventId))) {
                    throw new LocalEngineError('EVENT_NOT_FOUND', '当前危机事件不存在或已过期');
                }

                const uncommonMats = V2_MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'uncommon');
                const rareMats = V2_MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'rare');
                const rewardMaterials: Array<{ materialId: string; name: string; quantity: number }> = [];
                const restoredMaterials: Array<{ itemType: string; itemId: string; quantity: number }> = [];
                const claimableMissions: string[] = [];

                if (ev.shieldIntercepted) {
                    const coresAwarded = Number(ev.rewardPreview?.cores || 60);
                    doc.account.cores += coresAwarded;
                    claimableMissions.push(...this.advanceMissions(doc, { type: 'earn_cores', amount: coresAwarded }, now));
                    if (uncommonMats.length > 0) {
                        const pick = uncommonMats[Math.floor(this.rngFn() * uncommonMats.length) % uncommonMats.length];
                        this.addInvQty(doc, 'material', pick.id, 1);
                        rewardMaterials.push({ materialId: pick.id, name: pick.name, quantity: 1 });
                        claimableMissions.push(
                            ...this.advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: pick.id }, now)
                        );
                    }
                    doc.spaceEvent = null;
                    this.persist(now);
                    return {
                        resolved: true,
                        eventType: ev.type,
                        shieldIntercepted: true,
                        coresAwarded,
                        restoredMaterials,
                        rewardMaterials,
                        claimableMissions: Array.from(new Set(claimableMissions)),
                    };
                }

                const costCores = Math.max(0, Number(ev.repairCostCores || 0));
                if (doc.account.cores < costCores) {
                    throw new LocalEngineError('INSUFFICIENT_CORES', '晶核不足，请先通过闯关或领取产出获取');
                }
                for (const mat of ev.repairCostMaterials || []) {
                    if (this.getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
                        throw new LocalEngineError('INSUFFICIENT_ITEM', '修复所需材料不足');
                    }
                }
                doc.account.cores -= costCores;
                for (const mat of ev.repairCostMaterials || []) {
                    this.addInvQty(doc, mat.itemType, mat.itemId, -mat.quantity);
                }

                // 返还海盗劫掠扣押的材料
                for (const sm of ev.seizedMaterials || []) {
                    this.addInvQty(doc, sm.itemType, sm.itemId, sm.quantity);
                    restoredMaterials.push({ ...sm });
                }

                const coresAwarded = Math.max(0, Number(ev.rewardPreview?.cores || 0));
                if (coresAwarded > 0) {
                    doc.account.cores += coresAwarded;
                    claimableMissions.push(...this.advanceMissions(doc, { type: 'earn_cores', amount: coresAwarded }, now));
                }

                const rewardPool =
                    ev.type === 'alien_blockade' && this.rngFn() < 0.45 && rareMats.length > 0
                        ? rareMats
                        : uncommonMats;
                if (rewardPool.length > 0) {
                    const pick = rewardPool[Math.floor(this.rngFn() * rewardPool.length) % rewardPool.length];
                    this.addInvQty(doc, 'material', pick.id, 1);
                    rewardMaterials.push({ materialId: pick.id, name: pick.name, quantity: 1 });
                    claimableMissions.push(
                        ...this.advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: pick.id }, now)
                    );
                }

                doc.spaceEvent = null;
                this.persist(now);
                return {
                    resolved: true,
                    eventType: ev.type,
                    shieldIntercepted: false,
                    coresAwarded,
                    restoredMaterials,
                    rewardMaterials,
                    claimableMissions: Array.from(new Set(claimableMissions)),
                };
            });
            return result;
        }

        if (action === 'endless/refresh') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'endless_refresh_free', now, () => {
                if (this.getSceneClearedCount(doc, 'star_mine') < ENDLESS_UNLOCK_LEVEL) {
                    throw new LocalEngineError('ENDLESS_LOCKED', '请先通关星际矿场全部 20 关');
                }
                this.ensureMissions(doc, now);
                const group = this.ensureEndlessGroup(doc, now);
                const freeState = this.getEndlessFreeRefreshState(doc, now);
                if (freeState.remaining <= 0) {
                    throw new LocalEngineError('NO_FREE_REFRESH', '今日免费刷新次数已用完，可观看视频继续刷新');
                }
                const { refreshCount, refreshedCount } = this.refreshUnclearedEndlessStages(doc, group);
                doc.endlessFreeRefresh = {
                    dayKey: freeState.dayKey,
                    usedCount: freeState.usedCount + 1,
                };
                this.persist(now);
                const endlessGroup = this.formatEndlessGroupPayload(doc, now);
                return {
                    refreshed: true,
                    refreshCount,
                    refreshedCount,
                    freeRefreshLimit: endlessGroup.freeRefreshLimit,
                    freeRefreshUsed: endlessGroup.freeRefreshUsed,
                    freeRefreshRemaining: endlessGroup.freeRefreshRemaining,
                    endlessGroup,
                };
            });
            return result;
        }

        if (action === 'endless/next_round') {
            const { result } = this.runIdempotent(doc, String(payload.requestId || ''), 'endless_next_round', now, () => {
                if (this.getSceneClearedCount(doc, 'star_mine') < ENDLESS_UNLOCK_LEVEL) {
                    throw new LocalEngineError('ENDLESS_LOCKED', '请先通关星际矿场全部 20 关');
                }
                this.ensureMissions(doc, now);
                const cur = this.ensureEndlessGroup(doc, now);
                if (!(cur.stages as any[]).every((s) => s.cleared)) {
                    throw new LocalEngineError('ENDLESS_ROUND_INCOMPLETE', '请先通关当前全部 5 个裂隙关卡');
                }
                doc.endlessGroup = this.generateFreshEndlessGroup(doc, getDayKey(now), (cur.roundIndex || 1) + 1);
                this.persist(now);
                return this.formatEndlessGroupPayload(doc, now);
            });
            return result;
        }

        throw new LocalEngineError('UNKNOWN_ACTION', `暂不支持的操作: ${action}`);
    }
}

export const defaultLocalGameEngine = new LocalGameEngine();
