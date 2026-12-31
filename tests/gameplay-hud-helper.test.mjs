import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    getNextOverclockSpeed,
    getSpeedIconKey,
    resolveHomeVerticalLayout,
    resolveLockedSlotBadgeState,
    resolvePropBadgeState,
    resolveQueueLayoutTier,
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
                text: '广告',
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
            text: '广告',
        });
        assert.deepEqual(resolveLockedSlotBadgeState(4, false), {
            visible: true,
            mode: 'count',
            text: '4',
        });
        assert.deepEqual(resolveLockedSlotBadgeState(0, false), {
            visible: true,
            mode: 'video',
            text: '广告',
        });
    });

    it('keeps queue stack, +N pill, and bottom edge strictly in bounds across short/std/tall screens', () => {
        const cases = [
            { name: 'VOL-AL00 short', fullHeight: 1217, safeBottom: 46 },
            { name: '16:9 standard', fullHeight: 1280, safeBottom: 24 },
            { name: '19.5:9 tall', fullHeight: 1558, safeBottom: 60 },
        ];
        for (const tc of cases) {
            const tier = resolveQueueLayoutTier(tc.fullHeight, tc.safeBottom);
            const queueCenterY = -tc.fullHeight / 2 + tier.bottomPad + tier.queueH / 2;
            const queueBottom = queueCenterY - tier.queueH / 2;
            assert.ok(
                queueBottom >= -tc.fullHeight / 2 + 10,
                `${tc.name}: queueBottom=${queueBottom} too close to screen bottom`
            );

            // +N pill fits inside queue runway
            assert.ok(
                tier.queueDepthPillY - tier.depthPillH / 2 >= -tier.queueH / 2 + 2,
                `${tc.name}: +N pill overflows queue bottom`
            );

            // Front robot (including color disc radius 0.52) fits inside queue top
            assert.ok(
                tier.queueRowYs[0] + tier.queueRobotSizes[0] * 0.52 <= tier.queueH / 2,
                `${tc.name}: front robot overflows queue top`
            );

            // Adjacent robots overlap intentionally while preserving lower-robot visibility
            for (let i = 0; i < 3; i++) {
                const gap = tier.queueRowYs[i] - tier.queueRowYs[i + 1];
                const rSum = tier.queueRobotSizes[i] * 0.52 + tier.queueRobotSizes[i + 1] * 0.52;
                assert.ok(gap < rSum, `${tc.name}: row ${i}-${i + 1} should overlap slightly`);
                assert.ok(gap > tier.queueRobotSizes[i + 1] * 0.5, `${tc.name}: row ${i}-${i + 1} overlap too heavy`);
            }
        }
    });

    it('compresses center mascot on short screens while keeping bottom nav tabs fully visible', () => {
        const cases = [
            { name: 'ultra short', fullHeight: 1020, topSafe: 64, homeSafeBottom: 24, expectCompressed: true },
            { name: 'VOL-AL00 short', fullHeight: 1217, topSafe: 72, homeSafeBottom: 46, expectCompressed: true },
            { name: '16:9 standard', fullHeight: 1280, topSafe: 64, homeSafeBottom: 24, expectCompressed: true },
            { name: '19.5:9 tall', fullHeight: 1558, topSafe: 100, homeSafeBottom: 60, expectCompressed: false },
        ];
        for (const tc of cases) {
            const capsuleBarY = tc.fullHeight / 2 - 64;
            const layout = resolveHomeVerticalLayout({
                fullHeight: tc.fullHeight,
                capsuleBarY,
                topSafe: tc.topSafe,
                homeSafeBottom: tc.homeSafeBottom,
            });
            // 底部 Tab 完整位于屏幕底边之上
            assert.ok(
                layout.navTopY - layout.navContentH >= -tc.fullHeight / 2,
                `${tc.name}: bottom nav bar clipped below screen edge`
            );
            if (tc.expectCompressed) {
                assert.ok(layout.mascotScale < 1, `${tc.name}: mascot should scale down on shorter screens`);
                assert.ok(
                    440 * layout.mascotScale <= layout.availStageH + 0.5,
                    `${tc.name}: scaled mascot (${440 * layout.mascotScale}) exceeds available stage height (${layout.availStageH})`
                );
            } else {
                assert.equal(layout.mascotScale, 1, `${tc.name}: tall screen keeps full mascot scale`);
            }
        }
    });
});
