export type SceneId = 'star_mine' | 'cyber_city' | 'deep_lab' | 'star_fortress';
export type PlayMode = 'campaign' | 'endless';
export type PropType = 'shuffle' | 'extra_slot' | 'magnet';

export interface SceneDefinition {
    id: SceneId;
    index: number; // 0, 1, 2, 3
    name: string;
    subtitle: string;
    startLevel: number; // 1, 51, 101, 151
    endLevel: number;   // 50, 100, 150, 200
    accentHex: string;
    bgHex: string;
    tintAlpha: number;
    bgAssetKey: string; // gameplay 分包中的背景贴图名
}

export const SCENES: SceneDefinition[] = [
    {
        id: 'star_mine',
        index: 0,
        name: '星际矿场',
        subtitle: '深空晶核与采矿装备系列 · 1~50 关',
        startLevel: 1,
        endLevel: 50,
        accentHex: '#38BDF8',
        bgHex: '#0F1836',
        tintAlpha: 120,
        bgAssetKey: 'bg_ore',
    },
    {
        id: 'cyber_city',
        index: 1,
        name: '星环天区',
        subtitle: '轨道文明与星环都市系列 · 51~100 关',
        startLevel: 51,
        endLevel: 100,
        accentHex: '#C084FC',
        bgHex: '#191038',
        tintAlpha: 155,
        bgAssetKey: 'bg_cyber',
    },
    {
        id: 'deep_lab',
        index: 2,
        name: '深空实验室',
        subtitle: '量子奇观与星际科技系列 · 101~150 关',
        startLevel: 101,
        endLevel: 150,
        accentHex: '#34D399',
        bgHex: '#0A1E2E',
        tintAlpha: 155,
        bgAssetKey: 'bg_lab',
    },
    {
        id: 'star_fortress',
        index: 3,
        name: '星际要塞',
        subtitle: '轨道堡垒与重装机甲系列 · 151~200 关',
        startLevel: 151,
        endLevel: 200,
        accentHex: '#FB7185',
        bgHex: '#260F1E',
        tintAlpha: 150,
        bgAssetKey: 'bg_fortress',
    },
];

export const LEVELS_PER_SCENE = 50;
export const TOTAL_CAMPAIGN_LEVELS = 200;
export const SCENE_UNLOCK_PREV_CLEARED = 30; // 完成前一星域 30 关即可解锁下一星域
export const ENDLESS_UNLOCK_LEVEL = 50; // 通关第 1 个场景（全部 50 关）解锁高难无尽模式
export const MAX_DOCK_SLOTS = 6; // 广告扩容上限：最多 6 个调度槽位

export function getSceneForLevel(levelNumber: number): SceneDefinition {
    if (levelNumber <= 50) return SCENES[0];
    if (levelNumber <= 100) return SCENES[1];
    if (levelNumber <= 150) return SCENES[2];
    return SCENES[3];
}

export function getSceneById(sceneId: SceneId): SceneDefinition {
    return SCENES.find((s) => s.id === sceneId) || SCENES[0];
}

const EXACT_PART_LORE: Record<string, string> = {
    '彩虹星核': '初试星核回收，点亮母星第一缕微光',
    '菱形晶核': '激活母星能量中枢，重启沉睡星核',
    '星际火箭': '恢复星际运载能力，运回救星物资',
    'Q版机甲头': '唤醒救援机甲AI，壮大星核搬运小队',
    '土星光环': '校准轨道引力环，稳定母星大气层',
    '晶矿钻头': '开采深层高能矿脉，补齐修复原料',
    '能源电池': '注入备用电力，点亮母星照明网络',
    '深空雷达': '扫描失散星核位置，指引救援航向',
    '双晶反应堆': '重启聚变炉心，恢复母星恒定供能',
    '宇航头盔': '升级外勤防护，让小队深入磁暴区',
    '流星晶簇': '汇聚星际能量碎片，修补母星裂缝',
    '激光矿镐': '高速剥离岩层，加快星核回收进度',
    '护盾发生器': '重建母星护盾，抵御下次星际磁暴',
    '太空补给舱': '补给前线工程队，加速母星灾后重建',
    '星核芯片': '修复核心算力，唤醒母星智能中枢',
    '采矿无人机': '增援自动开采队，源源不断供能',
    '脉冲推进器': '修复轨道推进，带回深空稀有星核',
    'AI中枢脑': '重启母星智脑，统筹全球修复工程',
    'DNA双螺旋': '解析生态基因，让母星重焕绿意生机',
    '戴森球核': '汇聚恒星级能量，彻底唤醒母星核心',
    '创世星核': '重铸能量本源，让母星再现往日璀璨',
    '终极要塞': '点亮终极轨道防线，永远守护蔚蓝母星',
};

/**
 * 返回一句话（约 12~16 字）说明当前零件对修复母星的作用，激励玩家收集通关
 */
export function getPartRepairLore(patternName: string, sceneId: SceneId): string {
    const exact = EXACT_PART_LORE[patternName];
    if (exact) return exact;

    if (/盾|罩|甲|闸|堡|城/.test(patternName)) return '加固母星护盾，抵御下次星际磁暴';
    if (/电|能|核|聚|反|炉|充|电池|胶囊/.test(patternName)) return '重启能源中枢，点亮沉睡的蔚蓝母星';
    if (/芯|数|AI|终端|魔方|矩阵|神经/.test(patternName)) return '修复智脑核心，恢复母星自动生态';
    if (/雷达|罗盘|灯塔|信标|卫星|星图|望远镜|锚点/.test(patternName)) return '校准深空坐标，锁定失散星核位置';
    if (/基因|DNA|培养|试剂|药|蝴蝶|蜻蜓|鲸/.test(patternName)) return '解析生态密码，让母星重焕绿意生机';
    if (/火箭|舰|机|翼|摩托|快车|滑板|飞|推进|跃迁|传送|星门|引擎/.test(patternName)) return '打通星际航路，运回更多救星物资';
    if (/钻|镐|矿|铲|掘|爆|岩|货/.test(patternName)) return '开采深层星矿，补齐母星修复原料';
    if (/炮|剑|刃|刀|斧|战|兵|裁决/.test(patternName)) return '重铸要塞防线，守护新生蔚蓝母星';
    if (/冠|勋|奖|杯|塔|金字塔|穹顶/.test(patternName)) return '重建母星地标，重燃家园往日荣光';

    if (sceneId === 'star_mine') return '收集矿场星核，为母星恢复基础供能';
    if (sceneId === 'cyber_city') return '修复星环轨道模块，唤醒母星通讯与智脑';
    if (sceneId === 'deep_lab') return '解析深空科技，攻克母星修复难题';
    return '集结要塞核心，守护重生的蔚蓝母星';
}
