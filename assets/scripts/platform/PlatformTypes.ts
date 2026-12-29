/**
 * 多平台中间层通用类型定义（零 cc 依赖，可在 Node 单测与各小游戏/Web 端复用）
 */

export type PlatformId = 'wechat' | 'bytedance' | 'web_preview' | 'unknown';

export type FriendRankMode = 'open_data' | 'native' | 'self_only' | 'preview' | 'none';

export type VibrateStyle = 'light' | 'medium' | 'heavy';

export type TiltSource = 'accelerometer' | 'pointer' | 'none';

export type PlatformAdPlacement = 'unlock' | 'stamina' | 'prop';

export type RewardedAdOutcome =
    | { status: 'rewarded' }
    | { status: 'cancelled'; reason: string }
    | { status: 'no_fill'; reason: string }
    | { status: 'error'; reason: string; code?: number | string }
    | { status: 'unsupported'; reason: string };

export type CommunityPostStatus = 'ok' | 'cancelled' | 'unsupported' | 'busy' | 'error';

export type ShareResultStatus = 'ok' | 'unsupported' | 'error';

/**
 * 平台能力矩阵：业务与 UI 层只允许读取 caps 控制显隐与流程，禁止直接判断平台名。
 */
export interface PlatformCapabilities {
    share: boolean;
    communityPost: boolean;
    communityPostLabel: string;
    friendRank: FriendRankMode;
    nativeAuthOverlay: boolean;
    interactiveProfileAuth: boolean;
    menuCapsule: boolean;
    rewardedAd: boolean;
    vibrate: boolean;
    accelerometer: boolean;
    cloudFunction: boolean;
    /** 预留给抖音小游戏二期：侧边栏复访入口 */
    sidebarRevisit: boolean;
    /** 预留给抖音小游戏二期：对局录屏与分享 */
    screenRecord: boolean;
}

export interface SafeAreaInsets {
    top: number;
    bottom: number;
    /** 右上角胶囊按钮垂直中心距屏幕顶部距离（设计像素） */
    capsuleCenterFromTop: number;
    /** 右上角胶囊按钮左边缘距屏幕右侧安全距离（设计像素） */
    capsuleRightMargin: number;
}

export interface BootProgressRange {
    initial: number;
    target: number;
}

export interface LaunchOptions {
    scene?: number | string;
    query: Record<string, string>;
    raw?: unknown;
}

export interface SharePayload {
    kind?: 'win' | 'fail' | 'invite' | 'general';
    title: string;
    imageUrl: string;
    query?: string;
}

export interface ShareResult {
    status: ShareResultStatus;
    message: string;
}

export interface CommunityPostPayload {
    imageSrc: string;
    imageDestName: string;
    title: string;
    content?: string;
}

export interface CommunityPostResult {
    status: CommunityPostStatus;
    message: string;
}

export interface UserProfile {
    nickName: string;
    avatarUrl: string;
}

export interface ProfileAuthCheckResult {
    authorized: boolean;
    profile: UserProfile | null;
}

export interface DesignRect {
    centerX: number;
    centerY: number;
    width: number;
    height: number;
    fullWidth: number;
    fullHeight: number;
}

export interface ScreenRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

export interface TiltSample {
    x: number;
    y: number;
    z: number;
}

export interface RankScorePayload {
    maxLevel: number;
    totalStars: number;
    totalCores: number;
    bestWave: number;
}

export interface IPlatformRewardedAdHandle {
    readonly adUnitId: string;
    readonly isReady: boolean;
    preload(): Promise<boolean>;
    show(): Promise<RewardedAdOutcome>;
}

export interface PlatformHttpRequest {
    url: string;
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    headers?: Record<string, string>;
    body?: unknown;
    timeoutMs?: number;
}

export interface PlatformHttpResponse<T = any> {
    status: number;
    data: T;
    headers?: Record<string, string>;
}
