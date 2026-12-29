/**
 * 通用 HTTPS 服务适配器（供抖音小游戏二期及非云开发平台复用）
 * 协议约定：
 * - 登录：POST {baseUrl}/auth/login  { platform, code }  -> { ok, data: { token, expiresAt? } }
 * - 业务：POST {baseUrl}/rpc  Header: Authorization: Bearer <token>, X-Platform: <platformId>
 *         Body: { action, payload } -> ServiceEnvelope<T>
 * - 当返回 HTTP 401 或业务码 AUTH_EXPIRED 时自动重新登录并重试一次。
 */
import { Platform } from '../../platform/Platform';
import type {
    HttpServiceConfig,
    IServiceAdapter,
    ServiceAction,
    ServiceEnvelope,
    ServiceSession,
} from '../ServiceContract';

export class HttpServiceAdapter implements IServiceAdapter {
    public readonly name = 'http_rpc';
    public readonly isRemote = true;

    private readonly baseUrl: string;
    private readonly loginPath: string;
    private readonly rpcPath: string;
    private readonly timeoutMs: number;
    private session: ServiceSession | null = null;
    private loginInFlight: Promise<void> | null = null;

    constructor(config: HttpServiceConfig) {
        this.baseUrl = (config.baseUrl || '').replace(/\/+$/, '');
        this.loginPath = config.loginPath || '/auth/login';
        this.rpcPath = config.rpcPath || '/rpc';
        this.timeoutMs = config.timeoutMs ?? 15000;
    }

    private isSessionValid(): boolean {
        if (!this.session || !this.session.token) return false;
        if (this.session.expiresAtMs && Date.now() >= this.session.expiresAtMs - 5000) {
            return false;
        }
        return true;
    }

    public async ensureSession(forceRelogin = false): Promise<void> {
        if (!forceRelogin && this.isSessionValid()) return;
        if (this.loginInFlight) return this.loginInFlight;

        const task = (async () => {
            const code = await Platform.auth.login();
            const res = await Platform.network.request<ServiceEnvelope<{ token?: string; expiresAt?: string | number }>>({
                url: `${this.baseUrl}${this.loginPath}`,
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Platform': Platform.id,
                },
                body: {
                    platform: Platform.id,
                    code: code || '',
                },
                timeoutMs: this.timeoutMs,
            });
            const env = res.data;
            if (!env || !env.ok || !env.data || !env.data.token) {
                throw new Error(env?.message || '平台登录失败');
            }
            let expiresAtMs: number | undefined;
            const rawExp = env.data.expiresAt;
            if (typeof rawExp === 'number' && Number.isFinite(rawExp)) {
                expiresAtMs = rawExp;
            } else if (typeof rawExp === 'string') {
                const parsed = Date.parse(rawExp);
                if (Number.isFinite(parsed)) expiresAtMs = parsed;
            }
            this.session = {
                token: String(env.data.token),
                expiresAtMs,
            };
        })();

        this.loginInFlight = task;
        try {
            await task;
        } finally {
            if (this.loginInFlight === task) this.loginInFlight = null;
        }
    }

    private async sendRpc<T>(
        action: string,
        payload?: Record<string, unknown>
    ): Promise<{ status: number; env: ServiceEnvelope<T> }> {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'X-Platform': Platform.id,
        };
        if (this.session?.token) {
            headers.Authorization = `Bearer ${this.session.token}`;
        }
        const res = await Platform.network.request<ServiceEnvelope<T>>({
            url: `${this.baseUrl}${this.rpcPath}`,
            method: 'POST',
            headers,
            body: {
                action,
                payload: payload || {},
            },
            timeoutMs: this.timeoutMs,
        });
        return {
            status: res.status,
            env: res.data,
        };
    }

    public async invoke<T = any>(
        action: ServiceAction | string,
        payload?: Record<string, unknown>
    ): Promise<ServiceEnvelope<T>> {
        await this.ensureSession(false);
        const first = await this.sendRpc<T>(action, payload);
        if (first.status === 401 || first.env?.code === 'AUTH_EXPIRED') {
            this.session = null;
            await this.ensureSession(true);
            const retry = await this.sendRpc<T>(action, payload);
            return retry.env;
        }
        return first.env;
    }
}
