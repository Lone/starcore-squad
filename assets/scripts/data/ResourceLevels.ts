import { getSceneForLevel, MAX_DOCK_SLOTS, PlayMode, SceneId } from './GameTypes';
import { getBossLargeArt, getLargeArtById, type LargeArtDef } from './LargeArtLibrary';
import { CAMPAIGN_LEVELS, getCampaignLevel, PixelArtLevelDef } from './PixelArtLibrary';

type PatternSource = PixelArtLevelDef | LargeArtDef;

export interface GeneratedCell {
    row: number;
    col: number;
    colorId: number;
    colorHex: string;
    hp: number; // 1 = 普通晶核, 2 = 冰封晶核（需搬 2 次）
    maxHp: number;
    state: 'present' | 'claimed' | 'removed';
    claimedCount: number; // 已被在途机器人预约的搬运次数
}

export interface GeneratedQueueItem {
    colorId: number;
    colorHex: string;
    capacity: number;
    mystery: boolean; // 盲盒：后排隐藏颜色，到达第 1 排才揭晓
    linkId: number;   // >0 表示连体双机（相邻两列同 linkId 绑定，需双空槽同上阵）
}

export interface GeneratedStage {
    mode: PlayMode;
    sceneId: SceneId;
    levelOrWave: number;
    patternName: string;
    difficultyLabel: string;
    rows: number;
    cols: number;
    initialSlots: number; // 普通关 4 槽，困难关 5 槽
    maxSlots: number;     // 广告扩容上限 6 槽
    cells: GeneratedCell[];
    totalWork: number;    // 总搬运次数（含冰封晶核双倍）
    queues: GeneratedQueueItem[][];
}

interface StageTune {
    gridSize: number;
    initialSlots: number;
    minCap: number;
    maxCap: number;
    bgZones: number;
    burialStrength: number; // 0..1 反序埋藏与门神占位强度
    crossMergeProb: number; // 跨层合批制造半残占槽概率
    targetRandomWinMax: number; // 闭眼乱点胜率目标上限
    mysteryRatio: number;
    iceRatio: number;
    linkedPairs: number;
    difficultyLabel: string;
}

const VIVID_GEM_PALETTE = [
    '#F43F5E', // 珊瑚红
    '#F97316', // 琥珀橙
    '#FACC15', // 柠檬金
    '#84CC16', // 荧光嫩绿
    '#10B981', // 翡翠绿
    '#38BDF8', // 极光天蓝
    '#6366F1', // 星辰靛蓝
    '#D946EF', // 霓虹紫红
    '#F8FAFC', // 冰霜白
    '#F472B6', // 樱花粉（备选）
    '#2DD4BF', // 薄荷青（备选）
];

// 外围背景：低彩度冷暖明度阶梯（浅钛银 / 暖石墨灰），避免暗区融入深蓝棋盘底 #1C2E52（两区 RGB 距离 170）
const MIST_ZONE_PALETTE = [
    '#9AA6B8', // 浅钛银（外围浅区，L 65%，触发深色描边，与底板距离 202）
    '#4E4741', // 暖石墨灰（外围深区，L 28% > 底板 17.5%，暖灰与深蓝底冷暖分离，与浅区距离 170）
];

// 图案内部封闭背景（面罩/舷窗/孔洞）：独立色号、统一不劈色
const INNER_MIST_HEX = '#647286'; // 精钢蓝灰（内部封闭区，L 44%，与浅/深区距离 90/84）

function createRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbDist(a: [number, number, number], b: [number, number, number]): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function hexLuminance(hex: string): number {
    const [r, g, b] = hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function clampNum(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}

/**
 * 200 关平滑波浪递增曲线：
 * - 宏观进度 t ∈ [0, 1] 驱动网格规模、障碍密度、埋藏深度与连体数量持续上升
 * - 每 10 关一个节奏波浪（第 1 关缓冲，第 5 关小高峰，第 10 关守关高难）
 */
function getCampaignTune(levelNumber: number): StageTune {
    const lv = Math.max(1, Math.min(200, levelNumber));
    const t = (lv - 1) / 199;
    const pos = ((lv - 1) % 10) + 1; // 1..10
    const waveTable = [0, -0.07, -0.03, -0.01, 0.01, 0.04, 0.0, 0.02, 0.04, 0.06, 0.09];
    const wave = lv === 1 ? -0.05 : waveTable[pos];
    const isBoss = pos === 10;

    const gridSize = isBoss ? (lv % 20 === 0 ? 32 : 24) : lv <= 5 ? 12 : lv <= 12 ? 14 : lv <= 45 ? 16 : 18;
    const initialSlots = isBoss ? 5 : gridSize < 16 ? 3 : gridSize === 16 ? 4 : 5;

    const baseMinCap = Math.round(5 + 2 * t + (isBoss ? -1 : 0));
    const baseMaxCap = Math.round(12 + 12 * t + (isBoss ? -2 : pos === 1 ? 2 : 0));
    const minCap = clampNum(baseMinCap, 4, 9);
    const maxCap = clampNum(baseMaxCap, minCap + 6, 26);

    const mysteryRatio = isBoss
        ? 0.20
        : lv <= 2
            ? 0
            : Number(clampNum(0.10 + 0.26 * t + wave * 0.45, 0.08, 0.38).toFixed(2));
    const iceRatio = isBoss
        ? 0.12
        : lv <= 5
            ? 0
            : Number(clampNum(0.05 + 0.15 * t + wave * 0.35, 0.04, 0.22).toFixed(2));

    let linkedPairs = 0;
    if (isBoss) {
        linkedPairs = 2;
    } else if (lv >= 15) {
        if (lv <= 45) {
            linkedPairs = 1;
        } else if (lv <= 110) {
            linkedPairs = 2;
        } else {
            linkedPairs = 3;
        }
    }

    const burialStrength = isBoss
        ? 0.90
        : lv <= 2
            ? 0.58
            : Number(clampNum(0.76 + 0.19 * t + wave * 0.35, 0.68, 0.96).toFixed(2));
    const crossMergeProb = isBoss
        ? 0.60
        : Number(clampNum(0.32 + 0.38 * t + wave * 0.40, 0.28, 0.74).toFixed(2));

    let targetRandomWinMax = 0.05;
    if (isBoss) targetRandomWinMax = 0.03;
    else if (lv <= 2) targetRandomWinMax = 0.55;
    else if (lv <= 5) targetRandomWinMax = 0.28;
    else if (lv <= 10) targetRandomWinMax = 0.14;
    else if (pos === 1) targetRandomWinMax = 0.12;

    const tier =
        lv <= 20
            ? '星矿'
            : lv <= 40
                ? '星环'
                : lv <= 80
                    ? '深空要塞'
                    : lv <= 140
                        ? '星海远征'
                        : '奇点终局';
    const difficultyLabel = isBoss ? `${tier} ${gridSize}×${gridSize} · 守关` : `${tier} ${gridSize}×${gridSize}`;

    return {
        gridSize,
        initialSlots,
        minCap,
        maxCap,
        bgZones: 2,
        burialStrength,
        crossMergeProb,
        targetRandomWinMax,
        mysteryRatio,
        iceRatio,
        linkedPairs,
        difficultyLabel,
    };
}

export interface CampaignLevelSpec {
    level: number;
    gridSize: number;
    initialSlots: number;
    mysteryRatio: number;
    iceRatio: number;
    linkedPairs: number;
    difficultyLabel: string;
    isBoss: boolean;
}

/**
 * 轻量只读获取主线关卡规格参数（供选关信息弹窗预览，无生成开销）
 */
export function getCampaignLevelSpec(levelNumber: number): CampaignLevelSpec {
    const lv = Math.max(1, Math.min(200, Math.floor(levelNumber || 1)));
    const tune = getCampaignTune(lv);
    return {
        level: lv,
        gridSize: tune.gridSize,
        initialSlots: tune.initialSlots,
        mysteryRatio: tune.mysteryRatio,
        iceRatio: tune.iceRatio,
        linkedPairs: tune.linkedPairs,
        difficultyLabel: tune.difficultyLabel,
        isBoss: lv % 10 === 0,
    };
}

function getEndlessTune(wave: number): StageTune {
    const high = wave >= 3;
    return {
        gridSize: high ? 18 : 16,
        initialSlots: high ? 4 : 4,
        minCap: 6,
        maxCap: 24,
        bgZones: 2,
        burialStrength: 0.95,
        crossMergeProb: 0.70,
        targetRandomWinMax: 0.05,
        mysteryRatio: 0.35,
        iceRatio: 0.18,
        linkedPairs: high ? 3 : 2,
        difficultyLabel: high ? '裂隙 18×18' : '无尽 16×16',
    };
}

/**
 * 清洗前景颜色：剔除过暗/撞色，将其贴合到最近且色差充足的高亮宝石色盘中，
 * 确保任意关卡无发黑、无难以区分的相近色。
 */
function sanitizePaletteColors(
    rawHexes: string[],
    bgCid: number,
    reservedHexes: string[] = []
): string[] {
    const result = rawHexes.slice();
    const acceptedRgbs: Array<[number, number, number]> = reservedHexes.map(hexToRgb);

    for (let i = 0; i < rawHexes.length; i++) {
        if (i === bgCid) continue;
        const raw = rawHexes[i];
        const rawRgb = hexToRgb(raw);
        const isBright = hexLuminance(raw) >= 0.38;
        const farEnough = acceptedRgbs.every((prev) => rgbDist(rawRgb, prev) >= 72);

        if (isBright && farEnough) {
            result[i] = raw;
            acceptedRgbs.push(rawRgb);
            continue;
        }

        // 优先在色差 >= 72 的候选色中挑选最接近原色相的高亮色
        let bestHex = '';
        let bestHueDist = Infinity;
        for (const cand of VIVID_GEM_PALETTE) {
            const cRgb = hexToRgb(cand);
            if (!acceptedRgbs.every((prev) => rgbDist(cRgb, prev) >= 72)) continue;
            const d = rgbDist(cRgb, rawRgb);
            if (d < bestHueDist) {
                bestHueDist = d;
                bestHex = cand;
            }
        }

        // 若全部候选色均无法满足 72 距离，则选择与已用色最小距离最大的色
        if (!bestHex) {
            let bestMinDist = -1;
            for (const cand of VIVID_GEM_PALETTE) {
                const cRgb = hexToRgb(cand);
                const minDist =
                    acceptedRgbs.length === 0
                        ? Infinity
                        : Math.min(...acceptedRgbs.map((prev) => rgbDist(cRgb, prev)));
                if (minDist > bestMinDist) {
                    bestMinDist = minDist;
                    bestHex = cand;
                }
            }
        }

        const picked = bestHex || VIVID_GEM_PALETTE[i % VIVID_GEM_PALETTE.length];
        result[i] = picked;
        acceptedRgbs.push(hexToRgb(picked));
    }

    return result;
}

/**
 * 从低彩度冷雾色池挑选外围背景分区色，与全部前景亮色保持 >= 72 色差。
 * 两档雾灰之间 RGB 距离 85，靠明度分层而非色相分层，避免队列圆点/装甲混淆。
 */
function pickDistinctZoneColors(fgHexes: string[], count: number): string[] {
    const fgRgbs = fgHexes.map(hexToRgb);
    const ranked = MIST_ZONE_PALETTE.map((hex) => {
        const rgb = hexToRgb(hex);
        const dFg = fgRgbs.length === 0 ? 999 : Math.min(...fgRgbs.map((fg) => rgbDist(rgb, fg)));
        return { hex, dFg };
    }).sort((a, b) => b.dFg - a.dFg);

    const picked = ranked.filter((item) => item.dFg >= 72).map((item) => item.hex);
    // 兜底：前景色盘极端饱和时仍按与前景最小距离从大到小取足 count
    for (const item of ranked) {
        if (picked.length >= count) break;
        if (!picked.includes(item.hex)) picked.push(item.hex);
    }
    return picked.slice(0, count);
}

/** 4 向 BFS 洪泛：仅标记与棋盘四边界连通的主导背景字符区域 */
function computeOuterBgMask(gridColorIds: number[][], size: number, bgCid: number): Uint8Array {
    const mask = new Uint8Array(size * size);
    const queue = new Int32Array(size * size);
    let head = 0;
    let tail = 0;
    const push = (r: number, c: number): void => {
        const idx = r * size + c;
        if (mask[idx] || gridColorIds[r][c] !== bgCid) return;
        mask[idx] = 1;
        queue[tail++] = idx;
    };
    for (let c = 0; c < size; c++) {
        push(0, c);
        push(size - 1, c);
    }
    for (let r = 0; r < size; r++) {
        push(r, 0);
        push(r, size - 1);
    }
    while (head < tail) {
        const cur = queue[head++];
        const r = Math.floor(cur / size);
        const c = cur - r * size;
        if (r > 0) push(r - 1, c);
        if (r < size - 1) push(r + 1, c);
        if (c > 0) push(r, c - 1);
        if (c < size - 1) push(r, c + 1);
    }
    return mask;
}

function resolveStageStyle(
    mode: PlayMode,
    levelOrWave: number,
    targetSize: number
): 'gem' | 'illustration' {
    if (targetSize >= 24) {
        if (mode === 'endless') return 'illustration';
        if (mode === 'campaign' && levelOrWave > 0 && levelOrWave % 10 === 0) return 'illustration';
    }
    return 'gem';
}

function resolveCampaignPattern(levelNumber: number, targetSize: number): {
    pattern: PatternSource;
    style: 'gem' | 'illustration';
} {
    const style = resolveStageStyle('campaign', levelNumber, targetSize);
    if (style === 'illustration') {
        return { pattern: getBossLargeArt(levelNumber), style };
    }
    return { pattern: getCampaignLevel(levelNumber), style };
}

/**
 * 插画版洗色：保留原画色盘与描边，不做亮度下限提升、不替换宝石色、不注入雾灰；
 * 仅将色差 < 40 的极近色对由小并大，避免视觉糊成一团。
 */
function sanitizeIllustrationPalette(
    rawHexes: string[],
    gridColorIds: number[][]
): { paletteHex: string[]; gridColorIds: number[][] } {
    const counts = new Array<number>(rawHexes.length).fill(0);
    for (const row of gridColorIds) {
        for (const cid of row) {
            if (cid >= 0 && cid < counts.length) counts[cid] += 1;
        }
    }

    const parent = rawHexes.map((_, i) => i);
    const find = (x: number): number => {
        while (parent[x] !== x) {
            parent[x] = parent[parent[x]];
            x = parent[x];
        }
        return x;
    };

    const rgbs = rawHexes.map(hexToRgb);
    for (let i = 0; i < rawHexes.length; i++) {
        for (let j = i + 1; j < rawHexes.length; j++) {
            const ri = find(i);
            const rj = find(j);
            if (ri === rj) continue;
            if (rgbDist(rgbs[ri], rgbs[rj]) < 40) {
                if (counts[ri] >= counts[rj]) {
                    parent[rj] = ri;
                    counts[ri] += counts[rj];
                } else {
                    parent[ri] = rj;
                    counts[rj] += counts[ri];
                }
            }
        }
    }

    const rootToCompact = new Map<number, number>();
    const paletteHex: string[] = [];
    const outGrid = gridColorIds.map((row) =>
        row.map((cid) => {
            const root = find(cid);
            let mapped = rootToCompact.get(root);
            if (mapped === undefined) {
                mapped = paletteHex.length;
                rootToCompact.set(root, mapped);
                paletteHex.push(rawHexes[root]);
            }
            return mapped;
        })
    );
    return { paletteHex, gridColorIds: outGrid };
}

/**
 * 收窄版图底饱和度分层：采样至目标行列，洪泛识别外围连通背景并分成 2 档低彩度冷雾色；
 * 图案内部封闭背景（面罩/舷窗/孔洞）独立色号、统一不劈色；前景保持高亮宝石色盘。
 * 大幅面插画版（>=24 且提供 gridLarge）走 illustration 管线：保留原画全色盘与描边，跳过雾灰注入。
 */
function findDominantPerimeterColorId(gridColorIds: number[][], size: number): { bgCid: number; totalBg: number } {
    const perimCount = new Map<number, number>();
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (r === 0 || r === size - 1 || c === 0 || c === size - 1) {
                const cid = gridColorIds[r][c];
                perimCount.set(cid, (perimCount.get(cid) || 0) + 1);
            }
        }
    }
    let bgCid = -1;
    let maxPerim = -1;
    perimCount.forEach((cnt, cid) => {
        if (cnt > maxPerim) {
            maxPerim = cnt;
            bgCid = cid;
        }
    });
    let totalBg = 0;
    if (bgCid >= 0) {
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (gridColorIds[r][c] === bgCid) totalBg += 1;
            }
        }
    }
    return { bgCid, totalBg };
}

function samplePatternWithZones(
    pattern: PatternSource,
    targetSize: number,
    bgZones: number,
    style: 'gem' | 'illustration' = 'gem'
): {
    rows: number;
    cols: number;
    paletteHex: string[];
    gridColorIds: number[][];
    style: 'gem' | 'illustration';
    outerBgMask?: Uint8Array;
} {
    const grid = pattern.grid;
    const srcRows = grid.length;
    const srcCols = grid[0].length;
    const charToId = new Map<string, number>();
    const paletteHex: string[] = [];

    const gridColorIds: number[][] = [];
    for (let r = 0; r < targetSize; r++) {
        const sr = Math.min(srcRows - 1, Math.floor((r * srcRows) / targetSize));
        const rowArr: number[] = [];
        for (let c = 0; c < targetSize; c++) {
            const sc = Math.min(srcCols - 1, Math.floor((c * srcCols) / targetSize));
            const ch = grid[sr][sc];
            let cid = charToId.get(ch);
            if (cid === undefined) {
                cid = paletteHex.length;
                charToId.set(ch, cid);
                paletteHex.push(pattern.palette[ch] || '#38BDF8');
            }
            rowArr.push(cid);
        }
        gridColorIds.push(rowArr);
    }

    if (style === 'illustration') {
        const cleaned = sanitizeIllustrationPalette(paletteHex, gridColorIds);
        return {
            rows: targetSize,
            cols: targetSize,
            paletteHex: cleaned.paletteHex,
            gridColorIds: cleaned.gridColorIds,
            style,
        };
    }

    let finalPalette = sanitizePaletteColors(paletteHex, -1);

    if (bgZones >= 2) {
        // 统计外圈主导背景色
        const { bgCid, totalBg } = findDominantPerimeterColorId(gridColorIds, targetSize);

        if (bgCid >= 0 && totalBg / (targetSize * targetSize) >= 0.20) {
            const fgHexes = finalPalette.filter((_, idx) => idx !== bgCid);
            const mistZoneColors = pickDistinctZoneColors(fgHexes, bgZones);
            // 将背景雾灰纳入前景清洗距离校验，防止冰白等前景亮色与雾灰接近
            finalPalette = sanitizePaletteColors(paletteHex, bgCid, [...mistZoneColors, INNER_MIST_HEX]);
            const outerBgMask = computeOuterBgMask(gridColorIds, targetSize, bgCid);

            // 内部封闭背景：独立新增色号，禁止与外围分区共用 bgCid
            let innerCid = -1;
            for (let r = 0; r < targetSize; r++) {
                for (let c = 0; c < targetSize; c++) {
                    if (gridColorIds[r][c] !== bgCid || outerBgMask[r * targetSize + c] === 1) continue;
                    if (innerCid < 0) {
                        innerCid = finalPalette.length;
                        finalPalette.push(INNER_MIST_HEX);
                    }
                    gridColorIds[r][c] = innerCid;
                }
            }

            // 外围连通背景：2 区阶梯斜向分层，各自独立色号；finalPalette[bgCid] 不再被覆写
            const zoneIds: number[] = [];
            for (const hex of mistZoneColors) {
                zoneIds.push(finalPalette.length);
                finalPalette.push(hex);
            }
            const mid = targetSize / 2;
            for (let r = 0; r < targetSize; r++) {
                for (let c = 0; c < targetSize; c++) {
                    if (outerBgMask[r * targetSize + c] !== 1 || gridColorIds[r][c] !== bgCid) continue;
                    const shift = r % 2 === 0 ? 0.5 : -0.5;
                    const zoneIdx = c + shift < mid ? 0 : 1;
                    gridColorIds[r][c] = zoneIds[Math.min(zoneIdx, zoneIds.length - 1)];
                }
            }
        }
    }

    return { rows: targetSize, cols: targetSize, paletteHex: finalPalette, gridColorIds, style: 'gem' };
}

function computeReachableEmptyFlat(hp: Uint8Array, rows: number, cols: number): Uint8Array {
    const total = rows * cols;
    const reach = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    const lastRowBase = (rows - 1) * cols;
    for (let c = 0; c < cols; c++) {
        const idx = lastRowBase + c;
        if (hp[idx] <= 0) {
            reach[idx] = 1;
            queue[tail++] = idx;
        }
    }
    while (head < tail) {
        const cur = queue[head++];
        const r = Math.floor(cur / cols);
        const c = cur - r * cols;
        if (r > 0) {
            const ni = cur - cols;
            if (!reach[ni] && hp[ni] <= 0) {
                reach[ni] = 1;
                queue[tail++] = ni;
            }
        }
        if (r < rows - 1) {
            const ni = cur + cols;
            if (!reach[ni] && hp[ni] <= 0) {
                reach[ni] = 1;
                queue[tail++] = ni;
            }
        }
        if (c > 0) {
            const ni = cur - 1;
            if (!reach[ni] && hp[ni] <= 0) {
                reach[ni] = 1;
                queue[tail++] = ni;
            }
        }
        if (c < cols - 1) {
            const ni = cur + 1;
            if (!reach[ni] && hp[ni] <= 0) {
                reach[ni] = 1;
                queue[tail++] = ni;
            }
        }
    }
    return reach;
}

function expandReachableFrom(
    hp: Uint8Array,
    reach: Uint8Array,
    rows: number,
    cols: number,
    r: number,
    c: number
): void {
    const startIdx = r * cols + c;
    if (reach[startIdx] || hp[startIdx] > 0) return;
    let touches = r === rows - 1;
    if (!touches && r > 0 && reach[startIdx - cols]) touches = true;
    if (!touches && r < rows - 1 && reach[startIdx + cols]) touches = true;
    if (!touches && c > 0 && reach[startIdx - 1]) touches = true;
    if (!touches && c < cols - 1 && reach[startIdx + 1]) touches = true;
    if (!touches) return;

    const queue: number[] = [startIdx];
    reach[startIdx] = 1;
    for (let head = 0; head < queue.length; head++) {
        const cur = queue[head];
        const cr = Math.floor(cur / cols);
        const cc = cur - cr * cols;
        if (cr > 0) {
            const ni = cur - cols;
            if (!reach[ni] && hp[ni] <= 0) {
                reach[ni] = 1;
                queue.push(ni);
            }
        }
        if (cr < rows - 1) {
            const ni = cur + cols;
            if (!reach[ni] && hp[ni] <= 0) {
                reach[ni] = 1;
                queue.push(ni);
            }
        }
        if (cc > 0) {
            const ni = cur - 1;
            if (!reach[ni] && hp[ni] <= 0) {
                reach[ni] = 1;
                queue.push(ni);
            }
        }
        if (cc < cols - 1) {
            const ni = cur + 1;
            if (!reach[ni] && hp[ni] <= 0) {
                reach[ni] = 1;
                queue.push(ni);
            }
        }
    }
}

function isExposedFromBottom(
    hp: Uint8Array,
    reach: Uint8Array,
    rows: number,
    cols: number,
    r: number,
    c: number
): boolean {
    const idx = r * cols + c;
    if (hp[idx] <= 0) return false;
    if (r === rows - 1) return true;
    if (r > 0 && reach[idx - cols]) return true;
    if (r < rows - 1 && reach[idx + cols]) return true;
    if (c > 0 && reach[idx - 1]) return true;
    if (c < cols - 1 && reach[idx + 1]) return true;
    return false;
}

function computeInitialExposedCounts(
    rows: number,
    cols: number,
    cells: GeneratedCell[]
): Map<number, number> {
    const map = new Map<number, number>();
    const hpFlat = new Uint8Array(rows * cols);
    for (let i = 0; i < cells.length; i++) {
        hpFlat[i] = cells[i].hp;
    }
    const reach = computeReachableEmptyFlat(hpFlat, rows, cols);
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (!isExposedFromBottom(hpFlat, reach, rows, cols, r, c)) continue;
            const cid = cells[r * cols + c].colorId;
            map.set(cid, (map.get(cid) || 0) + 1);
        }
    }
    return map;
}

interface RawBatch {
    colorId: number;
    colorHex: string;
    capacity: number;
    rank: number;
}

/**
 * 逆向剥层生成批次 + 跨层同色合批，确保容量 100% 守恒且具备“半残占槽”博弈
 */
function buildPeelBatches(
    rows: number,
    cols: number,
    gridRef: GeneratedCell[][],
    paletteHex: string[],
    totalWork: number,
    tune: StageTune,
    rng: () => number
): RawBatch[] {
    const simHpFlat = new Uint8Array(rows * cols);
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            simHpFlat[r * cols + c] = gridRef[r][c].hp;
        }
    }
    const reach = computeReachableEmptyFlat(simHpFlat, rows, cols);

    const raw: Array<{ colorId: number; colorHex: string; capacity: number }> = [];
    let simRemaining = totalWork;

    while (simRemaining > 0) {
        const exposedByColor = new Map<number, number>();
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (!isExposedFromBottom(simHpFlat, reach, rows, cols, r, c)) continue;
                const cid = gridRef[r][c].colorId;
                exposedByColor.set(cid, (exposedByColor.get(cid) || 0) + 1);
            }
        }

        const availColors = Array.from(exposedByColor.keys());
        if (availColors.length === 0) break;

        availColors.sort((a, b) => (exposedByColor.get(b) || 0) - (exposedByColor.get(a) || 0));
        // 降低永远选最大暴露色的倾向，增加颜色切换层次
        const pickIdx = rng() < 0.48 ? 0 : Math.floor(rng() * Math.min(4, availColors.length));
        const chosenColor = availColors[pickIdx];

        const targetCap = tune.minCap + Math.floor(rng() * (tune.maxCap - tune.minCap + 1));
        let eaten = 0;

        while (eaten < targetCap && simRemaining > 0) {
            let picked: { r: number; c: number } | null = null;
            for (let r = rows - 1; r >= 0 && !picked; r--) {
                for (let c = 0; c < cols; c++) {
                    if (
                        gridRef[r][c].colorId === chosenColor &&
                        isExposedFromBottom(simHpFlat, reach, rows, cols, r, c)
                    ) {
                        picked = { r, c };
                        break;
                    }
                }
            }
            if (!picked) break;
            const pIdx = picked.r * cols + picked.c;
            simHpFlat[pIdx] -= 1;
            if (simHpFlat[pIdx] <= 0) {
                expandReachableFrom(simHpFlat, reach, rows, cols, picked.r, picked.c);
            }
            eaten += 1;
            simRemaining -= 1;
        }

        if (eaten > 0) {
            raw.push({
                colorId: chosenColor,
                colorHex: paletteHex[chosenColor],
                capacity: eaten,
            });
        }
    }

    // 合并相邻同色过小编队
    const merged: Array<{ colorId: number; colorHex: string; capacity: number }> = [];
    for (const b of raw) {
        const last = merged[merged.length - 1];
        if (last && last.colorId === b.colorId && last.capacity + b.capacity <= tune.maxCap) {
            last.capacity += b.capacity;
        } else {
            merged.push({ ...b });
        }
    }

    // 跨层合批：将部分相隔不远的同色批次提前合并，制造“当下吃不完会半残占槽”的抉择
    if (tune.crossMergeProb > 0) {
        for (let i = 0; i < merged.length; i++) {
            if (rng() > tune.crossMergeProb) continue;
            for (let j = i + 2; j < Math.min(merged.length, i + 7); j++) {
                if (
                    merged[j].colorId === merged[i].colorId &&
                    merged[i].capacity + merged[j].capacity <= tune.maxCap
                ) {
                    merged[i].capacity += merged[j].capacity;
                    merged.splice(j, 1);
                    break;
                }
            }
        }
    }

    return merged.map((b, rank) => ({ ...b, rank }));
}

/**
 * 反序埋藏 + 门神占位队列排布：
 * - 第 1 排刻意混入 2~3 台“深层门神/半残陷阱”，把急需解锁外圈的机甲埋在第 2~3 排
 * - 强迫玩家规划挖掘顺序与槽位腾挪
 */
function buildBuriedQueues(
    batches: RawBatch[],
    initialExposed: Map<number, number>,
    tune: StageTune,
    rng: () => number,
    queueColumns = 4
): GeneratedQueueItem[][] {
    const queues: GeneratedQueueItem[][] = Array.from({ length: queueColumns }, () => []);
    const pool = batches.map((b) => ({ ...b }));
    const isBlocker = (b: RawBatch): boolean => {
        const exp = initialExposed.get(b.colorId) || 0;
        return exp === 0 || b.capacity > exp;
    };

    // 第 1 排构造：仅放 1 台（高难）或 2 台（入门）可立刻清空的外圈机甲，其余放门神/半残陷阱
    const clearableNowCount = tune.burialStrength >= 0.72 ? 1 : 2;
    let placedClearable = 0;
    const row0: Array<RawBatch | null> = new Array(queueColumns).fill(null);

    for (let c = 0; c < queueColumns && pool.length > 0; c++) {
        if (placedClearable < clearableNowCount) {
            const idx = pool.findIndex((b) => !isBlocker(b) && b.rank <= 6);
            if (idx >= 0) {
                row0[c] = pool.splice(idx, 1)[0];
                placedClearable += 1;
                continue;
            }
        }
        // 优先挑 0 暴露的纯深层门神，其次挑高 rank 或半残陷阱
        let bestIdx = -1;
        const deepPoolEnd = Math.min(pool.length, Math.max(16, Math.floor(pool.length * 0.75)));
        for (let i = deepPoolEnd - 1; i >= 0; i--) {
            const exp = initialExposed.get(pool[i].colorId) || 0;
            if (exp === 0) {
                bestIdx = i;
                break;
            }
        }
        if (bestIdx < 0) {
            for (let i = deepPoolEnd - 1; i >= 0; i--) {
                if (isBlocker(pool[i])) {
                    bestIdx = i;
                    break;
                }
            }
        }
        if (bestIdx < 0) {
            bestIdx = Math.min(pool.length - 1, Math.floor(rng() * Math.min(pool.length, 10)));
        }
        row0[c] = pool.splice(bestIdx, 1)[0];
    }

    // 打乱第 1 排 4 列位置，避免门神永远固定在右侧
    for (let i = row0.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = row0[i];
        row0[i] = row0[j];
        row0[j] = tmp;
    }

    for (let c = 0; c < queueColumns; c++) {
        const item = row0[c];
        if (!item) continue;
        queues[c].push({
            colorId: item.colorId,
            colorHex: item.colorHex,
            capacity: item.capacity,
            mystery: false, // 第 1 排必须可见
            linkId: 0,
        });
    }

    // 后续层级：使用更宽的前瞻窗口深度反序错位，确保中后段也持续产生挖掘依赖
    const windowSize = tune.burialStrength >= 0.88 ? 20 : tune.burialStrength >= 0.72 ? 15 : 10;
    while (pool.length > 0) {
        const colOrder = [0, 1, 2, 3].sort((a, b) => queues[a].length - queues[b].length);
        const pickCol = rng() < 0.72 ? colOrder[0] : colOrder[Math.min(1, colOrder.length - 1)];
        const depth = queues[pickCol].length;

        const w = Math.min(pool.length, windowSize);
        let chosenIdx = 0;
        if (depth === 1 && rng() < tune.burialStrength) {
            // 第 2 排刻意混入深层门神与早期解锁机甲（制造“必须先挖两步才能开路”）
            chosenIdx = rng() < 0.45 ? 0 : Math.floor(rng() * w);
        } else if (rng() < tune.burialStrength) {
            // 偏向窗口中后段随机抽取，打散顺位
            chosenIdx = Math.min(pool.length - 1, Math.floor((0.25 + rng() * 0.75) * w));
        } else {
            chosenIdx = Math.floor(rng() * Math.min(w, 4));
        }
        const batch = pool.splice(chosenIdx, 1)[0];
        const isMystery = depth >= 1 && tune.mysteryRatio > 0 && rng() < tune.mysteryRatio;

        queues[pickCol].push({
            colorId: batch.colorId,
            colorHex: batch.colorHex,
            capacity: batch.capacity,
            mystery: isMystery,
            linkId: 0,
        });
    }

    // 复杂关卡（4槽起）在相邻两列绑定连体双机
    if (tune.linkedPairs > 0 && tune.initialSlots >= 4) {
        let nextLinkId = 1;
        for (let p = 0; p < tune.linkedPairs; p++) {
            const colA = p % (queueColumns - 1);
            const colB = colA + 1;
            const depth = 1 + Math.floor(p / (queueColumns - 1));
            if (
                queues[colA][depth] &&
                queues[colB][depth] &&
                queues[colA][depth].linkId === 0 &&
                queues[colB][depth].linkId === 0
            ) {
                queues[colA][depth].linkId = nextLinkId;
                queues[colB][depth].linkId = nextLinkId;
                queues[colA][depth].mystery = false;
                queues[colB][depth].mystery = false;
                nextLinkId += 1;
            }
        }
    }

    return queues;
}

function buildLightFallbackQueues(
    batches: RawBatch[],
    tune: StageTune,
    rng: () => number,
    queueColumns = 4
): GeneratedQueueItem[][] {
    const queues: GeneratedQueueItem[][] = Array.from({ length: queueColumns }, () => []);
    for (let i = 0; i < batches.length; i++) {
        const colOrder = [0, 1, 2, 3].sort((a, b) => queues[a].length - queues[b].length);
        const pickCol = rng() < 0.72 ? colOrder[0] : colOrder[Math.min(1, colOrder.length - 1)];
        const depth = queues[pickCol].length;
        const isMystery = depth >= 1 && tune.mysteryRatio > 0 && rng() < tune.mysteryRatio;
        queues[pickCol].push({
            colorId: batches[i].colorId,
            colorHex: batches[i].colorHex,
            capacity: batches[i].capacity,
            mystery: isMystery,
            linkId: 0,
        });
    }
    return queues;
}

// =========================================================================
// 快速策略求解器 & 闭眼乱点胜率评估器
// =========================================================================

interface SimDockBot {
    colorId: number;
    rem: number;
    linkId: number;
}

interface SimState {
    hp: Uint8Array;
    remWork: number;
    dock: SimDockBot[];
    qHeads: Int16Array;
    score: number;
}

function cleanupSimDock(dock: SimDockBot[]): void {
    const remove = new Set<number>();
    for (let i = 0; i < dock.length; i++) {
        const b = dock[i];
        if (b.rem > 0) continue;
        if (b.linkId > 0) {
            const partnerIdx = dock.findIndex((other, idx) => idx !== i && other.linkId === b.linkId);
            if (partnerIdx >= 0 && dock[partnerIdx].rem > 0) continue;
            if (partnerIdx >= 0) remove.add(partnerIdx);
        }
        remove.add(i);
    }
    if (remove.size === 0) return;
    const kept = dock.filter((_, idx) => !remove.has(idx));
    dock.length = 0;
    for (const k of kept) dock.push(k);
}

function drainSimState(
    st: SimState,
    rows: number,
    cols: number,
    cellColors: Uint8Array
): void {
    const hp = st.hp;
    const total = rows * cols;
    const reach = computeReachableEmptyFlat(hp, rows, cols);
    let progressed = true;
    while (progressed && st.dock.length > 0 && st.remWork > 0) {
        progressed = false;
        // 构建当前槽内需搬颜色集合
        const activeColors = new Map<number, SimDockBot>();
        for (const b of st.dock) {
            if (b.rem > 0 && !activeColors.has(b.colorId)) {
                activeColors.set(b.colorId, b);
            }
        }
        if (activeColors.size === 0) {
            cleanupSimDock(st.dock);
            break;
        }
        for (let idx = total - 1; idx >= 0; idx--) {
            if (hp[idx] <= 0) continue;
            const bot = activeColors.get(cellColors[idx]);
            if (!bot) continue;
            const r = Math.floor(idx / cols);
            const c = idx - r * cols;
            if (!isExposedFromBottom(hp, reach, rows, cols, r, c)) continue;
            hp[idx] -= 1;
            if (hp[idx] <= 0) {
                expandReachableFrom(hp, reach, rows, cols, r, c);
            }
            st.remWork -= 1;
            bot.rem -= 1;
            progressed = true;
            if (bot.rem <= 0) {
                activeColors.delete(bot.colorId);
                cleanupSimDock(st.dock);
                // 同色可能还有第二台在槽内
                const nextSame = st.dock.find((b) => b.rem > 0 && b.colorId === cellColors[idx]);
                if (nextSame) activeColors.set(nextSame.colorId, nextSame);
            }
        }
    }
}

function getValidMoves(
    queues: GeneratedQueueItem[][],
    qHeads: Int16Array,
    emptySlots: number
): Array<{ cols: number[] }> {
    const moves: Array<{ cols: number[] }> = [];
    const seenLinks = new Set<number>();
    for (let c = 0; c < queues.length; c++) {
        const hi = qHeads[c];
        if (hi >= queues[c].length) continue;
        const head = queues[c][hi];
        if (head.linkId > 0) {
            if (seenLinks.has(head.linkId)) continue;
            if (emptySlots < 2) continue;
            const pCol = queues.findIndex(
                (q, idx) => idx !== c && qHeads[idx] < q.length && q[qHeads[idx]].linkId === head.linkId
            );
            if (pCol >= 0) {
                seenLinks.add(head.linkId);
                moves.push({ cols: [c, pCol] });
            }
        } else if (emptySlots >= 1) {
            moves.push({ cols: [c] });
        }
    }
    return moves;
}

export function canSolveStage(
    rows: number,
    cols: number,
    cells: GeneratedCell[],
    queues: GeneratedQueueItem[][],
    initialSlots: number,
    maxExpanded = 320
): boolean {
    const total = rows * cols;
    const initHp = new Uint8Array(total);
    const cellColors = new Uint8Array(total);
    let totalWork = 0;
    for (let i = 0; i < total; i++) {
        initHp[i] = cells[i].hp;
        cellColors[i] = cells[i].colorId;
        totalWork += cells[i].hp;
    }

    const start: SimState = {
        hp: initHp,
        remWork: totalWork,
        dock: [],
        qHeads: new Int16Array(queues.length),
        score: 0,
    };

    const visited = new Set<string>();
    const frontier: SimState[] = [start];
    let expanded = 0;

    while (frontier.length > 0 && expanded < maxExpanded) {
        frontier.sort((a, b) => b.score - a.score);
        const cur = frontier.shift()!;
        expanded += 1;

        if (cur.remWork === 0) return true;

        const key =
            `${cur.qHeads[0]},${cur.qHeads[1]},${cur.qHeads[2]},${cur.qHeads[3]}|` +
            cur.dock.map((d) => `${d.colorId}:${d.rem}`).sort().join(',');
        if (visited.has(key)) continue;
        visited.add(key);

        const emptySlots = initialSlots - cur.dock.length;
        const moves = getValidMoves(queues, cur.qHeads, emptySlots);
        for (const mv of moves) {
            const nextHp = new Uint8Array(cur.hp);
            const nextDock = cur.dock.map((d) => ({ ...d }));
            const nextHeads = new Int16Array(cur.qHeads);
            const beforeWork = cur.remWork;

            for (const colIdx of mv.cols) {
                const it = queues[colIdx][nextHeads[colIdx]];
                nextHeads[colIdx] += 1;
                nextDock.push({ colorId: it.colorId, rem: it.capacity, linkId: it.linkId });
            }

            const nxt: SimState = {
                hp: nextHp,
                remWork: beforeWork,
                dock: nextDock,
                qHeads: nextHeads,
                score: 0,
            };
            drainSimState(nxt, rows, cols, cellColors);
            if (nxt.remWork === 0) return true;

            const emptyAfter = initialSlots - nxt.dock.length;
            const cleared = beforeWork - nxt.remWork;
            // 优先保留空槽更多、进度更远的状态
            nxt.score = (totalWork - nxt.remWork) * 3 + emptyAfter * 45 + (cleared > 0 ? 18 : -10);
            frontier.push(nxt);
        }

        if (frontier.length > 160) {
            frontier.sort((a, b) => b.score - a.score);
            frontier.length = 160;
        }
    }
    return false;
}

export function estimateRandomWinRate(
    rows: number,
    cols: number,
    cells: GeneratedCell[],
    queues: GeneratedQueueItem[][],
    initialSlots: number,
    trials: number,
    rng: () => number
): number {
    const total = rows * cols;
    const baseHp = new Uint8Array(total);
    const cellColors = new Uint8Array(total);
    let totalWork = 0;
    for (let i = 0; i < total; i++) {
        baseHp[i] = cells[i].hp;
        cellColors[i] = cells[i].colorId;
        totalWork += cells[i].hp;
    }

    let wins = 0;
    for (let t = 0; t < trials; t++) {
        const st: SimState = {
            hp: new Uint8Array(baseHp),
            remWork: totalWork,
            dock: [],
            qHeads: new Int16Array(queues.length),
            score: 0,
        };
        let guard = 0;
        while (st.remWork > 0 && guard < 220) {
            guard += 1;
            const moves = getValidMoves(queues, st.qHeads, initialSlots - st.dock.length);
            if (moves.length === 0) break;
            const pick = moves[Math.floor(rng() * moves.length)];
            for (const colIdx of pick.cols) {
                const it = queues[colIdx][st.qHeads[colIdx]];
                st.qHeads[colIdx] += 1;
                st.dock.push({ colorId: it.colorId, rem: it.capacity, linkId: it.linkId });
            }
            drainSimState(st, rows, cols, cellColors);
        }
        if (st.remWork === 0) wins += 1;
    }
    return wins / Math.max(1, trials);
}

export interface StageBuildStepper {
    step(budgetMs?: number): boolean;
    isDone(): boolean;
    getResult(): GeneratedStage;
}

export interface StagedGenerationHandle {
    cached: GeneratedStage | null;
    cacheKey: string;
    step(budgetMs?: number): boolean;
    finalize(): GeneratedStage;
}

function createStageBuildStepper(
    mode: PlayMode,
    sceneId: SceneId,
    levelOrWave: number,
    pattern: PatternSource,
    tune: StageTune,
    seedOffset = 0,
    style: 'gem' | 'illustration' = 'gem'
): StageBuildStepper {
    const baseSeed =
        mode === 'campaign'
            ? seedOffset > 0
                ? ((levelOrWave * 2654435761) + (seedOffset * 1597334677)) >>> 0
                : (levelOrWave * 2654435761) >>> 0
            : (((levelOrWave + 999) * 1597334677) ^ (seedOffset * 2654435761)) >>> 0;
    const rng = createRng(baseSeed);

    const { rows, cols, paletteHex, gridColorIds } = samplePatternWithZones(
        pattern,
        tune.gridSize,
        tune.bgZones,
        style
    );

    const cells: GeneratedCell[] = [];
    const gridRef: GeneratedCell[][] = [];
    let totalWork = 0;

    for (let r = 0; r < rows; r++) {
        const rowArr: GeneratedCell[] = [];
        for (let c = 0; c < cols; c++) {
            const cid = gridColorIds[r][c];
            const isInner = r >= 2 && r <= rows - 3 && c >= 2 && c <= cols - 3;
            const isIce = isInner && tune.iceRatio > 0 && rng() < tune.iceRatio;
            const hp = isIce ? 2 : 1;
            totalWork += hp;
            const cell: GeneratedCell = {
                row: r,
                col: c,
                colorId: cid,
                colorHex: paletteHex[cid],
                hp,
                maxHp: hp,
                state: 'present',
                claimedCount: 0,
            };
            cells.push(cell);
            rowArr.push(cell);
        }
        gridRef.push(rowArr);
    }

    const batches = buildPeelBatches(rows, cols, gridRef, paletteHex, totalWork, tune, rng);
    const initialExposed = computeInitialExposedCounts(rows, cols, cells);

    const isLarge = rows >= 24 || cols >= 24;
    const maxSolveSteps = isLarge ? 260 : 450;
    const schedule: Array<[number, number]> = isLarge
        ? [
              [1.0, 12],
              [0.65, 8],
          ]
        : [
              [1.0, 18],
              [0.65, 12],
          ];

    let phaseIdx = 0;
    let attemptIdx = 0;
    let bestQueues: GeneratedQueueItem[][] | null = null;
    let bestWinRate = 2;
    let done = false;
    let resultStage: GeneratedStage | null = null;

    const finishBuild = (): GeneratedStage => {
        if (!bestQueues) {
            bestQueues = buildLightFallbackQueues(batches, tune, rng, 4);
        }
        return {
            mode,
            sceneId,
            levelOrWave,
            patternName: pattern.name,
            difficultyLabel: tune.difficultyLabel,
            rows,
            cols,
            initialSlots: tune.initialSlots,
            maxSlots: MAX_DOCK_SLOTS,
            cells,
            totalWork,
            queues: bestQueues,
        };
    };

    const runOneAttempt = (): void => {
        if (done) return;
        while (phaseIdx < schedule.length && attemptIdx >= schedule[phaseIdx][1]) {
            phaseIdx += 1;
            attemptIdx = 0;
        }
        if (phaseIdx >= schedule.length) {
            done = true;
            resultStage = finishBuild();
            return;
        }

        const [strengthScale] = schedule[phaseIdx];
        const effTune: StageTune =
            strengthScale === 1.0
                ? tune
                : { ...tune, burialStrength: Math.max(0.42, tune.burialStrength * strengthScale) };
        const attemptRng = createRng(
            (baseSeed + attemptIdx * 1013904223 + Math.round(strengthScale * 97)) >>> 0
        );
        attemptIdx += 1;

        const candQueues = buildBuriedQueues(batches, initialExposed, effTune, attemptRng, 4);
        if (canSolveStage(rows, cols, cells, candQueues, tune.initialSlots, maxSolveSteps)) {
            const winRate = estimateRandomWinRate(
                rows,
                cols,
                cells,
                candQueues,
                tune.initialSlots,
                16,
                attemptRng
            );
            if (winRate < bestWinRate) {
                bestWinRate = winRate;
                bestQueues = candQueues;
            }
            if (winRate <= tune.targetRandomWinMax) {
                bestQueues = candQueues;
                done = true;
                resultStage = finishBuild();
                return;
            }
        }

        if (attemptIdx >= schedule[phaseIdx][1]) {
            phaseIdx += 1;
            attemptIdx = 0;
            if (phaseIdx >= schedule.length) {
                done = true;
                resultStage = finishBuild();
            }
        }
    };

    return {
        step(budgetMs = 8): boolean {
            if (done) return true;
            const start = Date.now();
            do {
                runOneAttempt();
                if (done) return true;
            } while (Date.now() - start < budgetMs);
            return done;
        },
        isDone(): boolean {
            return done;
        },
        getResult(): GeneratedStage {
            if (!done) {
                while (!done) runOneAttempt();
            }
            return resultStage!;
        },
    };
}

function buildStage(
    mode: PlayMode,
    sceneId: SceneId,
    levelOrWave: number,
    pattern: PatternSource,
    tune: StageTune,
    seedOffset = 0,
    style: 'gem' | 'illustration' = 'gem'
): GeneratedStage {
    const stepper = createStageBuildStepper(mode, sceneId, levelOrWave, pattern, tune, seedOffset, style);
    return stepper.getResult();
}

const STAGE_CACHE_MAX = 12;
const stageTemplateCache = new Map<string, GeneratedStage>();

function cloneGeneratedStage(src: GeneratedStage): GeneratedStage {
    return {
        ...src,
        cells: src.cells.map((c) => ({ ...c })),
        queues: src.queues.map((col) => col.map((it) => ({ ...it }))),
    };
}

function getCachedStage(key: string): GeneratedStage | null {
    const hit = stageTemplateCache.get(key);
    if (!hit) return null;
    // LRU 刷新至队尾
    stageTemplateCache.delete(key);
    stageTemplateCache.set(key, hit);
    return cloneGeneratedStage(hit);
}

function setCachedStage(key: string, stage: GeneratedStage): GeneratedStage {
    if (stageTemplateCache.has(key)) {
        stageTemplateCache.delete(key);
    } else if (stageTemplateCache.size >= STAGE_CACHE_MAX) {
        const oldestKey = stageTemplateCache.keys().next().value;
        if (oldestKey !== undefined) stageTemplateCache.delete(oldestKey);
    }
    stageTemplateCache.set(key, cloneGeneratedStage(stage));
    return cloneGeneratedStage(stage);
}

function buildCampaignCacheKey(
    levelNumber: number,
    seedOffset: number,
    style: 'gem' | 'illustration',
    gridSize: number
): string {
    return `campaign:${levelNumber}:${seedOffset}:${style}:${gridSize}x${gridSize}`;
}

function buildEndlessNodeCacheKey(
    cfg: EndlessNodeStageConfig,
    style: 'gem' | 'illustration'
): string {
    return `endless:${cfg.nodeId}:${cfg.patternLevel}:${cfg.seed}:${cfg.gridSize}:${cfg.initialSlots}:${cfg.mysteryRatio}:${cfg.iceRatio}:${cfg.linkedPairs}:${style}`;
}

export function clearStageCacheForTest(): void {
    stageTemplateCache.clear();
}

export function prewarmCampaignStage(levelNumber: number, seedOffset = 0): void {
    const tune = getCampaignTune(levelNumber);
    const { style } = resolveCampaignPattern(levelNumber, tune.gridSize);
    const key = buildCampaignCacheKey(levelNumber, seedOffset, style, tune.gridSize);
    if (stageTemplateCache.has(key)) return;
    generateCampaignStage(levelNumber, seedOffset);
}

export function prewarmEndlessNodeStage(cfg: EndlessNodeStageConfig): void {
    const safeGridSize = Math.max(16, cfg.gridSize || 16);
    const style = resolveStageStyle('endless', cfg.slotIndex + 1, safeGridSize);
    const key = buildEndlessNodeCacheKey(cfg, style);
    if (stageTemplateCache.has(key)) return;
    generateEndlessNodeStage(cfg);
}

export function createCampaignStageStepper(levelNumber: number, seedOffset = 0): StagedGenerationHandle {
    const scene = getSceneForLevel(levelNumber);
    const tune = getCampaignTune(levelNumber);
    const { pattern, style } = resolveCampaignPattern(levelNumber, tune.gridSize);
    const key = buildCampaignCacheKey(levelNumber, seedOffset, style, tune.gridSize);
    const cached = getCachedStage(key);
    if (cached) {
        return {
            cached,
            cacheKey: key,
            step: () => true,
            finalize: () => cached,
        };
    }
    const stepper = createStageBuildStepper('campaign', scene.id, levelNumber, pattern, tune, seedOffset, style);
    return {
        cached: null,
        cacheKey: key,
        step: (budgetMs = 8) => stepper.step(budgetMs),
        finalize: () => setCachedStage(key, stepper.getResult()),
    };
}

export function generateCampaignStage(levelNumber: number, seedOffset = 0): GeneratedStage {
    const scene = getSceneForLevel(levelNumber);
    const tune = getCampaignTune(levelNumber);
    const { pattern, style } = resolveCampaignPattern(levelNumber, tune.gridSize);
    const key = buildCampaignCacheKey(levelNumber, seedOffset, style, tune.gridSize);
    const cached = getCachedStage(key);
    if (cached) return cached;
    return setCachedStage(key, buildStage('campaign', scene.id, levelNumber, pattern, tune, seedOffset, style));
}

export interface EndlessNodeStageConfig {
    nodeId: string;
    slotIndex: number;
    patternLevel: number;
    seed: number;
    tier: 'normal' | 'hard' | 'nightmare';
    gridSize: number;
    initialSlots: number;
    mysteryRatio: number;
    iceRatio: number;
    linkedPairs: number;
}

export function generateEndlessStage(wave: number): GeneratedStage {
    const seed = ((wave + 777) * 2246822519) >>> 0;
    const rng = createRng(seed);
    const pattern = CAMPAIGN_LEVELS[Math.floor(rng() * CAMPAIGN_LEVELS.length)];
    const tune = getEndlessTune(wave);
    return buildStage('endless', pattern.sceneId, wave, pattern, tune);
}

function resolveEndlessNodeParams(cfg: EndlessNodeStageConfig) {
    const safeGridSize = Math.max(16, cfg.gridSize || 16);
    const style = resolveStageStyle('endless', cfg.slotIndex + 1, safeGridSize);
    const patternId = Math.max(1, Math.floor(cfg.patternLevel || 1));
    const sceneId: SceneId = getSceneForLevel(((patternId - 1) % 200) + 1).id;
    const pattern: PatternSource =
        style === 'illustration'
            ? getLargeArtById(patternId)
            : getCampaignLevel(Math.min(200, patternId));
    const tierName = cfg.tier === 'nightmare' ? '深渊裂隙' : cfg.tier === 'hard' ? '困难裂隙' : '普通裂隙';
    const safeSlots = Math.max(3, Math.min(MAX_DOCK_SLOTS, cfg.initialSlots || 4));
    // 低槽位（<= 3 槽）强制关闭连体双机，防止开局即占满 2/3 槽位锁死
    const safeLinkedPairs = safeSlots <= 3 ? 0 : cfg.linkedPairs;
    const tune: StageTune = {
        gridSize: safeGridSize,
        initialSlots: safeSlots,
        minCap: 6,
        maxCap: cfg.tier === 'normal' ? 20 : 24,
        bgZones: 3,
        burialStrength: cfg.tier === 'normal' ? 0.85 : 0.94,
        crossMergeProb: cfg.tier === 'normal' ? 0.55 : 0.70,
        targetRandomWinMax: 0.05,
        mysteryRatio: cfg.mysteryRatio,
        iceRatio: cfg.iceRatio,
        linkedPairs: safeLinkedPairs,
        difficultyLabel: safeSlots <= 3 ? `${tierName} ${safeGridSize}×${safeGridSize} · 高危${safeSlots}槽` : `${tierName} ${safeGridSize}×${safeGridSize}`,
    };
    const seedOffset = Math.abs(Math.floor(cfg.seed || 0)) % 9973;
    const cacheKey = buildEndlessNodeCacheKey(cfg, style);
    return { pattern, sceneId, style, tune, seedOffset, cacheKey };
}

export function createEndlessNodeStageStepper(cfg: EndlessNodeStageConfig): StagedGenerationHandle {
    const { pattern, sceneId, style, tune, seedOffset, cacheKey } = resolveEndlessNodeParams(cfg);
    const cached = getCachedStage(cacheKey);
    if (cached) {
        return {
            cached,
            cacheKey,
            step: () => true,
            finalize: () => cached,
        };
    }
    const stepper = createStageBuildStepper('endless', sceneId, cfg.slotIndex + 1, pattern, tune, seedOffset, style);
    return {
        cached: null,
        cacheKey,
        step: (budgetMs = 8) => stepper.step(budgetMs),
        finalize: () => setCachedStage(cacheKey, stepper.getResult()),
    };
}

/**
 * 按无尽裂隙 5 关随机组的单个节点规格生成确定性且经求解器校验的关卡
 */
export function generateEndlessNodeStage(cfg: EndlessNodeStageConfig): GeneratedStage {
    const { pattern, sceneId, style, tune, seedOffset, cacheKey } = resolveEndlessNodeParams(cfg);
    const cached = getCachedStage(cacheKey);
    if (cached) return cached;
    return setCachedStage(cacheKey, buildStage('endless', sceneId, cfg.slotIndex + 1, pattern, tune, seedOffset, style));
}

export interface EventStageConfig {
    eventId: string;
    eventType: 'meteor_storm' | 'alien_blockade' | 'pirate_raid';
    eventTitle: string;
    sceneId: SceneId;
    attemptSeed?: number;
}

function hashEventSeed(str: string): number {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
}

function resolveEventStageParams(cfg: EventStageConfig) {
    const attempt = Math.max(0, Math.floor(cfg.attemptSeed || 0));
    const seedHash = hashEventSeed(`${cfg.eventId}:${cfg.eventType}:${attempt}`);
    const patternIdx = seedHash % CAMPAIGN_LEVELS.length;
    const pattern = CAMPAIGN_LEVELS[patternIdx];
    const seedOffset = (seedHash % 9973) + 1;
    const cacheKey = `event:${cfg.eventId}:${attempt}:${pattern.level}:16x16:6`;
    const tune: StageTune = {
        gridSize: 16,
        initialSlots: MAX_DOCK_SLOTS,
        minCap: 6,
        maxCap: 18,
        bgZones: 2,
        burialStrength: 0.80,
        crossMergeProb: 0.45,
        targetRandomWinMax: 0.08,
        mysteryRatio: 0.14,
        iceRatio: 0.08,
        linkedPairs: 1,
        difficultyLabel: '危机行动 16×16 · 6槽',
    };
    return { pattern, sceneId: cfg.sceneId, style: 'gem' as const, tune, seedOffset, cacheKey };
}

export function createEventStageStepper(cfg: EventStageConfig): StagedGenerationHandle {
    const { pattern, sceneId, style, tune, seedOffset, cacheKey } = resolveEventStageParams(cfg);
    const cached = getCachedStage(cacheKey);
    if (cached) {
        return {
            cached,
            cacheKey,
            step: () => true,
            finalize: () => cached,
        };
    }
    const stepper = createStageBuildStepper('event', sceneId, 0, pattern, tune, seedOffset, style);
    return {
        cached: null,
        cacheKey,
        step: (budgetMs = 8) => stepper.step(budgetMs),
        finalize: () => setCachedStage(cacheKey, stepper.getResult()),
    };
}

/**
 * 突发危机事件特别行动关卡：固定 16×16 画幅 + 6 初始槽位，0 能量消耗。
 */
export function generateEventStage(cfg: EventStageConfig): GeneratedStage {
    const { pattern, sceneId, style, tune, seedOffset, cacheKey } = resolveEventStageParams(cfg);
    const cached = getCachedStage(cacheKey);
    if (cached) return cached;
    return setCachedStage(cacheKey, buildStage('event', sceneId, 0, pattern, tune, seedOffset, style));
}

/**
 * 首次进入游戏的新手教学关：
 * 8×6 彩虹星核矩阵（4 色各 12 颗，从底部到顶部层层递进）+ 4 个调度槽位 + 4 支对应小队。
 * 数学上无论玩家以 4! = 24 种任意顺序乱点，底部色层必然先被清开并带动上方颜色逐层通关，100% 不会卡死。
 */
export function generateTutorialStage(): GeneratedStage {
    const rows = 8;
    const cols = 6;
    const bands: Array<{ colorId: number; hex: string }> = [
        { colorId: 3, hex: '#F472B6' }, // 顶层：珊瑚粉 (row 0-1)
        { colorId: 2, hex: '#FACC15' }, // 中上：星辉金 (row 2-3)
        { colorId: 1, hex: '#34D399' }, // 中下：翡翠绿 (row 4-5)
        { colorId: 0, hex: '#38BDF8' }, // 底部入口：极光蓝 (row 6-7)
    ];

    const cells: GeneratedCell[] = [];
    for (let r = 0; r < rows; r++) {
        const band = bands[Math.floor(r / 2)];
        for (let c = 0; c < cols; c++) {
            cells.push({
                row: r,
                col: c,
                colorId: band.colorId,
                colorHex: band.hex,
                hp: 1,
                maxHp: 1,
                state: 'present',
                claimedCount: 0,
            });
        }
    }

    const queues: GeneratedQueueItem[][] = [
        [{ colorId: 0, colorHex: '#38BDF8', capacity: 12, mystery: false, linkId: 0 }],
        [{ colorId: 1, colorHex: '#34D399', capacity: 12, mystery: false, linkId: 0 }],
        [{ colorId: 2, colorHex: '#FACC15', capacity: 12, mystery: false, linkId: 0 }],
        [{ colorId: 3, colorHex: '#F472B6', capacity: 12, mystery: false, linkId: 0 }],
    ];

    return {
        mode: 'campaign',
        sceneId: 'star_mine',
        levelOrWave: 0,
        patternName: '彩虹星核',
        difficultyLabel: '新手教学',
        rows,
        cols,
        initialSlots: 4,
        maxSlots: MAX_DOCK_SLOTS,
        cells,
        totalWork: cells.length,
        queues,
    };
}
