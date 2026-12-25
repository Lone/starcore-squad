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

export const CYBER_CITY_WORLD_MAP: WorldMapSceneConfig = {
    sceneId: 'cyber_city',
    title: '星环天区',
    bundleName: 'map_cyber',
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
        { id: 1, name: '星港广场', startLevel: 51, endLevel: 60, labelPos: { x: 0.240, y: 0.580 }, ambientHex: '#38BDF8' },
        { id: 2, name: '磁浮干道', startLevel: 61, endLevel: 70, labelPos: { x: 0.470, y: 0.300 }, ambientHex: '#818CF8' },
        { id: 3, name: '霓虹商业街', startLevel: 71, endLevel: 80, labelPos: { x: 0.760, y: 0.570 }, ambientHex: '#E879F9' },
        { id: 4, name: '数据中枢', startLevel: 81, endLevel: 90, labelPos: { x: 0.770, y: 0.070 }, ambientHex: '#A855F7' },
        { id: 5, name: '天环圣殿', startLevel: 91, endLevel: 100, labelPos: { x: 0.250, y: 0.055 }, ambientHex: '#FBBF24' },
    ],
    levels: [
        // 区域 1：星港广场
        { level: 51, regionId: 1, x: 0.140, y: 0.865 },
        { level: 52, regionId: 1, x: 0.220, y: 0.905 },
        { level: 53, regionId: 1, x: 0.305, y: 0.875 },
        { level: 54, regionId: 1, x: 0.375, y: 0.825 },
        { level: 55, regionId: 1, x: 0.415, y: 0.745 },
        { level: 56, regionId: 1, x: 0.355, y: 0.680 },
        { level: 57, regionId: 1, x: 0.275, y: 0.635 },
        { level: 58, regionId: 1, x: 0.185, y: 0.635 },
        { level: 59, regionId: 1, x: 0.105, y: 0.720 },
        { level: 60, regionId: 1, x: 0.225, y: 0.775, isBoss: true },

        // 区域 2：磁浮干道
        { level: 61, regionId: 2, x: 0.340, y: 0.470 },
        { level: 62, regionId: 2, x: 0.385, y: 0.390 },
        { level: 63, regionId: 2, x: 0.465, y: 0.355 },
        { level: 64, regionId: 2, x: 0.545, y: 0.385 },
        { level: 65, regionId: 2, x: 0.590, y: 0.455 },
        { level: 66, regionId: 2, x: 0.540, y: 0.520 },
        { level: 67, regionId: 2, x: 0.455, y: 0.545 },
        { level: 68, regionId: 2, x: 0.385, y: 0.530 },
        { level: 69, regionId: 2, x: 0.465, y: 0.450 },
        { level: 70, regionId: 2, x: 0.610, y: 0.565, isBoss: true },

        // 区域 3：霓虹商业街
        { level: 71, regionId: 3, x: 0.655, y: 0.635 },
        { level: 72, regionId: 3, x: 0.595, y: 0.705 },
        { level: 73, regionId: 3, x: 0.610, y: 0.790 },
        { level: 74, regionId: 3, x: 0.685, y: 0.855 },
        { level: 75, regionId: 3, x: 0.775, y: 0.880 },
        { level: 76, regionId: 3, x: 0.865, y: 0.840 },
        { level: 77, regionId: 3, x: 0.915, y: 0.755 },
        { level: 78, regionId: 3, x: 0.880, y: 0.660 },
        { level: 79, regionId: 3, x: 0.795, y: 0.630 },
        { level: 80, regionId: 3, x: 0.755, y: 0.735, isBoss: true },

        // 区域 4：数据中枢
        { level: 81, regionId: 4, x: 0.860, y: 0.335 },
        { level: 82, regionId: 4, x: 0.895, y: 0.255 },
        { level: 83, regionId: 4, x: 0.845, y: 0.180 },
        { level: 84, regionId: 4, x: 0.755, y: 0.135 },
        { level: 85, regionId: 4, x: 0.655, y: 0.160 },
        { level: 86, regionId: 4, x: 0.595, y: 0.250 },
        { level: 87, regionId: 4, x: 0.675, y: 0.340 },
        { level: 88, regionId: 4, x: 0.775, y: 0.365 },
        { level: 89, regionId: 4, x: 0.765, y: 0.265 },
        { level: 90, regionId: 4, x: 0.685, y: 0.255, isBoss: true },

        // 区域 5：天环圣殿
        { level: 91, regionId: 5, x: 0.375, y: 0.255 },
        { level: 92, regionId: 5, x: 0.425, y: 0.185 },
        { level: 93, regionId: 5, x: 0.385, y: 0.115 },
        { level: 94, regionId: 5, x: 0.295, y: 0.085 },
        { level: 95, regionId: 5, x: 0.195, y: 0.095 },
        { level: 96, regionId: 5, x: 0.115, y: 0.155 },
        { level: 97, regionId: 5, x: 0.115, y: 0.235 },
        { level: 98, regionId: 5, x: 0.195, y: 0.280 },
        { level: 99, regionId: 5, x: 0.295, y: 0.280 },
        { level: 100, regionId: 5, x: 0.255, y: 0.185, isBoss: true },
    ],
    routeWaypoints: {
        '60-61': [{ x: 0.300, y: 0.620 }, { x: 0.350, y: 0.560 }],
        '70-71': [{ x: 0.620, y: 0.580 }],
        '80-81': [{ x: 0.830, y: 0.500 }],
        '90-91': [{ x: 0.520, y: 0.300 }],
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
    nodeSize: 106,
    bossScale: 1.24,
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [
        { id: 1, name: '冰原前哨', startLevel: 101, endLevel: 110, labelPos: { x: 0.220, y: 0.575 }, ambientHex: '#7DD3FC' },
        { id: 2, name: '低温冷却湾', startLevel: 111, endLevel: 120, labelPos: { x: 0.760, y: 0.945 }, ambientHex: '#38BDF8' },
        { id: 3, name: '生态培育区', startLevel: 121, endLevel: 130, labelPos: { x: 0.400, y: 0.325 }, ambientHex: '#34D399' },
        { id: 4, name: '粒子加速廊', startLevel: 131, endLevel: 140, labelPos: { x: 0.760, y: 0.085 }, ambientHex: '#60A5FA' },
        { id: 5, name: '量子核心室', startLevel: 141, endLevel: 150, labelPos: { x: 0.220, y: 0.055 }, ambientHex: '#2DD4BF' },
    ],
    levels: [
        // 区域 1：冰原前哨
        { level: 101, regionId: 1, x: 0.145, y: 0.915 },
        { level: 102, regionId: 1, x: 0.245, y: 0.935 },
        { level: 103, regionId: 1, x: 0.335, y: 0.895 },
        { level: 104, regionId: 1, x: 0.390, y: 0.820 },
        { level: 105, regionId: 1, x: 0.305, y: 0.755 },
        { level: 106, regionId: 1, x: 0.270, y: 0.665 },
        { level: 107, regionId: 1, x: 0.175, y: 0.655 },
        { level: 108, regionId: 1, x: 0.095, y: 0.720 },
        { level: 109, regionId: 1, x: 0.095, y: 0.825 },
        { level: 110, regionId: 1, x: 0.395, y: 0.715, isBoss: true },

        // 区域 2：低温冷却湾
        { level: 111, regionId: 2, x: 0.560, y: 0.720 },
        { level: 112, regionId: 2, x: 0.605, y: 0.815 },
        { level: 113, regionId: 2, x: 0.695, y: 0.875 },
        { level: 114, regionId: 2, x: 0.805, y: 0.875 },
        { level: 115, regionId: 2, x: 0.895, y: 0.820 },
        { level: 116, regionId: 2, x: 0.925, y: 0.720 },
        { level: 117, regionId: 2, x: 0.875, y: 0.615 },
        { level: 118, regionId: 2, x: 0.780, y: 0.575 },
        { level: 119, regionId: 2, x: 0.675, y: 0.615 },
        { level: 120, regionId: 2, x: 0.615, y: 0.560, isBoss: true },

        // 区域 3：生态培育区
        { level: 121, regionId: 3, x: 0.555, y: 0.495 },
        { level: 122, regionId: 3, x: 0.505, y: 0.425 },
        { level: 123, regionId: 3, x: 0.425, y: 0.385 },
        { level: 124, regionId: 3, x: 0.335, y: 0.385 },
        { level: 125, regionId: 3, x: 0.240, y: 0.435 },
        { level: 126, regionId: 3, x: 0.195, y: 0.515 },
        { level: 127, regionId: 3, x: 0.275, y: 0.565 },
        { level: 128, regionId: 3, x: 0.375, y: 0.575 },
        { level: 129, regionId: 3, x: 0.455, y: 0.530 },
        { level: 130, regionId: 3, x: 0.515, y: 0.355, isBoss: true },

        // 区域 4：粒子加速廊
        { level: 131, regionId: 4, x: 0.615, y: 0.305 },
        { level: 132, regionId: 4, x: 0.700, y: 0.355 },
        { level: 133, regionId: 4, x: 0.795, y: 0.365 },
        { level: 134, regionId: 4, x: 0.880, y: 0.310 },
        { level: 135, regionId: 4, x: 0.895, y: 0.215 },
        { level: 136, regionId: 4, x: 0.820, y: 0.150 },
        { level: 137, regionId: 4, x: 0.715, y: 0.140 },
        { level: 138, regionId: 4, x: 0.615, y: 0.180 },
        { level: 139, regionId: 4, x: 0.555, y: 0.245 },
        { level: 140, regionId: 4, x: 0.665, y: 0.240, isBoss: true },

        // 区域 5：量子核心室
        { level: 141, regionId: 5, x: 0.395, y: 0.265 },
        { level: 142, regionId: 5, x: 0.345, y: 0.185 },
        { level: 143, regionId: 5, x: 0.280, y: 0.115 },
        { level: 144, regionId: 5, x: 0.190, y: 0.085 },
        { level: 145, regionId: 5, x: 0.105, y: 0.135 },
        { level: 146, regionId: 5, x: 0.085, y: 0.225 },
        { level: 147, regionId: 5, x: 0.145, y: 0.295 },
        { level: 148, regionId: 5, x: 0.235, y: 0.310 },
        { level: 149, regionId: 5, x: 0.320, y: 0.305 },
        { level: 150, regionId: 5, x: 0.225, y: 0.205, isBoss: true },
    ],
    routeWaypoints: {
        '110-111': [{ x: 0.480, y: 0.700 }],
        '120-121': [{ x: 0.590, y: 0.530 }],
        '130-131': [{ x: 0.560, y: 0.330 }],
        '140-141': [{ x: 0.520, y: 0.220 }],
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
    nodeSize: 106,
    bossScale: 1.24,
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [
        { id: 1, name: '外环哨卡', startLevel: 151, endLevel: 160, labelPos: { x: 0.220, y: 0.580 }, ambientHex: '#F59E0B' },
        { id: 2, name: '重炮阵地', startLevel: 161, endLevel: 170, labelPos: { x: 0.475, y: 0.285 }, ambientHex: '#94A3B8' },
        { id: 3, name: '熔炉军工厂', startLevel: 171, endLevel: 180, labelPos: { x: 0.760, y: 0.515 }, ambientHex: '#FB7185' },
        { id: 4, name: '机甲停机坪', startLevel: 181, endLevel: 190, labelPos: { x: 0.760, y: 0.080 }, ambientHex: '#60A5FA' },
        { id: 5, name: '终极指挥塔', startLevel: 191, endLevel: 200, labelPos: { x: 0.250, y: 0.055 }, ambientHex: '#FACC15' },
    ],
    levels: [
        // 区域 1：外环哨卡
        { level: 151, regionId: 1, x: 0.145, y: 0.875 },
        { level: 152, regionId: 1, x: 0.240, y: 0.905 },
        { level: 153, regionId: 1, x: 0.330, y: 0.865 },
        { level: 154, regionId: 1, x: 0.395, y: 0.785 },
        { level: 155, regionId: 1, x: 0.405, y: 0.695 },
        { level: 156, regionId: 1, x: 0.340, y: 0.635 },
        { level: 157, regionId: 1, x: 0.245, y: 0.625 },
        { level: 158, regionId: 1, x: 0.150, y: 0.655 },
        { level: 159, regionId: 1, x: 0.095, y: 0.735 },
        { level: 160, regionId: 1, x: 0.235, y: 0.755, isBoss: true },

        // 区域 2：重炮阵地
        { level: 161, regionId: 2, x: 0.335, y: 0.535 },
        { level: 162, regionId: 2, x: 0.320, y: 0.445 },
        { level: 163, regionId: 2, x: 0.375, y: 0.370 },
        { level: 164, regionId: 2, x: 0.465, y: 0.345 },
        { level: 165, regionId: 2, x: 0.555, y: 0.375 },
        { level: 166, regionId: 2, x: 0.610, y: 0.445 },
        { level: 167, regionId: 2, x: 0.580, y: 0.525 },
        { level: 168, regionId: 2, x: 0.495, y: 0.555 },
        { level: 169, regionId: 2, x: 0.405, y: 0.535 },
        { level: 170, regionId: 2, x: 0.475, y: 0.445, isBoss: true },

        // 区域 3：熔炉军工厂
        { level: 171, regionId: 3, x: 0.640, y: 0.605 },
        { level: 172, regionId: 3, x: 0.590, y: 0.695 },
        { level: 173, regionId: 3, x: 0.615, y: 0.785 },
        { level: 174, regionId: 3, x: 0.695, y: 0.845 },
        { level: 175, regionId: 3, x: 0.790, y: 0.860 },
        { level: 176, regionId: 3, x: 0.880, y: 0.810 },
        { level: 177, regionId: 3, x: 0.925, y: 0.720 },
        { level: 178, regionId: 3, x: 0.885, y: 0.625 },
        { level: 179, regionId: 3, x: 0.805, y: 0.575 },
        { level: 180, regionId: 3, x: 0.735, y: 0.705, isBoss: true },

        // 区域 4：机甲停机坪
        { level: 181, regionId: 4, x: 0.865, y: 0.345 },
        { level: 182, regionId: 4, x: 0.905, y: 0.260 },
        { level: 183, regionId: 4, x: 0.855, y: 0.175 },
        { level: 184, regionId: 4, x: 0.765, y: 0.125 },
        { level: 185, regionId: 4, x: 0.665, y: 0.145 },
        { level: 186, regionId: 4, x: 0.595, y: 0.235 },
        { level: 187, regionId: 4, x: 0.665, y: 0.325 },
        { level: 188, regionId: 4, x: 0.765, y: 0.365 },
        { level: 189, regionId: 4, x: 0.775, y: 0.255 },
        { level: 190, regionId: 4, x: 0.685, y: 0.235, isBoss: true },

        // 区域 5：终极指挥塔
        { level: 191, regionId: 5, x: 0.375, y: 0.265 },
        { level: 192, regionId: 5, x: 0.425, y: 0.185 },
        { level: 193, regionId: 5, x: 0.380, y: 0.105 },
        { level: 194, regionId: 5, x: 0.285, y: 0.080 },
        { level: 195, regionId: 5, x: 0.185, y: 0.095 },
        { level: 196, regionId: 5, x: 0.105, y: 0.155 },
        { level: 197, regionId: 5, x: 0.105, y: 0.240 },
        { level: 198, regionId: 5, x: 0.185, y: 0.295 },
        { level: 199, regionId: 5, x: 0.285, y: 0.295 },
        { level: 200, regionId: 5, x: 0.250, y: 0.185, isBoss: true },
    ],
    routeWaypoints: {
        '160-161': [{ x: 0.290, y: 0.630 }],
        '170-171': [{ x: 0.590, y: 0.540 }],
        '180-181': [{ x: 0.830, y: 0.480 }],
        '190-191': [{ x: 0.520, y: 0.290 }],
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
