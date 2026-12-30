import { getSceneById, getSceneForLevel } from '../data/GameTypes';
import type { SceneId } from '../data/GameTypes';
import {
    getBuildingDef,
    getItemDisplayName,
    getItemInventoryCap,
    getMaterialDef,
    getMaterialDropLevels,
    V2_CRAFT_RECIPES,
} from '../data/V2Config';
import type { BuildingDef, BuildingId, CraftRecipeDef } from '../data/V2Config';

export type BaseGuideAction =
    | { type: 'level'; sceneId: SceneId; level: number; label: string }
    | { type: 'starmap'; sceneId: SceneId; label: string }
    | { type: 'endless'; materialId?: string; label: string }
    | { type: 'mission'; label: string }
    | { type: 'base_building'; buildingId: BuildingId; label: string }
    | { type: 'base_craft'; recipeId?: string; label: string }
    | { type: 'claim_energy_core'; label: string };

export interface BaseRequirementItem {
    key: string;
    title: string;
    detail: string;
    met: boolean;
    action?: BaseGuideAction;
}

export interface BaseRequirementEvaluation {
    ready: boolean;
    missingCount: number;
    modalTitle: string;
    summary: string;
    items: BaseRequirementItem[];
    toastOnly?: string;
}

export interface BaseBuildingQueueInfo {
    usedSlots: number;
    maxSlots: number;
    readyCount: number;
}

export interface BaseRequirementSnapshot {
    clearedLevels: number;
    currentLevel: number;
    cores: number;
    pendingEnergyCores: number;
    claimableMissionCount: number;
    getMaterialCount: (materialId: string) => number;
    getItemCount?: (itemType: 'material' | 'prop' | 'booster' | 'stamina_pack', itemId: string) => number;
    getQueuedItemCount?: (itemType: 'material' | 'prop' | 'booster' | 'stamina_pack', itemId: string) => number;
    isSceneUnlocked: (sceneId: SceneId) => boolean;
    isLevelUnlocked: (level: number) => boolean;
    getBuildingLevel: (buildingId: string) => number;
    getBuildingQueueInfo: (buildingId: string) => BaseBuildingQueueInfo;
    getDailyCraftUsed: (buildingId: string, recipeId: string) => number;
    dayKey?: string;
}

export function resolveCoresGuideAction(snapshot: BaseRequirementSnapshot): BaseGuideAction {
    if (snapshot.pendingEnergyCores > 0) {
        return { type: 'claim_energy_core', label: '领取产出' };
    }
    if (snapshot.claimableMissionCount > 0) {
        return { type: 'mission', label: '领任务奖' };
    }
    const lv = Math.max(1, snapshot.currentLevel);
    const sc = getSceneForLevel(lv);
    return { type: 'level', sceneId: sc.id, level: lv, label: '前往闯关' };
}

export function resolveMaterialGuide(
    snapshot: BaseRequirementSnapshot,
    materialId: string
): { sourceHint: string; action?: BaseGuideAction } {
    const matDef = getMaterialDef(materialId);
    if (!matDef) {
        return { sourceHint: '通过闯关获取' };
    }

    if (matDef.sourceAllCampaign) {
        const lv = Math.max(1, snapshot.currentLevel);
        const sc = getSceneForLevel(lv);
        return {
            sourceHint: '产出：所有主线关卡均有概率掉落',
            action: { type: 'level', sceneId: sc.id, level: lv, label: '前往闯关' },
        };
    }

    if (matDef.sourceEndless) {
        return {
            sourceHint: '产出：无尽裂隙专属掉落（不可合成）',
            action: { type: 'endless', materialId, label: '无尽裂隙' },
        };
    }

    // 优先匹配当日刷新出该材料的已解锁关卡，其次匹配所在星域已解锁的首个掉落关
    const todayLevels = getMaterialDropLevels(materialId, snapshot.dayKey);
    let targetLv: number | undefined;
    for (const lv of todayLevels) {
        if (snapshot.isLevelUnlocked(lv)) {
            targetLv = lv;
            break;
        }
    }
    if (targetLv === undefined) {
        for (const lv of todayLevels) {
            const sc = getSceneForLevel(lv);
            if (snapshot.isSceneUnlocked(sc.id)) {
                targetLv = lv;
                break;
            }
        }
    }
    if (targetLv !== undefined) {
        const sc = getSceneForLevel(targetLv);
        return {
            sourceHint: `今日掉落：${sc.name} 第 ${targetLv} 关`,
            action: { type: 'level', sceneId: sc.id, level: targetLv, label: `前往第${targetLv}关` },
        };
    }

    // 掉落星域均未解锁，检查是否可在能源研究站升阶合成
    const synthRecipe = V2_CRAFT_RECIPES.find(
        (r) => r.buildingId === 'research_lab'
            && r.output.itemType === 'material'
            && r.output.itemId === materialId
    );
    if (synthRecipe && snapshot.getBuildingLevel('research_lab') >= synthRecipe.minBuildingLevel) {
        return {
            sourceHint: '可通过【能源研究站】升阶合成获取',
            action: { type: 'base_craft', recipeId: synthRecipe.id, label: '前往合成' },
        };
    }

    // 均不可达时引导星图前往目标星域解锁
    const firstLv = todayLevels[0];
    const sc = firstLv
        ? getSceneForLevel(firstLv)
        : matDef.sourceScenes[0]
            ? getSceneById(matDef.sourceScenes[0])
            : getSceneById('star_mine');
    return {
        sourceHint: firstLv ? `需先解锁【${sc.name}】· 今日第 ${firstLv} 关掉落` : `需先解锁【${sc.name}】`,
        action: { type: 'starmap', sceneId: sc.id, label: '前往星图' },
    };
}

function buildCoresRequirementItem(
    snapshot: BaseRequirementSnapshot,
    requiredCores: number
): BaseRequirementItem {
    const owned = snapshot.cores;
    const met = owned >= requiredCores;
    const diff = Math.max(0, requiredCores - owned);
    if (met) {
        return {
            key: 'cores',
            title: '晶核',
            detail: `拥有 ${owned} / 需要 ${requiredCores}`,
            met: true,
        };
    }
    const action = resolveCoresGuideAction(snapshot);
    let sourceHint = '可通过闯关挑战获取';
    if (action.type === 'claim_energy_core') {
        sourceHint = `能源核心有 ${snapshot.pendingEnergyCores} 晶核可领`;
    } else if (action.type === 'mission') {
        sourceHint = `有 ${snapshot.claimableMissionCount} 项任务奖励可领`;
    }
    return {
        key: 'cores',
        title: '晶核',
        detail: `拥有 ${owned}/${requiredCores}，还差 ${diff} · ${sourceHint}`,
        met: false,
        action,
    };
}

function buildMaterialRequirementItem(
    snapshot: BaseRequirementSnapshot,
    materialId: string,
    itemType: 'material' | 'prop' | 'booster' | 'stamina_pack',
    requiredQty: number
): BaseRequirementItem {
    const name = getItemDisplayName(itemType, materialId);
    const owned = snapshot.getMaterialCount(materialId);
    const met = owned >= requiredQty;
    const diff = Math.max(0, requiredQty - owned);
    if (met) {
        return {
            key: `mat_${materialId}`,
            title: name,
            detail: `拥有 ${owned} / 需要 ${requiredQty}`,
            met: true,
        };
    }
    const guide = resolveMaterialGuide(snapshot, materialId);
    return {
        key: `mat_${materialId}`,
        title: name,
        detail: `拥有 ${owned}/${requiredQty}，还差 ${diff} · ${guide.sourceHint}`,
        met: false,
        action: guide.action,
    };
}

function finalizeEvaluation(
    items: BaseRequirementItem[],
    modalTitle: string
): BaseRequirementEvaluation {
    // 保持各自相对顺序，未满足项排在前面
    const sorted = [
        ...items.filter((i) => !i.met),
        ...items.filter((i) => i.met),
    ];
    const missingCount = sorted.filter((i) => !i.met).length;
    return {
        ready: missingCount === 0,
        missingCount,
        modalTitle,
        summary: `还差 ${missingCount} 项条件，点击右侧按钮可快速前往获取：`,
        items: sorted,
    };
}

export function evaluateBuildingUpgrade(
    snapshot: BaseRequirementSnapshot,
    def: BuildingDef
): BaseRequirementEvaluation {
    const curLv = snapshot.getBuildingLevel(def.id);
    if (curLv >= def.maxLevel) {
        return {
            ready: false,
            missingCount: 0,
            modalTitle: '',
            summary: '',
            items: [],
            toastOnly: '已达到最高等级',
        };
    }

    const nextLv = curLv + 1;
    const nextCfg = def.levels.find((l) => l.level === nextLv);
    const items: BaseRequirementItem[] = [];

    if (curLv === 0 && def.unlockMinClearedLevels > 0) {
        const need = def.unlockMinClearedLevels;
        const met = snapshot.clearedLevels >= need;
        const diff = Math.max(0, need - snapshot.clearedLevels);
        const curLvTarget = Math.max(1, snapshot.currentLevel);
        const curScene = getSceneForLevel(curLvTarget);
        items.push({
            key: 'unlock_cleared',
            title: '通关进度',
            detail: met
                ? `已通关 ${snapshot.clearedLevels} / ${need} 关`
                : `已通关 ${snapshot.clearedLevels} / ${need} 关，还差 ${diff} 关`,
            met,
            action: met
                ? undefined
                : { type: 'level', sceneId: curScene.id, level: curLvTarget, label: '前往闯关' },
        });
    }

    const tierNeed = nextCfg?.requiredClearedLevels ?? 0;
    if (tierNeed > 0 && !(curLv === 0 && tierNeed <= def.unlockMinClearedLevels)) {
        const met = snapshot.clearedLevels >= tierNeed;
        const curLvTarget = Math.max(1, snapshot.currentLevel);
        const curScene = getSceneForLevel(curLvTarget);
        items.push({
            key: 'tier_cleared',
            title: `第 ${nextLv} 阶工程门槛`,
            detail: met
                ? `已通关 ${snapshot.clearedLevels} / ${tierNeed} 关`
                : `已通关 ${snapshot.clearedLevels} / ${tierNeed} 关，还差 ${tierNeed - snapshot.clearedLevels} 关`,
            met,
            action: met
                ? undefined
                : { type: 'level', sceneId: curScene.id, level: curLvTarget, label: '前往闯关' },
        });
    }

    if ((nextCfg?.upgradeCores ?? 0) > 0) {
        items.push(buildCoresRequirementItem(snapshot, nextCfg!.upgradeCores));
    }

    for (const mc of nextCfg?.upgradeMaterials || []) {
        items.push(buildMaterialRequirementItem(snapshot, mc.itemId, mc.itemType, mc.quantity));
    }

    const actionVerb = curLv === 0 ? '建造' : '升级';
    const modalTitle = `${actionVerb}【${def.name}${curLv > 0 ? ` Lv.${nextLv}` : ''}】条件不足`;
    return finalizeEvaluation(items, modalTitle);
}

export function evaluateCraftStart(
    snapshot: BaseRequirementSnapshot,
    recipe: CraftRecipeDef
): BaseRequirementEvaluation {
    const usedToday = snapshot.getDailyCraftUsed(recipe.buildingId, recipe.id);
    if (recipe.dailyLimit > 0 && usedToday >= recipe.dailyLimit) {
        return {
            ready: false,
            missingCount: 0,
            modalTitle: '',
            summary: '',
            items: [],
            toastOnly: '今日该配方制造次数已达上限',
        };
    }

    const bDef = getBuildingDef(recipe.buildingId);
    const bName = bDef?.name || (recipe.buildingId === 'research_lab' ? '能源研究站' : '战术补给工坊');
    const bLv = snapshot.getBuildingLevel(recipe.buildingId);
    const bMet = bLv >= recipe.minBuildingLevel;

    const items: BaseRequirementItem[] = [
        {
            key: `bld_${recipe.buildingId}`,
            title: `${bName}等级`,
            detail: bMet
                ? `${bName} Lv.${bLv}（需 Lv.${recipe.minBuildingLevel}）`
                : `当前 Lv.${bLv} / 需要 Lv.${recipe.minBuildingLevel}`,
            met: bMet,
            action: bMet
                ? undefined
                : {
                    type: 'base_building',
                    buildingId: recipe.buildingId,
                    label: bLv === 0 ? '前往建造' : '前往升级',
                },
        },
    ];

    if (bMet) {
        const q = snapshot.getBuildingQueueInfo(recipe.buildingId);
        if (q.usedSlots >= q.maxSlots) {
            if (q.readyCount > 0) {
                items.push({
                    key: 'queue_full',
                    title: '生产队列',
                    detail: `当前队列已满（${q.usedSlots}/${q.maxSlots}），上方有 ${q.readyCount} 项成品可免费领取`,
                    met: false,
                });
            } else {
                const canExpand = Boolean(
                    bDef
                    && bLv < bDef.maxLevel
                    && bDef.levels.some((l) => l.level > bLv && (l.queueSlots ?? 0) > q.maxSlots)
                );
                items.push({
                    key: 'queue_full',
                    title: '生产队列',
                    detail: canExpand
                        ? `当前队列已满（${q.usedSlots}/${q.maxSlots}），可等待完成或升级建筑扩槽`
                        : `当前队列已满（${q.usedSlots}/${q.maxSlots}），请等待完成或使用晶核加速`,
                    met: false,
                    action: canExpand
                        ? { type: 'base_building', buildingId: recipe.buildingId, label: '升级扩槽' }
                        : undefined,
                });
            }
        }
    }

    const outCap = getItemInventoryCap(recipe.output.itemType, recipe.output.itemId);
    if (outCap !== null && snapshot.getItemCount) {
        const ownedOut = snapshot.getItemCount(recipe.output.itemType, recipe.output.itemId);
        const queuedOut = snapshot.getQueuedItemCount?.(recipe.output.itemType, recipe.output.itemId) ?? 0;
        if (ownedOut + queuedOut + recipe.output.quantity > outCap) {
            items.push({
                key: 'item_cap',
                title: '库存上限',
                detail: queuedOut > 0
                    ? `持有 ${ownedOut} + 队列 ${queuedOut} / 上限 ${outCap}，请先使用后再制造`
                    : `已达持有上限（${ownedOut}/${outCap}），请先在关卡中使用后再制造`,
                met: false,
            });
        }
    }

    if (recipe.costCores > 0) {
        items.push(buildCoresRequirementItem(snapshot, recipe.costCores));
    }

    for (const cm of recipe.costMaterials || []) {
        items.push(buildMaterialRequirementItem(snapshot, cm.itemId, cm.itemType, cm.quantity));
    }

    return finalizeEvaluation(items, `开始【${recipe.name}】条件不足`);
}
