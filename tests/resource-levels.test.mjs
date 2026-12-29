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
    canSolveStage,
} = await import('../assets/scripts/data/ResourceLevels.ts');

const MIST_LIGHT = '#B5B9DC';
const MIST_DEEP = '#7C9CB2';
const INNER_MIST = '#4B5D7A';
const STALE_COLORS = [
    '#64748B', '#7B84A8', '#5F7D8B', '#475569',
    '#8B96AD', '#55697E', '#3B455C',
];

describe('ResourceLevels 图底饱和度分层', () => {
    it('外围连通背景分成两档冷雾色且关卡可解', () => {
        for (const lv of [1, 2, 3, 4, 26]) {
            const stage = generateCampaignStage(lv);
            const counts = new Map();
            for (const cell of stage.cells) {
                counts.set(cell.colorHex, (counts.get(cell.colorHex) || 0) + 1);
            }
            assert.ok((counts.get(MIST_LIGHT) || 0) >= 8, `第 ${lv} 关缺少浅雾紫蓝分区`);
            assert.ok((counts.get(MIST_DEEP) || 0) >= 8, `第 ${lv} 关缺少深雾青蓝分区`);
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
});
