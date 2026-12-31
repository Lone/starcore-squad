export type SpeedMultiplier = 1 | 2 | 3;

export type SpeedIconKey =
    | 'icon_prop_speed_1x'
    | 'icon_prop_speed_2x'
    | 'icon_prop_speed_3x';

export type HudBadgeMode = 'count' | 'video' | 'text';

export interface HudBadgeState {
    mode: HudBadgeMode;
    text: string;
    colorHex: string;
}

export type HudPropKey = 'undo' | 'shuffle' | 'extra_slot' | 'magnet' | 'overclock';

export function getSpeedIconKey(speed: number): SpeedIconKey {
    if (speed >= 3) return 'icon_prop_speed_3x';
    if (speed === 2) return 'icon_prop_speed_2x';
    return 'icon_prop_speed_1x';
}

export function getNextOverclockSpeed(currentSpeed: number): SpeedMultiplier {
    if (currentSpeed === 1) return 2;
    if (currentSpeed === 2) return 3;
    return 1;
}

export function resolvePropBadgeState(
    prop: HudPropKey,
    opts: { count: number; isMaxSlots?: boolean; magnetSelectMode?: boolean }
): HudBadgeState {
    if (prop === 'extra_slot' && opts.isMaxSlots) {
        return { mode: 'text', text: '满', colorHex: '#E2E8F0' };
    }
    if (prop === 'magnet' && opts.magnetSelectMode) {
        return { mode: 'text', text: '×', colorHex: '#FEF08A' };
    }
    if (opts.count > 0) {
        return { mode: 'count', text: String(opts.count), colorHex: '#FFFFFF' };
    }
    return { mode: 'video', text: '广告', colorHex: '#FFFFFF' };
}

export function resolveLockedSlotBadgeState(
    extraStock: number,
    isTutorial: boolean
): { visible: boolean; mode: 'count' | 'video'; text: string } {
    if (isTutorial) {
        return { visible: false, mode: 'video', text: '广告' };
    }
    if (extraStock > 0) {
        return { visible: true, mode: 'count', text: String(extraStock) };
    }
    return { visible: true, mode: 'video', text: '广告' };
}

export interface QueueLayoutTier {
    queueH: number;
    slotsH: number;
    bottomPad: number;
    slotQueueGap: number;
    queueRobotSizes: number[];
    queueRowYs: number[];
    queueDepthPillY: number;
    depthPillH: number;
}

/**
 * 三档底部队列与调度槽紧凑布局规格：
 * - 短屏档（fullHeight < 1260）：覆盖 VOL-AL00 (720×1217) 等短宽/折叠屏，压低队列高度并增加机器人叠加度
 * - 标准档（1260 <= fullHeight < 1380）：覆盖 16:9 (720×1280)
 * - 长屏档（fullHeight >= 1380）：覆盖 19.5:9 等全面屏
 */
export function resolveQueueLayoutTier(fullHeight: number, safeBottom: number): QueueLayoutTier {
    if (fullHeight < 1260) {
        return {
            queueH: 200,
            slotsH: 108,
            bottomPad: Math.max(10, Math.round(safeBottom * 0.35)),
            slotQueueGap: 10,
            queueRobotSizes: [74, 54, 42, 32],
            queueRowYs: [58, 8, -28, -57],
            queueDepthPillY: -85,
            depthPillH: 24,
        };
    }
    if (fullHeight < 1380) {
        return {
            queueH: 216,
            slotsH: 112,
            bottomPad: Math.max(12, Math.round(safeBottom * 0.4)),
            slotQueueGap: 12,
            queueRobotSizes: [78, 56, 44, 34],
            queueRowYs: [64, 10, -29, -61],
            queueDepthPillY: -92,
            depthPillH: 24,
        };
    }
    return {
        queueH: 238,
        slotsH: 122,
        bottomPad: Math.max(12, Math.round(safeBottom * 0.4)),
        slotQueueGap: 12,
        queueRobotSizes: [84, 60, 46, 36],
        queueRowYs: [72, 12, -31, -66],
        queueDepthPillY: -101,
        depthPillH: 26,
    };
}

export interface HomeVerticalLayout {
    titleY: number;
    sloganY: number;
    navContentH: number;
    navArchH: number;
    navTopY: number;
    endlessY: number;
    playY: number;
    hintY: number;
    stageTop: number;
    stageBottom: number;
    availStageH: number;
    mascotBaseY: number;
    mascotScale: number;
}

/**
 * 首页垂直自适应布局：
 * - 底部导航栏严格锚定真实屏幕底边，确保 4 个 Tab 完整展示；
 * - 中央机器人舞台按上下真实可用高度等比压缩（无硬性 200px 放大下限），避免矮屏挤压遮挡。
 */
export function resolveHomeVerticalLayout(params: {
    fullHeight: number;
    capsuleBarY: number;
    topSafe: number;
    homeSafeBottom: number;
}): HomeVerticalLayout {
    const { fullHeight, capsuleBarY, topSafe, homeSafeBottom } = params;
    const isShort = fullHeight < 1260;

    const titleY = isShort
        ? Math.min(capsuleBarY - 122, fullHeight / 2 - topSafe - 114)
        : Math.min(capsuleBarY - 140, fullHeight / 2 - topSafe - 132);
    const sloganY = titleY - (isShort ? 102 : 112);

    const navContentH = 104;
    const navArchH = 140;
    const navTopY = -fullHeight / 2 + homeSafeBottom + navContentH;

    const endlessH = 113;
    const playH = 142;
    const hintH = 52;
    const endlessBottomGap = isShort ? 22 : 38;
    const btnGap = isShort ? 6 : 8;

    const endlessY = navTopY + Math.round(endlessH / 2) + endlessBottomGap;
    const playY = endlessY + Math.round(endlessH / 2 + playH / 2) + btnGap;
    const hintY = playY + Math.round(playH / 2 + hintH / 2) + btnGap;

    const stageTop = sloganY - 22;
    const stageBottom = hintY + hintH / 2 + 8;
    const availStageH = Math.max(0, stageTop - stageBottom);
    const mascotBaseY = Math.round((stageTop + stageBottom) / 2);
    const mascotScale = availStageH <= 0 ? 0.18 : Math.max(0.18, Math.min(1, availStageH / 450));

    return {
        titleY,
        sloganY,
        navContentH,
        navArchH,
        navTopY,
        endlessY,
        playY,
        hintY,
        stageTop,
        stageBottom,
        availStageH,
        mascotBaseY,
        mascotScale,
    };
}
