/**
 * 统一激励视频广告业务编排层（零平台全局变量依赖）
 * - 底层广告驱动由 Platform.ad 提供（微信真实广告位 / 抖音二期 / Web 预览降级）
 * - 本层负责：防重入锁、BGM 暂停与恢复、错峰预加载、看后延迟补货、文案标签
 */
import { type AdScene } from '../data/V2Config';
import { Platform } from '../platform/Platform';
import { AD_SCENE_PLACEMENT_MAP } from '../platform/PlatformConfig';
import { AudioManager } from './AudioManager';

export type { AdScene };

interface ActiveAdSession {
    adUnitId: string;
    onReward: () => void;
    onCancel?: (reason?: string) => void;
}

class AdServiceImpl {
    private activeSession: ActiveAdSession | null = null;
    private preloadedAll = false;

    public get mockMode(): boolean {
        return !Platform.caps.rewardedAd;
    }

    public getUnitId(scene: AdScene): string {
        const placement = AD_SCENE_PLACEMENT_MAP[scene];
        return placement ? Platform.ad.getUnitId(placement) : '';
    }

    public isReady(scene: AdScene): boolean {
        if (this.mockMode) return true;
        const placement = AD_SCENE_PLACEMENT_MAP[scene];
        if (!placement) return false;
        const handle = Platform.ad.getOrCreateRewardedVideo(placement);
        return Boolean(handle && handle.isReady);
    }

    public preloadScene(scene: AdScene): Promise<boolean> {
        if (this.mockMode) return Promise.resolve(true);
        const placement = AD_SCENE_PLACEMENT_MAP[scene];
        if (!placement) return Promise.resolve(false);
        const handle = Platform.ad.getOrCreateRewardedVideo(placement);
        if (!handle) return Promise.resolve(false);
        return handle.preload();
    }

    /**
     * 错峰预加载当前平台全部激励视频广告位，避免首屏网络拥塞（幂等仅执行一次）。
     */
    public preloadAll(): void {
        if (this.mockMode || this.preloadedAll) return;
        this.preloadedAll = true;
        const placements = Platform.ad.getAllPlacements();
        placements.forEach((placement, idx) => {
            const delayMs = idx * 500;
            const run = () => {
                const handle = Platform.ad.getOrCreateRewardedVideo(placement);
                if (handle) void handle.preload();
            };
            if (delayMs === 0) {
                run();
            } else {
                setTimeout(run, delayMs);
            }
        });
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

        const placement = AD_SCENE_PLACEMENT_MAP[scene];
        const adUnitId = placement ? Platform.ad.getUnitId(placement) : '';
        if (!placement || !adUnitId) {
            onCancel?.('未配置对应广告位');
            return;
        }

        const handle = Platform.ad.getOrCreateRewardedVideo(placement);
        if (!handle) {
            onCancel?.('当前环境暂不支持激励视频广告');
            return;
        }

        this.activeSession = { adUnitId, onReward, onCancel };
        AudioManager.pauseBgmForAd();

        void handle.show().then((outcome) => {
            const session = this.activeSession;
            if (!session || session.adUnitId !== adUnitId) return;
            this.activeSession = null;
            AudioManager.resumeBgmAfterAd();

            if (outcome.status === 'rewarded') {
                session.onReward();
            } else {
                session.onCancel?.(outcome.reason);
            }

            // 观看结束后延迟静默预加载下一条，确保下次点击秒开
            setTimeout(() => {
                void handle.preload();
            }, 800);
        }).catch(() => {
            const session = this.activeSession;
            if (!session || session.adUnitId !== adUnitId) return;
            this.activeSession = null;
            AudioManager.resumeBgmAfterAd();
            session.onCancel?.('广告加载失败，请稍后重试');
        });
    }

    public getActionTag(): string {
        return this.mockMode ? '免费领' : '看广告';
    }
}

export const AdService = new AdServiceImpl();
