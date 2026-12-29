/**
 * 服务适配器工厂：根据当前平台能力与配置自动选择后端通道，也支持单测显式注入。
 */
import { Platform } from '../platform/Platform';
import { PLATFORM_CONFIGS } from '../platform/PlatformConfig';
import type { IServiceAdapter } from './ServiceContract';
import { HttpServiceAdapter } from './adapters/HttpServiceAdapter';
import { LocalMockServiceAdapter } from './adapters/LocalMockServiceAdapter';
import { WechatCloudServiceAdapter } from './adapters/WechatCloudServiceAdapter';

let customAdapter: IServiceAdapter | null = null;
let cachedDefaultKey = '';
let cachedDefaultAdapter: IServiceAdapter | null = null;

export function getServiceAdapter(): IServiceAdapter {
    if (customAdapter) return customAdapter;

    const cfg = PLATFORM_CONFIGS[Platform.id];
    const useCloud = Platform.caps.cloudFunction && Platform.network.isCloudAvailable();
    const baseUrl = (cfg?.serviceBaseUrl || '').trim();
    const key = useCloud
        ? `cloud:${Platform.id}:${cfg?.cloudEnvId || ''}:${cfg?.cloudFunctionName || ''}`
        : baseUrl
            ? `http:${Platform.id}:${baseUrl}`
            : `mock:${Platform.id}`;

    if (cachedDefaultAdapter && cachedDefaultKey === key) {
        return cachedDefaultAdapter;
    }

    cachedDefaultKey = key;
    if (useCloud) {
        cachedDefaultAdapter = new WechatCloudServiceAdapter(cfg?.cloudEnvId, cfg?.cloudFunctionName);
    } else if (baseUrl) {
        cachedDefaultAdapter = new HttpServiceAdapter({ baseUrl });
    } else {
        cachedDefaultAdapter = new LocalMockServiceAdapter();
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
