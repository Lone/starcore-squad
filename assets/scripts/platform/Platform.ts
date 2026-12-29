/**
 * 统一平台中间层门面（业务与核心服务层唯一允许引用的平台入口）
 * - 运行时按全局对象探测平台：二期接入抖音时在微信分支前判断 `tt`
 * - 支持 setPlatformAdapter() / resetPlatformAdapter() 供单元测试注入假实现
 */
import type { IPlatformAdapter } from './IPlatformAdapter';
import type { PlatformCapabilities, PlatformId } from './PlatformTypes';
import { WechatPlatformAdapter } from './adapters/WechatPlatformAdapter';
import { WebPlatformAdapter } from './adapters/WebPlatformAdapter';

export function detectPlatformAdapter(): IPlatformAdapter {
    const g: any = typeof globalThis !== 'undefined' ? globalThis : null;
    const hasTt = Boolean(g && g.tt && typeof g.tt.getSystemInfoSync === 'function');
    const wxObj = g ? g.wx : undefined;
    // 排除同时挂载兼容对象的抖音小游戏环境，确保二期接入 tt 时优先匹配抖音
    if (!hasTt && wxObj && typeof wxObj.getSystemInfoSync === 'function') {
        return new WechatPlatformAdapter();
    }
    return new WebPlatformAdapter();
}

let activeAdapter: IPlatformAdapter = detectPlatformAdapter();

export function getPlatformAdapter(): IPlatformAdapter {
    return activeAdapter;
}

export function setPlatformAdapter(adapter: IPlatformAdapter): void {
    activeAdapter = adapter;
}

export function resetPlatformAdapter(): void {
    activeAdapter = detectPlatformAdapter();
}

/**
 * 动态代理门面：每次访问均转发至当前 activeAdapter，确保单测注入实时生效。
 */
export const Platform: IPlatformAdapter = {
    get id(): PlatformId {
        return activeAdapter.id;
    },
    get displayName(): string {
        return activeAdapter.displayName;
    },
    get caps(): PlatformCapabilities {
        return activeAdapter.caps;
    },
    get system() {
        return activeAdapter.system;
    },
    get feedback() {
        return activeAdapter.feedback;
    },
    get storage() {
        return activeAdapter.storage;
    },
    get ad() {
        return activeAdapter.ad;
    },
    get share() {
        return activeAdapter.share;
    },
    get auth() {
        return activeAdapter.auth;
    },
    get rank() {
        return activeAdapter.rank;
    },
    get sensor() {
        return activeAdapter.sensor;
    },
    get network() {
        return activeAdapter.network;
    },
};
