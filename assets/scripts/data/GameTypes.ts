export type SceneId =
    | 'star_mine'
    | 'cyber_city'
    | 'deep_lab'
    | 'star_fortress'
    | 'luminous_nebula'
    | 'binary_corridor'
    | 'pulsar_abyss'
    | 'lost_ruins'
    | 'event_horizon'
    | 'genesis_singularity';
export type PlayMode = 'campaign' | 'endless';
export type PropType = 'shuffle' | 'extra_slot' | 'magnet';

export interface SceneDefinition {
    id: SceneId;
    index: number; // 0..9
    name: string;
    subtitle: string;
    startLevel: number; // 1, 21, ..., 181
    endLevel: number;   // 20, 40, ..., 200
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
        subtitle: '母星近轨 · 小行星矿带 · 1~20 关',
        startLevel: 1,
        endLevel: 20,
        accentHex: '#F59E0B',
        bgHex: '#0F1836',
        tintAlpha: 120,
        bgAssetKey: 'bg_ore',
    },
    {
        id: 'cyber_city',
        index: 1,
        name: '星环天区',
        subtitle: '行星轨道 · 浮空都市环 · 21~40 关',
        startLevel: 21,
        endLevel: 40,
        accentHex: '#C084FC',
        bgHex: '#191038',
        tintAlpha: 155,
        bgAssetKey: 'bg_cyber',
    },
    {
        id: 'deep_lab',
        index: 2,
        name: '深空实验室',
        subtitle: '外行星带 · 冰封科研哨 · 41~60 关',
        startLevel: 41,
        endLevel: 60,
        accentHex: '#38BDF8',
        bgHex: '#0A1E2E',
        tintAlpha: 155,
        bgAssetKey: 'bg_lab',
    },
    {
        id: 'star_fortress',
        index: 3,
        name: '星际要塞',
        subtitle: '恒星边疆 · 跃迁星门防线 · 61~80 关',
        startLevel: 61,
        endLevel: 80,
        accentHex: '#FB7185',
        bgHex: '#260F1E',
        tintAlpha: 150,
        bgAssetKey: 'bg_fortress',
    },
    {
        id: 'luminous_nebula',
        index: 4,
        name: '流光星云',
        subtitle: '跨系星海 · 瑰丽尘埃星云 · 81~100 关',
        startLevel: 81,
        endLevel: 100,
        accentHex: '#F472B6',
        bgHex: '#241133',
        tintAlpha: 150,
        bgAssetKey: 'bg_cyber',
    },
    {
        id: 'binary_corridor',
        index: 5,
        name: '双星回廊',
        subtitle: '深空恒星带 · 双日引力通道 · 101~120 关',
        startLevel: 101,
        endLevel: 120,
        accentHex: '#FB923C',
        bgHex: '#27150E',
        tintAlpha: 145,
        bgAssetKey: 'bg_ore',
    },
    {
        id: 'pulsar_abyss',
        index: 6,
        name: '脉冲星渊',
        subtitle: '高能磁暴带 · 中子星裂隙 · 121~140 关',
        startLevel: 121,
        endLevel: 140,
        accentHex: '#22D3EE',
        bgHex: '#091A2E',
        tintAlpha: 155,
        bgAssetKey: 'bg_lab',
    },
    {
        id: 'lost_ruins',
        index: 7,
        name: '失落星穹',
        subtitle: '河外深空 · 远古巨构遗迹 · 141~160 关',
        startLevel: 141,
        endLevel: 160,
        accentHex: '#34D399',
        bgHex: '#0B2120',
        tintAlpha: 150,
        bgAssetKey: 'bg_lab',
    },
    {
        id: 'event_horizon',
        index: 8,
        name: '视界边缘',
        subtitle: '宇宙外缘 · 黑洞吸积盘 · 161~180 关',
        startLevel: 161,
        endLevel: 180,
        accentHex: '#A78BFA',
        bgHex: '#130D24',
        tintAlpha: 160,
        bgAssetKey: 'bg_fortress',
    },
    {
        id: 'genesis_singularity',
        index: 9,
        name: '创世奇点',
        subtitle: '宇宙尽头 · 星核源初圣域 · 181~200 关',
        startLevel: 181,
        endLevel: 200,
        accentHex: '#FDE047',
        bgHex: '#141B38',
        tintAlpha: 135,
        bgAssetKey: 'bg_cyber',
    },
];

export const LEVELS_PER_SCENE = 20;
export const TOTAL_CAMPAIGN_LEVELS = 200;
export const SCENE_UNLOCK_PREV_CLEARED = 15; // 完成前一星域 15 关即可解锁下一星域
export const ENDLESS_UNLOCK_LEVEL = 20; // 通关第 1 个星域（全部 20 关）解锁高难无尽模式
export const MAX_DOCK_SLOTS = 6; // 广告扩容上限：最多 6 个调度槽位

export function getSceneForLevel(levelNumber: number): SceneDefinition {
    const clamped = Math.max(1, Math.min(TOTAL_CAMPAIGN_LEVELS, Math.floor(levelNumber || 1)));
    const idx = Math.min(SCENES.length - 1, Math.floor((clamped - 1) / LEVELS_PER_SCENE));
    return SCENES[idx];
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

    const fallbackLore: Record<SceneId, string> = {
        star_mine: '收集矿场星核，为母星恢复基础供能',
        cyber_city: '修复星环轨道模块，唤醒母星通讯与智脑',
        deep_lab: '解析深空科技，攻克母星修复难题',
        star_fortress: '突破边疆要塞防线，开启深空远征航路',
        luminous_nebula: '采集星云棱晶，补全母星折射能量网络',
        binary_corridor: '汲取双星日冕能量，重启母星聚变炉心',
        pulsar_abyss: '稳定脉冲磁场，为母星筑起高能屏障',
        lost_ruins: '破译远古星穹遗迹，找回失落修复蓝图',
        event_horizon: '捕获视界边缘能量，突破时空修复极限',
        genesis_singularity: '凝聚源初创世星核，彻底唤醒蔚蓝母星',
    };
    return fallbackLore[sceneId];
}
