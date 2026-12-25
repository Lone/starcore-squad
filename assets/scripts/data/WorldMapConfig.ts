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
    regionId: number;
    /** 归一化坐标（左上角为 (0,0)，右下角为 (1,1)） */
    x: number;
    y: number;
    isBoss?: boolean;
}

export interface WorldMapSceneConfig {
    sceneId: SceneId;
    title: string;
    /** 对应分包名（如 map_mine） */
    bundleName: string;
    worldWidth: number;
    worldHeight: number;
    tileCols: number;
    tileRows: number;
    tilePrefix: string;
    nodeSize: number;
    /** 攻坚关（Boss）相对普通关的放大倍数（不显示文字角标，改以尺寸与环绕能量特效凸显） */
    bossScale: number;
    /** 三态统一节点框资源路径（相对 bundleName 根目录） */
    nodeSkins: {
        locked: string;
        active: string;
        cleared: string;
    };
    regions: WorldMapRegionConfig[];
    levels: WorldMapLevelConfig[];
    /** 跨区桥梁/弯道路径拐点，key 格式："起点关-终点关"（如 "10-11"） */
    routeWaypoints: Record<string, Array<{ x: number; y: number }>>;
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
    nodeSize: 106,
    bossScale: 1.24,
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [
        { id: 1, name: '晶矿平原', startLevel: 1, endLevel: 10, labelPos: { x: 0.33, y: 0.695 }, ambientHex: '#84D660' },
        { id: 2, name: '陨石峡谷', startLevel: 11, endLevel: 20, labelPos: { x: 0.87, y: 0.905 }, ambientHex: '#F4823E' },
        { id: 3, name: '废弃矿区', startLevel: 21, endLevel: 30, labelPos: { x: 0.27, y: 0.375 }, ambientHex: '#CCA26C' },
        { id: 4, name: '能源裂谷', startLevel: 31, endLevel: 40, labelPos: { x: 0.68, y: 0.11 }, ambientHex: '#44CEFF' },
        { id: 5, name: '核心矿脉', startLevel: 41, endLevel: 50, labelPos: { x: 0.29, y: 0.045 }, ambientHex: '#B676FF' },
    ],
    levels: [
        // 区域 1：晶矿平原（01-10，左下）
        { level: 1, regionId: 1, x: 0.150, y: 0.945 },
        { level: 2, regionId: 1, x: 0.245, y: 0.945 },
        { level: 3, regionId: 1, x: 0.305, y: 0.880 },
        { level: 4, regionId: 1, x: 0.380, y: 0.905 },
        { level: 5, regionId: 1, x: 0.445, y: 0.855 },
        { level: 6, regionId: 1, x: 0.375, y: 0.815 },
        { level: 7, regionId: 1, x: 0.295, y: 0.765 },
        { level: 8, regionId: 1, x: 0.355, y: 0.715 },
        { level: 9, regionId: 1, x: 0.435, y: 0.765 },
        { level: 10, regionId: 1, x: 0.520, y: 0.855, isBoss: true },

        // 区域 2：陨石峡谷（11-20，右下）
        { level: 11, regionId: 2, x: 0.620, y: 0.785 },
        { level: 12, regionId: 2, x: 0.695, y: 0.840 },
        { level: 13, regionId: 2, x: 0.785, y: 0.855 },
        { level: 14, regionId: 2, x: 0.880, y: 0.825 },
        { level: 15, regionId: 2, x: 0.930, y: 0.735 },
        { level: 16, regionId: 2, x: 0.895, y: 0.635 },
        { level: 17, regionId: 2, x: 0.805, y: 0.625 },
        { level: 18, regionId: 2, x: 0.715, y: 0.675 },
        { level: 19, regionId: 2, x: 0.640, y: 0.690 },
        { level: 20, regionId: 2, x: 0.595, y: 0.610, isBoss: true },

        // 区域 3：废弃矿区（21-30，中左）
        { level: 21, regionId: 3, x: 0.485, y: 0.585 },
        { level: 22, regionId: 3, x: 0.390, y: 0.595 },
        { level: 23, regionId: 3, x: 0.305, y: 0.625 },
        { level: 24, regionId: 3, x: 0.215, y: 0.605 },
        { level: 25, regionId: 3, x: 0.115, y: 0.585 },
        { level: 26, regionId: 3, x: 0.085, y: 0.485 },
        { level: 27, regionId: 3, x: 0.195, y: 0.495 },
        { level: 28, regionId: 3, x: 0.295, y: 0.470 },
        { level: 29, regionId: 3, x: 0.365, y: 0.505 },
        { level: 30, regionId: 3, x: 0.460, y: 0.465, isBoss: true },

        // 区域 4：能源裂谷（31-40，右上）
        { level: 31, regionId: 4, x: 0.575, y: 0.415 },
        { level: 32, regionId: 4, x: 0.665, y: 0.425 },
        { level: 33, regionId: 4, x: 0.775, y: 0.415 },
        { level: 34, regionId: 4, x: 0.880, y: 0.415 },
        { level: 35, regionId: 4, x: 0.935, y: 0.315 },
        { level: 36, regionId: 4, x: 0.865, y: 0.265 },
        { level: 37, regionId: 4, x: 0.765, y: 0.255 },
        { level: 38, regionId: 4, x: 0.675, y: 0.305 },
        { level: 39, regionId: 4, x: 0.610, y: 0.255 },
        { level: 40, regionId: 4, x: 0.560, y: 0.335, isBoss: true },

        // 区域 5：核心矿脉（41-50，左上）
        { level: 41, regionId: 5, x: 0.485, y: 0.285 },
        { level: 42, regionId: 5, x: 0.405, y: 0.305 },
        { level: 43, regionId: 5, x: 0.320, y: 0.310 },
        { level: 44, regionId: 5, x: 0.230, y: 0.315 },
        { level: 45, regionId: 5, x: 0.125, y: 0.260 },
        { level: 46, regionId: 5, x: 0.085, y: 0.170 },
        { level: 47, regionId: 5, x: 0.145, y: 0.105 },
        { level: 48, regionId: 5, x: 0.210, y: 0.065 },
        { level: 49, regionId: 5, x: 0.395, y: 0.095 },
        { level: 50, regionId: 5, x: 0.470, y: 0.175, isBoss: true },
    ],
    routeWaypoints: {
        '10-11': [{ x: 0.570, y: 0.825 }],
        '20-21': [{ x: 0.540, y: 0.595 }],
        '30-31': [{ x: 0.520, y: 0.435 }],
        '40-41': [{ x: 0.530, y: 0.265 }],
    },
};

export const WORLD_MAP_CONFIGS: Partial<Record<SceneId, WorldMapSceneConfig>> = {
    star_mine: STAR_MINE_WORLD_MAP,
};

export function getWorldMapConfig(sceneId: SceneId): WorldMapSceneConfig | null {
    return WORLD_MAP_CONFIGS[sceneId] ?? null;
}
