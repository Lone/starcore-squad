/**
 * 平台适配器安全降级基类：减少各平台重复样板代码，并提供内存存储兜底（兼容 Node 单测）。
 */
import type {
    IPlatformAdapter,
    IPlatformAd,
    IPlatformAuth,
    IPlatformFeedback,
    IPlatformNetwork,
    IPlatformRank,
    IPlatformSensor,
    IPlatformShare,
    IPlatformStorage,
    IPlatformSystem,
} from '../IPlatformAdapter';
import { PLATFORM_CONFIGS } from '../PlatformConfig';
import type {
    BootProgressRange,
    CommunityPostPayload,
    CommunityPostResult,
    DesignRect,
    IPlatformRewardedAdHandle,
    LaunchOptions,
    PlatformAdPlacement,
    PlatformCapabilities,
    PlatformHttpRequest,
    PlatformHttpResponse,
    PlatformId,
    ProfileAuthCheckResult,
    RankScorePayload,
    SafeAreaInsets,
    SharePayload,
    ShareResult,
    TiltSample,
    TiltSource,
    UserProfile,
    VibrateStyle,
} from '../PlatformTypes';

export class BasePlatformAdapter implements IPlatformAdapter {
    public readonly id: PlatformId = 'unknown';
    public readonly displayName: string = '通用平台';
    protected baseCaps: PlatformCapabilities = {
        share: false,
        communityPost: false,
        communityPostLabel: '',
        friendRank: 'none',
        nativeAuthOverlay: false,
        interactiveProfileAuth: false,
        menuCapsule: false,
        rewardedAd: false,
        vibrate: false,
        accelerometer: false,
        cloudFunction: false,
        sidebarRevisit: false,
        screenRecord: false,
    };

    public get caps(): PlatformCapabilities {
        return this.baseCaps;
    }

    protected vibrateEnabled = true;
    private memoryStorage = new Map<string, string>();

    public readonly system: IPlatformSystem = {
        getAppId: () => this.getAppId(),
        getSafeAreaInsets: (designWidth = 720, designHeight = 1280) =>
            this.getSafeAreaInsets(designWidth, designHeight),
        getLaunchOptions: () => this.getLaunchOptions(),
        getFirstScreenLogo: () => this.getFirstScreenLogo(),
        getBootProgressRange: () => this.getBootProgressRange(),
        onShow: (cb) => this.onShow(cb),
        onHide: (cb) => this.onHide(cb),
    };

    public readonly feedback: IPlatformFeedback = {
        setVibrateEnabled: (enabled) => {
            this.vibrateEnabled = enabled;
        },
        isVibrateEnabled: () => this.vibrateEnabled,
        vibrate: (style = 'light') => {
            if (!this.vibrateEnabled) return;
            this.doVibrate(style);
        },
    };

    public readonly storage: IPlatformStorage = {
        getItem: (key) => this.getStorageItem(key),
        setItem: (key, value) => this.setStorageItem(key, value),
        removeItem: (key) => this.removeStorageItem(key),
    };

    public readonly ad: IPlatformAd = {
        getUnitId: (placement) => this.getAdUnitId(placement),
        getAllPlacements: () => this.getAllAdPlacements(),
        getOrCreateRewardedVideo: (placement) => this.getOrCreateRewardedVideo(placement),
    };

    public readonly share: IPlatformShare = {
        enableShareMenu: () => this.enableShareMenu(),
        shareMessage: (payload) => this.shareMessage(payload),
        shareToCommunity: (payload) => this.shareToCommunity(payload),
    };

    public readonly auth: IPlatformAuth = {
        login: () => this.login(),
        checkProfileAuth: () => this.checkProfileAuth(),
        fetchUserProfile: (interactive = false) => this.fetchUserProfile(interactive),
        mountProfileAuthTrigger: (designRect, onProfile, onDeny) =>
            this.mountProfileAuthTrigger(designRect, onProfile, onDeny),
        unmountProfileAuthTrigger: () => this.unmountProfileAuthTrigger(),
        normalizeAvatarUrl: (url) => this.normalizeAvatarUrl(url),
        loadRemoteImage: (url, onLoaded, onFail) => this.loadRemoteImage(url, onLoaded, onFail),
    };

    public readonly rank: IPlatformRank = {
        syncScore: (stats, onDone) => this.syncScore(stats, onDone),
        getOpenDataContext: () => this.getOpenDataContext(),
        getSharedCanvas: () => this.getSharedCanvas(),
        postOpenDataMessage: (msg) => this.postOpenDataMessage(msg),
    };

    public readonly sensor: IPlatformSensor = {
        startTiltInput: (onSample) => this.startTiltInput(onSample),
        stopTiltInput: () => this.stopTiltInput(),
    };

    public readonly network: IPlatformNetwork = {
        isCloudAvailable: () => this.isCloudAvailable(),
        initCloud: (envId) => this.initCloud(envId),
        callCloudFunction: <T = any>(name: string, data: Record<string, unknown>) =>
            this.callCloudFunction<T>(name, data),
        request: <T = any>(req: PlatformHttpRequest) => this.httpRequest<T>(req),
    };

    // --- system ---
    protected getAppId(): string {
        return PLATFORM_CONFIGS[this.id]?.appId || '';
    }

    protected getSafeAreaInsets(_designWidth: number, _designHeight: number): SafeAreaInsets {
        return {
            top: 64,
            bottom: 32,
            capsuleCenterFromTop: 64,
            capsuleRightMargin: 24,
        };
    }

    protected getLaunchOptions(): LaunchOptions {
        return { query: {} };
    }

    protected getFirstScreenLogo(): any {
        return null;
    }

    protected getBootProgressRange(): BootProgressRange {
        return { initial: 0.35, target: 0.88 };
    }

    protected onShow(_cb: () => void): () => void {
        return () => {};
    }

    protected onHide(_cb: () => void): () => void {
        return () => {};
    }

    // --- feedback ---
    protected doVibrate(_style: VibrateStyle): void {
        // 默认无操作
    }

    // --- storage ---
    protected getStorageItem(key: string): string | null {
        try {
            const g: any = typeof globalThis !== 'undefined' ? globalThis : null;
            if (g && g.localStorage && typeof g.localStorage.getItem === 'function') {
                return g.localStorage.getItem(key);
            }
        } catch {
            // ignore
        }
        return this.memoryStorage.has(key) ? (this.memoryStorage.get(key) as string) : null;
    }

    protected setStorageItem(key: string, value: string): void {
        try {
            const g: any = typeof globalThis !== 'undefined' ? globalThis : null;
            if (g && g.localStorage && typeof g.localStorage.setItem === 'function') {
                g.localStorage.setItem(key, value);
                return;
            }
        } catch {
            // ignore
        }
        this.memoryStorage.set(key, value);
    }

    protected removeStorageItem(key: string): void {
        try {
            const g: any = typeof globalThis !== 'undefined' ? globalThis : null;
            if (g && g.localStorage && typeof g.localStorage.removeItem === 'function') {
                g.localStorage.removeItem(key);
                return;
            }
        } catch {
            // ignore
        }
        this.memoryStorage.delete(key);
    }

    // --- ad ---
    protected getAdUnitId(placement: PlatformAdPlacement): string {
        return PLATFORM_CONFIGS[this.id]?.adUnits?.[placement] || '';
    }

    protected getAllAdPlacements(): PlatformAdPlacement[] {
        return ['stamina', 'prop', 'unlock'];
    }

    protected getOrCreateRewardedVideo(_placement: PlatformAdPlacement): IPlatformRewardedAdHandle | null {
        return null;
    }

    // --- share ---
    protected enableShareMenu(): void {
        // 默认无操作
    }

    protected shareMessage(_payload: SharePayload): ShareResult {
        return { status: 'unsupported', message: '当前平台暂不支持分享' };
    }

    protected shareToCommunity(_payload: CommunityPostPayload): Promise<CommunityPostResult> {
        return Promise.resolve({ status: 'unsupported', message: '当前平台暂不支持社区发帖' });
    }

    // --- auth ---
    protected login(): Promise<string | null> {
        return Promise.resolve(null);
    }

    protected checkProfileAuth(): Promise<ProfileAuthCheckResult> {
        return Promise.resolve({ authorized: false, profile: null });
    }

    protected fetchUserProfile(_interactive: boolean): Promise<UserProfile | null> {
        return Promise.resolve(null);
    }

    protected mountProfileAuthTrigger(
        _designRect: DesignRect,
        _onProfile: (prof: UserProfile) => void,
        _onDeny?: () => void
    ): boolean {
        return false;
    }

    protected unmountProfileAuthTrigger(): void {
        // 默认无操作
    }

    protected normalizeAvatarUrl(url: string): string {
        return url;
    }

    protected loadRemoteImage(_url: string, _onLoaded: (img: any) => void, _onFail?: () => void): boolean {
        return false;
    }

    // --- rank ---
    protected syncScore(_stats: RankScorePayload, _onDone?: (ok: boolean) => void): boolean {
        return false;
    }

    protected getOpenDataContext(): any {
        return null;
    }

    protected getSharedCanvas(): any {
        return null;
    }

    protected postOpenDataMessage(_msg: Record<string, unknown>): boolean {
        return false;
    }

    // --- sensor ---
    protected startTiltInput(_onSample: (sample: TiltSample) => void): TiltSource {
        return 'none';
    }

    protected stopTiltInput(): void {
        // 默认无操作
    }

    // --- network ---
    protected isCloudAvailable(): boolean {
        return false;
    }

    protected initCloud(_envId?: string): boolean {
        return false;
    }

    protected callCloudFunction<T = any>(_name: string, _data: Record<string, unknown>): Promise<T> {
        return Promise.reject(new Error('CLOUD_UNAVAILABLE'));
    }

    protected httpRequest<T = any>(_req: PlatformHttpRequest): Promise<PlatformHttpResponse<T>> {
        return Promise.reject(new Error('HTTP_UNAVAILABLE'));
    }
}
