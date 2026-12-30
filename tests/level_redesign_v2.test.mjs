import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire, registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TYPE_STUBS = {
    'GameTypes.ts': 'SceneId PlayMode PropType SceneDefinition StaminaRules MaterialDef MaterialQuality BuildingDef',
    'PixelArtLibrary.ts': 'PixelArtLevelDef',
};

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (
            (specifier.startsWith('./') || specifier.startsWith('../')) &&
            !path.extname(specifier) &&
            context.parentURL?.startsWith('file://')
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
    clearStageCacheForTest,
    createCampaignStageStepper,
    generateCampaignStage,
    generateEndlessNodeStage,
    getCampaignLevelSpec,
} = await import('../assets/scripts/data/ResourceLevels.ts');
const {
    getCampaignStaminaCost,
    getEndlessStaminaCost,
    getSceneClearRewards,
} = await import('../assets/scripts/data/V2Config.ts');

const require = createRequire(import.meta.url);
const cloudConfig = require('../build-templates/wechatgame/cloudfunctions/xhqb-api/config.js');

test('关卡重制 V2.2：攻坚关幅面分层（10=24x24, 20=32x32, 5槽）与普通关零回归', () => {
    // 普通关保持 12/14/16/18 曲线
    assert.equal(getCampaignLevelSpec(1).gridSize, 12);
    assert.equal(getCampaignLevelSpec(1).isBoss, false);
    assert.equal(getCampaignLevelSpec(6).gridSize, 14);
    assert.equal(getCampaignLevelSpec(13).gridSize, 16);
    assert.equal(getCampaignLevelSpec(46).gridSize, 18);

    // 攻坚关：同星域第10关=24×24、第20关=32×32，均5槽
    for (let sceneIdx = 0; sceneIdx < 10; sceneIdx++) {
        const midBoss = sceneIdx * 20 + 10;
        const endBoss = sceneIdx * 20 + 20;
        const midSpec = getCampaignLevelSpec(midBoss);
        const endSpec = getCampaignLevelSpec(endBoss);

        assert.equal(midSpec.isBoss, true);
        assert.equal(midSpec.gridSize, 24);
        assert.equal(midSpec.initialSlots, 5);

        assert.equal(endSpec.isBoss, true);
        assert.equal(endSpec.gridSize, 32);
        assert.equal(endSpec.initialSlots, 5);
    }
});

test('关卡重制 V2.2：illustration 管线保留原色不注雾灰，且分帧生成器与同步生成同构', () => {
    clearStageCacheForTest();
    const lv10Sync = generateCampaignStage(10, 0);
    assert.equal(lv10Sync.rows, 24);
    assert.equal(lv10Sync.cols, 24);
    assert.equal(lv10Sync.initialSlots, 5);

    const usedHexes = new Set(lv10Sync.cells.filter((c) => c.state !== 'removed').map((c) => c.colorHex));
    // illustration 管线不注入 gem 雾灰，且外围背景格直接置空免搬运
    assert.equal(usedHexes.has('#334155'), false);
    assert.equal(usedHexes.has('#161D2F'), false);
    assert.equal(usedHexes.has('#1C263B'), false);
    assert.ok(usedHexes.size >= 8, `lv10 illustration colors should be >= 8, got ${usedHexes.size}`);
    const removedCount = lv10Sync.cells.filter((c) => c.state === 'removed' && c.hp === 0).length;
    assert.ok(removedCount > 0, 'illustration stage should strip outer background cells');
    const q10Sum = lv10Sync.queues.flat().reduce((s, it) => s + it.capacity, 0);
    assert.equal(q10Sum, lv10Sync.totalWork, 'queues capacity must equal foreground totalWork');

    // 分帧生成器（缓存未命中时）应产出完全一致的棋盘与队列
    clearStageCacheForTest();
    const stepper = createCampaignStageStepper(20, 0);
    assert.equal(stepper.cached, null);
    let steps = 0;
    while (!stepper.step(0)) {
        steps += 1;
        assert.ok(steps < 100, 'stepper should terminate within bounded attempts');
    }
    const lv20Stepped = stepper.finalize();
    assert.equal(lv20Stepped.rows, 32);
    assert.equal(lv20Stepped.cols, 32);
    assert.equal(lv20Stepped.initialSlots, 5);

    // 再次请求应命中 LRU 缓存
    const hit = createCampaignStageStepper(20, 0);
    assert.ok(hit.cached !== null);
    assert.equal(hit.cached.rows, 32);
});

test('关卡重制 V2.2：攻坚奖励/体力与无尽三档（28/32/36，4~5槽）双端同值', () => {
    // 攻坚奖励与体力
    const r1 = getSceneClearRewards('star_mine', 1);
    const r10 = getSceneClearRewards('star_mine', 10);
    const r20 = getSceneClearRewards('star_mine', 20);
    assert.equal(r10.baseClearCores, r1.baseClearCores * 3);
    assert.equal(r10.firstClearBonusCores, r1.firstClearBonusCores * 2);
    assert.equal(r20.baseClearCores, r1.baseClearCores * 5);
    assert.equal(r20.firstClearBonusCores, r1.firstClearBonusCores * 2);

    assert.equal(getCampaignStaminaCost(1, 0), 0);
    assert.equal(getCampaignStaminaCost(1, 1), 5);
    assert.equal(getCampaignStaminaCost(10, 0), 10);
    assert.equal(getCampaignStaminaCost(20, 0), 15);

    // 无尽三档体力与云端配置对齐
    assert.equal(getEndlessStaminaCost('normal'), 8);
    assert.equal(getEndlessStaminaCost('hard'), 10);
    assert.equal(getEndlessStaminaCost('nightmare'), 12);

    const tiers = cloudConfig.ENDLESS_TIER_CONFIGS;
    assert.equal(tiers.normal.gridSize, 28);
    assert.equal(tiers.normal.rewardCores, 140);
    assert.equal(tiers.normal.staminaCost, 8);

    assert.equal(tiers.hard.gridSize, 32);
    assert.equal(tiers.hard.rewardCores, 200);
    assert.equal(tiers.hard.staminaCost, 10);

    assert.equal(tiers.nightmare.gridSize, 36);
    assert.equal(tiers.nightmare.rewardCores, 280);
    assert.equal(tiers.nightmare.staminaCost, 12);

    for (const tierKey of ['normal', 'hard', 'nightmare']) {
        for (const v of tiers[tierKey].variants) {
            assert.ok(
                v.initialSlots >= 4 && v.initialSlots <= 5,
                `${tierKey} variant slots must be 4 or 5, got ${v.initialSlots}`
            );
        }
    }

    // LocalGameEngine 源码镜像一致性校验
    const localEngineSrc = fs.readFileSync(
        path.resolve('assets/scripts/net/LocalGameEngine.ts'),
        'utf8'
    );
    assert.match(localEngineSrc, /rewardCores:\s*140/);
    assert.match(localEngineSrc, /rewardCores:\s*200/);
    assert.match(localEngineSrc, /rewardCores:\s*280/);
    assert.match(localEngineSrc, /gridSize:\s*28/);
    assert.match(localEngineSrc, /gridSize:\s*32/);
    assert.match(localEngineSrc, /gridSize:\s*36/);

    // 36x36 无尽生成可完成且总工作量守恒
    const endless36 = generateEndlessNodeStage({
        nodeId: 'test_nightmare_36',
        slotIndex: 0,
        patternLevel: 20,
        seed: 12345,
        tier: 'nightmare',
        gridSize: 36,
        initialSlots: 4,
        mysteryRatio: 0.30,
        iceRatio: 0.20,
        linkedPairs: 3,
    });
    assert.equal(endless36.rows, 36);
    assert.equal(endless36.cols, 36);
    assert.equal(endless36.initialSlots, 4);
    const qSum = endless36.queues.flat().reduce((s, it) => s + it.capacity, 0);
    assert.equal(qSum, endless36.totalWork);

    // 同图不同关：同一 patternLevel + 同一 slotIndex，不同 seed 应产出不同的冰封/队列布局
    const endless36b = generateEndlessNodeStage({
        nodeId: 'test_nightmare_36_refresh',
        slotIndex: 0,
        patternLevel: 20,
        seed: 54321,
        tier: 'nightmare',
        gridSize: 36,
        initialSlots: 4,
        mysteryRatio: 0.30,
        iceRatio: 0.20,
        linkedPairs: 3,
    });
    const qSigA = JSON.stringify(endless36.queues.map((col) => col.map((it) => `${it.colorId}:${it.capacity}:${it.mystery}`)));
    const qSigB = JSON.stringify(endless36b.queues.map((col) => col.map((it) => `${it.colorId}:${it.capacity}:${it.mystery}`)));
    assert.notEqual(qSigA, qSigB, 'same LargeArt with different seed must produce different queues');
});
