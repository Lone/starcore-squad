/**
 * 平台适配器标准接口（按能力子域拆解，避免上帝类）
 */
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
} from './PlatformTypes';

export interface IPlatformSystem {
    getAppId(): string;
    getSafeAreaInsets(designWidth?: number, designHeight?: number): SafeAreaInsets;
    getLaunchOptions(): LaunchOptions;
    getFirstScreenLogo(): any;
    getBootProgressRange(): BootProgressRange;
    onShow(cb: () => void): () => void;
    onHide(cb: () => void): () => void;
}

export interface IPlatformFeedback {
    setVibrateEnabled(enabled: boolean): void;
    isVibrateEnabled(): boolean;
    vibrate(style?: VibrateStyle): void;
}

export interface IPlatformStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

export interface IPlatformAd {
    getUnitId(placement: PlatformAdPlacement): string;
    getAllPlacements(): PlatformAdPlacement[];
    getOrCreateRewardedVideo(placement: PlatformAdPlacement): IPlatformRewardedAdHandle | null;
}

export interface IPlatformShare {
    enableShareMenu(): void;
    shareMessage(payload: SharePayload): ShareResult;
    shareToCommunity(payload: CommunityPostPayload): Promise<CommunityPostResult>;
}

export interface IPlatformAuth {
    login(): Promise<string | null>;
    checkProfileAuth(): Promise<ProfileAuthCheckResult>;
    fetchUserProfile(interactive?: boolean): Promise<UserProfile | null>;
    mountProfileAuthTrigger(
        designRect: DesignRect,
        onProfile: (prof: UserProfile) => void,
        onDeny?: () => void
    ): boolean;
    unmountProfileAuthTrigger(): void;
    normalizeAvatarUrl(url: string): string;
    loadRemoteImage(url: string, onLoaded: (img: any) => void, onFail?: () => void): boolean;
}

export interface IPlatformRank {
    syncScore(stats: RankScorePayload, onDone?: (ok: boolean) => void): boolean;
    getOpenDataContext(): any;
    getSharedCanvas(): any;
    postOpenDataMessage(msg: Record<string, unknown>): boolean;
}

export interface IPlatformSensor {
    startTiltInput(onSample: (sample: TiltSample) => void): TiltSource;
    stopTiltInput(): void;
}

export interface IPlatformNetwork {
    isCloudAvailable(): boolean;
    initCloud(envId?: string): boolean;
    callCloudFunction<T = any>(name: string, data: Record<string, unknown>): Promise<T>;
    request<T = any>(req: PlatformHttpRequest): Promise<PlatformHttpResponse<T>>;
}

export interface IPlatformAdapter {
    readonly id: PlatformId;
    readonly displayName: string;
    readonly caps: PlatformCapabilities;
    readonly system: IPlatformSystem;
    readonly feedback: IPlatformFeedback;
    readonly storage: IPlatformStorage;
    readonly ad: IPlatformAd;
    readonly share: IPlatformShare;
    readonly auth: IPlatformAuth;
    readonly rank: IPlatformRank;
    readonly sensor: IPlatformSensor;
    readonly network: IPlatformNetwork;
}
