import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    MECHANISM_GUIDES,
    parseSeenMechanismGuides,
    resolveMechanismGuideForStage,
    serializeSeenMechanismGuides,
} from '../assets/scripts/core/MechanismGuideHelper.ts';

describe('MechanismGuideHelper', () => {
    it('第 1 / 3 / 6 / 15 关首次进局返回对应机制教学', () => {
        const expected = [
            [1, 'lv1_basics'],
            [3, 'lv3_mystery'],
            [6, 'lv6_ice'],
            [15, 'lv15_linked'],
        ];
        const empty = new Set();
        for (const [lv, id] of expected) {
            const guide = resolveMechanismGuideForStage({
                mode: 'campaign',
                levelOrWave: lv,
                isTutorial: false,
                seenIds: empty,
            });
            assert.ok(guide, `第 ${lv} 关应触发机制教学`);
            assert.equal(guide.id, id);
        }
        assert.equal(MECHANISM_GUIDES.length, 4);
    });

    it('已读、教学关或非主线模式不触发机制教学', () => {
        assert.equal(
            resolveMechanismGuideForStage({
                mode: 'campaign',
                levelOrWave: 3,
                isTutorial: false,
                seenIds: new Set(['lv3_mystery']),
            }),
            null
        );
        assert.equal(
            resolveMechanismGuideForStage({
                mode: 'campaign',
                levelOrWave: 1,
                isTutorial: true,
                seenIds: new Set(),
            }),
            null
        );
        assert.equal(
            resolveMechanismGuideForStage({
                mode: 'endless',
                levelOrWave: 3,
                isTutorial: false,
                seenIds: new Set(),
            }),
            null
        );
        assert.equal(
            resolveMechanismGuideForStage({
                mode: 'event',
                levelOrWave: 6,
                isTutorial: false,
                seenIds: new Set(),
            }),
            null
        );
        assert.equal(
            resolveMechanismGuideForStage({
                mode: 'campaign',
                levelOrWave: 2,
                isTutorial: false,
                seenIds: new Set(),
            }),
            null
        );
    });

    it('本地已读记录序列化/反序列化容错且过滤非法 ID', () => {
        assert.equal(parseSeenMechanismGuides(null).size, 0);
        assert.equal(parseSeenMechanismGuides('').size, 0);
        assert.equal(parseSeenMechanismGuides('{bad json').size, 0);
        assert.equal(parseSeenMechanismGuides('["unknown","lv6_ice","lv6_ice"]').size, 1);

        const raw = serializeSeenMechanismGuides(['lv1_basics', 'lv15_linked', 'lv1_basics']);
        const parsed = parseSeenMechanismGuides(raw);
        assert.deepEqual([...parsed].sort(), ['lv15_linked', 'lv1_basics']);
    });
});
