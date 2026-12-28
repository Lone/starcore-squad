import { CLOUD_ENV_ID, WechatAdapter } from '../platform/WechatAdapter';
import { LocalCloudMock } from './LocalCloudMock';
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

export interface CloudEnvelope<T> {
    ok: boolean;
    serverTime?: string;
    data?: T;
    code?: string;
    message?: string;
}

export interface StartBattlePayload {
    mode: 'campaign' | 'endless';
    levelOrWave: number;
    boosterId?: 'booster_overclock';
    requestId: string;
}

export interface StartBattleResult {
    sessionId: string;
    mode: 'campaign' | 'endless';
    sceneId: string;
    levelOrWave: number;
    staminaCost: number;
    boosterId: string | null;
    remainingStamina?: number;
    clearCount: number;
    seedOffset: number;
    replayed: boolean;
}

export interface FinishBattlePayload {
    sessionId: string;
    result: 'won' | 'failed';
    stars?: number;
    usedRevive?: boolean;
    usedPropCount?: number;
    highEfficiency?: boolean;
}

export interface FinishBattleResult {
    result: 'won' | 'failed';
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
}

export interface AdRewardPayload {
    adScene: AdScene;
    requestId: string;
    targetSceneId?: string;
    targetLevel?: number;
    consumeImmediately?: boolean;
}

let reqCounter = 0;

/**
 * 统一云端接口层（已全面切换为微信云开发 CloudBase）
 * - 微信小游戏 / 开发者工具环境：调用云函数 xhqb-api（env: ruling-toad-d5g86ydtn93235819）
 * - Cocos 浏览器预览环境：自动路由至 LocalCloudMock（保证编辑器零报错可玩）
 */
class ApiClientImpl {
    private loginPromise: Promise<any> | null = null;

    public get usingCloudBase(): boolean {
        return WechatAdapter.isCloudAvailable();
    }

    public genRequestId(prefix = 'req'): string {
        reqCounter += 1;
        return `${prefix}_${Date.now().toString(36)}_${reqCounter}_${Math.random().toString(36).slice(2, 7)}`;
    }

    private async invoke<T>(action: string, payload?: Record<string, unknown>): Promise<T> {
        let env: CloudEnvelope<T>;
        if (WechatAdapter.isCloudAvailable()) {
            WechatAdapter.initCloud(CLOUD_ENV_ID);
            try {
                env = await WechatAdapter.callCloudFunction<CloudEnvelope<T>>(CLOUD_FUNCTION_NAME, {
                    action,
                    payload: payload || {},
                });
            } catch (err: any) {
                throw new ApiError('CLOUD_CALL_FAILED', String(err?.message || '云函数调用失败'));
            }
        } else {
            env = (await LocalCloudMock.dispatch(action, payload || {})) as CloudEnvelope<T>;
        }

        if (env && env.serverTime) {
            ServerClock.sync(env.serverTime);
        }
        if (!env || !env.ok) {
            throw new ApiError(env?.code || 'REQUEST_FAILED', env?.message || '请求失败');
        }
        return env.data as T;
    }

    public async ensureLogin(_forceRelogin = false): Promise<any> {
        if (this.loginPromise) return this.loginPromise;
        const task = (async () => {
            if (WechatAdapter.isCloudAvailable()) {
                WechatAdapter.initCloud(CLOUD_ENV_ID);
            }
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

    public finishBattle(body: FinishBattlePayload): Promise<FinishBattleResult> {
        return this.invoke<FinishBattleResult>('battle/finish', body as unknown as Record<string, unknown>);
    }

    public upgradeBuilding(buildingId: string, requestId = this.genRequestId('upg')): Promise<any> {
        return this.invoke<any>('base/building/upgrade', { buildingId, requestId });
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
}

export const ApiClient = new ApiClientImpl();
