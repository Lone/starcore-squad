import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

// Cocos 的 extensionless 相对导入与纯类型导出在 Node 原生 TS 剥离下需要轻量适配
const TYPE_STUBS = {
    'GameTypes.ts': 'SceneId PlayMode PropType SceneDefinition',
    'PixelArtLibrary.ts': 'PixelArtLevelDef',
};

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (
            (specifier.startsWith('./') || specifier.startsWith('../'))
            && !path.extname(specifier)
            && context.parentURL?.startsWith('file://')
        ) {
            const dir = path.dirname(fileURLToPath(context.parentURL));
            const tsCandidate = path.resolve(dir, `${specifier}.ts`);
            if (existsSync(tsCandidate)) return nextResolve(pathToFileURL(tsCandidate).href, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        const res = nextLoad(url, context);
        const fname = url.split('/').pop();
        if (TYPE_STUBS[fname]) {
            const stubs = TYPE_STUBS[fname].split(' ').map((n) => `export const ${n} = undefined;`).join(' ');
            res.source = `${String(res.source)}\n${stubs}\n`;
        }
        return res;
    },
});

const {
    generateCampaignStage,
    generateEventStage,
    canSolveStage,
    prewarmCampaignStage,
    clearStageCacheForTest,
} = await import('../assets/scripts/data/ResourceLevels.ts');

const MIST_LIGHT = '#9AA6B8';
const MIST_DEEP = '#4E4741';
const INNER_MIST = '#647286';
const STALE_COLORS = [
    '#64748B', '#7B84A8', '#5F7D8B', '#475569',
    '#8B96AD', '#55697E', '#3B455C',
    '#B5B9DC', '#7C9CB2', '#4B5D7A',
    '#788292', '#1E222A', '#464E5C',
];

describe('ResourceLevels 图底饱和度分层', () => {
    it('外围连通背景分成中性钛灰与曜石炭黑两档且关卡可解', () => {
        for (const lv of [1, 2, 3, 4, 26]) {
            const stage = generateCampaignStage(lv);
            const counts = new Map();
            for (const cell of stage.cells) {
                counts.set(cell.colorHex, (counts.get(cell.colorHex) || 0) + 1);
            }
            assert.ok((counts.get(MIST_LIGHT) || 0) >= 8, `第 ${lv} 关缺少浅钛银分区`);
            assert.ok((counts.get(MIST_DEEP) || 0) >= 8, `第 ${lv} 关缺少暖石墨灰分区`);
            for (const stale of STALE_COLORS) {
                assert.equal(counts.has(stale), false, `第 ${lv} 关残留旧背景色 ${stale}`);
            }
            assert.equal(
                canSolveStage(stage.rows, stage.cols, stage.cells, stage.queues, stage.initialSlots, 450),
                true,
                `第 ${lv} 关不可解`
            );
        }
    });

    it('内部封闭背景使用单一独立色号，不被外围分区劈开', () => {
        const stage = generateCampaignStage(3); // Q 版机甲头：面部围绕双眼的封闭 S
        const innerCells = stage.cells.filter((cell) => cell.colorHex === INNER_MIST);
        assert.ok(innerCells.length > 0, '机甲头面罩应存在独立内部封闭色');
        assert.equal(new Set(innerCells.map((cell) => cell.colorId)).size, 1);
    });

    it('主线第一星域内完成 12→14→16 跃升，46 关起进入 18×18 且攻坚关按 24/32 分层可解', () => {
        const expected = [
            [1, 12, 3], [5, 12, 3],
            [6, 14, 3], [12, 14, 3],
            [10, 24, 5], [13, 16, 4], [15, 16, 4], [19, 16, 4], [20, 32, 5], [45, 16, 4],
            [46, 18, 5], [79, 18, 5], [140, 32, 5], [199, 18, 5], [200, 32, 5],
        ];
        for (const [lv, expSize, expSlots] of expected) {
            const stage = generateCampaignStage(lv);
            assert.equal(stage.rows, expSize, `第 ${lv} 关画幅应为 ${expSize}×${expSize}`);
            assert.equal(stage.initialSlots, expSlots, `第 ${lv} 关槽位数应为 ${expSlots}`);
            if (lv >= 15) {
                const linkedCount = stage.queues.flat().filter((q) => q.linkId > 0).length;
                assert.ok(linkedCount >= 2, `第 ${lv} 关应包含连体双机`);
            }
            const maxSteps = expSize >= 24 ? 260 : 450;
            assert.equal(
                canSolveStage(stage.rows, stage.cols, stage.cells, stage.queues, stage.initialSlots, maxSteps),
                true,
                `第 ${lv} 关（${stage.initialSlots} 槽）不可解`
            );
        }
    });

    it('LRU 缓存命中返回深拷贝副本，外部修改不污染后续进关', () => {
        clearStageCacheForTest();
        prewarmCampaignStage(20, 0);
        const s1 = generateCampaignStage(20, 0);
        const origHp = s1.cells[0].hp;
        const origState = s1.cells[0].state;
        const origCap = s1.queues[0][0].capacity;
        // 模拟对局修改
        s1.cells[0].hp = 0;
        s1.cells[0].state = 'removed';
        s1.queues[0][0].capacity = 999;

        const s2 = generateCampaignStage(20, 0);
        assert.equal(s2.cells[0].hp, origHp);
        assert.equal(s2.cells[0].state, origState);
        assert.equal(s2.queues[0][0].capacity, origCap);
        assert.equal(s2.cells.length, s1.cells.length);
    });

    it('危机事件关固定生成 16×16 画幅与 6 槽位且可解', () => {
        const evStage = generateEventStage({
            eventId: 'ev_unit_test_1',
            eventType: 'meteor_storm',
            eventTitle: '陨石磁暴来袭',
            sceneId: 'deep_lab',
            attemptSeed: 1,
        });
        assert.equal(evStage.mode, 'event');
        assert.equal(evStage.rows, 16);
        assert.equal(evStage.cols, 16);
        assert.equal(evStage.initialSlots, 6);
        assert.equal(evStage.maxSlots, 6);
        assert.ok(evStage.cells.length === 256);
        assert.ok(evStage.queues.flat().length > 0);
        assert.equal(
            canSolveStage(evStage.rows, evStage.cols, evStage.cells, evStage.queues, evStage.initialSlots, 450),
            true,
            '危机事件关应可解'
        );
    });
});
