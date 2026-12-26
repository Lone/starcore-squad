import { SCENE_UNLOCK_PREV_CLEARED, SceneId } from './GameTypes';

export interface StarMapNodeConfig {
    sceneId: SceneId;
    planetAssetKey: string;
    /** 0..1 横向位置（从左到右） */
    normX: number;
    /** 仅 4 节点及以下短星图使用的纵向归一化坐标 */
    normY: number;
    /** 逻辑显示尺寸（方形包围盒） */
    planetSize: number;
    /** 重力感应视差景深系数（越大越靠前景） */
    depthFactor: number;
    /** 底部信息栏 2 行简介 */
    description: string;
    unlockPrevSceneId: SceneId | null;
    unlockPrevClearedCount: number;
    /** 连向下一节点的二次贝塞尔控制点偏移比例 */
    routeControlOffset?: { dx: number; dy: number };
}

/**
 * 配置驱动的 10 星域远征宇宙星图（自下而上，从母星近轨航向宇宙尽头）。
 */
export const STAR_MAP_NODES: StarMapNodeConfig[] = [
    {
        sceneId: 'star_mine',
        planetAssetKey: 'planet_star_mine',
        normX: 0.29,
        normY: 0.12,
        planetSize: 248,
        depthFactor: 1.22,
        description: '母星近轨的晶矿带，\n开启星核修复的起点。',
        unlockPrevSceneId: null,
        unlockPrevClearedCount: 0,
        routeControlOffset: { dx: 0.05, dy: 0.03 },
    },
    {
        sceneId: 'cyber_city',
        planetAssetKey: 'planet_cyber_city',
        normX: 0.71,
        normY: 0.22,
        planetSize: 256,
        depthFactor: 1.02,
        description: '宏伟的轨道浮空都市，\n蕴藏高度发达的星环文明。',
        unlockPrevSceneId: 'star_mine',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: -0.04, dy: 0.04 },
    },
    {
        sceneId: 'deep_lab',
        planetAssetKey: 'planet_deep_lab',
        normX: 0.28,
        normY: 0.32,
        planetSize: 250,
        depthFactor: 0.90,
        description: '冰封穹顶与科研阵列，\n探索未知星核能量的前哨。',
        unlockPrevSceneId: 'cyber_city',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: 0.05, dy: 0.04 },
    },
    {
        sceneId: 'star_fortress',
        planetAssetKey: 'planet_star_fortress',
        normX: 0.72,
        normY: 0.42,
        planetSize: 256,
        depthFactor: 1.14,
        description: '驻守边疆的钢铁防线，\n突破星门迈向深空星海。',
        unlockPrevSceneId: 'deep_lab',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: -0.05, dy: 0.04 },
    },
    {
        sceneId: 'luminous_nebula',
        planetAssetKey: 'planet_luminous_nebula',
        normX: 0.30,
        normY: 0.52,
        planetSize: 254,
        depthFactor: 0.94,
        description: '流光涌动的尘埃星云，\n晶礁在紫金星雾中闪烁。',
        unlockPrevSceneId: 'star_fortress',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: 0.06, dy: 0.04 },
    },
    {
        sceneId: 'binary_corridor',
        planetAssetKey: 'planet_binary_corridor',
        normX: 0.70,
        normY: 0.62,
        planetSize: 256,
        depthFactor: 1.10,
        description: '赤金与苍白双星共舞，\n炽热引力桥横贯回廊。',
        unlockPrevSceneId: 'luminous_nebula',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: -0.05, dy: 0.04 },
    },
    {
        sceneId: 'pulsar_abyss',
        planetAssetKey: 'planet_pulsar_abyss',
        normX: 0.28,
        normY: 0.72,
        planetSize: 252,
        depthFactor: 0.88,
        description: '中子星脉冲撕开暗幕，\n电光裂隙间危机四伏。',
        unlockPrevSceneId: 'binary_corridor',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: 0.05, dy: 0.04 },
    },
    {
        sceneId: 'lost_ruins',
        planetAssetKey: 'planet_lost_ruins',
        normX: 0.72,
        normY: 0.82,
        planetSize: 254,
        depthFactor: 1.06,
        description: '沉睡河外的远古巨构，\n翡翠星门尘封往昔荣光。',
        unlockPrevSceneId: 'pulsar_abyss',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: -0.04, dy: 0.04 },
    },
    {
        sceneId: 'event_horizon',
        planetAssetKey: 'planet_event_horizon',
        normX: 0.31,
        normY: 0.90,
        planetSize: 258,
        depthFactor: 0.96,
        description: '黑洞吸积盘灼烧虚空，\n时空在此扭曲至极限。',
        unlockPrevSceneId: 'lost_ruins',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: 0.05, dy: 0.02 },
    },
    {
        sceneId: 'genesis_singularity',
        planetAssetKey: 'planet_genesis_singularity',
        normX: 0.50,
        normY: 0.97,
        planetSize: 274,
        depthFactor: 1.20,
        description: '宇宙尽头的源初圣域，\n重铸星核以唤醒母星。',
        unlockPrevSceneId: 'event_horizon',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
    },
];

export function getStarMapNode(sceneId: SceneId): StarMapNodeConfig {
    return STAR_MAP_NODES.find((n) => n.sceneId === sceneId) || STAR_MAP_NODES[0];
}
