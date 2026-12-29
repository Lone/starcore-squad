/**
 * 服务适配器工厂：根据运行模式、当前平台能力与配置自动选择后端通道，也支持单测显式注入。
 * 优先级：
 * 1. 测试显式注入（setServiceAdapter）
 * 2. 单机模式（isStandaloneMode()）→ 强制 LocalGameServiceAdapter，零云端调用
 * 3. 微信云开发（cloudFunction && isCloudAvailable）→ WechatCloudServiceAdapter
 * 4. 独立 HTTPS 网关（serviceBaseUrl 非空）→ HttpServiceAdapter
 * 5. 浏览器预览兜底 → LocalGameServiceAdapter
 */
import { getRuntimeMode, isStandaloneMode } from '../core/RuntimeConfig';
import { Platform } from '../platform/Platform';
import { PLATFORM_CONFIGS } from '../platform/PlatformConfig';
import type { IServiceAdapter } from './ServiceContract';
import { HttpServiceAdapter } from './adapters/HttpServiceAdapter';
import { LocalGameServiceAdapter } from './adapters/LocalGameServiceAdapter';
import { WechatCloudServiceAdapter } from './adapters/WechatCloudServiceAdapter';

let customAdapter: IServiceAdapter | null = null;
let cachedDefaultKey = '';
let cachedDefaultAdapter: IServiceAdapter | null = null;

export function getServiceAdapter(): IServiceAdapter {
    if (customAdapter) return customAdapter;

    const mode = getRuntimeMode();
    if (isStandaloneMode()) {
        const key = `standalone:${Platform.id}`;
        if (cachedDefaultAdapter && cachedDefaultKey === key) {
            return cachedDefaultAdapter;
        }
        cachedDefaultKey = key;
        cachedDefaultAdapter = new LocalGameServiceAdapter();
        return cachedDefaultAdapter;
    }

    const cfg = PLATFORM_CONFIGS[Platform.id];
    const useCloud = Platform.caps.cloudFunction && Platform.network.isCloudAvailable();
    const baseUrl = (cfg?.serviceBaseUrl || '').trim();
    const key = useCloud
        ? `cloud:${mode}:${Platform.id}:${cfg?.cloudEnvId || ''}:${cfg?.cloudFunctionName || ''}`
        : baseUrl
            ? `http:${mode}:${Platform.id}:${baseUrl}`
            : `local:${mode}:${Platform.id}`;

    if (cachedDefaultAdapter && cachedDefaultKey === key) {
        return cachedDefaultAdapter;
    }

    cachedDefaultKey = key;
    if (useCloud) {
        cachedDefaultAdapter = new WechatCloudServiceAdapter(cfg?.cloudEnvId, cfg?.cloudFunctionName);
    } else if (baseUrl) {
        cachedDefaultAdapter = new HttpServiceAdapter({ baseUrl });
    } else {
        cachedDefaultAdapter = new LocalGameServiceAdapter();
    }
    return cachedDefaultAdapter;
}

export function setServiceAdapter(adapter: IServiceAdapter): void {
    customAdapter = adapter;
}

export function resetServiceAdapter(): void {
    customAdapter = null;
    cachedDefaultKey = '';
    cachedDefaultAdapter = null;
}
