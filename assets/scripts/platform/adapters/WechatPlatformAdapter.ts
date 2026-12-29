/**
 * 微信小游戏平台适配器（完整保留既有微信与鸿蒙兼容细节，支持注入 mock wx 用于 Node 单测）
 */
import { isStandaloneMode } from '../../core/RuntimeConfig';
import {
    DEFAULT_COMMUNITY_CONTENT,
    DEFAULT_SHARE_TITLE,
    PLATFORM_CONFIGS,
    SHARE_IMAGES,
} from '../PlatformConfig';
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
    RewardedAdOutcome,
    SafeAreaInsets,
    ScreenRect,
    SharePayload,
    ShareResult,
    TiltSample,
    TiltSource,
    UserProfile,
    VibrateStyle,
} from '../PlatformTypes';
import { BasePlatformAdapter } from './BasePlatformAdapter';

declare const wx: any;
declare const requirePlugin: any;

export interface WechatPlatformAdapterDeps {
    wxApi?: any;
    requirePluginFn?: ((name: string, opts?: any) => any) | null;
    globalObj?: any;
}

class WechatRewardedAdHandle implements IPlatformRewardedAdHandle {
    public readonly adUnitId: string;
    private readonly ad: any;
    private ready = false;
    private loadingTask: Promise<boolean> | null = null;
    private pendingResolve: ((outcome: RewardedAdOutcome) => void) | null = null;

    constructor(adUnitId: string, ad: any) {
        this.adUnitId = adUnitId;
        this.ad = ad;

        if (typeof ad.onLoad === 'function') {
            ad.onLoad(() => {
                this.ready = true;
            });
        }

        if (typeof ad.onClose === 'function') {
            ad.onClose((res: any) => {
                this.ready = false;
                const resolver = this.pendingResolve;
                if (!resolver) return;
                this.pendingResolve = null;

                const isEnded = (res && res.isEnded) || res === undefined;
                if (isEnded) {
                    resolver({ status: 'rewarded' });
                } else {
                    resolver({ status: 'cancelled', reason: '需完整观看广告才能领取奖励' });
                }
            });
        }

        if (typeof ad.onError === 'function') {
            ad.onError((err: any) => {
                this.ready = false;
                try {
                    console.warn('[AD]ERROR', this.adUnitId, err);
                } catch {
                    // ignore
                }
            });
        }
    }

    public get isReady(): boolean {
        return this.ready;
    }

    public preload(): Promise<boolean> {
        if (this.ready) return Promise.resolve(true);
        if (this.loadingTask) return this.loadingTask;
        if (typeof this.ad.load !== 'function') return Promise.resolve(false);

        const task = Promise.resolve(this.ad.load())
            .then(() => {
                this.ready = true;
                return true;
            })
            .catch(() => {
                this.ready = false;
                return false;
            })
            .finally(() => {
                this.loadingTask = null;
            });
        this.loadingTask = task;
        return task;
    }

    public async show(): Promise<RewardedAdOutcome> {
        if (this.pendingResolve) {
            return { status: 'error', reason: '广告加载中，请稍候' };
        }

        if (!this.ready) {
            const loaded = await this.preload();
            if (!loaded) {
                return { status: 'error', reason: '广告加载失败，请稍后重试' };
            }
        }

        return new Promise<RewardedAdOutcome>((resolve) => {
            this.pendingResolve = resolve;

            const fail = (err: any): void => {
                if (this.pendingResolve !== resolve) return;
                this.pendingResolve = null;
                this.ready = false;
                const errCode = err && (err.errCode ?? err.code);
                if (errCode === 1004) {
                    resolve({
                        status: 'no_fill',
                        reason: '暂无合适广告，请稍后再试',
                    });
                } else {
                    resolve({
                        status: 'error',
                        reason: '广告加载失败，请稍后重试',
                        code: errCode,
                    });
                }
            };

            try {
                const p = this.ad.show();
                if (p && typeof p.catch === 'function') {
                    void p.catch(() => {
                        if (this.pendingResolve !== resolve) return;
                        this.ready = false;
                        if (typeof this.ad.load === 'function') {
                            Promise.resolve(this.ad.load())
                                .then(() => {
                                    this.ready = true;
                                    return this.ad.show();
                                })
                                .catch(fail);
                        } else {
                            fail(null);
                        }
                    });
                }
            } catch (err) {
                fail(err);
            }
        });
    }
}

export class WechatPlatformAdapter extends BasePlatformAdapter {
    public readonly id: PlatformId = 'wechat';
    public readonly displayName: string = '微信小游戏';
    private readonly probedCaps: PlatformCapabilities;

    private readonly wxRef: any;
    private readonly requirePluginRef: ((name: string, opts?: any) => any) | null;
    private readonly globalRef: any;

    private gameClubPosting = false;
    private cloudInitialized = false;
    private userInfoBtn: any = null;
    private accelListening = false;
    private accelChangeCb: ((res: any) => void) | null = null;
    private accelHideCb: (() => void) | null = null;
    private accelShowCb: (() => void) | null = null;
    private adHandleCache = new Map<string, WechatRewardedAdHandle>();

    constructor(deps?: WechatPlatformAdapterDeps) {
        super();
        this.wxRef = deps && 'wxApi' in deps
            ? deps.wxApi
            : (typeof wx !== 'undefined' ? wx : null);
        this.requirePluginRef = deps && 'requirePluginFn' in deps
            ? (deps.requirePluginFn ?? null)
            : (typeof requirePlugin === 'function' ? requirePlugin : null);
        this.globalRef = deps && 'globalObj' in deps
            ? deps.globalObj
            : (typeof globalThis !== 'undefined' ? globalThis : null);

        const cfg = PLATFORM_CONFIGS.wechat;
        const w = this.wxRef;
        const hasWx = Boolean(w && typeof w.getSystemInfoSync === 'function');

        this.probedCaps = {
            share: hasWx && typeof w.shareAppMessage === 'function',
            communityPost: hasWx && typeof this.requirePluginRef === 'function',
            communityPostLabel: cfg.communityPostLabel,
            friendRank: hasWx && typeof w.getOpenDataContext === 'function' ? 'open_data' : 'none',
            nativeAuthOverlay: hasWx && typeof w.createUserInfoButton === 'function',
            interactiveProfileAuth:
                hasWx && (typeof w.getUserProfile === 'function' || typeof w.getUserInfo === 'function'),
            menuCapsule: true,
            rewardedAd: hasWx && typeof w.createRewardedVideoAd === 'function',
            vibrate: hasWx && typeof w.vibrateShort === 'function',
            accelerometer:
                hasWx
                && typeof w.startAccelerometer === 'function'
                && typeof w.onAccelerometerChange === 'function',
            cloudFunction:
                hasWx
                && typeof w.cloud === 'object'
                && w.cloud !== null
                && typeof w.cloud.init === 'function'
                && typeof w.cloud.callFunction === 'function',
            sidebarRevisit: false,
            screenRecord: false,
        };
        this.baseCaps = this.probedCaps;
    }

    public get caps(): PlatformCapabilities {
        if (isStandaloneMode()) {
            return {
                ...this.probedCaps,
                cloudFunction: false,
                friendRank: 'self_only',
            };
        }
        return this.probedCaps;
    }

    private get hasWx(): boolean {
        return Boolean(this.wxRef && typeof this.wxRef.getSystemInfoSync === 'function');
    }

    private logShare(tag: string, detail?: unknown): void {
        try {
            console.log('[SHARE]' + tag, detail === undefined ? '' : detail);
        } catch {
            // ignore
        }
    }

    private logGC(tag: string, detail?: unknown): void {
        try {
            console.log('[GC]' + tag, detail === undefined ? '' : detail);
        } catch {
            // ignore
        }
    }

    // --- system ---
    protected getAppId(): string {
        const fallback = PLATFORM_CONFIGS.wechat.appId;
        if (!this.hasWx || typeof this.wxRef.getAccountInfoSync !== 'function') {
            return fallback;
        }
        try {
            return this.wxRef.getAccountInfoSync()?.miniProgram?.appId || fallback;
        } catch {
            return fallback;
        }
    }

    protected getSafeAreaInsets(designWidth = 720, designHeight = 1280): SafeAreaInsets {
        if (!this.hasWx) {
            return {
                top: 64,
                bottom: 32,
                capsuleCenterFromTop: 64,
                capsuleRightMargin: 196,
            };
        }
        try {
            const w = this.wxRef;
            const info = w.getWindowInfo ? w.getWindowInfo() : w.getSystemInfoSync();
            const screenH = info.windowHeight || info.screenHeight || 812;
            const screenW = info.windowWidth || info.screenWidth || 375;
            const scale = designHeight / screenH;
            let topPx = (info.safeArea?.top || 20) * scale;
            const bottomPx = Math.max(0, screenH - (info.safeArea?.bottom || screenH)) * scale;
            let capsuleCenterFromTop = topPx + 24;
            let capsuleRightMargin = 196;

            // 避让并对齐右上角胶囊按钮
            if (typeof w.getMenuButtonBoundingClientRect === 'function') {
                const rect = w.getMenuButtonBoundingClientRect();
                if (rect && rect.bottom) {
                    topPx = Math.max(topPx, (rect.bottom + 8) * scale);
                    capsuleCenterFromTop = ((rect.top + rect.bottom) / 2) * scale;
                    if (typeof rect.left === 'number' && rect.left > 0) {
                        capsuleRightMargin = Math.max(176, (screenW - rect.left + 8) * (designWidth / screenW));
                    }
                }
            }
            return {
                top: Math.round(topPx),
                bottom: Math.round(bottomPx),
                capsuleCenterFromTop: Math.round(capsuleCenterFromTop),
                capsuleRightMargin: Math.round(capsuleRightMargin),
            };
        } catch {
            return {
                top: 64,
                bottom: 32,
                capsuleCenterFromTop: 64,
                capsuleRightMargin: 196,
            };
        }
    }

    protected getLaunchOptions(): LaunchOptions {
        if (!this.hasWx || typeof this.wxRef.getLaunchOptionsSync !== 'function') {
            return { query: {} };
        }
        try {
            const raw = this.wxRef.getLaunchOptionsSync();
            const query: Record<string, string> = {};
            if (raw && raw.query && typeof raw.query === 'object') {
                for (const key of Object.keys(raw.query)) {
                    query[key] = String(raw.query[key] ?? '');
                }
            }
            return { scene: raw?.scene, query, raw };
        } catch {
            return { query: {} };
        }
    }

    protected getFirstScreenLogo(): any {
        try {
            return this.globalRef ? (this.globalRef.__firstScreenLogoImg || null) : null;
        } catch {
            return null;
        }
    }

    protected getBootProgressRange(): BootProgressRange {
        return { initial: 0.88, target: 0.96 };
    }

    protected onShow(cb: () => void): () => void {
        if (!this.hasWx || typeof this.wxRef.onShow !== 'function') {
            return () => {};
        }
        try {
            this.wxRef.onShow(cb);
            return () => {
                try {
                    if (typeof this.wxRef.offShow === 'function') this.wxRef.offShow(cb);
                } catch {
                    // ignore
                }
            };
        } catch {
            return () => {};
        }
    }

    protected onHide(cb: () => void): () => void {
        if (!this.hasWx || typeof this.wxRef.onHide !== 'function') {
            return () => {};
        }
        try {
            this.wxRef.onHide(cb);
            return () => {
                try {
                    if (typeof this.wxRef.offHide === 'function') this.wxRef.offHide(cb);
                } catch {
                    // ignore
                }
            };
        } catch {
            return () => {};
        }
    }

    // --- feedback ---
    protected doVibrate(style: VibrateStyle): void {
        if (!this.hasWx || typeof this.wxRef.vibrateShort !== 'function') return;
        try {
            this.wxRef.vibrateShort({ type: style });
        } catch {
            // 忽略不支持的设备
        }
    }

    // --- storage ---
    protected getStorageItem(key: string): string | null {
        if (this.hasWx && typeof this.wxRef.getStorageSync === 'function') {
            try {
                const val = this.wxRef.getStorageSync(key);
                if (val === '' || val === null || val === undefined) return null;
                return typeof val === 'string' ? val : JSON.stringify(val);
            } catch {
                // fallback
            }
        }
        return super.getStorageItem(key);
    }

    protected setStorageItem(key: string, value: string): void {
        if (this.hasWx && typeof this.wxRef.setStorageSync === 'function') {
            try {
                this.wxRef.setStorageSync(key, value);
                return;
            } catch {
                // fallback
            }
        }
        super.setStorageItem(key, value);
    }

    protected removeStorageItem(key: string): void {
        if (this.hasWx && typeof this.wxRef.removeStorageSync === 'function') {
            try {
                this.wxRef.removeStorageSync(key);
                return;
            } catch {
                // fallback
            }
        }
        super.removeStorageItem(key);
    }

    // --- ad ---
    protected getOrCreateRewardedVideo(placement: PlatformAdPlacement): IPlatformRewardedAdHandle | null {
        const adUnitId = this.getAdUnitId(placement);
        if (!adUnitId) return null;
        const cached = this.adHandleCache.get(adUnitId);
        if (cached) return cached;
        if (!this.hasWx || typeof this.wxRef.createRewardedVideoAd !== 'function') return null;

        try {
            const ad = this.wxRef.createRewardedVideoAd({ adUnitId });
            if (!ad) return null;
            const handle = new WechatRewardedAdHandle(adUnitId, ad);
            this.adHandleCache.set(adUnitId, handle);
            return handle;
        } catch (err) {
            try {
                console.warn('[AD]CREATE_FAIL', adUnitId, err);
            } catch {
                // ignore
            }
            return null;
        }
    }

    // --- share ---
    protected enableShareMenu(): void {
        if (!this.hasWx) return;
        const w = this.wxRef;
        // 打印运行版本与分享 API 可用性，便于真机排查
        try {
            const envVer = w.getAccountInfoSync?.()?.miniProgram?.envVersion || 'unknown';
            this.logShare('INIT', `env=${envVer} showMenu=${typeof w.showShareMenu} share=${typeof w.shareAppMessage}`);
        } catch {
            // ignore
        }
        if (typeof w.showShareMenu !== 'function') return;

        // 参照已验证真机方案：不传 withShareTicket；menus 失败时自动降级无参调用（兼容鸿蒙）
        let fellBack = false;
        const fallback = (reason?: unknown): void => {
            if (fellBack) return;
            fellBack = true;
            this.logShare('MENU_FALLBACK', reason ? String((reason as any)?.errMsg || reason) : '');
            try {
                const res = w.showShareMenu({
                    success: () => this.logShare('MENU_FB_OK'),
                    fail: (e: any) => this.logShare('MENU_FB_FAIL', e && e.errMsg ? e.errMsg : String(e)),
                });
                if (res && typeof res.catch === 'function') {
                    void res.catch((e: any) => this.logShare('MENU_FB_CATCH', String(e)));
                }
            } catch (e) {
                this.logShare('MENU_FB_THROW', String(e));
            }
        };

        try {
            const res = w.showShareMenu({
                menus: ['shareAppMessage', 'shareTimeline'],
                success: () => this.logShare('MENU_OK'),
                fail: fallback,
            });
            if (res && typeof res.catch === 'function') {
                void res.catch(fallback);
            }
        } catch (err) {
            fallback(err);
        }

        if (typeof w.onShareAppMessage === 'function') {
            try {
                w.onShareAppMessage(() => {
                    this.logShare('PASSIVE_TRIGGER');
                    return {
                        title: DEFAULT_SHARE_TITLE,
                        imageUrl: SHARE_IMAGES.win,
                    };
                });
            } catch (err) {
                this.logShare('ON_SHARE_ERR', String(err));
            }
        }
    }

    protected shareMessage(payload: SharePayload): ShareResult {
        if (!this.hasWx || typeof this.wxRef.shareAppMessage !== 'function') {
            this.logShare('ENV_UNAVAILABLE');
            return { status: 'unsupported', message: '当前环境暂不支持分享' };
        }
        // 与已验证真机工程保持一致：使用包内相对路径与纯标准参数（wxfile://usr/ 仅用于游戏圈插件）
        const params: { title: string; imageUrl: string; query?: string } = {
            title: payload.title,
            imageUrl: payload.imageUrl,
        };
        if (payload.query) {
            params.query = payload.query;
        }
        const okMsg = PLATFORM_CONFIGS.wechat.shareToastOk;
        try {
            this.logShare('CALL', params);
            this.wxRef.shareAppMessage(params);
            return { status: 'ok', message: okMsg };
        } catch (err) {
            this.logShare('THROW', String(err));
            try {
                this.wxRef.shareAppMessage({ title: payload.title });
                return { status: 'ok', message: okMsg };
            } catch (err2) {
                this.logShare('FALLBACK_THROW', String(err2));
                return { status: 'error', message: '唤起分享失败，请重试' };
            }
        }
    }

    /**
     * 鸿蒙微信 + Cocos 编译包不可使用离屏 canvas，改为复制包内静态分享图到 USER_DATA_PATH
     */
    private prepareGameClubImage(srcRelPath: string, destName: string): Promise<string> {
        return new Promise<string>((resolve) => {
            try {
                if (!this.hasWx) {
                    resolve(srcRelPath);
                    return;
                }
                const w = this.wxRef;
                const userDataPath = w.env && w.env.USER_DATA_PATH;
                const fsm = typeof w.getFileSystemManager === 'function' ? w.getFileSystemManager() : null;
                if (!userDataPath || !fsm || typeof fsm.copyFile !== 'function') {
                    this.logGC('IMG_NO_FS');
                    resolve(srcRelPath);
                    return;
                }
                const dst = `${userDataPath}/${destName}`;
                fsm.copyFile({
                    srcPath: srcRelPath,
                    destPath: dst,
                    success: () => {
                        this.logGC('IMG_COPY_OK', dst);
                        resolve(dst);
                    },
                    fail: (err: any) => {
                        this.logGC('IMG_COPY_FAIL', (err && err.errMsg) || '');
                        resolve(srcRelPath);
                    },
                });
            } catch (err) {
                this.logGC('IMG_EX', String(err));
                resolve(srcRelPath);
            }
        });
    }

    /**
     * 晒战绩/求助到微信游戏圈（链路①：MiniGameCommon 插件 -> shareImageToGameCenter，兼容鸿蒙微信）
     */
    protected async shareToCommunity(payload: CommunityPostPayload): Promise<CommunityPostResult> {
        if (this.gameClubPosting) {
            return { status: 'busy', message: '正在唤起游戏圈，请稍候' };
        }
        if (!this.hasWx || typeof this.requirePluginRef !== 'function') {
            this.logGC('ENV_FAIL', 'env');
            return { status: 'unsupported', message: '当前环境暂不支持发帖' };
        }

        let common: any;
        try {
            const mod = this.requirePluginRef('MiniGameCommon', {
                enableRequireHostModule: true,
                customEnv: { wx: this.wxRef },
            });
            const factory = mod && mod.default;
            if (typeof factory !== 'function') throw new Error('no-default');
            common = factory();
            if (!common || typeof common.createGameClub !== 'function') throw new Error('no-club');
            if (typeof common.canIUse === 'function' && !common.canIUse('shareImageToGameCenter')) {
                throw new Error('canIUse-false');
            }
            this.logGC('PLUGIN_READY');
        } catch (err: any) {
            const fullMsg = String((err && err.errMsg) || (err && err.message) || err || 'init');
            const reason = fullMsg.slice(0, 18);
            this.logGC('ENV_FAIL', fullMsg);
            return { status: 'unsupported', message: `暂不支持发帖:${reason}` };
        }

        this.gameClubPosting = true;
        try {
            const path = await this.prepareGameClubImage(payload.imageSrc, payload.imageDestName);
            const club = common.createGameClub();
            this.logGC('POST_CALL', path);

            let timerId: ReturnType<typeof setTimeout> | null = null;
            const timeoutPromise = new Promise<never>((_, reject) => {
                timerId = setTimeout(() => reject(new Error('post-timeout')), 20000);
            });
            try {
                const res = await Promise.race([
                    club.shareImageToGameCenter({
                        path,
                        title: payload.title,
                        content: payload.content || DEFAULT_COMMUNITY_CONTENT,
                    }),
                    timeoutPromise,
                ]);
                this.logGC('POST_OK', res);
                return { status: 'ok', message: '已晒到游戏圈' };
            } finally {
                if (timerId !== null) clearTimeout(timerId);
            }
        } catch (err: any) {
            const msg = String((err && err.errMsg) || (err && err.message) || err || '');
            this.logGC('POST_FAIL', msg);
            // 权限拒绝（80082 / permission）不能误判为用户取消
            if (!/permission|80082/i.test(msg) && /cancel|deny|取消|拒绝/i.test(msg)) {
                return { status: 'cancelled', message: '已取消发帖' };
            }
            if (/post-timeout/i.test(msg)) {
                return { status: 'error', message: '发帖超时，请稍后重试' };
            }
            const code = (msg.match(/80082|-\d+|\b\d{4,5}\b/) || [''])[0];
            return { status: 'error', message: `发帖失败${code ? ':' + code : ''}` };
        } finally {
            this.gameClubPosting = false;
        }
    }

    // --- auth ---
    protected login(): Promise<string | null> {
        return new Promise<string | null>((resolve) => {
            if (!this.hasWx || typeof this.wxRef.login !== 'function') {
                resolve(null);
                return;
            }
            try {
                this.wxRef.login({
                    success: (res: any) => {
                        resolve(res && res.code ? String(res.code) : null);
                    },
                    fail: () => resolve(null),
                });
            } catch {
                resolve(null);
            }
        });
    }

    protected checkProfileAuth(): Promise<ProfileAuthCheckResult> {
        return new Promise((resolve) => {
            if (!this.hasWx || typeof this.wxRef.getSetting !== 'function') {
                resolve({ authorized: false, profile: null });
                return;
            }
            try {
                this.wxRef.getSetting({
                    success: (res: any) => {
                        const granted = Boolean(res && res.authSetting && res.authSetting['scope.userInfo']);
                        if (!granted) {
                            resolve({ authorized: false, profile: null });
                            return;
                        }
                        void this.fetchUserProfile(false).then((profile) => {
                            resolve({ authorized: true, profile });
                        });
                    },
                    fail: () => resolve({ authorized: false, profile: null }),
                });
            } catch {
                resolve({ authorized: false, profile: null });
            }
        });
    }

    protected fetchUserProfile(interactive = false): Promise<UserProfile | null> {
        const defaultNick = PLATFORM_CONFIGS.wechat.defaultNickName;
        return new Promise<UserProfile | null>((resolve) => {
            if (!this.hasWx) {
                resolve(null);
                return;
            }
            const w = this.wxRef;
            if (interactive && typeof w.getUserProfile === 'function') {
                try {
                    w.getUserProfile({
                        desc: '用于在好友榜单展示你的头像与昵称',
                        lang: 'zh_CN',
                        success: (res: any) => {
                            const info = res && res.userInfo;
                            if (info && (info.nickName || info.avatarUrl)) {
                                resolve({
                                    nickName: String(info.nickName || defaultNick),
                                    avatarUrl: String(info.avatarUrl || ''),
                                });
                            } else {
                                resolve(null);
                            }
                        },
                        fail: () => resolve(null),
                    });
                    return;
                } catch {
                    // 继续降级尝试 getUserInfo
                }
            }
            if (typeof w.getUserInfo !== 'function') {
                resolve(null);
                return;
            }
            try {
                w.getUserInfo({
                    withCredentials: false,
                    lang: 'zh_CN',
                    success: (res: any) => {
                        const info = res && res.userInfo;
                        if (info && (info.nickName || info.avatarUrl)) {
                            resolve({
                                nickName: String(info.nickName || defaultNick),
                                avatarUrl: String(info.avatarUrl || ''),
                            });
                        } else {
                            resolve(null);
                        }
                    },
                    fail: () => resolve(null),
                });
            } catch {
                resolve(null);
            }
        });
    }

    private designRectToScreenRect(designRect: DesignRect): ScreenRect {
        if (!this.hasWx) {
            return { left: 0, top: 0, width: designRect.width, height: designRect.height };
        }
        try {
            const w = this.wxRef;
            const info = w.getWindowInfo ? w.getWindowInfo() : w.getSystemInfoSync();
            const winW = info.windowWidth || info.screenWidth || 375;
            const winH = info.windowHeight || info.screenHeight || 812;
            const scaleX = winW / Math.max(1, designRect.fullWidth);
            const scaleY = winH / Math.max(1, designRect.fullHeight);
            const left = (designRect.centerX + designRect.fullWidth / 2 - designRect.width / 2) * scaleX;
            const top = (designRect.fullHeight / 2 - designRect.centerY - designRect.height / 2) * scaleY;
            return {
                left: Math.round(left),
                top: Math.round(top),
                width: Math.max(1, Math.round(designRect.width * scaleX)),
                height: Math.max(1, Math.round(designRect.height * scaleY)),
            };
        } catch {
            return { left: 0, top: 0, width: designRect.width, height: designRect.height };
        }
    }

    protected mountProfileAuthTrigger(
        designRect: DesignRect,
        onProfile: (prof: UserProfile) => void,
        onDeny?: () => void
    ): boolean {
        this.unmountProfileAuthTrigger();
        if (!this.hasWx || typeof this.wxRef.createUserInfoButton !== 'function') {
            return false;
        }
        const rect = this.designRectToScreenRect(designRect);
        const defaultNick = PLATFORM_CONFIGS.wechat.defaultNickName;
        try {
            const btn = this.wxRef.createUserInfoButton({
                type: 'text',
                text: '',
                style: {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                    backgroundColor: 'rgba(0,0,0,0)',
                    borderColor: 'rgba(0,0,0,0)',
                    borderWidth: 0,
                    borderRadius: Math.round(rect.width / 2),
                },
            });
            if (!btn) return false;
            btn.onTap((res: any) => {
                const info = res && res.userInfo;
                if (info && (info.avatarUrl || info.nickName)) {
                    this.unmountProfileAuthTrigger();
                    onProfile({
                        nickName: String(info.nickName || defaultNick),
                        avatarUrl: String(info.avatarUrl || ''),
                    });
                } else {
                    onDeny?.();
                }
            });
            this.userInfoBtn = btn;
            return true;
        } catch {
            return false;
        }
    }

    protected unmountProfileAuthTrigger(): void {
        const btn = this.userInfoBtn;
        this.userInfoBtn = null;
        if (!btn) return;
        try {
            if (typeof btn.hide === 'function') btn.hide();
            if (typeof btn.destroy === 'function') btn.destroy();
        } catch {
            // ignore
        }
    }

    protected normalizeAvatarUrl(url: string): string {
        return url.replace(/^http:\/\/(wx|thirdwx)\.qlogo\.cn\//i, 'https://$1.qlogo.cn/');
    }

    /**
     * 微信小游戏环境下使用 wx.createImage 加载远程头像，规避 downloadFile 域名白名单限制。
     */
    protected loadRemoteImage(url: string, onLoaded: (img: any) => void, onFail?: () => void): boolean {
        if (!url || !this.hasWx || typeof this.wxRef.createImage !== 'function') {
            return false;
        }
        const normalized = this.normalizeAvatarUrl(url);
        try {
            const img = this.wxRef.createImage();
            img.onload = () => onLoaded(img);
            img.onerror = () => onFail?.();
            img.src = normalized;
            return true;
        } catch {
            return false;
        }
    }

    // --- rank ---
    protected syncScore(stats: RankScorePayload, onDone?: (ok: boolean) => void): boolean {
        if (isStandaloneMode()) {
            onDone?.(false);
            return false;
        }
        if (!this.hasWx || typeof this.wxRef.setUserCloudStorage !== 'function') {
            return false;
        }
        try {
            this.wxRef.setUserCloudStorage({
                KVDataList: [
                    { key: 'max_level', value: String(Math.max(0, stats.maxLevel)) },
                    { key: 'total_stars', value: String(Math.max(0, stats.totalStars)) },
                    { key: 'total_cores', value: String(Math.max(0, stats.totalCores)) },
                    { key: 'endless_wave', value: String(Math.max(0, stats.bestWave)) },
                ],
                success: () => {
                    try { console.log('[RANK]CLOUD_SYNC_OK'); } catch { /* ignore */ }
                    onDone?.(true);
                },
                fail: (err: any) => {
                    try { console.log('[RANK]CLOUD_SYNC_FAIL', (err && err.errMsg) || ''); } catch { /* ignore */ }
                    onDone?.(false);
                },
            });
            return true;
        } catch {
            return false;
        }
    }

    protected getOpenDataContext(): any {
        if (!this.hasWx || typeof this.wxRef.getOpenDataContext !== 'function') return null;
        try {
            return this.wxRef.getOpenDataContext();
        } catch {
            return null;
        }
    }

    protected getSharedCanvas(): any {
        const odc = this.getOpenDataContext();
        if (odc && odc.canvas) return odc.canvas;
        if (this.hasWx && typeof this.wxRef.getSharedCanvas === 'function') {
            try {
                return this.wxRef.getSharedCanvas();
            } catch {
                return null;
            }
        }
        return null;
    }

    protected postOpenDataMessage(msg: Record<string, unknown>): boolean {
        const odc = this.getOpenDataContext();
        if (!odc || typeof odc.postMessage !== 'function') return false;
        try {
            odc.postMessage(msg);
            return true;
        } catch {
            return false;
        }
    }

    // --- sensor ---
    protected startTiltInput(onSample: (sample: TiltSample) => void): TiltSource {
        this.stopTiltInput();
        const w = this.wxRef;
        if (
            !this.hasWx
            || typeof w.startAccelerometer !== 'function'
            || typeof w.onAccelerometerChange !== 'function'
        ) {
            return 'none';
        }
        try {
            this.accelChangeCb = (res: any) => {
                if (!res) return;
                onSample({
                    x: Number(res.x) || 0,
                    y: Number(res.y) || 0,
                    z: Number(res.z) || 0,
                });
            };
            w.onAccelerometerChange(this.accelChangeCb);
            w.startAccelerometer({
                interval: 'game',
                fail: () => {
                    // 忽略不支持该采样率的机型
                },
            });

            if (typeof w.onHide === 'function') {
                this.accelHideCb = () => {
                    if (!this.accelListening) return;
                    try {
                        w.stopAccelerometer();
                    } catch {
                        // ignore
                    }
                };
                w.onHide(this.accelHideCb);
            }
            if (typeof w.onShow === 'function') {
                this.accelShowCb = () => {
                    if (!this.accelListening) return;
                    try {
                        w.startAccelerometer({ interval: 'game', fail: () => {} });
                    } catch {
                        // ignore
                    }
                };
                w.onShow(this.accelShowCb);
            }

            this.accelListening = true;
            return 'accelerometer';
        } catch {
            this.stopTiltInput();
            return 'none';
        }
    }

    protected stopTiltInput(): void {
        if (!this.accelListening && !this.accelChangeCb && !this.accelHideCb && !this.accelShowCb) {
            return;
        }
        this.accelListening = false;
        if (this.hasWx) {
            const w = this.wxRef;
            try {
                if (this.accelChangeCb && typeof w.offAccelerometerChange === 'function') {
                    w.offAccelerometerChange(this.accelChangeCb);
                }
            } catch {
                // ignore
            }
            try {
                if (this.accelHideCb && typeof w.offHide === 'function') {
                    w.offHide(this.accelHideCb);
                }
            } catch {
                // ignore
            }
            try {
                if (this.accelShowCb && typeof w.offShow === 'function') {
                    w.offShow(this.accelShowCb);
                }
            } catch {
                // ignore
            }
            try {
                if (typeof w.stopAccelerometer === 'function') {
                    w.stopAccelerometer();
                }
            } catch {
                // ignore
            }
        }
        this.accelChangeCb = null;
        this.accelHideCb = null;
        this.accelShowCb = null;
    }

    // --- network ---
    protected isCloudAvailable(): boolean {
        if (isStandaloneMode()) return false;
        const w = this.wxRef;
        return (
            this.hasWx
            && typeof w.cloud === 'object'
            && w.cloud !== null
            && typeof w.cloud.init === 'function'
            && typeof w.cloud.callFunction === 'function'
        );
    }

    protected initCloud(envId = PLATFORM_CONFIGS.wechat.cloudEnvId || ''): boolean {
        if (isStandaloneMode()) return false;
        if (!this.isCloudAvailable()) return false;
        if (this.cloudInitialized) return true;
        try {
            this.wxRef.cloud.init({
                env: envId,
                traceUser: true,
            });
            this.cloudInitialized = true;
            return true;
        } catch (err) {
            try { console.error('[CLOUD]INIT_FAIL', err); } catch { /* ignore */ }
            return false;
        }
    }

    protected callCloudFunction<T = any>(name: string, data: Record<string, unknown>): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            if (!this.initCloud()) {
                reject(new Error('CLOUD_UNAVAILABLE'));
                return;
            }
            try {
                this.wxRef.cloud.callFunction({
                    name,
                    data,
                    success: (res: any) => {
                        resolve((res && res.result) as T);
                    },
                    fail: (err: any) => {
                        reject(new Error(String((err && err.errMsg) || err || '云函数调用失败')));
                    },
                });
            } catch (err: any) {
                reject(new Error(String((err && err.errMsg) || err || '云函数调用异常')));
            }
        });
    }

    protected httpRequest<T = any>(req: PlatformHttpRequest): Promise<PlatformHttpResponse<T>> {
        return new Promise<PlatformHttpResponse<T>>((resolve, reject) => {
            if (!this.hasWx || typeof this.wxRef.request !== 'function') {
                reject(new Error('HTTP_UNAVAILABLE'));
                return;
            }
            try {
                this.wxRef.request({
                    url: req.url,
                    method: req.method || 'POST',
                    header: req.headers || {},
                    data: req.body,
                    timeout: req.timeoutMs || 15000,
                    success: (res: any) => {
                        resolve({
                            status: Number(res?.statusCode) || 200,
                            data: res?.data as T,
                            headers: res?.header,
                        });
                    },
                    fail: (err: any) => {
                        reject(new Error(String((err && err.errMsg) || err || '网络请求失败')));
                    },
                });
            } catch (err: any) {
                reject(new Error(String((err && err.errMsg) || err || '网络请求异常')));
            }
        });
    }
}
