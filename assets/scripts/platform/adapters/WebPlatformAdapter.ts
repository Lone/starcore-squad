/**
 * Web / 浏览器预览平台适配器
 * 专属能力（游戏圈、透明原生授权按钮、开放数据域好友榜、激励视频）默认安全降级或关闭。
 */
import type {
    LaunchOptions,
    PlatformCapabilities,
    PlatformHttpRequest,
    PlatformHttpResponse,
    PlatformId,
    SafeAreaInsets,
    SharePayload,
    ShareResult,
    TiltSample,
    TiltSource,
} from '../PlatformTypes';
import { BasePlatformAdapter } from './BasePlatformAdapter';

export class WebPlatformAdapter extends BasePlatformAdapter {
    public readonly id: PlatformId = 'web_preview';
    public readonly displayName: string = 'Web 预览';
    public readonly caps: PlatformCapabilities = {
        share: true,
        communityPost: false,
        communityPostLabel: '',
        friendRank: 'preview',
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

    private pointerMoveHandler: ((e: any) => void) | null = null;
    private pointerLeaveHandler: (() => void) | null = null;

    protected getSafeAreaInsets(_designWidth = 720, _designHeight = 1280): SafeAreaInsets {
        return {
            top: 64,
            bottom: 32,
            capsuleCenterFromTop: 64,
            capsuleRightMargin: 24,
        };
    }

    protected getLaunchOptions(): LaunchOptions {
        const query: Record<string, string> = {};
        try {
            if (typeof window !== 'undefined' && window.location && window.location.search) {
                const params = new URLSearchParams(window.location.search);
                params.forEach((v, k) => {
                    query[k] = v;
                });
            }
        } catch {
            // ignore
        }
        return { query };
    }

    protected onShow(cb: () => void): () => void {
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('focus', cb);
            return () => {
                window.removeEventListener('focus', cb);
            };
        }
        return () => {};
    }

    protected onHide(cb: () => void): () => void {
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('blur', cb);
            return () => {
                window.removeEventListener('blur', cb);
            };
        }
        return () => {};
    }

    protected shareMessage(payload: SharePayload): ShareResult {
        const msg = payload.kind === 'fail'
            ? '已生成求助分享卡（预览）'
            : '已生成战绩分享卡（预览）';
        return { status: 'ok', message: msg };
    }

    protected startTiltInput(onSample: (sample: TiltSample) => void): TiltSource {
        this.stopTiltInput();
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
            return 'none';
        }
        this.pointerMoveHandler = (e: any) => {
            const w = window.innerWidth || 1;
            const h = window.innerHeight || 1;
            const nx = ((Number(e?.clientX) || w * 0.5) / w) * 2 - 1;
            const ny = ((Number(e?.clientY) || h * 0.5) / h) * 2 - 1;
            onSample({
                x: Math.max(-1, Math.min(1, nx)),
                // 向上移动鼠标对应手机抬头
                y: Math.max(-1, Math.min(1, -ny)),
                z: 0,
            });
        };
        this.pointerLeaveHandler = () => {
            onSample({ x: 0, y: 0, z: 0 });
        };
        window.addEventListener('pointermove', this.pointerMoveHandler);
        window.addEventListener('pointerleave', this.pointerLeaveHandler);
        return 'pointer';
    }

    protected stopTiltInput(): void {
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            if (this.pointerMoveHandler) {
                window.removeEventListener('pointermove', this.pointerMoveHandler);
            }
            if (this.pointerLeaveHandler) {
                window.removeEventListener('pointerleave', this.pointerLeaveHandler);
            }
        }
        this.pointerMoveHandler = null;
        this.pointerLeaveHandler = null;
    }

    protected async httpRequest<T = any>(req: PlatformHttpRequest): Promise<PlatformHttpResponse<T>> {
        const g: any = typeof globalThis !== 'undefined' ? globalThis : null;
        if (!g || typeof g.fetch !== 'function') {
            throw new Error('HTTP_UNAVAILABLE');
        }
        const method = req.method || 'POST';
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(req.headers || {}),
        };
        const resp = await g.fetch(req.url, {
            method,
            headers,
            body: method === 'GET' ? undefined : JSON.stringify(req.body ?? {}),
        });
        const data = await resp.json();
        return {
            status: Number(resp.status) || 200,
            data: data as T,
        };
    }
}
