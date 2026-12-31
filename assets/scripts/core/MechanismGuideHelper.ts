export type MechanismGuideId = 'lv1_basics' | 'lv3_mystery' | 'lv6_ice' | 'lv15_linked';

export interface MechanismGuideSpec {
    id: MechanismGuideId;
    triggerLevel: number;
    badge: string;
    title: string;
    summary: string;
    tip: string;
    codexKind: string;
    accentHex: string;
}

export const MECHANISM_GUIDE_STORAGE_KEY = 'xhqb_mech_guide_seen';

export const MECHANISM_GUIDES: readonly MechanismGuideSpec[] = [
    {
        id: 'lv1_basics',
        triggerLevel: 1,
        badge: '基础规则',
        title: '星核搬运基础',
        summary: '机器人只能从棋盘最下方驶入，沿已清空通道向内搬运同色晶核。',
        tip: '注意：外围浅银/暖灰/精钢灰块也是可搬运星核，清空全盘即可还原像素画！',
        codexKind: 'gem_bg_clear',
        accentHex: '#38BDF8',
    },
    {
        id: 'lv3_mystery',
        triggerLevel: 3,
        badge: '新机制 · 盲盒',
        title: '黑金盲盒机甲',
        summary: '队列后排带「?」的黑金机甲隐藏了真实颜色。',
        tip: '将其前方队伍派出，盲盒前进到第 1 排时会自动翻牌揭晓颜色。',
        codexKind: 'bot_mystery',
        accentHex: '#FBBF24',
    },
    {
        id: 'lv6_ice',
        triggerLevel: 6,
        badge: '新机制 · 冰封',
        title: '冰封星核',
        summary: '裹有冰霜外壳的星核拥有 2 点耐久（HP 2）。',
        tip: '同色机器人需往返搬运 2 次才能彻底清空，规划容量时请预留余量。',
        codexKind: 'gem_ice',
        accentHex: '#7DD3FC',
    },
    {
        id: 'lv15_linked',
        triggerLevel: 15,
        badge: '新机制 · 连体',
        title: '连体双机',
        summary: '金色锁扣相连的两列机甲是连体双机，会绑定行动。',
        tip: '需两列同时位于第 1 排且至少有 2 个空闲调度槽，才能一起出动。',
        codexKind: 'bot_link',
        accentHex: '#FDE047',
    },
];

const VALID_GUIDE_IDS = new Set<string>(MECHANISM_GUIDES.map((g) => g.id));

export function parseSeenMechanismGuides(raw: string | null | undefined): Set<MechanismGuideId> {
    const out = new Set<MechanismGuideId>();
    if (!raw || typeof raw !== 'string') return out;
    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            for (const item of parsed) {
                if (typeof item === 'string' && VALID_GUIDE_IDS.has(item)) {
                    out.add(item as MechanismGuideId);
                }
            }
        }
    } catch {
        // 容错忽略损坏的本地已读记录
    }
    return out;
}

export function serializeSeenMechanismGuides(seen: Iterable<MechanismGuideId>): string {
    const unique: MechanismGuideId[] = [];
    const check = new Set<string>();
    for (const id of seen) {
        if (VALID_GUIDE_IDS.has(id) && !check.has(id)) {
            check.add(id);
            unique.push(id);
        }
    }
    return JSON.stringify(unique);
}

export function resolveMechanismGuideForStage(opts: {
    mode: string;
    levelOrWave: number;
    isTutorial: boolean;
    seenIds: ReadonlySet<string>;
}): MechanismGuideSpec | null {
    if (opts.mode !== 'campaign' || opts.isTutorial) return null;
    for (const spec of MECHANISM_GUIDES) {
        if (spec.triggerLevel === opts.levelOrWave && !opts.seenIds.has(spec.id)) {
            return spec;
        }
    }
    return null;
}
