import {
    ENDLESS_UNLOCK_LEVEL,
    getSceneById,
    getSceneForLevel,
    SceneId,
    SCENES,
    TOTAL_CAMPAIGN_LEVELS,
} from '../data/GameTypes';
import { getStarMapNode } from '../data/StarMapConfig';
import { ApiClient } from '../net/ApiClient';
import { ServerClock } from '../net/ServerClock';
import {
    COMMON_POOL_PITY_KEY,
    getAdRule,
    SCENE_MILESTONE_TIERS,
    V2_STAMINA_RULES,
    type AdScene,
    type ItemType,
} from '../data/V2Config';

export type GamePhase =
    | 'home'
    | 'base'
    | 'starmap'
    | 'select'
    | 'endless'
    | 'mission'
    | 'warehouse'
    | 'playing'
    | 'codex'
    | 'rank';

export type InventoryPropKey = 'undo' | 'shuffle' | 'extra_slot' | 'magnet';

export interface PropInventory {
    undo: number;
    shuffle: number;
    extra_slot: number;
    magnet: number;
}

export interface UserProfile {
    nickName: string;
    avatarUrl: string;
}

export interface ServerAccountState {
    cores: number;
    stamina: number;
    staminaMax: number;
    nextRegenInSeconds: number;
    currentLevel: number;
    maxClearedLevel: number;
    totalStars: number;
    endlessBestWave: number;
    endlessCurrentWave: number;
    tutorialCompleted: boolean;
    trackedMissionId: string | null;
    endlessUnlocked: boolean;
}

export interface ServerLevelRecord {
    level: number;
    bestStars: number;
    clearCount: number;
    adUnlocked: boolean;
    firstCleared: boolean;
}

export interface ServerInventoryItem {
    itemType: ItemType;
    itemId: string;
    quantity: number;
}

export interface ServerDropPity {
    level: number;
    materialId: string;
    missCount: number;
}

export interface ServerCraftQueueEntry {
    id: string;
    recipeId: string;
    output: { itemType: ItemType; itemId: string; quantity: number };
    startedAt: string;
    finishAt: string;
}

export interface ServerBuildingPendingYield {
    pendingCores: number;
    pendingStaminaPacks: number;
    elapsedSeconds: number;
    capped: boolean;
}

export interface ServerBuildingState {
    buildingId: string;
    level: number;
    status: 'locked' | 'idle' | 'upgrading';
    upgradeEndAt: string | null;
    upgradeTargetLevel?: number | null;
    upgradeStartedAt?: string | null;
    upgradeFinishAt?: string | null;
    prodLastClaimAt: string | null;
    pendingYield: ServerBuildingPendingYield | null;
    craftQueue: ServerCraftQueueEntry[];
    readyCraftCount: number;
    dailyCraftCounts: Record<string, number>;
}

export interface ServerMissionState {
    missionId: string;
    periodKey: string;
    category: 'daily' | 'construction' | 'timed' | 'achievement';
    progress: number;
    target: number;
    status: 'active' | 'claimable' | 'claimed';
    config: any;
}

export interface ServerDailyBonusState {
    dayKey: string;
    tier: number;
    completed: number;
    total: number;
    status: 'active' | 'claimable' | 'claimed';
    rewardCores: number;
    rewardItems: Array<{ itemType: ItemType; itemId: string; quantity: number }>;
}

export interface ServerAdQuota {
    adScene: string;
    dayKey: string;
    usedCount: number;
    lastUsedAt: string;
}

export interface ServerRedDots {
    base: boolean;
    mission: boolean;
    claimableMissionCount: number;
    event?: boolean;
    sceneMilestone?: boolean;
}

export interface ServerSceneMilestoneTier {
    targetStars: number;
    status: 'locked' | 'claimable' | 'claimed';
}

export interface ServerSceneMilestone {
    sceneId: string;
    stars: number;
    tiers: ServerSceneMilestoneTier[];
}

export interface ServerBaseShieldState {
    charge: number;
    maxCharge: number;
    chargePerCommon: number;
}

export type SpaceEventType = 'meteor_storm' | 'alien_blockade' | 'pirate_raid';

export interface ServerSpaceEventState {
    id: string;
    type: SpaceEventType;
    status: 'active' | 'shield_intercepted';
    dayKey: string;
    title: string;
    description: string;
    effectText: string;
    createdAt: string;
    expiresAt: string;
    remainingSeconds: number;
    targetBuildingId?: string;
    targetSceneId?: SceneId;
    seizedMaterials: Array<{ itemType: 'material'; itemId: string; quantity: number }>;
    repairCostCores: number;
    repairCostMaterials: Array<{ itemType: 'material'; itemId: string; quantity: number }>;
    rewardPreview: { cores: number; rewardText: string };
    shieldIntercepted: boolean;
}

export interface ServerEndlessDrop {
    materialId: string;
    name: string;
    quality: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
    isSpecial: boolean;
    baseChance: number;
    missCount: number;
    effectiveChance: number;
    guaranteedIn: number;
    isTaskTarget: boolean;
}

export interface ServerEndlessNodeStage {
    slotIndex: number;
    nodeId: string;
    patternLevel: number;
    seed: number;
    tier: 'normal' | 'hard' | 'nightmare';
    gridSize: number;
    initialSlots: number;
    mysteryRatio: number;
    iceRatio: number;
    linkedPairs: number;
    rewardCores: number;
    cleared: boolean;
    clearedAt: string | null;
    drops: ServerEndlessDrop[];
}

export interface ServerEndlessGroupState {
    dayKey: string;
    roundIndex: number;
    refreshCount: number;
    freeRefreshLimit: number;
    freeRefreshUsed: number;
    freeRefreshRemaining: number;
    allCleared: boolean;
    nextAutoRefreshAt: string;
    stages: ServerEndlessNodeStage[];
}

export interface ServerPlayerState {
    user: { id: string; nickName: string; avatarUrl: string };
    account: ServerAccountState;
    unlockedScenes: string[];
    sceneUnlocks: Array<{ sceneId: string; unlockMethod: string; unlockedAt: string }>;
    levels: ServerLevelRecord[];
    inventory: ServerInventoryItem[];
    dropPities: ServerDropPity[];
    buildings: ServerBuildingState[];
    missions: ServerMissionState[];
    dailyBonus?: ServerDailyBonusState;
    dailyLoginGift?: { dayKey: string; grantedQty: number; overflowConvertedCores: number } | null;
    endlessGroup?: ServerEndlessGroupState;
    baseShield?: ServerBaseShieldState;
    spaceEvent?: ServerSpaceEventState | null;
    sceneMilestones?: ServerSceneMilestone[];
    adQuotas: ServerAdQuota[];
    redDots: ServerRedDots;
}

export interface SaveView {
    currentLevel: number;
    maxClearedLevel: number;
    levelStars: Record<number, number>;
    endlessBestWave: number;
    endlessCurrentWave: number;
    totalCoresCarried: number; // V2 口径：对应服务端晶核余额 cores
    tutorialCompleted: boolean;
    propInventory: PropInventory;
    userProfile?: UserProfile;
}

function createEmptySaveView(): SaveView {
    return {
        currentLevel: 1,
        maxClearedLevel: 0,
        levelStars: {},
        endlessBestWave: 0,
        endlessCurrentWave: 1,
        totalCoresCarried: 0,
        tutorialCompleted: false,
        propInventory: { undo: 0, shuffle: 0, extra_slot: 0, magnet: 0 },
    };
}

/**
 * V2.0 联网权威状态仓（丢弃旧版单机本地存档 robocore_campaign_save_v1）
 * 保留 save 兼容视图与只读查询方法，确保 WorldMapView 等既有模块平滑过渡。
 */
export class GameState {
    private static _instance: GameState | null = null;
    public phase: GamePhase = 'home';
    public onlineReady = false;
    public lastSyncMs = 0;
    public serverState: ServerPlayerState | null = null;
    public save: SaveView = createEmptySaveView();

    private levelMap = new Map<number, ServerLevelRecord>();
    private unlockedSceneSet = new Set<string>(['star_mine']);
    private inventoryMap = new Map<string, number>();
    private buildingMap = new Map<string, ServerBuildingState>();
    private pityMap = new Map<string, number>();

    public static get instance(): GameState {
        if (!this._instance) {
            this._instance = new GameState();
        }
        return this._instance;
    }

    public applyServerState(state: ServerPlayerState): void {
        if (!state || !state.account) return;
        this.serverState = state;
        this.onlineReady = true;
        this.lastSyncMs = ServerClock.nowMs();

        this.levelMap.clear();
        const levelStars: Record<number, number> = {};
        for (const rec of state.levels || []) {
            this.levelMap.set(rec.level, rec);
            if (rec.bestStars > 0) levelStars[rec.level] = rec.bestStars;
        }

        this.unlockedSceneSet = new Set<string>(state.unlockedScenes || ['star_mine']);
        this.unlockedSceneSet.add('star_mine');

        this.inventoryMap.clear();
        const propInventory: PropInventory = { undo: 0, shuffle: 0, extra_slot: 0, magnet: 0 };
        for (const it of state.inventory || []) {
            this.inventoryMap.set(`${it.itemType}:${it.itemId}`, it.quantity);
            if (it.itemType === 'prop' && it.itemId in propInventory) {
                propInventory[it.itemId as InventoryPropKey] = Math.max(0, it.quantity);
            }
        }

        this.buildingMap.clear();
        for (const b of state.buildings || []) {
            this.buildingMap.set(b.buildingId, b);
        }

        this.pityMap.clear();
        for (const p of state.dropPities || []) {
            this.pityMap.set(`${p.level}:${p.materialId}`, p.missCount);
        }

        const resolvedCurrentLevel = this.computeMainlineLevel(levelStars);
        this.save = {
            currentLevel: resolvedCurrentLevel,
            maxClearedLevel: Math.max(0, Math.min(TOTAL_CAMPAIGN_LEVELS, state.account.maxClearedLevel || 0)),
            levelStars,
            endlessBestWave: state.account.endlessBestWave || 0,
            endlessCurrentWave: Math.max(1, state.account.endlessCurrentWave || 1),
            totalCoresCarried: state.account.cores || 0,
            tutorialCompleted: Boolean(state.account.tutorialCompleted),
            propInventory,
            userProfile: {
                nickName: state.user?.nickName || '星河队长',
                avatarUrl: state.user?.avatarUrl || '',
            },
        };
    }

    private computeMainlineLevel(
        levelStars: Record<number, number> = this.save.levelStars
    ): number {
        const isCleared = (lv: number) => (levelStars[lv] || 0) > 0;
        const isSeq = (lv: number) => {
            const sc = getSceneForLevel(lv);
            for (let k = sc.startLevel; k < lv; k++) {
                if (!isCleared(k)) return false;
            }
            return true;
        };
        // 第一遍：严格按主线顺序寻找首个已解锁星域内前置全通且未通关的关卡
        for (let lv = 1; lv <= TOTAL_CAMPAIGN_LEVELS; lv++) {
            const sc = getSceneForLevel(lv);
            if (this.isSceneUnlocked(sc.id) && isSeq(lv) && !isCleared(lv)) {
                return lv;
            }
        }
        // 第二遍：兜底寻找首个已解锁但未通关的关卡
        for (let lv = 1; lv <= TOTAL_CAMPAIGN_LEVELS; lv++) {
            const sc = getSceneForLevel(lv);
            const unlocked = this.isSceneUnlocked(sc.id) && (
                lv === sc.startLevel || Boolean(this.levelMap.get(lv)?.adUnlocked) || isCleared(lv) || isSeq(lv)
            );
            if (unlocked && !isCleared(lv)) {
                return lv;
            }
        }
        return Object.keys(levelStars).length >= TOTAL_CAMPAIGN_LEVELS ? TOTAL_CAMPAIGN_LEVELS : 1;
    }

    public getMainlineLevel(): number {
        return this.computeMainlineLevel(this.save.levelStars);
    }

    public getDailyLoginGift(): { dayKey: string; grantedQty: number; overflowConvertedCores: number } | null {
        return this.serverState?.dailyLoginGift ?? null;
    }

    public async refreshFromServer(): Promise<ServerPlayerState> {
        const state = await ApiClient.getPlayerState();
        this.applyServerState(state);
        return state;
    }

    public get cores(): number {
        return this.serverState?.account.cores ?? 0;
    }

    public get staminaMax(): number {
        return this.serverState?.account.staminaMax ?? V2_STAMINA_RULES.baseMax;
    }

    public getLiveStamina(): number {
        const acc = this.serverState?.account;
        if (!acc) return V2_STAMINA_RULES.baseMax;
        if (acc.stamina >= acc.staminaMax) return acc.stamina;
        const regenSec = Math.max(1, V2_STAMINA_RULES.regenSeconds || 360);
        const elapsedSec = Math.max(0, Math.floor((ServerClock.nowMs() - this.lastSyncMs) / 1000));
        if (acc.nextRegenInSeconds <= 0 || elapsedSec < acc.nextRegenInSeconds) {
            return acc.stamina;
        }
        const gained = 1 + Math.floor((elapsedSec - acc.nextRegenInSeconds) / regenSec);
        return Math.min(acc.staminaMax, acc.stamina + gained);
    }

    public getNextStaminaRegenSec(): number {
        const acc = this.serverState?.account;
        if (!acc) return 0;
        const live = this.getLiveStamina();
        if (live >= acc.staminaMax) return 0;
        const regenSec = Math.max(1, V2_STAMINA_RULES.regenSeconds || 360);
        const elapsedSec = Math.max(0, Math.floor((ServerClock.nowMs() - this.lastSyncMs) / 1000));
        if (elapsedSec < acc.nextRegenInSeconds) {
            return Math.max(1, acc.nextRegenInSeconds - elapsedSec);
        }
        const rem = (elapsedSec - acc.nextRegenInSeconds) % regenSec;
        return Math.max(1, regenSec - rem);
    }

    public applyLocalStaminaSnapshot(remainingStamina: number, nextRegenInSeconds?: number): void {
        if (!this.serverState?.account) return;
        this.serverState.account.stamina = Math.max(0, Math.floor(remainingStamina));
        if (typeof nextRegenInSeconds === 'number') {
            this.serverState.account.nextRegenInSeconds = Math.max(0, Math.floor(nextRegenInSeconds));
        }
        this.lastSyncMs = ServerClock.nowMs();
    }

    public applyOptimisticStaminaSpend(cost: number): void {
        if (cost <= 0 || !this.serverState?.account) return;
        const live = this.getLiveStamina();
        const next = Math.max(0, live - cost);
        const nextRegen =
            live >= this.staminaMax && next < this.staminaMax
                ? V2_STAMINA_RULES.regenSeconds || 360
                : this.getNextStaminaRegenSec();
        this.applyLocalStaminaSnapshot(next, nextRegen);
    }

    public get redDots(): ServerRedDots {
        return this.serverState?.redDots ?? { base: false, mission: false, claimableMissionCount: 0 };
    }

    public getLevelClearCount(level: number): number {
        return this.levelMap.get(level)?.clearCount ?? 0;
    }

    public isLevelAdUnlocked(level: number): boolean {
        return Boolean(this.levelMap.get(level)?.adUnlocked);
    }

    public getItemQuantity(itemType: ItemType, itemId: string): number {
        return Math.max(0, this.inventoryMap.get(`${itemType}:${itemId}`) ?? 0);
    }

    public getMaterialCount(materialId: string): number {
        return this.getItemQuantity('material', materialId);
    }

    public getStaminaPackCount(packId: string): number {
        return this.getItemQuantity('stamina_pack', packId);
    }

    public getBoosterCount(boosterId: string): number {
        return this.getItemQuantity('booster', boosterId);
    }

    public getBuildingState(buildingId: string): ServerBuildingState | undefined {
        return this.buildingMap.get(buildingId);
    }

    public getPityForLevel(level: number, materialId: string): number {
        return this.pityMap.get(`${level}:${materialId}`) ?? 0;
    }

    /**
     * 拉起激励视频广告前检查本地同步的每日上限与冷却（权威校验仍由云函数 xhqb-api 执行）。
     */
    public checkAdQuota(adScene: AdScene): {
        ok: boolean;
        remaining: number;
        dailyLimit: number;
        cooldownRemainSec: number;
        message?: string;
    } {
        const rule = getAdRule(adScene);
        if (!rule) {
            return { ok: true, remaining: 99, dailyLimit: 99, cooldownRemainSec: 0 };
        }
        const nowMs = ServerClock.nowMs();
        const dayKey = new Date(nowMs + 8 * 3600 * 1000).toISOString().slice(0, 10);
        const entry = (this.serverState?.adQuotas || []).find(
            (q) => q.adScene === adScene && q.dayKey === dayKey
        );
        const used = entry ? entry.usedCount : 0;
        const unlimited = rule.dailyLimit <= 0;
        const remaining = unlimited ? Number.POSITIVE_INFINITY : Math.max(0, rule.dailyLimit - used);
        if (!unlimited && remaining <= 0) {
            return {
                ok: false,
                remaining: 0,
                dailyLimit: rule.dailyLimit,
                cooldownRemainSec: 0,
                message: '今日该广告次数已达上限，请明天再来',
            };
        }
        if (entry && entry.lastUsedAt && rule.cooldownSeconds > 0) {
            const elapsedSec = (nowMs - Date.parse(entry.lastUsedAt)) / 1000;
            if (elapsedSec < rule.cooldownSeconds) {
                const remain = Math.max(1, Math.ceil(rule.cooldownSeconds - elapsedSec));
                return {
                    ok: false,
                    remaining,
                    dailyLimit: rule.dailyLimit,
                    cooldownRemainSec: remain,
                    message: `冷却中，请 ${remain} 秒后再试`,
                };
            }
        }
        return { ok: true, remaining, dailyLimit: rule.dailyLimit, cooldownRemainSec: 0 };
    }

    public getTrackedMission(): ServerMissionState | undefined {
        const list = this.serverState?.missions || [];
        const trackedId = this.serverState?.account.trackedMissionId;
        if (trackedId) {
            const found = list.find((m) => m.missionId === trackedId && m.status !== 'claimed');
            if (found) return found;
        }
        const claimable = list.find((m) => m.status === 'claimable');
        if (claimable) return claimable;
        return list.find((m) => m.category === 'construction' && m.status === 'active')
            || list.find((m) => m.status === 'active');
    }

    public isLevelCleared(level: number): boolean {
        return (this.save.levelStars[level] || 0) > 0;
    }

    public isEndlessUnlocked(): boolean {
        if (this.serverState) return Boolean(this.serverState.account.endlessUnlocked);
        return this.getSceneClearedCount('star_mine') >= ENDLESS_UNLOCK_LEVEL;
    }

    public isSceneUnlocked(sceneId: SceneId): boolean {
        if (this.unlockedSceneSet.has(sceneId)) return true;
        const node = getStarMapNode(sceneId);
        if (!node.unlockPrevSceneId || node.unlockPrevClearedCount <= 0) return true;
        return this.getSceneClearedCount(node.unlockPrevSceneId) >= node.unlockPrevClearedCount;
    }

    public getSceneUnlockProgress(sceneId: SceneId): {
        unlocked: boolean;
        prevSceneName: string;
        cleared: number;
        required: number;
    } {
        const node = getStarMapNode(sceneId);
        if (this.unlockedSceneSet.has(sceneId) || !node.unlockPrevSceneId || node.unlockPrevClearedCount <= 0) {
            return { unlocked: true, prevSceneName: '', cleared: 0, required: 0 };
        }
        const prevScene = getSceneById(node.unlockPrevSceneId);
        const cleared = this.getSceneClearedCount(node.unlockPrevSceneId);
        const required = node.unlockPrevClearedCount;
        return {
            unlocked: cleared >= required,
            prevSceneName: prevScene.name,
            cleared,
            required,
        };
    }

    public isLevelSequential(level: number): boolean {
        if (level < 1 || level > TOTAL_CAMPAIGN_LEVELS) return false;
        const scene = getSceneForLevel(level);
        for (let lv = scene.startLevel; lv < level; lv++) {
            if (!this.isLevelCleared(lv)) return false;
        }
        return true;
    }

    public isLevelUnlocked(level: number): boolean {
        if (level < 1 || level > TOTAL_CAMPAIGN_LEVELS) return false;
        const scene = getSceneForLevel(level);
        if (!this.isSceneUnlocked(scene.id)) return false;
        return (
            level === scene.startLevel
            || this.isLevelAdUnlocked(level)
            || this.isLevelCleared(level)
            || this.isLevelSequential(level)
        );
    }

    public getLevelStars(level: number): number {
        return this.save.levelStars[level] || 0;
    }

    public getTotalStars(): number {
        if (this.serverState) return this.serverState.account.totalStars || 0;
        let sum = 0;
        for (let lv = 1; lv <= TOTAL_CAMPAIGN_LEVELS; lv++) {
            sum += this.save.levelStars[lv] || 0;
        }
        return sum;
    }

    public getSceneClearedCount(sceneId: SceneId): number {
        const scene = SCENES.find((s) => s.id === sceneId);
        if (!scene) return 0;
        let count = 0;
        for (let lv = scene.startLevel; lv <= scene.endLevel; lv++) {
            if (this.isLevelCleared(lv)) count += 1;
        }
        return count;
    }

    public getSceneStars(sceneId: SceneId): number {
        const scene = SCENES.find((s) => s.id === sceneId);
        if (!scene) return 0;
        let sum = 0;
        for (let lv = scene.startLevel; lv <= scene.endLevel; lv++) {
            sum += this.save.levelStars[lv] || 0;
        }
        return sum;
    }

    public getPropCount(key: InventoryPropKey): number {
        return Math.max(0, this.save.propInventory[key] || 0);
    }

    public addProp(key: InventoryPropKey, amount = 1): number {
        const next = Math.max(0, (this.save.propInventory[key] || 0) + amount);
        this.save.propInventory[key] = next;
        this.inventoryMap.set(`prop:${key}`, next);
        return next;
    }

    public consumeProp(key: InventoryPropKey): boolean {
        const cur = this.getPropCount(key);
        if (cur <= 0) return false;
        const next = cur - 1;
        this.save.propInventory[key] = next;
        this.inventoryMap.set(`prop:${key}`, next);
        return true;
    }

    public setUserProfile(nickName: string, avatarUrl: string): void {
        const cleanName = (nickName || '').trim() || '星河队长';
        const cleanAvatar = avatarUrl || '';
        this.save.userProfile = { nickName: cleanName, avatarUrl: cleanAvatar };
        if (this.serverState?.user) {
            this.serverState.user.nickName = cleanName;
            this.serverState.user.avatarUrl = cleanAvatar;
        }
        if (this.onlineReady) {
            void ApiClient.updateProfile(cleanName, cleanAvatar).catch(() => {
                // 静默忽略网络抖动
            });
        }
    }

    // 兼容方法（真实写入由服务端 /battle/finish 完成）
    public recordCampaignWin(_level: number, _stars: number): { unlockedEndlessNow: boolean } {
        return { unlockedEndlessNow: false };
    }

    public recordEndlessWin(_wave: number): void {
        // 服务端权威结算
    }

    public addCarriedCores(_count: number): void {
        // 服务端权威结算
    }

    public getEndlessGroup(): ServerEndlessGroupState | null {
        return this.serverState?.endlessGroup ?? null;
    }

    public getBaseShield(): ServerBaseShieldState {
        return this.serverState?.baseShield ?? { charge: 0, maxCharge: 100, chargePerCommon: 25 };
    }

    public getSpaceEvent(): ServerSpaceEventState | null {
        return this.serverState?.spaceEvent ?? null;
    }

    public getSceneMilestone(sceneId: SceneId): ServerSceneMilestone {
        const found = (this.serverState?.sceneMilestones || []).find((m) => m.sceneId === sceneId);
        if (found) return found;
        return {
            sceneId,
            stars: this.getSceneStars(sceneId),
            tiers: SCENE_MILESTONE_TIERS.map((t) => ({ targetStars: t, status: 'locked' as const })),
        };
    }

    public hasClaimableSceneMilestone(sceneId?: SceneId): boolean {
        const list = this.serverState?.sceneMilestones || [];
        return list.some((m) => (!sceneId || m.sceneId === sceneId) && m.tiers.some((t) => t.status === 'claimable'));
    }

    public getMatrixLevel(): number {
        return this.getBuildingState('mother_matrix')?.level ?? 0;
    }

    public isSceneBlockaded(sceneId: SceneId): boolean {
        const ev = this.serverState?.spaceEvent;
        return Boolean(
            ev && ev.status === 'active' && !ev.shieldIntercepted && ev.type === 'alien_blockade' && ev.targetSceneId === sceneId
        );
    }

    public isBuildingDamaged(buildingId: string): boolean {
        const ev = this.serverState?.spaceEvent;
        return Boolean(
            ev && ev.status === 'active' && !ev.shieldIntercepted && ev.type === 'meteor_storm' && ev.targetBuildingId === buildingId
        );
    }

    public getEndlessPity(materialId: string): number {
        return this.getPityForLevel(0, materialId);
    }

    public getCommonPoolPity(): number {
        return this.getPityForLevel(0, COMMON_POOL_PITY_KEY);
    }

    public getMaterialPity(materialId: string): number {
        return this.getPityForLevel(0, materialId);
    }

    public completeTutorial(): void {
        this.save.tutorialCompleted = true;
        if (this.serverState?.account) {
            this.serverState.account.tutorialCompleted = true;
        }
    }
}
