/**
 * 单机正式服务适配器（通过 LocalGameEngine 与 LocalSaveStore 实现全量本地闭环）。
 */
import { defaultLocalGameEngine, type LocalGameEngine } from '../LocalGameEngine';
import type { IServiceAdapter, ServiceAction, ServiceEnvelope } from '../ServiceContract';

export class LocalGameServiceAdapter implements IServiceAdapter {
    public readonly name = 'local_standalone';
    public readonly isRemote = false;

    private readonly engine: LocalGameEngine;

    constructor(engine: LocalGameEngine = defaultLocalGameEngine) {
        this.engine = engine;
    }

    public async ensureSession(_forceRelogin = false): Promise<void> {
        // 单机模式无需远程鉴权
    }

    public invoke<T = any>(
        action: ServiceAction | string,
        payload?: Record<string, unknown>
    ): Promise<ServiceEnvelope<T>> {
        return this.engine.dispatch<T>(action, payload || {});
    }
}
