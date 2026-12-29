/**
 * 本地预览 Mock 服务适配器（复用 LocalCloudMock，保证编辑器/浏览器预览零报错可玩）。
 */
import { LocalCloudMock } from '../LocalCloudMock';
import type { IServiceAdapter, ServiceAction, ServiceEnvelope } from '../ServiceContract';

export class LocalMockServiceAdapter implements IServiceAdapter {
    public readonly name = 'local_mock';
    public readonly isRemote = false;

    public async ensureSession(_forceRelogin = false): Promise<void> {
        // 本地模拟无需鉴权
    }

    public async invoke<T = any>(
        action: ServiceAction | string,
        payload?: Record<string, unknown>
    ): Promise<ServiceEnvelope<T>> {
        return (await LocalCloudMock.dispatch(action, payload || {})) as ServiceEnvelope<T>;
    }
}
