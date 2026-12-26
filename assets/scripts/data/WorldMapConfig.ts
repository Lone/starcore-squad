import { SceneId } from './GameTypes';

export interface WorldMapRegionConfig {
    id: number;
    name: string;
    startLevel: number;
    endLevel: number;
    /** 归一化坐标（左上角为 (0,0)，右下角为 (1,1)） */
    labelPos: { x: number; y: number };
    /** 该区域贴地环境光反射主色 */
    ambientHex: string;
}

export interface WorldMapLevelConfig {
    level: number;
    /** 可选：所属地标区域 ID（不分区底图可省略） */
    regionId?: number;
    /** 归一化坐标（左上角为 (0,0)，右下角为 (1,1)） */
    x: number;
    y: number;
    isBoss?: boolean;
    /** 可选：关卡节点专属贴地环境光颜色（优先于 region.ambientHex 与 defaultAmbientHex） */
    ambientHex?: string;
}

export interface WorldMapSceneConfig {
    sceneId: SceneId;
    title: string;
    /** 对应分包名（如 map_mine） */
    bundleName: string;
    /** 可选：节点三态框资源所在分包（支持跨星域复用同一套框图，默认同 bundleName） */
    nodeSkinBundle?: string;
    worldWidth: number;
    worldHeight: number;
    tileCols: number;
    tileRows: number;
    tilePrefix: string;
    nodeSize: number;
    /** 攻坚关（Boss）相对普通关的放大倍数（不显示文字角标，改以尺寸与环绕能量特效凸显） */
    bossScale: number;
    /** 不分区时的默认贴地环境光反射色 */
    defaultAmbientHex?: string;
    /** 三态统一节点框资源路径（相对 nodeSkinBundle || bundleName 根目录） */
    nodeSkins: {
        locked: string;
        active: string;
        cleared: string;
    };
    /** 可选：地标铭牌列表（允许 0 个或任意数量） */
    regions?: WorldMapRegionConfig[];
    levels: WorldMapLevelConfig[];
    /** 可选：跨区桥梁/弯道路径拐点，key 格式："起点关-终点关"（如 "10-11"） */
    routeWaypoints?: Record<string, Array<{ x: number; y: number }>>;
}

export const STAR_MINE_WORLD_MAP: WorldMapSceneConfig = {
    sceneId: 'star_mine',
    title: '星际矿场',
    bundleName: 'map_mine',
    worldWidth: 1200,
    worldHeight: 1800,
    tileCols: 1,
    tileRows: 2,
    tilePrefix: 'bg',
    nodeSize: 100,
    bossScale: 1.24,
    defaultAmbientHex: '#F59E0B',
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [],
    levels: [
        // 底部晶矿营地 → 下层木栈桥（1-5）
        { level: 1, x: 0.15, y: 0.93, ambientHex: '#84D660' },
        { level: 2, x: 0.34, y: 0.86, ambientHex: '#84D660' },
        { level: 3, x: 0.48, y: 0.91, ambientHex: '#F59E0B' },
        { level: 4, x: 0.68, y: 0.90, ambientHex: '#F59E0B' },
        { level: 5, x: 0.59, y: 0.72, ambientHex: '#F4823E' },
        // 中下红岩矿道（6-10，第 10 关攻坚）
        { level: 6, x: 0.79, y: 0.71, ambientHex: '#F4823E' },
        { level: 7, x: 0.72, y: 0.63, ambientHex: '#F4823E' },
        { level: 8, x: 0.56, y: 0.64, ambientHex: '#CCA26C' },
        { level: 9, x: 0.35, y: 0.64, ambientHex: '#CCA26C' },
        { level: 10, x: 0.19, y: 0.59, isBoss: true, ambientHex: '#F59E0B' },
        // 中层跨谷栈桥与水车矿台（11-14）
        { level: 11, x: 0.33, y: 0.55, ambientHex: '#CCA26C' },
        { level: 12, x: 0.56, y: 0.51, ambientHex: '#CCA26C' },
        { level: 13, x: 0.77, y: 0.52, ambientHex: '#F4823E' },
        { level: 14, x: 0.79, y: 0.38, ambientHex: '#44CEFF' },
        // 上层青流瀑布索桥（15-17）
        { level: 15, x: 0.56, y: 0.33, ambientHex: '#44CEFF' },
        { level: 16, x: 0.35, y: 0.39, ambientHex: '#44CEFF' },
        { level: 17, x: 0.20, y: 0.33, ambientHex: '#44CEFF' },
        // 顶部紫晶洞窟核心坛（18-20，第 20 关攻坚）
        { level: 18, x: 0.40, y: 0.26, ambientHex: '#B676FF' },
        { level: 19, x: 0.61, y: 0.26, ambientHex: '#B676FF' },
        { level: 20, x: 0.62, y: 0.13, isBoss: true, ambientHex: '#C084FC' },
    ],
    routeWaypoints: {
        '4-5': [{ x: 0.50, y: 0.77 }],
        '17-18': [{ x: 0.34, y: 0.29 }],
        '19-20': [{ x: 0.74, y: 0.19 }],
    },
};

export const CYBER_CITY_WORLD_MAP: WorldMapSceneConfig = {
    sceneId: 'cyber_city',
    title: '星环天区',
    bundleName: 'map_cyber',
    worldWidth: 2134,
    worldHeight: 1600,
    tileCols: 2,
    tileRows: 2,
    tilePrefix: 'bg',
    nodeSize: 106,
    bossScale: 1.24,
    defaultAmbientHex: '#C084FC',
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [
        { id: 1, name: '星港环廊', startLevel: 21, endLevel: 30, labelPos: { x: 0.19, y: 0.61 }, ambientHex: '#38BDF8' },
        { id: 2, name: '天环圣殿', startLevel: 31, endLevel: 40, labelPos: { x: 0.81, y: 0.05 }, ambientHex: '#FBBF24' },
    ],
    levels: [
        // 西南星港平台（21-25）
        { level: 21, regionId: 1, x: 0.09, y: 0.84 },
        { level: 22, regionId: 1, x: 0.20, y: 0.88 },
        { level: 23, regionId: 1, x: 0.29, y: 0.84 },
        { level: 24, regionId: 1, x: 0.22, y: 0.72 },
        { level: 25, regionId: 1, x: 0.08, y: 0.69 },
        // 外环西南与南段（26-29）
        { level: 26, regionId: 1, x: 0.13, y: 0.54 },
        { level: 27, regionId: 1, x: 0.34, y: 0.65 },
        { level: 28, x: 0.46, y: 0.81, ambientHex: '#38BDF8' },
        { level: 29, x: 0.74, y: 0.72, ambientHex: '#A855F7' },
        // 中央生态枢纽（30 攻坚）
        { level: 30, x: 0.50, y: 0.54, isBoss: true, ambientHex: '#22D3EE' },
        // 西北浮空城与北环（31-35）
        { level: 31, x: 0.29, y: 0.36, ambientHex: '#60A5FA' },
        { level: 32, x: 0.15, y: 0.32, ambientHex: '#60A5FA' },
        { level: 33, x: 0.42, y: 0.27, ambientHex: '#818CF8' },
        { level: 34, x: 0.54, y: 0.26, ambientHex: '#818CF8' },
        { level: 35, x: 0.64, y: 0.40, ambientHex: '#C084FC' },
        // 东环与右上天环圣殿（36-40，第 40 关攻坚）
        { level: 36, x: 0.86, y: 0.52, ambientHex: '#818CF8' },
        { level: 37, regionId: 2, x: 0.92, y: 0.39 },
        { level: 38, regionId: 2, x: 0.77, y: 0.35 },
        { level: 39, regionId: 2, x: 0.69, y: 0.20 },
        { level: 40, regionId: 2, x: 0.81, y: 0.24, isBoss: true },
    ],
    routeWaypoints: {
        '29-30': [{ x: 0.62, y: 0.61 }],
        '30-31': [{ x: 0.40, y: 0.46 }],
        '32-33': [{ x: 0.29, y: 0.29 }],
        '34-35': [{ x: 0.58, y: 0.33 }],
    },
};

export const DEEP_LAB_WORLD_MAP: WorldMapSceneConfig = {
    sceneId: 'deep_lab',
    title: '深空实验室',
    bundleName: 'map_lab',
    worldWidth: 1350,
    worldHeight: 1800,
    tileCols: 1,
    tileRows: 2,
    tilePrefix: 'bg',
    nodeSize: 102,
    bossScale: 1.24,
    defaultAmbientHex: '#38BDF8',
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [],
    levels: [
        // 底部冰原科研前哨（41-43）
        { level: 41, x: 0.19, y: 0.88, ambientHex: '#7DD3FC' },
        { level: 42, x: 0.32, y: 0.80, ambientHex: '#7DD3FC' },
        { level: 43, x: 0.45, y: 0.85, ambientHex: '#7DD3FC' },
        // 右下玻璃连廊与双穹顶（44-47）
        { level: 44, x: 0.62, y: 0.73, ambientHex: '#38BDF8' },
        { level: 45, x: 0.83, y: 0.83, ambientHex: '#38BDF8' },
        { level: 46, x: 0.79, y: 0.72, ambientHex: '#38BDF8' },
        { level: 47, x: 0.54, y: 0.66, ambientHex: '#38BDF8' },
        // 中下弧形步道（48-50，第 50 关攻坚）
        { level: 48, x: 0.41, y: 0.62, ambientHex: '#22D3EE' },
        { level: 49, x: 0.25, y: 0.62, ambientHex: '#22D3EE' },
        { level: 50, x: 0.42, y: 0.55, isBoss: true, ambientHex: '#34D399' },
        // 中上高台实验群（51-54）
        { level: 51, x: 0.59, y: 0.48, ambientHex: '#34D399' },
        { level: 52, x: 0.71, y: 0.44, ambientHex: '#34D399' },
        { level: 53, x: 0.78, y: 0.50, ambientHex: '#34D399' },
        { level: 54, x: 0.56, y: 0.41, ambientHex: '#60A5FA' },
        // 上层冰崖连廊（55-57）
        { level: 55, x: 0.44, y: 0.39, ambientHex: '#60A5FA' },
        { level: 56, x: 0.26, y: 0.40, ambientHex: '#60A5FA' },
        { level: 57, x: 0.37, y: 0.33, ambientHex: '#60A5FA' },
        // 顶部全息量子穹顶（58-60，第 60 关攻坚）
        { level: 58, x: 0.47, y: 0.27, ambientHex: '#2DD4BF' },
        { level: 59, x: 0.68, y: 0.27, ambientHex: '#2DD4BF' },
        { level: 60, x: 0.63, y: 0.16, isBoss: true, ambientHex: '#2DD4BF' },
    ],
    routeWaypoints: {
        '43-44': [{ x: 0.52, y: 0.77 }],
        '50-51': [{ x: 0.50, y: 0.51 }],
    },
};

export const STAR_FORTRESS_WORLD_MAP: WorldMapSceneConfig = {
    sceneId: 'star_fortress',
    title: '星际要塞',
    bundleName: 'map_fortress',
    worldWidth: 1080,
    worldHeight: 1920,
    tileCols: 1,
    tileRows: 2,
    tilePrefix: 'bg',
    nodeSize: 96,
    bossScale: 1.24,
    defaultAmbientHex: '#F59E0B',
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [
        { id: 1, name: '跨系星门', startLevel: 77, endLevel: 80, labelPos: { x: 0.24, y: 0.15 }, ambientHex: '#38BDF8' },
    ],
    levels: [
        // 底层舰坞停机坪（61-65）
        { level: 61, x: 0.17, y: 0.94, ambientHex: '#94A3B8' },
        { level: 62, x: 0.28, y: 0.88, ambientHex: '#F59E0B' },
        { level: 63, x: 0.28, y: 0.78, ambientHex: '#F59E0B' },
        { level: 64, x: 0.48, y: 0.80, ambientHex: '#F59E0B' },
        { level: 65, x: 0.76, y: 0.79, ambientHex: '#F59E0B' },
        // 二层重装城垛（66-69）
        { level: 66, x: 0.55, y: 0.67, ambientHex: '#FB7185' },
        { level: 67, x: 0.79, y: 0.62, ambientHex: '#FB7185' },
        { level: 68, x: 0.29, y: 0.62, ambientHex: '#FB7185' },
        { level: 69, x: 0.15, y: 0.57, ambientHex: '#FB7185' },
        // 中层装甲桥头堡（70 攻坚）
        { level: 70, x: 0.61, y: 0.56, isBoss: true, ambientHex: '#F59E0B' },
        // 三层炮台与熔岩沟槽（71-76）
        { level: 71, x: 0.81, y: 0.51, ambientHex: '#60A5FA' },
        { level: 72, x: 0.54, y: 0.48, ambientHex: '#60A5FA' },
        { level: 73, x: 0.36, y: 0.45, ambientHex: '#60A5FA' },
        { level: 74, x: 0.19, y: 0.41, ambientHex: '#60A5FA' },
        { level: 75, x: 0.68, y: 0.42, ambientHex: '#FB923C' },
        { level: 76, x: 0.83, y: 0.39, ambientHex: '#FB923C' },
        // 顶层护盾露台与跨系星门（77-80，第 80 关攻坚）
        { level: 77, regionId: 1, x: 0.37, y: 0.33 },
        { level: 78, regionId: 1, x: 0.21, y: 0.29 },
        { level: 79, regionId: 1, x: 0.55, y: 0.27 },
        { level: 80, regionId: 1, x: 0.64, y: 0.18, isBoss: true },
    ],
    routeWaypoints: {},
};

export const WORLD_MAP_CONFIGS: Partial<Record<SceneId, WorldMapSceneConfig>> = {
    star_mine: STAR_MINE_WORLD_MAP,
    cyber_city: CYBER_CITY_WORLD_MAP,
    deep_lab: DEEP_LAB_WORLD_MAP,
    star_fortress: STAR_FORTRESS_WORLD_MAP,
};

export function getWorldMapConfig(sceneId: SceneId): WorldMapSceneConfig | null {
    return WORLD_MAP_CONFIGS[sceneId] ?? null;
}
