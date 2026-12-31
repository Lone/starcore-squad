import { getServiceAdapter } from './ServiceAdapterFactory';
import type { ServiceAction, ServiceEnvelope } from './ServiceContract';
import { ServerClock } from './ServerClock';
import type { AdScene, StaminaPackId } from '../data/V2Config';

export const CLOUD_FUNCTION_NAME = 'xhqb-api';

export class ApiError extends Error {
    public readonly code: string;

    constructor(code: string, message: string) {
        super(message);
        this.code = code;
    }
}

export type CloudEnvelope<T> = ServiceEnvelope<T>;

export interface StartBattlePayload {
    mode: 'campaign' | 'endless' | 'event';
    levelOrWave: number;
    endlessNodeId?: string;
    eventId?: string;
    boosterId?: 'booster_overclock';
    requestId: string;
}

export interface StartBattleResult {
    sessionId: string;
    mode: 'campaign' | 'endless' | 'event';
    sceneId: string;
    levelOrWave: number;
    endlessNodeId?: string;
    eventId?: string;
    eventType?: string;
    eventTitle?: string;
    staminaCost: number;
    boosterId: string | null;
    remainingStamina?: number;
    nextRegenInSeconds?: number;
    clearCount: number;
    seedOffset: number;
    replayed: boolean;
}

export interface FinishBattlePayload {
    sessionId: string;
    result: 'won' | 'failed' | 'abandoned';
    stars?: number;
    usedRevive?: boolean;
    usedPropCount?: number;
    highEfficiency?: boolean;
}

export interface FinishBattleResult {
    result: 'won' | 'failed' | 'abandoned';
    isTutorial?: boolean;
    staminaRefunded?: number;
    currentStamina?: number;
    isFirstClear?: boolean;
    starsEarned?: number;
    coresAwarded: number;
    baseCores?: number;
    firstClearBonus: number;
    performanceBonus?: number;
    overclockApplied?: boolean;
    materialsDropped: Array<{ materialId: string; name: string; quantity: number }>;
    pityUpdates: Array<{
        materialId: string;
        name: string;
        missCount: number;
        nextChance: number;
        guaranteedIn: number;
    }>;
    claimableMissions: string[];
    eventExpired?: boolean;
    eventResolution?: {
        resolved: boolean;
        eventType: string;
        eventTitle: string;
        coresSpent: number;
        materialsSpent: Array<{ itemType: string; itemId: string; quantity: number }>;
        coresAwarded: number;
        restoredMaterials: Array<{ itemType: string; itemId: string; quantity: number }>;
        rewardMaterials: Array<{ materialId: string; name: string; quantity: number }>;
    };
}

export interface AdRewardPayload {
    adScene: AdScene;
    requestId: string;
    targetSceneId?: string;
    targetLevel?: number;
    consumeImmediately?: boolean;
    sessionId?: string;
}

let reqCounter = 0;

/**
 * 统一服务端业务接口层（通过 ServiceAdapterFactory 自动路由）：
 * - 微信小游戏环境：WechatCloudServiceAdapter（云函数 xhqb-api）
 * - 其他小游戏 / 独立后端环境：HttpServiceAdapter（标准 HTTPS RPC 契约）
 * - 浏览器预览环境：LocalMockServiceAdapter（LocalCloudMock）
 */
class ApiClientImpl {
    private loginPromise: Promise<any> | null = null;

    public get usingRemoteService(): boolean {
        return getServiceAdapter().isRemote;
    }

    /** 兼容旧属性名 */
    public get usingCloudBase(): boolean {
        return this.usingRemoteService;
    }

    public genRequestId(prefix = 'req'): string {
        reqCounter += 1;
        return `${prefix}_${Date.now().toString(36)}_${reqCounter}_${Math.random().toString(36).slice(2, 7)}`;
    }

    private async invoke<T>(action: ServiceAction, payload?: Record<string, unknown>): Promise<T> {
        let env: ServiceEnvelope<T>;
        const adapter = getServiceAdapter();
        try {
            env = await adapter.invoke<T>(action, payload || {});
        } catch (err: any) {
            throw new ApiError(
                adapter.name === 'wechat_cloud' ? 'CLOUD_CALL_FAILED' : 'REQUEST_FAILED',
                String(err?.message || '服务调用失败')
            );
        }

        if (env && env.serverTime) {
            ServerClock.sync(env.serverTime);
        }
        if (!env || !env.ok) {
            throw new ApiError(env?.code || 'REQUEST_FAILED', env?.message || '请求失败');
        }
        return env.data as T;
    }

    public async ensureLogin(forceRelogin = false): Promise<any> {
        if (this.loginPromise) return this.loginPromise;
        const task = (async () => {
            await getServiceAdapter().ensureSession(forceRelogin);
            const res = await this.invoke<{ configVersion: string; state: any }>('player/state');
            return res.state;
        })();
        this.loginPromise = task;
        try {
            return await task;
        } finally {
            if (this.loginPromise === task) this.loginPromise = null;
        }
    }

    public getConfigSummary(): Promise<any> {
        return this.invoke<any>('config/summary');
    }

    public async getPlayerState(): Promise<any> {
        const res = await this.invoke<{ configVersion: string; state: any }>('player/state');
        return res.state;
    }

    public updateProfile(nickName?: string, avatarUrl?: string): Promise<any> {
        return this.invoke<any>('player/profile', { nickName, avatarUrl });
    }

    public startBattle(body: StartBattlePayload): Promise<StartBattleResult> {
        return this.invoke<StartBattleResult>('battle/start', body as unknown as Record<string, unknown>);
    }

    public activateBattleBooster(
        sessionId: string,
        boosterId: 'booster_overclock' = 'booster_overclock',
        requestId = this.genRequestId('bboost')
    ): Promise<{ sessionId: string; boosterId: string; remainingQuantity: number; claimableMissions: string[] }> {
        return this.invoke('battle/activate_booster', { sessionId, boosterId, requestId });
    }

    public finishBattle(body: FinishBattlePayload): Promise<FinishBattleResult> {
        return this.invoke<FinishBattleResult>('battle/finish', body as unknown as Record<string, unknown>);
    }

    public upgradeBuilding(buildingId: string, requestId = this.genRequestId('upg')): Promise<any> {
        return this.invoke<any>('base/building/upgrade', { buildingId, requestId });
    }

    public speedupBuilding(
        buildingId: string,
        opts: { useCard?: boolean; speedupWithCores?: boolean },
        requestId = this.genRequestId('bspd')
    ): Promise<any> {
        return this.invoke<any>('base/building/speedup', {
            buildingId,
            useCard: Boolean(opts.useCard),
            speedupWithCores: Boolean(opts.speedupWithCores),
            requestId,
        });
    }

    public claimBuilding(buildingId: 'energy_core', requestId = this.genRequestId('clm')): Promise<any> {
        return this.invoke<any>('base/building/claim', { buildingId, requestId });
    }

    public startCraft(recipeId: string, requestId = this.genRequestId('craft')): Promise<any> {
        return this.invoke<any>('base/craft/start', { recipeId, requestId });
    }

    public claimCraft(
        buildingId: 'research_lab' | 'supply_workshop',
        entryId: string,
        speedupWithCores = false,
        requestId = this.genRequestId('cclaim')
    ): Promise<any> {
        return this.invoke<any>('base/craft/claim', {
            buildingId,
            entryId,
            speedupWithCores,
            requestId,
        });
    }

    public trackMission(missionId: string | null): Promise<{ trackedMissionId: string | null }> {
        return this.invoke('mission/track', { missionId });
    }

    public claimMission(
        missionId: string,
        periodKey: string,
        requestId = this.genRequestId('mclaim')
    ): Promise<any> {
        return this.invoke<any>('mission/claim', { missionId, periodKey, requestId });
    }

    public claimAllMissions(
        requestId = this.genRequestId('mclaimall')
    ): Promise<{
        claimedCount: number;
        claimedMissionIds: string[];
        dailyBonusClaimed: boolean;
        totalCoresReward: number;
        itemsGranted: Array<{ itemType: any; itemId: string; quantity: number }>;
    }> {
        return this.invoke('mission/claim_all', { requestId });
    }

    public claimDailyBonus(
        requestId = this.genRequestId('mdailybonus')
    ): Promise<{
        dayKey: string;
        tier: number;
        coresReward: number;
        itemsGranted: Array<{ itemType: any; itemId: string; quantity: number }>;
    }> {
        return this.invoke('mission/claim_daily_bonus', { requestId });
    }

    public useItem(
        itemId: StaminaPackId,
        quantity = 1,
        requestId = this.genRequestId('use')
    ): Promise<{ itemId: string; usedQuantity: number; remainingQuantity: number; staminaGained: number; currentStamina: number; staminaMax: number }> {
        return this.invoke('item/use', { itemId, quantity, requestId });
    }

    public claimAdReward(body: AdRewardPayload): Promise<any> {
        return this.invoke<any>('ad/reward', body as unknown as Record<string, unknown>);
    }

    public refreshEndlessFree(
        requestId = this.genRequestId('efree')
    ): Promise<{
        refreshed: boolean;
        refreshCount: number;
        refreshedCount: number;
        freeRefreshLimit: number;
        freeRefreshUsed: number;
        freeRefreshRemaining: number;
        endlessGroup: any;
    }> {
        return this.invoke('endless/refresh', { requestId });
    }

    public nextEndlessRound(
        requestId = this.genRequestId('enext')
    ): Promise<{ roundIndex: number; stages: any[] }> {
        return this.invoke('endless/next_round', { requestId });
    }

    public chargeBaseShield(
        materialId: string,
        quantity = 1,
        requestId = this.genRequestId('shld')
    ): Promise<{
        charge: number;
        maxCharge: number;
        materialId: string;
        usedQuantity: number;
        remainingMaterialQuantity: number;
    }> {
        return this.invoke('event/shield_charge', { materialId, quantity, requestId });
    }

    public claimSceneMilestone(
        sceneId: string,
        targetStars: number,
        requestId = this.genRequestId('smile')
    ): Promise<{
        sceneId: string;
        targetStars: number;
        coresReward: number;
        itemsGranted: Array<{ itemType: string; itemId: string; quantity: number }>;
        overflowConvertedCores: number;
        claimableMissions?: string[];
    }> {
        return this.invoke('scene/milestone/claim', { sceneId, targetStars, requestId });
    }

    public resolveSpaceEvent(
        eventId: string,
        requestId = this.genRequestId('evres')
    ): Promise<{
        resolved: boolean;
        eventType: string;
        shieldIntercepted: boolean;
        coresAwarded: number;
        restoredMaterials: Array<{ itemType: string; itemId: string; quantity: number }>;
        rewardMaterials: Array<{ materialId: string; name: string; quantity: number }>;
        claimableMissions?: string[];
    }> {
        return this.invoke('event/resolve', { eventId, requestId });
    }
}

export const ApiClient = new ApiClientImpl();
