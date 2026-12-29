/**
 * 分平台静态配置表（广告位 ID、云环境/HTTP 网关、分享素材、默认文案）
 * 新增平台（如抖音小游戏）时只需在此补充对应条目。
 */
import type { AdScene } from '../data/V2Config';
import type { PlatformAdPlacement, PlatformId } from './PlatformTypes';

export const SHARE_IMAGES = {
    win: 'share/share_win.jpg',
    fail: 'share/share_fail.jpg',
} as const;

export const DEFAULT_SHARE_TITLE = '《星河奇兵》收集晶核，建设基地，探索深空星域！';
export const DEFAULT_COMMUNITY_CONTENT = '来自《星河奇兵》，收集晶核，建设基地，探索深空星域！一起来闯关吧！';

/**
 * 业务广告场景 -> 平台逻辑广告位分组映射（跨平台共用）
 */
export const AD_SCENE_PLACEMENT_MAP: Record<AdScene, PlatformAdPlacement> = {
    unlock_scene: 'unlock',
    unlock_level: 'unlock',
    endless_refresh: 'unlock',
    stamina_refill: 'stamina',
    prop_undo: 'prop',
    prop_shuffle: 'prop',
    prop_extra_slot: 'prop',
    prop_magnet: 'prop',
    booster_overclock: 'prop',
    revive_clear: 'prop',
};

export interface PlatformConfigEntry {
    appId: string;
    cloudEnvId?: string;
    cloudFunctionName?: string;
    serviceBaseUrl?: string;
    adUnits: Record<PlatformAdPlacement, string>;
    defaultNickName: string;
    shareToastOk: string;
    communityPostLabel: string;
}

export const PLATFORM_CONFIGS: Record<PlatformId, PlatformConfigEntry> = {
    wechat: {
        appId: 'wxbfcbf6f8f1e56ec6',
        cloudEnvId: 'ruling-toad-d5g86ydtn93235819',
        cloudFunctionName: 'xhqb-api',
        adUnits: {
            unlock: 'adunit-3be6bdc69c8e2027',  // 场景关卡解锁（含无尽刷新）
            stamina: 'adunit-4614673339354da7', // 能量（微信后台广告位名：体力）
            prop: 'adunit-88b3fcbc93021185',    // 道具（含复活）
        },
        defaultNickName: '微信玩家',
        shareToastOk: '已唤起微信分享',
        communityPostLabel: '晒到游戏圈',
    },
    // 抖音小游戏二期占位配置（接入时填写真实 AppID、服务端 HTTPS 网关与广告位 ID）
    bytedance: {
        appId: '',
        serviceBaseUrl: '',
        adUnits: {
            unlock: '',
            stamina: '',
            prop: '',
        },
        defaultNickName: '抖音玩家',
        shareToastOk: '已唤起分享',
        communityPostLabel: '',
    },
    web_preview: {
        appId: 'preview',
        adUnits: {
            unlock: '',
            stamina: '',
            prop: '',
        },
        defaultNickName: '预览队长',
        shareToastOk: '已生成分享卡（预览）',
        communityPostLabel: '',
    },
    unknown: {
        appId: '',
        adUnits: {
            unlock: '',
            stamina: '',
            prop: '',
        },
        defaultNickName: '星河队长',
        shareToastOk: '已唤起分享',
        communityPostLabel: '',
    },
};
