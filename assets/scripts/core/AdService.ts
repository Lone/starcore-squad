/**
 * 统一激励视频广告中间层
 * - 微信小游戏 / 开发者工具环境（存在 wx.createRewardedVideoAd）：接入真实微信激励视频广告位，按 adUnitId 单例复用
 * - Cocos 浏览器预览环境：自动降级为 mock（直接发奖），确保编辑器零报错可测
 */
import { type AdScene } from '../data/V2Config';
import { AudioManager } from './AudioManager';

export type { AdScene };

declare const wx: any;

export const WECHAT_AD_UNIT_IDS = {
    UNLOCK: 'adunit-3be6bdc69c8e2027',  // 场景关卡解锁（含无尽刷新）
    STAMINA: 'adunit-4614673339354da7', // 能量（微信后台广告位名：体力）
    PROP: 'adunit-88b3fcbc93021185',    // 道具（含复活）
} as const;

export const AD_SCENE_UNIT_MAP: Record<AdScene, string> = {
    unlock_scene: WECHAT_AD_UNIT_IDS.UNLOCK,
    unlock_level: WECHAT_AD_UNIT_IDS.UNLOCK,
    endless_refresh: WECHAT_AD_UNIT_IDS.UNLOCK,
    stamina_refill: WECHAT_AD_UNIT_IDS.STAMINA,
    prop_undo: WECHAT_AD_UNIT_IDS.PROP,
    prop_shuffle: WECHAT_AD_UNIT_IDS.PROP,
    prop_extra_slot: WECHAT_AD_UNIT_IDS.PROP,
    prop_magnet: WECHAT_AD_UNIT_IDS.PROP,
    revive_clear: WECHAT_AD_UNIT_IDS.PROP,
};

interface ActiveAdSession {
    adUnitId: string;
    onReward: () => void;
    onCancel?: (reason?: string) => void;
}

class AdServiceImpl {
    private adCache = new Map<string, any>();
    private adReadyMap = new Map<string, boolean>();
    private adLoadingMap = new Map<string, Promise<boolean>>();
    private activeSession: ActiveAdSession | null = null;
    private preloadedAll = false;

    private get isRealWechatAdAvailable(): boolean {
        return typeof wx !== 'undefined' && typeof wx.createRewardedVideoAd === 'function';
    }

    public get mockMode(): boolean {
        return !this.isRealWechatAdAvailable;
    }

    public getUnitId(scene: AdScene): string {
        return AD_SCENE_UNIT_MAP[scene];
    }

    public isReady(scene: AdScene): boolean {
        if (this.mockMode) return true;
        return Boolean(this.adReadyMap.get(AD_SCENE_UNIT_MAP[scene]));
    }

    private getOrCreateAd(adUnitId: string): any | null {
        const cached = this.adCache.get(adUnitId);
        if (cached) return cached;
        if (!this.isRealWechatAdAvailable) return null;

        try {
            const ad = wx.createRewardedVideoAd({ adUnitId });
            if (!ad) return null;

            if (typeof ad.onLoad === 'function') {
                ad.onLoad(() => {
                    this.adReadyMap.set(adUnitId, true);
                });
            }

            if (typeof ad.onClose === 'function') {
                ad.onClose((res: any) => {
                    this.adReadyMap.set(adUnitId, false);
                    const session = this.activeSession;
                    if (!session || session.adUnitId !== adUnitId) return;
                    this.activeSession = null;
                    AudioManager.resumeBgmAfterAd();

                    const isEnded = (res && res.isEnded) || res === undefined;
                    if (isEnded) {
                        session.onReward();
                    } else {
                        session.onCancel?.('需完整观看广告才能领取奖励');
                    }

                    // 观看结束后延迟静默预加载下一条，确保下次点击秒开
                    setTimeout(() => {
                        void this.preloadUnit(adUnitId);
                    }, 800);
                });
            }

            if (typeof ad.onError === 'function') {
                ad.onError((err: any) => {
                    this.adReadyMap.set(adUnitId, false);
                    try {
                        console.warn('[AD]ERROR', adUnitId, err);
                    } catch {
                        // ignore
                    }
                });
            }

            this.adCache.set(adUnitId, ad);
            return ad;
        } catch (err) {
            try {
                console.warn('[AD]CREATE_FAIL', adUnitId, err);
            } catch {
                // ignore
            }
            return null;
        }
    }

    /**
     * 静默预加载指定广告位（带在途去重，已就绪则直接返回 true）。
     */
    public preloadUnit(adUnitId: string): Promise<boolean> {
        if (this.mockMode || !adUnitId) return Promise.resolve(true);
        if (this.adReadyMap.get(adUnitId)) return Promise.resolve(true);

        const inFlight = this.adLoadingMap.get(adUnitId);
        if (inFlight) return inFlight;

        const ad = this.getOrCreateAd(adUnitId);
        if (!ad || typeof ad.load !== 'function') return Promise.resolve(false);

        const task = Promise.resolve(ad.load())
            .then(() => {
                this.adReadyMap.set(adUnitId, true);
                return true;
            })
            .catch(() => {
                this.adReadyMap.set(adUnitId, false);
                return false;
            })
            .finally(() => {
                this.adLoadingMap.delete(adUnitId);
            });
        this.adLoadingMap.set(adUnitId, task);
        return task;
    }

    public preloadScene(scene: AdScene): Promise<boolean> {
        return this.preloadUnit(AD_SCENE_UNIT_MAP[scene]);
    }

    /**
     * 错峰预加载全部 3 个激励视频广告位，避免首屏网络拥塞（幂等仅执行一次）。
     */
    public preloadAll(): void {
        if (this.mockMode || this.preloadedAll) return;
        this.preloadedAll = true;
        void this.preloadUnit(WECHAT_AD_UNIT_IDS.STAMINA);
        setTimeout(() => {
            void this.preloadUnit(WECHAT_AD_UNIT_IDS.PROP);
        }, 500);
        setTimeout(() => {
            void this.preloadUnit(WECHAT_AD_UNIT_IDS.UNLOCK);
        }, 1000);
    }

    public showRewardedAd(
        scene: AdScene,
        onReward: () => void,
        onCancel?: (reason?: string) => void
    ): void {
        if (this.mockMode) {
            onReward();
            return;
        }

        if (this.activeSession) {
            onCancel?.('广告加载中，请稍候');
            return;
        }

        const adUnitId = AD_SCENE_UNIT_MAP[scene];
        if (!adUnitId) {
            onCancel?.('未配置对应广告位');
            return;
        }

        const ad = this.getOrCreateAd(adUnitId);
        if (!ad) {
            onCancel?.('当前环境暂不支持激励视频广告');
            return;
        }

        this.activeSession = { adUnitId, onReward, onCancel };
        AudioManager.pauseBgmForAd();

        const handleShowFailure = (err: any): void => {
            if (!this.activeSession || this.activeSession.adUnitId !== adUnitId) return;
            const cb = this.activeSession.onCancel;
            this.activeSession = null;
            this.adReadyMap.set(adUnitId, false);
            AudioManager.resumeBgmAfterAd();
            const errCode = err && (err.errCode ?? err.code);
            const msg = errCode === 1004
                ? '暂无合适广告，请稍后再试'
                : '广告加载失败，请稍后重试';
            cb?.(msg);
        };

        const showNow = (): void => {
            if (!this.activeSession || this.activeSession.adUnitId !== adUnitId) return;
            try {
                const p = ad.show();
                if (p && typeof p.catch === 'function') {
                    void p.catch(() => {
                        if (!this.activeSession || this.activeSession.adUnitId !== adUnitId) return;
                        this.adReadyMap.set(adUnitId, false);
                        if (typeof ad.load === 'function') {
                            ad.load()
                                .then(() => {
                                    this.adReadyMap.set(adUnitId, true);
                                    return ad.show();
                                })
                                .catch(handleShowFailure);
                        } else {
                            handleShowFailure(null);
                        }
                    });
                }
            } catch (err) {
                handleShowFailure(err);
            }
        };

        if (this.adReadyMap.get(adUnitId)) {
            showNow();
            return;
        }

        const existingLoad = this.adLoadingMap.get(adUnitId);
        const loadTask = existingLoad || this.preloadUnit(adUnitId);
        void loadTask.then((ok) => {
            if (!this.activeSession || this.activeSession.adUnitId !== adUnitId) return;
            if (ok) {
                showNow();
            } else {
                handleShowFailure(null);
            }
        });
    }

    public getActionTag(): string {
        return this.mockMode ? '免费领' : '看广告';
    }
}

export const AdService = new AdServiceImpl();
