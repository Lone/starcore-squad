import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    getNextOverclockSpeed,
    getSpeedIconKey,
    resolveLockedSlotBadgeState,
    resolvePropBadgeState,
} from '../assets/scripts/core/GameplayHudHelper.ts';

describe('GameplayHudHelper', () => {
    it('maps speed multiplier to distinct 1x/2x/3x icon keys', () => {
        assert.equal(getSpeedIconKey(1), 'icon_prop_speed_1x');
        assert.equal(getSpeedIconKey(0.5), 'icon_prop_speed_1x');
        assert.equal(getSpeedIconKey(2), 'icon_prop_speed_2x');
        assert.equal(getSpeedIconKey(3), 'icon_prop_speed_3x');
        assert.equal(getSpeedIconKey(4), 'icon_prop_speed_3x');
    });

    it('cycles overclock speed cleanly 1 -> 2 -> 3 -> 1', () => {
        assert.equal(getNextOverclockSpeed(1), 2);
        assert.equal(getNextOverclockSpeed(2), 3);
        assert.equal(getNextOverclockSpeed(3), 1);
    });

    it('unifies prop badge semantics across all 5 buttons including overclock and undo', () => {
        for (const prop of ['undo', 'shuffle', 'extra_slot', 'magnet', 'overclock']) {
            assert.deepEqual(resolvePropBadgeState(prop, { count: 3 }), {
                mode: 'count',
                text: '3',
                colorHex: '#FFFFFF',
            });
            assert.deepEqual(resolvePropBadgeState(prop, { count: 0 }), {
                mode: 'video',
                text: '',
                colorHex: '#FFFFFF',
            });
        }
        assert.deepEqual(resolvePropBadgeState('extra_slot', { count: 2, isMaxSlots: true }), {
            mode: 'text',
            text: '满',
            colorHex: '#E2E8F0',
        });
        assert.deepEqual(resolvePropBadgeState('magnet', { count: 0, magnetSelectMode: true }), {
            mode: 'text',
            text: '×',
            colorHex: '#FEF08A',
        });
    });

    it('resolves locked slot badge state for tutorial, stock, and video modes', () => {
        assert.deepEqual(resolveLockedSlotBadgeState(2, true), {
            visible: false,
            mode: 'video',
            text: '',
        });
        assert.deepEqual(resolveLockedSlotBadgeState(4, false), {
            visible: true,
            mode: 'count',
            text: '4',
        });
        assert.deepEqual(resolveLockedSlotBadgeState(0, false), {
            visible: true,
            mode: 'video',
            text: '',
        });
    });
});
