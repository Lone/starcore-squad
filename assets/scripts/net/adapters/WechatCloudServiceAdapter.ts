/**
 * 微信云开发（CloudBase）服务适配器：通过云函数 xhqb-api 调用后端逻辑。
 */
import { Platform } from '../../platform/Platform';
import { PLATFORM_CONFIGS } from '../../platform/PlatformConfig';
import type { IServiceAdapter, ServiceAction, ServiceEnvelope } from '../ServiceContract';

export class WechatCloudServiceAdapter implements IServiceAdapter {
    public readonly name = 'wechat_cloud';
    public readonly isRemote = true;

    private readonly envId: string;
    private readonly functionName: string;

    constructor(
        envId = PLATFORM_CONFIGS.wechat.cloudEnvId || '',
        functionName = PLATFORM_CONFIGS.wechat.cloudFunctionName || 'xhqb-api'
    ) {
        this.envId = envId;
        this.functionName = functionName;
    }

    public async ensureSession(_forceRelogin = false): Promise<void> {
        Platform.network.initCloud(this.envId);
    }

    public async invoke<T = any>(
        action: ServiceAction | string,
        payload?: Record<string, unknown>
    ): Promise<ServiceEnvelope<T>> {
        Platform.network.initCloud(this.envId);
        return Platform.network.callCloudFunction<ServiceEnvelope<T>>(this.functionName, {
            action,
            payload: payload || {},
        });
    }
}
