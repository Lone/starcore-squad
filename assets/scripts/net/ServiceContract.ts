/**
 * 统一服务端适配契约（App 内服务适配层）
 * 各平台服务端只需按本契约实现以下动作与响应信封，即可零业务改动接入客户端。
 */

export type ServiceAction =
    | 'health'
    | 'config/summary'
    | 'player/state'
    | 'player/profile'
    | 'battle/start'
    | 'battle/activate_booster'
    | 'battle/finish'
    | 'base/building/upgrade'
    | 'base/building/speedup'
    | 'base/building/claim'
    | 'base/craft/start'
    | 'base/craft/claim'
    | 'mission/track'
    | 'mission/claim'
    | 'mission/claim_all'
    | 'mission/claim_daily_bonus'
    | 'item/use'
    | 'ad/reward'
    | 'endless/refresh'
    | 'endless/next_round'
    | 'event/shield_charge'
    | 'event/resolve'
    | 'scene/milestone/claim';

export interface ServiceEnvelope<T = any> {
    ok: boolean;
    serverTime?: string;
    data?: T;
    code?: string;
    message?: string;
}

export interface ServiceSession {
    token: string;
    expiresAtMs?: number;
}

export interface HttpServiceConfig {
    /** HTTPS 服务网关根地址，例如 https://api.example.com */
    baseUrl: string;
    /** 登录路径，默认 /auth/login */
    loginPath?: string;
    /** 统一 RPC 动作路径，默认 /rpc */
    rpcPath?: string;
    /** 单次请求超时（毫秒） */
    timeoutMs?: number;
}

export interface IServiceAdapter {
    readonly name: string;
    readonly isRemote: boolean;
    ensureSession(forceRelogin?: boolean): Promise<void>;
    invoke<T = any>(action: ServiceAction | string, payload?: Record<string, unknown>): Promise<ServiceEnvelope<T>>;
}
