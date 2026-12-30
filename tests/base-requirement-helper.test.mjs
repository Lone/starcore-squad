import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

// 轻量适配 Cocos 的 extensionless 相对导入（与 resource-levels.test.mjs 一致）
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (
            (specifier.startsWith('./') || specifier.startsWith('../'))
            && !path.extname(specifier)
            && context.parentURL?.startsWith('file://')
        ) {
            const dir = path.dirname(fileURLToPath(context.parentURL));
            const tsCandidate = path.resolve(dir, `${specifier}.ts`);
            if (existsSync(tsCandidate)) return nextResolve(pathToFileURL(tsCandidate).href, context);
        }
        return nextResolve(specifier, context);
    },
});

const {
    evaluateBuildingUpgrade,
    evaluateCraftStart,
    resolveCoresGuideAction,
    resolveMaterialGuide,
} = await import('../assets/scripts/core/BaseRequirementHelper.ts');
const { getBuildingDef, V2_CRAFT_RECIPES } = await import('../assets/scripts/data/V2Config.ts');

function makeSnapshot(overrides = {}) {
    const materials = overrides.materials || {};
    const buildings = overrides.buildings || {};
    const queues = overrides.queues || {};
    const dailyUsed = overrides.dailyUsed || {};
    const unlockedScenes = new Set(overrides.unlockedScenes || ['star_mine']);
    const unlockedLevels = new Set(overrides.unlockedLevels || [1, 2]);
    return {
        clearedLevels: overrides.clearedLevels ?? 1,
        currentLevel: overrides.currentLevel ?? 2,
        cores: overrides.cores ?? 0,
        pendingEnergyCores: overrides.pendingEnergyCores ?? 0,
        claimableMissionCount: overrides.claimableMissionCount ?? 0,
        getMaterialCount: (id) => materials[id] ?? 0,
        isSceneUnlocked: (sceneId) => unlockedScenes.has(sceneId),
        isLevelUnlocked: (lv) => unlockedLevels.has(lv),
        getBuildingLevel: (id) => buildings[id] ?? 0,
        getBuildingQueueInfo: (id) => queues[id] ?? { usedSlots: 0, maxSlots: 1, readyCount: 0 },
        getDailyCraftUsed: (bid, rid) => dailyUsed[`${bid}:${rid}`] ?? 0,
    };
}

describe('BaseRequirementHelper', () => {
    it('未解锁建筑同时列出通关进度与 Lv.1 资源状态，且未满足项排在前面', () => {
        const lab = getBuildingDef('research_lab');
        const snap = makeSnapshot({
            clearedLevels: 1,
            currentLevel: 2,
            cores: 50,
            materials: { mat_crystal_common: 2 },
            unlockedScenes: ['star_mine'],
            unlockedLevels: [1, 2],
        });
        const res = evaluateBuildingUpgrade(snap, lab);
        assert.equal(res.ready, false);
        assert.equal(res.missingCount, 2);
        assert.equal(res.items.length, 3);
        assert.equal(res.items[0].met, false);
        assert.equal(res.items[0].key, 'unlock_cleared');
        assert.match(res.items[0].detail, /1 \/ 3/);
        assert.match(res.items[0].detail, /还差 2 关/);
        assert.deepEqual(res.items[0].action, {
            type: 'level',
            sceneId: 'star_mine',
            level: 2,
            label: '前往闯关',
        });
        assert.equal(res.items[1].met, false);
        assert.equal(res.items[1].key, 'cores');
        assert.equal(res.items[2].met, true);
        assert.equal(res.items[2].key, 'mat_mat_crystal_common');
    });

    it('已满级建筑仅返回 toastOnly', () => {
        const core = getBuildingDef('energy_core');
        const snap = makeSnapshot({ buildings: { energy_core: 5 } });
        const res = evaluateBuildingUpgrade(snap, core);
        assert.equal(res.toastOnly, '已达到最高等级');
        assert.equal(res.items.length, 0);
    });

    it('缺晶核引导遵循 待领产出 > 可领任务 > 前往闯关 优先级', () => {
        const a1 = resolveCoresGuideAction(makeSnapshot({
            pendingEnergyCores: 20,
            claimableMissionCount: 2,
            currentLevel: 5,
        }));
        assert.equal(a1.type, 'claim_energy_core');

        const a2 = resolveCoresGuideAction(makeSnapshot({
            pendingEnergyCores: 0,
            claimableMissionCount: 1,
            currentLevel: 5,
        }));
        assert.equal(a2.type, 'mission');

        const a3 = resolveCoresGuideAction(makeSnapshot({
            pendingEnergyCores: 0,
            claimableMissionCount: 0,
            currentLevel: 5,
        }));
        assert.deepEqual(a3, {
            type: 'level',
            sceneId: 'star_mine',
            level: 5,
            label: '前往闯关',
        });
    });

    it('缺材料智能防死路引导：已解锁关 / 合成 / 星图 / 无尽裂隙', () => {
        // 所有主线关卡均可掉落普通材料 -> 引导前往闯关
        const gLevel = resolveMaterialGuide(makeSnapshot({
            unlockedScenes: ['star_mine'],
            unlockedLevels: [1, 6],
            currentLevel: 6,
        }), 'mat_energy_common');
        assert.deepEqual(gLevel.action, {
            type: 'level',
            sceneId: 'star_mine',
            level: 6,
            label: '前往闯关',
        });

        // 掉落星域均未解锁，但能源研究站 Lv.2 可合成星核矩阵芯片 -> 引导前往合成
        const gCraft = resolveMaterialGuide(makeSnapshot({
            unlockedScenes: ['star_mine'],
            unlockedLevels: [1],
            buildings: { research_lab: 2 },
        }), 'mat_circuit_rare');
        assert.deepEqual(gCraft.action, {
            type: 'base_craft',
            recipeId: 'synth_circuit_rare',
            label: '前往合成',
        });

        // 掉落星域均未解锁且不可合成 -> 引导前往星图
        const gMap = resolveMaterialGuide(makeSnapshot({
            unlockedScenes: ['star_mine'],
            unlockedLevels: [1],
            buildings: { research_lab: 1 },
        }), 'mat_circuit_rare');
        assert.equal(gMap.action?.type, 'starmap');
        assert.equal(gMap.action?.sceneId, 'cyber_city');

        // 无尽材料 -> 引导无尽裂隙
        const gEndless = resolveMaterialGuide(makeSnapshot(), 'mat_rift_shard');
        assert.deepEqual(gEndless.action, {
            type: 'endless',
            materialId: 'mat_rift_shard',
            label: '无尽裂隙',
        });
    });

    it('工坊配方评估：前置建筑不足引导建造/升级、队列满引导扩槽、成品提示领取、每日上限 toastOnly', () => {
        const rareRecipe = V2_CRAFT_RECIPES.find((r) => r.id === 'synth_energy_rare');
        const undoRecipe = V2_CRAFT_RECIPES.find((r) => r.id === 'craft_prop_undo');
        assert.ok(rareRecipe && undoRecipe);

        // 前置建筑等级不足
        const rLocked = evaluateCraftStart(makeSnapshot({
            buildings: { research_lab: 1 },
            cores: 500,
            materials: { mat_energy_uncommon: 5 },
        }), rareRecipe);
        assert.equal(rLocked.ready, false);
        assert.equal(rLocked.items[0].key, 'bld_research_lab');
        assert.deepEqual(rLocked.items[0].action, {
            type: 'base_building',
            buildingId: 'research_lab',
            label: '前往升级',
        });

        // 队列已满且可扩槽（无成品）
        const rQueueExpand = evaluateCraftStart(makeSnapshot({
            buildings: { research_lab: 2 },
            queues: { research_lab: { usedSlots: 1, maxSlots: 1, readyCount: 0 } },
            cores: 500,
            materials: { mat_energy_uncommon: 5 },
        }), rareRecipe);
        assert.equal(rQueueExpand.ready, false);
        const qItem = rQueueExpand.items.find((i) => i.key === 'queue_full');
        assert.ok(qItem);
        assert.deepEqual(qItem.action, {
            type: 'base_building',
            buildingId: 'research_lab',
            label: '升级扩槽',
        });

        // 队列已满但有成品可领 -> 不给外部跳转，提示领取
        const rQueueReady = evaluateCraftStart(makeSnapshot({
            buildings: { research_lab: 2 },
            queues: { research_lab: { usedSlots: 1, maxSlots: 1, readyCount: 1 } },
            cores: 500,
            materials: { mat_energy_uncommon: 5 },
        }), rareRecipe);
        const qReady = rQueueReady.items.find((i) => i.key === 'queue_full');
        assert.ok(qReady);
        assert.equal(qReady.action, undefined);
        assert.match(qReady.detail, /免费领取/);

        // 今日已满 -> toastOnly（V2.1 回溯每日上限 3 次）
        const rLimit = evaluateCraftStart(makeSnapshot({
            buildings: { supply_workshop: 1 },
            dailyUsed: { 'supply_workshop:craft_prop_undo': 3 },
        }), undoRecipe);
        assert.equal(rLimit.toastOnly, '今日该配方制造次数已达上限');

        // 全部满足（V2.1 稀有合成需 450 晶核 + 3 精良）
        const rReady = evaluateCraftStart(makeSnapshot({
            buildings: { research_lab: 2 },
            queues: { research_lab: { usedSlots: 0, maxSlots: 1, readyCount: 0 } },
            cores: 500,
            materials: { mat_energy_uncommon: 3 },
        }), rareRecipe);
        assert.equal(rReady.ready, true);
        assert.equal(rReady.missingCount, 0);
    });
});
