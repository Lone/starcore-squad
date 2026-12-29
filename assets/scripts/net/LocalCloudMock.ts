/**
 * 兼容导出：已升级为与云函数 xhqb-api 100% 同构的 LocalGameEngine。
 * 保留 LocalCloudMock 名称避免旧引用失效。
 */
import { defaultLocalGameEngine } from './LocalGameEngine';
import type { ServiceEnvelope } from './ServiceContract';

class LocalCloudMockImpl {
    public dispatch(action: string, payload: Record<string, unknown> = {}): Promise<ServiceEnvelope<any>> {
        return defaultLocalGameEngine.dispatch(action, payload);
    }

    public resetCache(): void {
        defaultLocalGameEngine.resetCache();
    }
}

export const LocalCloudMock = new LocalCloudMockImpl();
