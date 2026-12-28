/**
 * 微信小游戏平台适配层（在编辑器 / 浏览器预览下自动安全降级）
 */
declare const wx: any;
declare const requirePlugin: any;

export interface SafeAreaInsets {
    top: number;
    bottom: number;
    capsuleCenterFromTop: number; // 微信胶囊按钮垂直中心距屏幕顶部距离（设计像素）
    capsuleRightMargin: number;   // 微信胶囊按钮左边缘距屏幕右侧安全距离（设计像素）
}

export const SHARE_IMAGE_WIN = 'share/share_win.jpg';
export const SHARE_IMAGE_FAIL = 'share/share_fail.jpg';
export const CLOUD_ENV_ID = 'ruling-toad-d5g86ydtn93235819';
// 链路②（openlink 跳页面）在鸿蒙微信上返回 -3 / -10000400，保留仅作后台对照记录
export const GAME_CLUB_OPENLINK =
    '-SSEykJvFV3pORt5kTNpSz1A9_CClIuWWQatIl9SYJaH9DGqH8PM1kEkVkP1-Sh9rNME4D0OT1dIdPH-CADz1s98JjyZxX-7YjGcOqB8Oe8usfnJIVipjwdXQ1BKvUcdlOjrhAHSmudeZrYiqOuynIcKo7XAdR8o6rvAgQx0QyJT0CtE-D4Yt-DcHLdnHdILH6LxycFMUsW9KShqZfefdPBEEvt_HObhwxTKDDCxF0Yp5p3iwG9jeaWYRYOFLWaNiJs4t_liscfoE--kH1C8PT3eMEHrcNgIRxygJAhNqGf7JGaWmcW8NMl61-L2xf4kuuQE1_fB3bukKX50JziAnw';
export const GAME_CLUB_CONTENT = '来自《星河奇兵》，收集晶核，建设基地，探索深空星域！一起来闯关吧！';

export interface SharePayload {
    title: string;
    imageUrl: string;
    query?: string;
}

export interface GameClubSharePayload {
    imageSrc: string;
    imageDestName: string;
    title: string;
    content?: string;
}

export type GameClubShareStatus = 'ok' | 'cancelled' | 'unsupported' | 'busy' | 'error';

export interface TiltSample {
    x: number;
    y: number;
    z: number;
}

export interface WechatUserProfile {
    nickName: string;
    avatarUrl: string;
}

export interface GameClubShareResult {
    status: GameClubShareStatus;
    message: string;
}

class WechatAdapterImpl {
    private vibrateEnabled = true;
    private gameClubPosting = false;
    private cloudInitialized = false;
    private userInfoBtn: any = null;
    private accelListening = false;
    private accelChangeCb: ((res: any) => void) | null = null;
    private accelHideCb: (() => void) | null = null;
    private accelShowCb: (() => void) | null = null;

    public get isWechat(): boolean {
        return typeof wx !== 'undefined' && typeof wx.getSystemInfoSync === 'function';
    }

    public setVibrateEnabled(enabled: boolean): void {
        this.vibrateEnabled = enabled;
    }

    public isVibrateEnabled(): boolean {
        return this.vibrateEnabled;
    }

    public getSafeAreaInsets(designHeight = 1280): SafeAreaInsets {
        if (!this.isWechat) {
            return {
                top: 64,
                bottom: 32,
                capsuleCenterFromTop: 64,
                capsuleRightMargin: 196,
            };
        }
        try {
            const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
            const screenH = info.windowHeight || info.screenHeight || 812;
            const screenW = info.windowWidth || info.screenWidth || 375;
            const scale = designHeight / screenH;
            let topPx = (info.safeArea?.top || 20) * scale;
            const bottomPx = Math.max(0, screenH - (info.safeArea?.bottom || screenH)) * scale;
            let capsuleCenterFromTop = topPx + 24;
            let capsuleRightMargin = 196;

            // 避让并对齐右上角胶囊按钮
            if (wx.getMenuButtonBoundingClientRect) {
                const rect = wx.getMenuButtonBoundingClientRect();
                if (rect && rect.bottom) {
                    topPx = Math.max(topPx, (rect.bottom + 8) * scale);
                    capsuleCenterFromTop = ((rect.top + rect.bottom) / 2) * scale;
                    if (typeof rect.left === 'number' && rect.left > 0) {
                        capsuleRightMargin = Math.max(176, (screenW - rect.left + 8) * (720 / screenW));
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

    public vibrateLight(): void {
        if (!this.vibrateEnabled) return;
        if (!this.isWechat || typeof wx.vibrateShort !== 'function') return;
        try {
            wx.vibrateShort({ type: 'light' });
        } catch {
            // 忽略不支持的设备
        }
    }

    private logShare(tag: string, detail?: unknown): void {
        try {
            console.log('[SHARE]' + tag, detail === undefined ? '' : detail);
        } catch {
            // 忽略
        }
    }

    public enableShareMenu(): void {
        if (!this.isWechat) return;
        // 打印运行版本与分享 API 可用性，便于真机排查
        try {
            const envVer = wx.getAccountInfoSync?.()?.miniProgram?.envVersion || 'unknown';
            this.logShare('INIT', `env=${envVer} showMenu=${typeof wx.showShareMenu} share=${typeof wx.shareAppMessage}`);
        } catch {
            // 忽略
        }
        if (typeof wx.showShareMenu !== 'function') return;

        // 参照已验证真机方案：不传 withShareTicket；menus 失败时自动降级无参调用（兼容鸿蒙）
        let fellBack = false;
        const fallback = (reason?: unknown): void => {
            if (fellBack) return;
            fellBack = true;
            this.logShare('MENU_FALLBACK', reason ? String((reason as any)?.errMsg || reason) : '');
            try {
                const res = wx.showShareMenu({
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
            const res = wx.showShareMenu({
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

        if (typeof wx.onShareAppMessage === 'function') {
            try {
                wx.onShareAppMessage(() => {
                    this.logShare('PASSIVE_TRIGGER');
                return {
                    title: '《星河奇兵》收集晶核，建设基地，探索深空星域！',
                    imageUrl: SHARE_IMAGE_WIN,
                };
                });
            } catch (err) {
                this.logShare('ON_SHARE_ERR', String(err));
            }
        }
    }

    public shareAppMessage(payload: SharePayload): boolean {
        if (!this.isWechat || typeof wx.shareAppMessage !== 'function') {
            this.logShare('ENV_UNAVAILABLE');
            return false;
        }
        // 与已验证真机工程保持一致：使用包内相对路径与纯标准参数（wxfile://usr/ 仅用于游戏圈插件）
        const params: { title: string; imageUrl: string; query?: string } = {
            title: payload.title,
            imageUrl: payload.imageUrl,
        };
        if (payload.query) {
            params.query = payload.query;
        }
        try {
            this.logShare('CALL', params);
            wx.shareAppMessage(params);
            return true;
        } catch (err) {
            this.logShare('THROW', String(err));
            try {
                wx.shareAppMessage({ title: payload.title });
                return true;
            } catch (err2) {
                this.logShare('FALLBACK_THROW', String(err2));
                return false;
            }
        }
    }

    private logGC(tag: string, detail?: unknown): void {
        try {
            // 统一诊断日志前缀，便于真机 vConsole 过滤
            console.log('[GC]' + tag, detail === undefined ? '' : detail);
        } catch {
            // 忽略
        }
    }

    /**
     * 鸿蒙微信 + Cocos 编译包不可使用离屏 canvas，改为复制包内静态分享图到 USER_DATA_PATH
     */
    private prepareGameClubImage(srcRelPath: string, destName: string): Promise<string> {
        return new Promise<string>((resolve) => {
            try {
                if (!this.isWechat) {
                    resolve(srcRelPath);
                    return;
                }
                const userDataPath = wx.env && wx.env.USER_DATA_PATH;
                const fsm = typeof wx.getFileSystemManager === 'function' ? wx.getFileSystemManager() : null;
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
    public async shareToGameClub(payload: GameClubSharePayload): Promise<GameClubShareResult> {
        if (this.gameClubPosting) {
            return { status: 'busy', message: '正在唤起游戏圈，请稍候' };
        }
        if (!this.isWechat || typeof requirePlugin !== 'function') {
            this.logGC('ENV_FAIL', 'env');
            return { status: 'unsupported', message: '预览环境暂不支持发帖' };
        }

        let common: any;
        try {
            const mod = requirePlugin('MiniGameCommon', {
                enableRequireHostModule: true,
                customEnv: { wx },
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
                        content: payload.content || GAME_CLUB_CONTENT,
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

    /**
     * 检查用户是否已授权微信头像昵称（scope.userInfo），已授权则静默拉取。
     */
    public checkUserInfoAuth(): Promise<{ authorized: boolean; profile: WechatUserProfile | null }> {
        return new Promise((resolve) => {
            if (!this.isWechat || typeof wx.getSetting !== 'function') {
                resolve({ authorized: false, profile: null });
                return;
            }
            try {
                wx.getSetting({
                    success: (res: any) => {
                        const granted = Boolean(res && res.authSetting && res.authSetting['scope.userInfo']);
                        if (!granted) {
                            resolve({ authorized: false, profile: null });
                            return;
                        }
                        void this.fetchWechatUserProfile(false).then((profile) => {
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

    /**
     * 将 Cocos 中心原点设计坐标矩形转换为微信原生 UI（左上角原点 CSS 像素）坐标矩形。
     */
    public designRectToScreenRect(
        centerX: number,
        centerY: number,
        width: number,
        height: number,
        fullWidth: number,
        fullHeight: number
    ): { left: number; top: number; width: number; height: number } {
        if (!this.isWechat) {
            return { left: 0, top: 0, width, height };
        }
        try {
            const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
            const winW = info.windowWidth || info.screenWidth || 375;
            const winH = info.windowHeight || info.screenHeight || 812;
            const scaleX = winW / Math.max(1, fullWidth);
            const scaleY = winH / Math.max(1, fullHeight);
            const left = (centerX + fullWidth / 2 - width / 2) * scaleX;
            const top = (fullHeight / 2 - centerY - height / 2) * scaleY;
            return {
                left: Math.round(left),
                top: Math.round(top),
                width: Math.max(1, Math.round(width * scaleX)),
                height: Math.max(1, Math.round(height * scaleY)),
            };
        } catch {
            return { left: 0, top: 0, width, height };
        }
    }

    /**
     * 在指定屏幕矩形上方挂载透明微信原生授权按钮（wx.createUserInfoButton）。
     * 点击一次即可弹出官方头像昵称授权框。
     */
    public mountUserInfoButton(
        rect: { left: number; top: number; width: number; height: number },
        onProfile: (prof: WechatUserProfile) => void,
        onDeny?: () => void
    ): boolean {
        this.destroyUserInfoButton();
        if (!this.isWechat || typeof wx.createUserInfoButton !== 'function') {
            return false;
        }
        try {
            const btn = wx.createUserInfoButton({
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
                    this.destroyUserInfoButton();
                    onProfile({
                        nickName: String(info.nickName || '微信玩家'),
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

    /**
     * 销毁已挂载的透明微信原生授权按钮。
     */
    public destroyUserInfoButton(): void {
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

    /**
     * 微信小游戏环境下使用 wx.createImage 加载远程头像，规避 downloadFile 域名白名单限制。
     * 返回 true 表示已接管加载；返回 false 表示调用方可回退到 assetManager.loadRemote。
     */
    public loadRemoteImage(url: string, onLoaded: (img: any) => void, onFail?: () => void): boolean {
        if (!url || !this.isWechat || typeof wx.createImage !== 'function') {
            return false;
        }
        const normalized = url.replace(/^http:\/\/(wx|thirdwx)\.qlogo\.cn\//i, 'https://$1.qlogo.cn/');
        try {
            const img = wx.createImage();
            img.onload = () => onLoaded(img);
            img.onerror = () => onFail?.();
            img.src = normalized;
            return true;
        } catch {
            return false;
        }
    }

    /**
     * 尝试通过微信开放 API 获取头像与昵称（支持已授权 getUserInfo 与点击授权 getUserProfile）。
     * 一期单机版安全降级，非微信或未授权时返回 null。
     */
    public fetchWechatUserProfile(interactive = false): Promise<WechatUserProfile | null> {
        return new Promise<WechatUserProfile | null>((resolve) => {
            if (!this.isWechat) {
                resolve(null);
                return;
            }
            if (interactive && typeof wx.getUserProfile === 'function') {
                try {
                    wx.getUserProfile({
                        desc: '用于在好友榜单展示你的头像与昵称',
                        lang: 'zh_CN',
                        success: (res: any) => {
                            const info = res && res.userInfo;
                            if (info && (info.nickName || info.avatarUrl)) {
                                resolve({
                                    nickName: String(info.nickName || '微信玩家'),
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
            if (typeof wx.getUserInfo !== 'function') {
                resolve(null);
                return;
            }
            try {
                wx.getUserInfo({
                    withCredentials: false,
                    lang: 'zh_CN',
                    success: (res: any) => {
                        const info = res && res.userInfo;
                        if (info && (info.nickName || info.avatarUrl)) {
                            resolve({
                                nickName: String(info.nickName || '微信玩家'),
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

    /**
     * 通过微信开放数据域云存储接口上报本地战绩（为后续多人好友榜预留数据）。
     */
    public syncCloudRankData(maxLevel: number, totalStars: number, totalCores: number, bestWave: number): boolean {
        if (!this.isWechat || typeof wx.setUserCloudStorage !== 'function') {
            return false;
        }
        try {
            wx.setUserCloudStorage({
                KVDataList: [
                    { key: 'max_level', value: String(Math.max(0, maxLevel)) },
                    { key: 'total_stars', value: String(Math.max(0, totalStars)) },
                    { key: 'total_cores', value: String(Math.max(0, totalCores)) },
                    { key: 'endless_wave', value: String(Math.max(0, bestWave)) },
                ],
                success: () => {
                    try { console.log('[RANK]CLOUD_SYNC_OK'); } catch { /* ignore */ }
                },
                fail: (err: any) => {
                    try { console.log('[RANK]CLOUD_SYNC_FAIL', (err && err.errMsg) || ''); } catch { /* ignore */ }
                },
            });
            return true;
        } catch {
            return false;
        }
    }

    public startAccelerometer(onSample: (sample: TiltSample) => void): boolean {
        this.stopAccelerometer();
        if (
            !this.isWechat ||
            typeof wx.startAccelerometer !== 'function' ||
            typeof wx.onAccelerometerChange !== 'function'
        ) {
            return false;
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
            wx.onAccelerometerChange(this.accelChangeCb);
            wx.startAccelerometer({
                interval: 'game',
                fail: () => {
                    // 忽略不支持该采样率的机型
                },
            });

            if (typeof wx.onHide === 'function') {
                this.accelHideCb = () => {
                    if (!this.accelListening) return;
                    try {
                        wx.stopAccelerometer();
                    } catch {
                        // 忽略
                    }
                };
                wx.onHide(this.accelHideCb);
            }
            if (typeof wx.onShow === 'function') {
                this.accelShowCb = () => {
                    if (!this.accelListening) return;
                    try {
                        wx.startAccelerometer({ interval: 'game', fail: () => {} });
                    } catch {
                        // 忽略
                    }
                };
                wx.onShow(this.accelShowCb);
            }

            this.accelListening = true;
            return true;
        } catch {
            this.stopAccelerometer();
            return false;
        }
    }

    public stopAccelerometer(): void {
        if (!this.accelListening && !this.accelChangeCb && !this.accelHideCb && !this.accelShowCb) {
            return;
        }
        this.accelListening = false;
        if (this.isWechat) {
            try {
                if (this.accelChangeCb && typeof wx.offAccelerometerChange === 'function') {
                    wx.offAccelerometerChange(this.accelChangeCb);
                }
            } catch {
                // 忽略
            }
            try {
                if (this.accelHideCb && typeof wx.offHide === 'function') {
                    wx.offHide(this.accelHideCb);
                }
            } catch {
                // 忽略
            }
            try {
                if (this.accelShowCb && typeof wx.offShow === 'function') {
                    wx.offShow(this.accelShowCb);
                }
            } catch {
                // 忽略
            }
            try {
                if (typeof wx.stopAccelerometer === 'function') {
                    wx.stopAccelerometer();
                }
            } catch {
                // 忽略
            }
        }
        this.accelChangeCb = null;
        this.accelHideCb = null;
        this.accelShowCb = null;
    }

    /**
     * 检查微信云开发 API 是否可用（真机 / 微信开发者工具中为 true）。
     */
    public isCloudAvailable(): boolean {
        return (
            this.isWechat
            && typeof wx.cloud === 'object'
            && wx.cloud !== null
            && typeof wx.cloud.init === 'function'
            && typeof wx.cloud.callFunction === 'function'
        );
    }

    /**
     * 初始化微信云开发环境（幂等，仅首次执行）。
     */
    public initCloud(envId = CLOUD_ENV_ID): boolean {
        if (!this.isCloudAvailable()) return false;
        if (this.cloudInitialized) return true;
        try {
            wx.cloud.init({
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

    /**
     * 调用微信云函数。
     */
    public callCloudFunction<T = any>(name: string, data: Record<string, unknown>): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            if (!this.initCloud()) {
                reject(new Error('CLOUD_UNAVAILABLE'));
                return;
            }
            try {
                wx.cloud.callFunction({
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

    public getOpenDataContext(): any {
        if (!this.isWechat || typeof wx.getOpenDataContext !== 'function') return null;
        try {
            return wx.getOpenDataContext();
        } catch {
            return null;
        }
    }

    public getSharedCanvas(): any {
        const odc = this.getOpenDataContext();
        if (odc && odc.canvas) return odc.canvas;
        if (this.isWechat && typeof wx.getSharedCanvas === 'function') {
            try {
                return wx.getSharedCanvas();
            } catch {
                return null;
            }
        }
        return null;
    }

    public postOpenDataMessage(msg: Record<string, unknown>): boolean {
        const odc = this.getOpenDataContext();
        if (!odc || typeof odc.postMessage !== 'function') return false;
        try {
            odc.postMessage(msg);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * 调用微信 wx.login 获取临时登录凭证 code（非微信环境返回 null）。
     */
    public wxLogin(): Promise<string | null> {
        return new Promise<string | null>((resolve) => {
            if (!this.isWechat || typeof wx.login !== 'function') {
                resolve(null);
                return;
            }
            try {
                wx.login({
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

    /**
     * 监听应用回到前台（微信 wx.onShow / 浏览器窗口 focus），返回取消监听函数。
     */
    public onAppShow(cb: () => void): () => void {
        if (this.isWechat && typeof wx.onShow === 'function') {
            try {
                wx.onShow(cb);
                return () => {
                    try {
                        if (typeof wx.offShow === 'function') wx.offShow(cb);
                    } catch {
                        // ignore
                    }
                };
            } catch {
                return () => {};
            }
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('focus', cb);
            return () => {
                window.removeEventListener('focus', cb);
            };
        }
        return () => {};
    }

    public getAppId(): string {
        if (!this.isWechat || typeof wx.getAccountInfoSync !== 'function') {
            return 'wxbfcbf6f8f1e56ec6';
        }
        try {
            return wx.getAccountInfoSync()?.miniProgram?.appId || 'wxbfcbf6f8f1e56ec6';
        } catch {
            return 'wxbfcbf6f8f1e56ec6';
        }
    }
}

export const WechatAdapter = new WechatAdapterImpl();
