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
    worldWidth: 2048,
    worldHeight: 2048,
    tileCols: 2,
    tileRows: 2,
    tilePrefix: 'bg',
    nodeSize: 108,
    bossScale: 1.24,
    defaultAmbientHex: '#F59E0B',
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [],
    levels: [
        // 底部晶矿营地（1-5）
        { level: 1, x: 0.14, y: 0.92, ambientHex: '#84D660' },
        { level: 2, x: 0.28, y: 0.87, ambientHex: '#84D660' },
        { level: 3, x: 0.23, y: 0.77, ambientHex: '#F59E0B' },
        { level: 4, x: 0.37, y: 0.78, ambientHex: '#84D660' },
        { level: 5, x: 0.50, y: 0.86, ambientHex: '#F59E0B' },
        // 右下陨石峡谷（6-10，第 10 关攻坚）
        { level: 6, x: 0.65, y: 0.86, ambientHex: '#F4823E' },
        { level: 7, x: 0.81, y: 0.88, ambientHex: '#F4823E' },
        { level: 8, x: 0.90, y: 0.74, ambientHex: '#F4823E' },
        { level: 9, x: 0.76, y: 0.69, ambientHex: '#F4823E' },
        { level: 10, x: 0.62, y: 0.64, isBoss: true, ambientHex: '#F4823E' },
        // 中左矿道与栈桥（11-14）
        { level: 11, x: 0.44, y: 0.62, ambientHex: '#CCA26C' },
        { level: 12, x: 0.27, y: 0.61, ambientHex: '#CCA26C' },
        { level: 13, x: 0.12, y: 0.54, ambientHex: '#CCA26C' },
        { level: 14, x: 0.26, y: 0.44, ambientHex: '#CCA26C' },
        // 右上能源裂谷（15-17）
        { level: 15, x: 0.53, y: 0.42, ambientHex: '#44CEFF' },
        { level: 16, x: 0.69, y: 0.40, ambientHex: '#44CEFF' },
        { level: 17, x: 0.85, y: 0.27, ambientHex: '#44CEFF' },
        // 左上核心紫晶矿脉（18-20，第 20 关攻坚）
        { level: 18, x: 0.62, y: 0.24, ambientHex: '#B676FF' },
        { level: 19, x: 0.46, y: 0.27, ambientHex: '#B676FF' },
        { level: 20, x: 0.29, y: 0.17, isBoss: true, ambientHex: '#B676FF' },
    ],
    routeWaypoints: {
        '10-11': [{ x: 0.53, y: 0.64 }],
        '16-17': [{ x: 0.78, y: 0.32 }],
        '18-19': [{ x: 0.54, y: 0.28 }],
    },
};

export const CYBER_CITY_WORLD_MAP: WorldMapSceneConfig = {
    sceneId: 'cyber_city',
    title: '星环天区',
    bundleName: 'map_cyber',
    worldWidth: 2048,
    worldHeight: 2048,
    tileCols: 2,
    tileRows: 2,
    tilePrefix: 'bg',
    nodeSize: 108,
    bossScale: 1.24,
    defaultAmbientHex: '#C084FC',
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [
        { id: 1, name: '星港环廊', startLevel: 21, endLevel: 30, labelPos: { x: 0.26, y: 0.55 }, ambientHex: '#38BDF8' },
        { id: 2, name: '天环圣殿', startLevel: 31, endLevel: 40, labelPos: { x: 0.25, y: 0.05 }, ambientHex: '#FBBF24' },
    ],
    levels: [
        // 左下星港平台（21-25）
        { level: 21, regionId: 1, x: 0.18, y: 0.85 },
        { level: 22, regionId: 1, x: 0.32, y: 0.86 },
        { level: 23, regionId: 1, x: 0.40, y: 0.75 },
        { level: 24, regionId: 1, x: 0.28, y: 0.70 },
        { level: 25, regionId: 1, x: 0.20, y: 0.61 },
        // 右下霓虹商业区（26-29）
        { level: 26, x: 0.62, y: 0.62, ambientHex: '#E879F9' },
        { level: 27, x: 0.71, y: 0.82, ambientHex: '#E879F9' },
        { level: 28, x: 0.84, y: 0.73, ambientHex: '#E879F9' },
        { level: 29, x: 0.76, y: 0.59, ambientHex: '#E879F9' },
        // 中央磁浮枢纽（30 攻坚）
        { level: 30, x: 0.49, y: 0.48, isBoss: true, ambientHex: '#818CF8' },
        // 右上数据塔群（31-35）
        { level: 31, x: 0.66, y: 0.34, ambientHex: '#A855F7' },
        { level: 32, x: 0.81, y: 0.38, ambientHex: '#A855F7' },
        { level: 33, x: 0.88, y: 0.25, ambientHex: '#A855F7' },
        { level: 34, x: 0.76, y: 0.16, ambientHex: '#A855F7' },
        { level: 35, x: 0.64, y: 0.23, ambientHex: '#A855F7' },
        // 左上天环圣殿（36-40，第 40 关攻坚）
        { level: 36, regionId: 2, x: 0.38, y: 0.31 },
        { level: 37, regionId: 2, x: 0.25, y: 0.31 },
        { level: 38, regionId: 2, x: 0.14, y: 0.22 },
        { level: 39, regionId: 2, x: 0.36, y: 0.17 },
        { level: 40, regionId: 2, x: 0.24, y: 0.15, isBoss: true },
    ],
    routeWaypoints: {
        '25-26': [{ x: 0.36, y: 0.53 }, { x: 0.49, y: 0.48 }, { x: 0.56, y: 0.55 }],
        '35-36': [{ x: 0.55, y: 0.38 }, { x: 0.48, y: 0.43 }, { x: 0.42, y: 0.36 }],
    },
};

export const DEEP_LAB_WORLD_MAP: WorldMapSceneConfig = {
    sceneId: 'deep_lab',
    title: '深空实验室',
    bundleName: 'map_lab',
    worldWidth: 2048,
    worldHeight: 2048,
    tileCols: 2,
    tileRows: 2,
    tilePrefix: 'bg',
    nodeSize: 108,
    bossScale: 1.24,
    defaultAmbientHex: '#38BDF8',
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [],
    levels: [
        // 左下冰原前哨（41-44）
        { level: 41, x: 0.18, y: 0.90, ambientHex: '#7DD3FC' },
        { level: 42, x: 0.15, y: 0.75, ambientHex: '#7DD3FC' },
        { level: 43, x: 0.29, y: 0.79, ambientHex: '#7DD3FC' },
        { level: 44, x: 0.39, y: 0.69, ambientHex: '#7DD3FC' },
        // 右下低温冷却湾（45-49）
        { level: 45, x: 0.59, y: 0.69, ambientHex: '#38BDF8' },
        { level: 46, x: 0.67, y: 0.84, ambientHex: '#38BDF8' },
        { level: 47, x: 0.85, y: 0.83, ambientHex: '#38BDF8' },
        { level: 48, x: 0.90, y: 0.67, ambientHex: '#38BDF8' },
        { level: 49, x: 0.76, y: 0.63, ambientHex: '#38BDF8' },
        // 中央生态培育穹顶（50 攻坚，51-53）
        { level: 50, x: 0.56, y: 0.48, isBoss: true, ambientHex: '#34D399' },
        { level: 51, x: 0.40, y: 0.51, ambientHex: '#34D399' },
        { level: 52, x: 0.26, y: 0.44, ambientHex: '#34D399' },
        { level: 53, x: 0.41, y: 0.38, ambientHex: '#34D399' },
        // 右上雷达观测阵列（54-57）
        { level: 54, x: 0.61, y: 0.33, ambientHex: '#60A5FA' },
        { level: 55, x: 0.76, y: 0.34, ambientHex: '#60A5FA' },
        { level: 56, x: 0.86, y: 0.21, ambientHex: '#60A5FA' },
        { level: 57, x: 0.67, y: 0.20, ambientHex: '#60A5FA' },
        // 左上量子核心穹顶（58-60，第 60 关攻坚）
        { level: 58, x: 0.39, y: 0.22, ambientHex: '#2DD4BF' },
        { level: 59, x: 0.12, y: 0.24, ambientHex: '#2DD4BF' },
        { level: 60, x: 0.24, y: 0.15, isBoss: true, ambientHex: '#2DD4BF' },
    ],
    routeWaypoints: {
        '44-45': [{ x: 0.49, y: 0.69 }],
        '53-54': [{ x: 0.52, y: 0.36 }],
        '57-58': [{ x: 0.55, y: 0.35 }, { x: 0.44, y: 0.37 }],
    },
};

export const STAR_FORTRESS_WORLD_MAP: WorldMapSceneConfig = {
    sceneId: 'star_fortress',
    title: '星际要塞',
    bundleName: 'map_fortress',
    worldWidth: 2048,
    worldHeight: 2048,
    tileCols: 2,
    tileRows: 2,
    tilePrefix: 'bg',
    nodeSize: 108,
    bossScale: 1.24,
    defaultAmbientHex: '#F59E0B',
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [
        { id: 1, name: '终极核心', startLevel: 71, endLevel: 80, labelPos: { x: 0.24, y: 0.05 }, ambientHex: '#FACC15' },
    ],
    levels: [
        // 左下外环停机坪（61-64）
        { level: 61, x: 0.15, y: 0.85, ambientHex: '#F59E0B' },
        { level: 62, x: 0.29, y: 0.88, ambientHex: '#F59E0B' },
        { level: 63, x: 0.39, y: 0.75, ambientHex: '#F59E0B' },
        { level: 64, x: 0.25, y: 0.71, ambientHex: '#F59E0B' },
        // 右下熔炉军工厂（65-69）
        { level: 65, x: 0.58, y: 0.62, ambientHex: '#FB7185' },
        { level: 66, x: 0.68, y: 0.81, ambientHex: '#FB7185' },
        { level: 67, x: 0.85, y: 0.78, ambientHex: '#FB7185' },
        { level: 68, x: 0.89, y: 0.64, ambientHex: '#FB7185' },
        { level: 69, x: 0.74, y: 0.61, ambientHex: '#FB7185' },
        // 中央装甲枢纽（70 攻坚）
        { level: 70, x: 0.49, y: 0.48, isBoss: true, ambientHex: '#94A3B8' },
        // 右上重装机甲港（71-75）
        { level: 71, x: 0.65, y: 0.35, ambientHex: '#60A5FA' },
        { level: 72, x: 0.82, y: 0.37, ambientHex: '#60A5FA' },
        { level: 73, x: 0.89, y: 0.24, ambientHex: '#60A5FA' },
        { level: 74, x: 0.75, y: 0.14, ambientHex: '#60A5FA' },
        { level: 75, x: 0.62, y: 0.21, ambientHex: '#60A5FA' },
        // 左上终极核心塔（76-80，第 80 关攻坚）
        { level: 76, regionId: 1, x: 0.39, y: 0.29 },
        { level: 77, regionId: 1, x: 0.27, y: 0.32 },
        { level: 78, regionId: 1, x: 0.13, y: 0.24 },
        { level: 79, regionId: 1, x: 0.36, y: 0.16 },
        { level: 80, regionId: 1, x: 0.24, y: 0.14, isBoss: true },
    ],
    routeWaypoints: {
        '64-65': [{ x: 0.38, y: 0.57 }, { x: 0.49, y: 0.48 }, { x: 0.54, y: 0.55 }],
        '75-76': [{ x: 0.54, y: 0.39 }, { x: 0.48, y: 0.44 }, { x: 0.42, y: 0.35 }],
    },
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
