import { SCENE_UNLOCK_PREV_CLEARED, SceneId } from './GameTypes';

export interface StarMapNodeConfig {
    sceneId: SceneId;
    planetAssetKey: string;
    normX: number; // 0..1 from left to right inside StarMap content
    normY: number; // 0..1 from bottom to top inside StarMap content
    planetSize: number; // Logical display size (square bounding box)
    description: string; // Concise 2-line sector introduction
    unlockPrevSceneId: SceneId | null;
    unlockPrevClearedCount: number;
    routeControlOffset?: { dx: number; dy: number }; // Offset ratio for Bezier curve to next node
}

/**
 * 配置驱动的宇宙星图节点表（支持后续无侵入扩展第 5、6+ 个星域）。
 * normX / normY 为归一化坐标，适配不同手机宽高比；超过 4 个星域时星图自动开启纵向滚动。
 */
export const STAR_MAP_NODES: StarMapNodeConfig[] = [
    {
        sceneId: 'star_mine',
        planetAssetKey: 'planet_star_mine',
        normX: 0.28,
        normY: 0.81,
        planetSize: 248,
        description: '丰富的矿产资源，\n是星球修复的重要基础。',
        unlockPrevSceneId: null,
        unlockPrevClearedCount: 0,
        routeControlOffset: { dx: 0.04, dy: 0.06 },
    },
    {
        sceneId: 'cyber_city',
        planetAssetKey: 'planet_cyber_city',
        normX: 0.72,
        normY: 0.65,
        planetSize: 264,
        description: '宏伟的轨道城市群，\n蕴藏高度发达的星环文明。',
        unlockPrevSceneId: 'star_mine',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: 0.02, dy: 0.08 },
    },
    {
        sceneId: 'deep_lab',
        planetAssetKey: 'planet_deep_lab',
        normX: 0.28,
        normY: 0.44,
        planetSize: 254,
        description: '冰封穹顶与科研阵列，\n探索未知星核能量的前哨。',
        unlockPrevSceneId: 'cyber_city',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
        routeControlOffset: { dx: 0.06, dy: 0.09 },
    },
    {
        sceneId: 'star_fortress',
        planetAssetKey: 'planet_star_fortress',
        normX: 0.72,
        normY: 0.22,
        planetSize: 258,
        description: '重装防线与巨型炮台，\n守卫星域终极核心的堡垒。',
        unlockPrevSceneId: 'deep_lab',
        unlockPrevClearedCount: SCENE_UNLOCK_PREV_CLEARED,
    },
];

export function getStarMapNode(sceneId: SceneId): StarMapNodeConfig {
    return STAR_MAP_NODES.find((n) => n.sceneId === sceneId) || STAR_MAP_NODES[0];
}
