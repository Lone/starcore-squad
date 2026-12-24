import { EventTarget } from 'cc';

/**
 * 全局轻量事件总线
 */
export const GameEvents = new EventTarget();

export const EventName = {
    PHASE_CHANGED: 'phase-changed',
    HUD_UPDATED: 'hud-updated',
    PIXEL_DELIVERED: 'pixel-delivered',
    LEVEL_CLEARED: 'level-cleared',
} as const;
