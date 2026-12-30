import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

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

const { generateEndlessNodeStage, canSolveStage } = await import('../assets/scripts/data/ResourceLevels.ts');

test('generateEndlessNodeStage builds valid >=16x16 stages including low-slot 3-slot variants across 50 groups (250 stages)', () => {
    const tiers = [
        { tier: 'nightmare', gridSize: 18, initialSlots: 3, mysteryRatio: 0.35, iceRatio: 0.2, linkedPairs: 3 },
        { tier: 'hard', gridSize: 16, initialSlots: 3, mysteryRatio: 0.3, iceRatio: 0.16, linkedPairs: 2 },
        { tier: 'hard', gridSize: 18, initialSlots: 4, mysteryRatio: 0.3, iceRatio: 0.16, linkedPairs: 2 },
        { tier: 'normal', gridSize: 16, initialSlots: 4, mysteryRatio: 0.22, iceRatio: 0.12, linkedPairs: 1 },
        { tier: 'normal', gridSize: 16, initialSlots: 5, mysteryRatio: 0.22, iceRatio: 0.12, linkedPairs: 1 },
    ];

    for (let g = 0; g < 50; g++) {
        for (let s = 0; s < tiers.length; s++) {
            const t = tiers[s];
            const patternLevel = 1 + ((g * 37 + s * 29) % 200);
            const stage = generateEndlessNodeStage({
                nodeId: `test_g${g}_s${s}`,
                slotIndex: s,
                patternLevel,
                seed: (g + 1) * 10007 + s * 7919,
                ...t,
            });
            assert.equal(stage.mode, 'endless');
            assert.ok(stage.rows >= 16 && stage.cols >= 16, 'endless must be >= 16x16');
            assert.equal(stage.rows, t.gridSize);
            assert.equal(stage.cols, t.gridSize);
            assert.equal(stage.initialSlots, t.initialSlots);
            if (t.initialSlots <= 3) {
                const linkedCount = stage.queues.flat().filter((q) => q.linkId > 0).length;
                assert.equal(linkedCount, 0, '3-slot low-slot endless variant must disable linked pairs');
            }
            assert.ok(stage.cells.length > 0);
            assert.ok(stage.queues.length === 4);
            const totalCap = stage.queues.flat().reduce((acc, q) => acc + q.capacity, 0);
            assert.equal(totalCap, stage.totalWork, `cap mismatch on group ${g} slot ${s}`);
            assert.equal(
                canSolveStage(stage.rows, stage.cols, stage.cells, stage.queues, stage.initialSlots, 450),
                true,
                `endless stage g${g}_s${s} (${t.gridSize}x${t.gridSize} ${t.initialSlots} slots) should be solvable`
            );
        }
    }
});
