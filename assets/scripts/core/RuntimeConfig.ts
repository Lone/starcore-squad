/**
 * 全局运行模式配置（零 cc / platform / net 依赖，可被各层安全引用）
 * - 日常开发保持默认 `'online'`（联网版）
 * - 微信备案期提交第一版单机审核包时，仅需将 DEFAULT_RUNTIME_MODE 改为 `'standalone'`
 * - 单机模式保留真实微信激励视频广告、分享、游戏圈、头像昵称授权；
 *   彻底关闭 wx.cloud / wx.setUserCloudStorage / 开放数据域好友榜（榜单仅展示个人战绩）
 */

export type RuntimeMode = 'online' | 'standalone';

/**
 * 构建默认运行模式：
 * - `'online'`：默认开发模式（微信环境走 CloudBase，其他环境按 ServiceAdapterFactory 路由）
 * - `'standalone'`：单机正式包模式（强制走 LocalGameEngine + 双备份本地存档，零云端调用）
 */
export const DEFAULT_RUNTIME_MODE: RuntimeMode = 'online';

let runtimeModeOverride: RuntimeMode | null = null;

export function getRuntimeMode(): RuntimeMode {
    return runtimeModeOverride ?? DEFAULT_RUNTIME_MODE;
}

export function isStandaloneMode(): boolean {
    return getRuntimeMode() === 'standalone';
}

export function setRuntimeMode(mode: RuntimeMode): void {
    runtimeModeOverride = mode;
}

export function resetRuntimeMode(): void {
    runtimeModeOverride = null;
}
