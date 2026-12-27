import { sys } from 'cc';
import { WechatAdapter } from '../platform/WechatAdapter';
import { ServerClock } from './ServerClock';
import type { AdScene, BoosterId, StaminaPackId } from '../data/V2Config';

declare const wx: any;

export const DEFAULT_API_BASE = 'https://xhqb.chunziwang.com';
const TOKEN_STORAGE_KEY = 'xhqb_v2_token';
const DEV_OPENID_STORAGE_KEY = 'xhqb_v2_dev_openid';
const REQUEST_TIMEOUT_MS = 12000;

export class ApiError extends Error {
    public readonly statusCode: number;
    public readonly code: string;

    constructor(statusCode: number, code: string, message: string) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
    }
}

export interface ApiEnvelope<T> {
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
}

export interface RankEntry {
    rank: number;
    userId: string;
    nickName: string;
    avatarUrl: string;
    score: number;
    maxClearedLevel: number;
    totalStars: number;
    endlessBestWave: number;
    isSelf: boolean;
}

export interface RankListResult {
    type: 'level' | 'stars' | 'endless';
    list: RankEntry[];
    self: RankEntry | null;
}

let reqCounter = 0;

function resolveApiBase(): string {
    if (!WechatAdapter.isWechat && typeof window !== 'undefined' && window.location?.search) {
        try {
            const params = new URLSearchParams(window.location.search);
            const override = params.get('api');
            if (override && /^https?:\/\//i.test(override)) {
                return override.replace(/\/+$/, '');
            }
        } catch {
            // ignore
        }
    }
    return DEFAULT_API_BASE;
}

function getOrCreateDevOpenId(): string {
    if (!WechatAdapter.isWechat && typeof window !== 'undefined' && window.location?.search) {
        try {
            const params = new URLSearchParams(window.location.search);
            const override = params.get('openid');
            if (override && override.trim().length > 0) {
                return override.trim().slice(0, 80);
            }
        } catch {
            // ignore
        }
    }
    try {
        const existed = sys.localStorage.getItem(DEV_OPENID_STORAGE_KEY);
        if (existed && existed.length >= 6) return existed;
        const prefix = WechatAdapter.isWechat ? 'wx_dev_' : 'preview_';
        const generated = `${prefix}${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        sys.localStorage.setItem(DEV_OPENID_STORAGE_KEY, generated);
        return generated;
    } catch {
        return WechatAdapter.isWechat ? 'wx_dev_fallback' : 'preview_fallback';
    }
}

class ApiClientImpl {
    private token: string | null = null;
    private loginPromise: Promise<any> | null = null;

    constructor() {
        try {
            const saved = sys.localStorage.getItem(TOKEN_STORAGE_KEY);
            if (saved) this.token = saved;
        } catch {
            this.token = null;
        }
    }

    public get baseUrl(): string {
        return resolveApiBase();
    }

    public get hasToken(): boolean {
        return Boolean(this.token);
    }

    public genRequestId(prefix = 'req'): string {
        reqCounter += 1;
        return `${prefix}_${Date.now().toString(36)}_${reqCounter}_${Math.random().toString(36).slice(2, 7)}`;
    }

    private saveToken(token: string | null): void {
        this.token = token;
        try {
            if (token) {
                sys.localStorage.setItem(TOKEN_STORAGE_KEY, token);
            } else {
                sys.localStorage.removeItem(TOKEN_STORAGE_KEY);
            }
        } catch {
            // ignore
        }
    }

    private rawRequest<T>(
        method: 'GET' | 'POST',
        path: string,
        body?: unknown,
        includeAuth = true
    ): Promise<ApiEnvelope<T>> {
        const url = `${this.baseUrl}${path}`;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
        };
        if (includeAuth && this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }

        if (WechatAdapter.isWechat && typeof wx.request === 'function') {
            return new Promise<ApiEnvelope<T>>((resolve, reject) => {
                wx.request({
                    url,
                    method,
                    data: body,
                    header: headers,
                    timeout: REQUEST_TIMEOUT_MS,
                    success: (res: any) => {
                        const status = Number(res?.statusCode) || 0;
                        const payload = (res?.data && typeof res.data === 'object'
                            ? res.data
                            : { ok: false, code: 'BAD_RESPONSE', message: 'Invalid response body' }) as ApiEnvelope<T>;
                        if (payload.serverTime) ServerClock.sync(payload.serverTime);
                        if (status >= 200 && status < 300 && payload.ok) {
                            resolve(payload);
                        } else {
                            reject(
                                new ApiError(
                                    status || 500,
                                    payload.code || 'REQUEST_FAILED',
                                    payload.message || `HTTP ${status}`
                                )
                            );
                        }
                    },
                    fail: (err: any) => {
                        reject(new ApiError(0, 'NETWORK_ERROR', String(err?.errMsg || '网络请求失败')));
                    },
                });
            });
        }

        return (async () => {
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
            try {
                const resp = await fetch(url, {
                    method,
                    headers,
                    body: method === 'POST' && body !== undefined ? JSON.stringify(body) : undefined,
                    signal: controller?.signal,
                });
                let payload: ApiEnvelope<T>;
                try {
                    payload = (await resp.json()) as ApiEnvelope<T>;
                } catch {
                    throw new ApiError(resp.status, 'BAD_RESPONSE', `HTTP ${resp.status}`);
                }
                if (payload.serverTime) ServerClock.sync(payload.serverTime);
                if (resp.ok && payload.ok) {
                    return payload;
                }
                throw new ApiError(
                    resp.status,
                    payload.code || 'REQUEST_FAILED',
                    payload.message || `HTTP ${resp.status}`
                );
            } catch (err: any) {
                if (err instanceof ApiError) throw err;
                const msg = err?.name === 'AbortError' ? '请求超时，请检查网络' : String(err?.message || '网络连接失败');
                throw new ApiError(0, 'NETWORK_ERROR', msg);
            } finally {
                if (timer !== null) clearTimeout(timer);
            }
        })();
    }

    private async request<T>(
        method: 'GET' | 'POST',
        path: string,
        body?: unknown,
        includeAuth = true,
        allowRetry401 = true
    ): Promise<T> {
        try {
            const env = await this.rawRequest<T>(method, path, body, includeAuth);
            return env.data as T;
        } catch (err) {
            if (includeAuth && allowRetry401 && err instanceof ApiError && err.statusCode === 401) {
                await this.ensureLogin(true);
                const env = await this.rawRequest<T>(method, path, body, true);
                return env.data as T;
            }
            throw err;
        }
    }

    public async ensureLogin(forceRelogin = false): Promise<any> {
        if (this.loginPromise && !forceRelogin) {
            return this.loginPromise;
        }
        const task = (async () => {
            if (!forceRelogin && this.token) {
                try {
                    const res = await this.rawRequest<{ configVersion: string; state: any }>(
                        'GET',
                        '/api/v1/player/state',
                        undefined,
                        true
                    );
                    if (res.data?.state) return res.data.state;
                } catch (err) {
                    if (!(err instanceof ApiError) || err.statusCode !== 401) {
                        throw err;
                    }
                    this.saveToken(null);
                }
            }

            // 1. WeChat real login if running inside WeChat mini-game
            if (WechatAdapter.isWechat) {
                const code = await WechatAdapter.wxLogin();
                if (code) {
                    try {
                        const res = await this.rawRequest<{ token: string; state: any }>(
                            'POST',
                            '/api/v1/auth/wx-login',
                            { code },
                            false
                        );
                        if (res.data?.token) {
                            this.saveToken(res.data.token);
                            return res.data.state;
                        }
                    } catch (err) {
                        // Graceful fallback before server WX_APP_SECRET is configured
                        if (!(err instanceof ApiError) || err.code !== 'WX_NOT_CONFIGURED') {
                            throw err;
                        }
                    }
                }
            }

            // 2. Dev login fallback for browser preview or pre-secret WeChat testing
            const openid = getOrCreateDevOpenId();
            const res = await this.rawRequest<{ token: string; state: any }>(
                'POST',
                '/api/v1/auth/dev-login',
                { openid, nickName: WechatAdapter.isWechat ? '星河队长' : '预览队长' },
                false
            );
            if (!res.data?.token) {
                throw new ApiError(500, 'LOGIN_FAILED', '登录失败：未返回会话令牌');
            }
            this.saveToken(res.data.token);
            return res.data.state;
        })();

        this.loginPromise = task;
        try {
            return await task;
        } finally {
            if (this.loginPromise === task) this.loginPromise = null;
        }
    }

    public getConfigSummary(): Promise<any> {
        return this.request<any>('GET', '/api/v1/config/summary', undefined, false, false);
    }

    public async getPlayerState(): Promise<any> {
        const res = await this.request<{ configVersion: string; state: any }>('GET', '/api/v1/player/state');
        return res.state;
    }

    public updateProfile(nickName?: string, avatarUrl?: string): Promise<any> {
        return this.request<any>('POST', '/api/v1/player/profile', { nickName, avatarUrl });
    }

    public startBattle(body: StartBattlePayload): Promise<StartBattleResult> {
        return this.request<StartBattleResult>('POST', '/api/v1/battle/start', body);
    }

    public finishBattle(body: FinishBattlePayload): Promise<FinishBattleResult> {
        return this.request<FinishBattleResult>('POST', '/api/v1/battle/finish', body);
    }

    public upgradeBuilding(buildingId: string, requestId = this.genRequestId('upg')): Promise<any> {
        return this.request<any>('POST', '/api/v1/base/building/upgrade', { buildingId, requestId });
    }

    public claimBuilding(buildingId: 'energy_core', requestId = this.genRequestId('clm')): Promise<any> {
        return this.request<any>('POST', '/api/v1/base/building/claim', { buildingId, requestId });
    }

    public startCraft(recipeId: string, requestId = this.genRequestId('craft')): Promise<any> {
        return this.request<any>('POST', '/api/v1/base/craft/start', { recipeId, requestId });
    }

    public claimCraft(
        buildingId: 'research_lab' | 'supply_workshop',
        entryId: string,
        speedupWithCores = false,
        requestId = this.genRequestId('cclaim')
    ): Promise<any> {
        return this.request<any>('POST', '/api/v1/base/craft/claim', {
            buildingId,
            entryId,
            speedupWithCores,
            requestId,
        });
    }

    public trackMission(missionId: string | null): Promise<{ trackedMissionId: string | null }> {
        return this.request('POST', '/api/v1/mission/track', { missionId });
    }

    public claimMission(
        missionId: string,
        periodKey: string,
        requestId = this.genRequestId('mclaim')
    ): Promise<any> {
        return this.request<any>('POST', '/api/v1/mission/claim', { missionId, periodKey, requestId });
    }

    public useItem(
        itemId: StaminaPackId,
        quantity = 1,
        requestId = this.genRequestId('use')
    ): Promise<{ itemId: string; usedQuantity: number; remainingQuantity: number; staminaGained: number; currentStamina: number; staminaMax: number }> {
        return this.request('POST', '/api/v1/item/use', { itemId, quantity, requestId });
    }

    public claimAdReward(body: AdRewardPayload): Promise<any> {
        return this.request<any>('POST', '/api/v1/ad/reward', body);
    }

    public getRankList(type: 'level' | 'stars' | 'endless'): Promise<RankListResult> {
        return this.request<RankListResult>('GET', `/api/v1/rank/list?type=${encodeURIComponent(type)}`);
    }
}

export const ApiClient = new ApiClientImpl();
