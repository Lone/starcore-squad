import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./_ts-loader.mjs', import.meta.url));

const {
    Platform,
    detectPlatformAdapter,
    setPlatformAdapter,
    resetPlatformAdapter,
} = await import('../assets/scripts/platform/Platform.ts');
const { WechatPlatformAdapter } = await import('../assets/scripts/platform/adapters/WechatPlatformAdapter.ts');
const { WebPlatformAdapter } = await import('../assets/scripts/platform/adapters/WebPlatformAdapter.ts');
const { PLATFORM_CONFIGS } = await import('../assets/scripts/platform/PlatformConfig.ts');
const {
    getServiceAdapter,
    setServiceAdapter,
    resetServiceAdapter,
} = await import('../assets/scripts/net/ServiceAdapterFactory.ts');
const { HttpServiceAdapter } = await import('../assets/scripts/net/adapters/HttpServiceAdapter.ts');
const { WechatCloudServiceAdapter } = await import('../assets/scripts/net/adapters/WechatCloudServiceAdapter.ts');
const { LocalGameServiceAdapter } = await import('../assets/scripts/net/adapters/LocalGameServiceAdapter.ts');
const { ApiClient } = await import('../assets/scripts/net/ApiClient.ts');
const { ServerClock } = await import('../assets/scripts/net/ServerClock.ts');

function createMockWx(overrides = {}) {
    const store = new Map();
    const showListeners = [];
    const hideListeners = [];
    const adHandlers = new Map();
    let lastShowMenuCalls = [];
    let cloudInitCount = 0;
    let cloudCallCount = 0;

    const wx = {
        getSystemInfoSync: () => ({
            windowWidth: 375,
            windowHeight: 812,
            screenWidth: 375,
            screenHeight: 812,
            safeArea: { top: 44, bottom: 778 },
        }),
        getWindowInfo: () => ({
            windowWidth: 375,
            windowHeight: 812,
            screenWidth: 375,
            screenHeight: 812,
            safeArea: { top: 44, bottom: 778 },
        }),
        getMenuButtonBoundingClientRect: () => ({
            top: 48,
            bottom: 80,
            left: 280,
            right: 367,
            width: 87,
            height: 32,
        }),
        getAccountInfoSync: () => ({
            miniProgram: { appId: 'wxbfcbf6f8f1e56ec6', envVersion: 'develop' },
        }),
        getLaunchOptionsSync: () => ({
            scene: 1007,
            query: { from: 'win', lv: '3' },
        }),
        showShareMenu: (opts) => {
            lastShowMenuCalls.push(opts);
            if (opts.menus) {
                opts.fail?.({ errMsg: 'showShareMenu:fail menus unsupported' });
            } else {
                opts.success?.();
            }
        },
        shareAppMessage: () => {},
        onShareAppMessage: () => {},
        vibrateShort: () => {},
        getStorageSync: (k) => (store.has(k) ? store.get(k) : ''),
        setStorageSync: (k, v) => { store.set(k, v); },
        removeStorageSync: (k) => { store.delete(k); },
        login: ({ success }) => success({ code: 'wx_code_123' }),
        onShow: (cb) => showListeners.push(cb),
        offShow: (cb) => {
            const idx = showListeners.indexOf(cb);
            if (idx >= 0) showListeners.splice(idx, 1);
        },
        onHide: (cb) => hideListeners.push(cb),
        offHide: (cb) => {
            const idx = hideListeners.indexOf(cb);
            if (idx >= 0) hideListeners.splice(idx, 1);
        },
        getOpenDataContext: () => ({ canvas: { width: 100, height: 100 }, postMessage: () => {} }),
        createUserInfoButton: () => ({ onTap: () => {}, hide: () => {}, destroy: () => {} }),
        getUserProfile: ({ success }) => success({ userInfo: { nickName: 'Tester', avatarUrl: 'http://wx.qlogo.cn/a.png' } }),
        createRewardedVideoAd: ({ adUnitId }) => {
            const ev = { onLoad: null, onClose: null, onError: null };
            const ad = {
                loadCalls: 0,
                showCalls: 0,
                onLoad: (cb) => { ev.onLoad = cb; },
                onClose: (cb) => { ev.onClose = cb; },
                onError: (cb) => { ev.onError = cb; },
                load: async () => { ad.loadCalls += 1; },
                show: async () => { ad.showCalls += 1; },
                __ev: ev,
            };
            adHandlers.set(adUnitId, ad);
            return ad;
        },
        cloud: {
            init: () => { cloudInitCount += 1; },
            callFunction: ({ name, data, success }) => {
                cloudCallCount += 1;
                success({
                    result: {
                        ok: true,
                        serverTime: '2026-12-29T02:00:00.000Z',
                        data: { name, action: data.action, payload: data.payload },
                    },
                });
            },
        },
        ...overrides,
    };

    return {
        wx,
        store,
        showListeners,
        hideListeners,
        adHandlers,
        getShowMenuCalls: () => lastShowMenuCalls,
        getCloudStats: () => ({ cloudInitCount, cloudCallCount }),
    };
}

afterEach(() => {
    resetServiceAdapter();
    resetPlatformAdapter();
    delete globalThis.wx;
    delete globalThis.tt;
});

describe('Platform Middleware', () => {
    it('detects web_preview by default and hides WeChat-exclusive capabilities', () => {
        const detected = detectPlatformAdapter();
        assert.equal(detected.id, 'web_preview');
        assert.equal(detected.caps.communityPost, false);
        assert.equal(detected.caps.nativeAuthOverlay, false);
        assert.equal(detected.caps.interactiveProfileAuth, false);
        assert.equal(detected.caps.menuCapsule, false);
        assert.equal(detected.caps.rewardedAd, false);
        assert.equal(detected.caps.friendRank, 'preview');
    });

    it('detects wechat when wx is present and tt is absent, and defers to web_preview if tt is present', () => {
        const mock = createMockWx();
        globalThis.wx = mock.wx;
        assert.equal(detectPlatformAdapter().id, 'wechat');

        // Simulating Douyin runtime exposing both tt and compatibility wx
        globalThis.tt = { getSystemInfoSync: () => ({}) };
        assert.notEqual(detectPlatformAdapter().id, 'wechat');
    });

    it('WechatPlatformAdapter exposes expected capabilities, safe area, storage, and HarmonyOS share menu fallback', () => {
        const mock = createMockWx();
        const adapter = new WechatPlatformAdapter({
            wxApi: mock.wx,
            requirePluginFn: () => ({ default: () => ({ createGameClub: () => ({}) }) }),
            globalObj: { __firstScreenLogoImg: { width: 400, height: 120 } },
        });
        setPlatformAdapter(adapter);

        assert.equal(Platform.id, 'wechat');
        assert.equal(Platform.caps.communityPost, true);
        assert.equal(Platform.caps.communityPostLabel, '晒到游戏圈');
        assert.equal(Platform.caps.friendRank, 'open_data');
        assert.equal(Platform.caps.nativeAuthOverlay, true);
        assert.equal(Platform.caps.menuCapsule, true);
        assert.equal(Platform.caps.rewardedAd, true);
        assert.equal(Platform.caps.cloudFunction, true);

        const insets = Platform.system.getSafeAreaInsets(720, 1280);
        assert.ok(insets.capsuleRightMargin >= 176);
        assert.ok(insets.top > 0);
        assert.ok(insets.bottom > 0);

        assert.equal(Platform.system.getFirstScreenLogo().width, 400);
        assert.deepEqual(Platform.system.getBootProgressRange(), { initial: 0.88, target: 0.96 });
        assert.deepEqual(Platform.system.getLaunchOptions().query, { from: 'win', lv: '3' });

        // HarmonyOS fallback: menus call fails -> automatically falls back to parameterless showShareMenu
        Platform.share.enableShareMenu();
        const calls = mock.getShowMenuCalls();
        assert.equal(calls.length, 2);
        assert.deepEqual(calls[0].menus, ['shareAppMessage', 'shareTimeline']);
        assert.equal(calls[1].menus, undefined);

        // Storage round-trip
        Platform.storage.setItem('k1', 'v1');
        assert.equal(Platform.storage.getItem('k1'), 'v1');
        Platform.storage.removeItem('k1');
        assert.equal(Platform.storage.getItem('k1'), null);

        // qlogo.cn normalization
        assert.equal(
            Platform.auth.normalizeAvatarUrl('http://wx.qlogo.cn/avatar.png'),
            'https://wx.qlogo.cn/avatar.png'
        );
        assert.equal(
            Platform.auth.normalizeAvatarUrl('https://example.com/a.png'),
            'https://example.com/a.png'
        );

        // Lifecycle unsubscribe
        let shown = 0;
        const unsub = Platform.system.onShow(() => { shown += 1; });
        mock.showListeners.forEach((cb) => cb());
        assert.equal(shown, 1);
        unsub();
        assert.equal(mock.showListeners.length, 0);
    });

    it('WechatPlatformAdapter rewarded video handle handles rewarded, cancelled, no_fill, and show retry', async () => {
        const mock = createMockWx();
        const adapter = new WechatPlatformAdapter({ wxApi: mock.wx, requirePluginFn: null });
        const handle = adapter.ad.getOrCreateRewardedVideo('stamina');
        assert.ok(handle);
        assert.equal(handle.adUnitId, PLATFORM_CONFIGS.wechat.adUnits.stamina);
        assert.equal(adapter.ad.getOrCreateRewardedVideo('stamina'), handle); // singleton per unit

        const ad = mock.adHandlers.get(handle.adUnitId);

        // Rewarded flow
        const p1 = handle.show();
        await new Promise((r) => setImmediate(r));
        assert.equal(ad.loadCalls, 1);
        assert.equal(ad.showCalls, 1);
        ad.__ev.onClose({ isEnded: true });
        assert.deepEqual(await p1, { status: 'rewarded' });

        // Cancelled flow
        const p2 = handle.show();
        await new Promise((r) => setImmediate(r));
        ad.__ev.onClose({ isEnded: false });
        assert.equal((await p2).status, 'cancelled');

        // Retry on first show failure -> second show throws 1004 (no_fill)
        let showAttempt = 0;
        ad.show = async () => {
            showAttempt += 1;
            if (showAttempt === 1) throw new Error('not ready');
            const err = new Error('no ad');
            err.errCode = 1004;
            throw err;
        };
        const p3 = handle.show();
        const res3 = await p3;
        assert.equal(res3.status, 'no_fill');
        assert.equal(showAttempt, 2);
    });
});

describe('Service Adapter Layer', () => {
    it('routes to LocalGameServiceAdapter in web_preview when serviceBaseUrl is empty', async () => {
        setPlatformAdapter(new WebPlatformAdapter());
        const adapter = getServiceAdapter();
        assert.ok(adapter instanceof LocalGameServiceAdapter);
        assert.equal(adapter.isRemote, false);

        const state = await ApiClient.ensureLogin();
        assert.equal(typeof state.user.id, 'string');
        assert.ok(state.user.id.startsWith('local_'));
        assert.equal(ServerClock.isSynced, true);
    });

    it('routes to WechatCloudServiceAdapter when cloud capability is available', async () => {
        const mock = createMockWx();
        setPlatformAdapter(new WechatPlatformAdapter({ wxApi: mock.wx, requirePluginFn: null }));
        const adapter = getServiceAdapter();
        assert.ok(adapter instanceof WechatCloudServiceAdapter);
        assert.equal(adapter.isRemote, true);

        const env = await adapter.invoke('config/summary', { v: 2 });
        assert.equal(env.ok, true);
        assert.equal(env.data.name, 'xhqb-api');
        assert.equal(env.data.action, 'config/summary');
        assert.deepEqual(mock.getCloudStats(), { cloudInitCount: 1, cloudCallCount: 1 });
    });

    it('HttpServiceAdapter performs lazy login, sends Bearer + X-Platform headers, and retries once on 401', async () => {
        let loginCount = 0;
        let rpcCalls = [];

        class MockHttpPlatform extends WebPlatformAdapter {
            constructor() {
                super();
            }
            async login() {
                return 'tt_code_abc';
            }
            async httpRequest(req) {
                if (req.url.endsWith('/auth/login')) {
                    loginCount += 1;
                    return {
                        status: 200,
                        data: {
                            ok: true,
                            data: { token: `tok_${loginCount}` },
                        },
                    };
                }
                rpcCalls.push({ url: req.url, headers: req.headers, body: req.body });
                if (rpcCalls.length === 1) {
                    return {
                        status: 401,
                        data: { ok: false, code: 'AUTH_EXPIRED', message: 'token expired' },
                    };
                }
                return {
                    status: 200,
                    data: {
                        ok: true,
                        serverTime: '2026-12-29T02:10:00.000Z',
                        data: { configVersion: '2.0', state: { user: { id: 'u1' } } },
                    },
                };
            }
        }

        setPlatformAdapter(new MockHttpPlatform());
        const httpAdapter = new HttpServiceAdapter({ baseUrl: 'https://api.example.com/' });
        setServiceAdapter(httpAdapter);

        const state = await ApiClient.ensureLogin();
        assert.equal(state.user.id, 'u1');
        assert.equal(loginCount, 2);
        assert.equal(rpcCalls.length, 2);
        assert.equal(rpcCalls[0].url, 'https://api.example.com/rpc');
        assert.equal(rpcCalls[0].headers.Authorization, 'Bearer tok_1');
        assert.equal(rpcCalls[0].headers['X-Platform'], 'web_preview');
        assert.equal(rpcCalls[1].headers.Authorization, 'Bearer tok_2');
        assert.equal(ApiClient.usingRemoteService, true);
    });
});
