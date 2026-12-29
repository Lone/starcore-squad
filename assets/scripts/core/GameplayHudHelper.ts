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
    return { mode: 'video', text: '', colorHex: '#FFFFFF' };
}

export function resolveLockedSlotBadgeState(
    extraStock: number,
    isTutorial: boolean
): { visible: boolean; mode: 'count' | 'video'; text: string } {
    if (isTutorial) {
        return { visible: false, mode: 'video', text: '' };
    }
    if (extraStock > 0) {
        return { visible: true, mode: 'count', text: String(extraStock) };
    }
    return { visible: true, mode: 'video', text: '' };
}
