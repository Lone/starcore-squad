import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';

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
});

const require = createRequire(import.meta.url);
const cloudCfg = require('../build-templates/wechatgame/cloudfunctions/xhqb-api/config.js');
const {
    COMMON_POOL_PITY_CURVE,
    COMMON_POOL_PITY_KEY,
    getLevelDropMaterials,
    getQualityColor,
    getQualityLabel,
    SCENE_COMMON_BIAS,
    V2_BOOSTERS,
    V2_BUILDINGS,
    V2_CRAFT_RECIPES,
    V2_MATERIALS,
} = await import('../assets/scripts/data/V2Config.ts');
const { MATERIAL_PIXEL_ARTS, getMaterialPixelArt } = await import('../assets/scripts/data/MaterialPixelArt.ts');
const { LocalGameEngine } = await import('../assets/scripts/net/LocalGameEngine.ts');
const { LocalSaveStore } = await import('../assets/scripts/net/LocalSaveStore.ts');

describe('Material System V2.1 parity & pixel art', () => {
    it('keeps 16 materials, 4 qualities, and 17 recipes 100% synced between client and cloud config', () => {
        assert.equal(V2_MATERIALS.length, 16);
        assert.equal(cloudCfg.MATERIALS.length, 16);
        assert.equal(V2_CRAFT_RECIPES.length, 17);
        assert.equal(cloudCfg.CRAFT_RECIPES.length, 17);

        // 4 quality distribution: 4 common / 4 uncommon / 4 rare / 4 legendary
        const byQ = { common: 0, uncommon: 0, rare: 0, legendary: 0 };
        for (const m of V2_MATERIALS) {
            byQ[m.quality] += 1;
            const cm = cloudCfg.MATERIALS.find((x) => x.id === m.id);
            assert.ok(cm, `missing cloud material ${m.id}`);
            assert.equal(cm.name, m.name);
            assert.equal(cm.quality, m.quality);
            assert.equal(cm.category, m.category);
            assert.deepEqual(cm.dropLevels, m.dropLevels);
            assert.deepEqual(cm.pityCurve, m.pityCurve);
        }
        assert.deepEqual(byQ, { common: 4, uncommon: 4, rare: 4, legendary: 4 });

        // Quality labels & gray -> green -> purple -> gold palette (+ legacy epic fallback)
        assert.equal(getQualityLabel('common'), '普通');
        assert.equal(getQualityLabel('uncommon'), '精良');
        assert.equal(getQualityLabel('rare'), '稀有');
        assert.equal(getQualityLabel('legendary'), '传说');
        assert.equal(getQualityLabel('epic'), '传说');
        assert.equal(getQualityColor('common'), '#94A3B8');
        assert.equal(getQualityColor('uncommon'), '#34D399');
        assert.equal(getQualityColor('rare'), '#C084FC');
        assert.equal(getQualityColor('legendary'), '#FACC15');
        assert.equal(getQualityColor('epic'), '#FACC15');

        // Common pool & bias parity
        assert.equal(COMMON_POOL_PITY_KEY, cloudCfg.COMMON_POOL_PITY_KEY);
        assert.deepEqual(COMMON_POOL_PITY_CURVE, cloudCfg.COMMON_POOL_PITY_CURVE);
        assert.deepEqual(SCENE_COMMON_BIAS, cloudCfg.SCENE_COMMON_BIAS);

        // Recipes parity + ZERO legendary synthesis recipes
        for (const r of V2_CRAFT_RECIPES) {
            const cr = cloudCfg.CRAFT_RECIPES.find((x) => x.id === r.id);
            assert.ok(cr, `missing cloud recipe ${r.id}`);
            assert.equal(cr.buildingId, r.buildingId);
            assert.equal(cr.minBuildingLevel, r.minBuildingLevel);
            assert.equal(cr.costCores, r.costCores);
            assert.equal(cr.dailyLimit, r.dailyLimit);
            assert.deepEqual(cr.costMaterials, r.costMaterials);
            if (r.output.itemType === 'material') {
                const outMat = V2_MATERIALS.find((m) => m.id === r.output.itemId);
                assert.notEqual(outMat?.quality, 'legendary', `legendary material ${r.output.itemId} must not be craftable`);
            }
        }

        // Workshop order: overclock < undo < magnet < extra_slot < shuffle
        const workshop = V2_CRAFT_RECIPES.filter((r) => r.buildingId === 'supply_workshop');
        assert.deepEqual(
            workshop.map((r) => r.id),
            ['craft_booster_overclock', 'craft_prop_undo', 'craft_prop_magnet', 'craft_prop_extra_slot', 'craft_prop_shuffle']
        );
        for (let i = 1; i < workshop.length; i++) {
            assert.ok(workshop[i].costCores > workshop[i - 1].costCores, 'workshop core cost must strictly increase');
            assert.ok(workshop[i].minBuildingLevel >= workshop[i - 1].minBuildingLevel, 'workshop unlock level must be non-decreasing');
        }

        // Overclock removes extra core bonus
        assert.equal(V2_BOOSTERS.booster_overclock.coreMultiplier, 1.0);
        assert.equal(cloudCfg.OVERCLOCK_CORE_MULTIPLIER, 1.0);
        assert.equal(cloudCfg.SPEEDUP_CORES_PER_MINUTE, 4);

        // Total building upgrade core sink expanded to 30,080
        const totalCores = V2_BUILDINGS.reduce(
            (sum, b) => sum + b.levels.reduce((s, l) => s + l.upgradeCores, 0),
            0
        );
        assert.equal(totalCores, 30080);

        // First 4 scenes cover all 4 uncommon & all 4 rare materials, and all 10 scenes have drops
        const seenUncommon = new Set();
        const seenRare = new Set();
        for (let lv = 1; lv <= 80; lv++) {
            for (const m of getLevelDropMaterials(lv)) {
                if (m.quality === 'uncommon') seenUncommon.add(m.id);
                if (m.quality === 'rare') seenRare.add(m.id);
            }
        }
        assert.equal(seenUncommon.size, 4);
        assert.equal(seenRare.size, 4);
        for (let scIdx = 0; scIdx < 10; scIdx++) {
            const start = scIdx * 20 + 1;
            const end = start + 19;
            let count = 0;
            for (let lv = start; lv <= end; lv++) count += getLevelDropMaterials(lv).length;
            assert.equal(count, 4, `scene ${scIdx} should have 2 uncommon + 2 rare targeted levels`);
        }
    });

    it('validates all 16 materials have crisp 16x16 pixel art grids and valid hex colors', () => {
        const hexRe = /^#[0-9A-Fa-f]{6}$/;
        for (const m of V2_MATERIALS) {
            const art = getMaterialPixelArt(m.id);
            assert.ok(art, `missing pixel art for ${m.id}`);
            assert.equal(art.grid.length, 16, `${m.id} must have 16 rows`);
            let fgCount = 0;
            for (const [r, line] of art.grid.entries()) {
                assert.equal(line.length, 16, `${m.id} row ${r} must have 16 cols (got ${line.length})`);
                for (const ch of line) {
                    if (ch === '.') continue;
                    fgCount += 1;
                    assert.ok(art.palette[ch], `${m.id} uses undefined palette char '${ch}'`);
                    assert.match(art.palette[ch], hexRe, `${m.id} invalid hex ${art.palette[ch]}`);
                }
            }
            assert.ok(fgCount >= 30, `${m.id} foreground pixels too sparse (${fgCount})`);
        }
        assert.equal(Object.keys(MATERIAL_PIXEL_ARTS).length, 16);
    });

    it('runs global common pool pity, cross-scene rare pity, and 10->1 direct rare crafting', async () => {
        let nowMs = Date.parse('2026-12-30T02:00:00.000Z');
        let rngVal = 0.99;
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => new Date(nowMs), rngFn: () => rngVal });

        await engine.dispatch('player/state');
        const doc = engine.doc;
        for (let lv = 1; lv <= 50; lv++) {
            doc.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: new Date(nowMs).toISOString(), adUnlocked: false };
        }
        doc.account.stamina = 30;
        doc.account.cores = 2000;

        // Miss twice on different campaign levels (1 and 2) -> global common pool pity guarantees on level 3
        for (const lv of [1, 2]) {
            const s = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: lv, requestId: `cp_miss_${lv}` });
            const f = await engine.dispatch('battle/finish', { sessionId: s.data.sessionId, result: 'won', stars: 3 });
            assert.equal(f.data.materialsDropped.length, 0);
        }
        const stMid = await engine.dispatch('player/state');
        const poolPity = stMid.data.state.dropPities.find((p) => p.level === 0 && p.materialId === 'pool_common');
        assert.equal(poolPity?.missCount, 2);

        rngVal = 0.9999; // 1.0 pity guarantees common drop, and 0.9999 picks last common material
        const s3 = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 3, requestId: 'cp_hit_3' });
        const f3 = await engine.dispatch('battle/finish', { sessionId: s3.data.sessionId, result: 'won', stars: 3 });
        assert.equal(f3.data.materialsDropped.length, 1);
        const droppedCommon = V2_MATERIALS.find((m) => m.id === f3.data.materialsDropped[0].materialId);
        assert.equal(droppedCommon?.quality, 'common');

        // Cross-scene rare pity: miss mat_energy_rare at level 10 -> inherited at level 50!
        rngVal = 0.99;
        const s10 = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 10, requestId: 'rare_miss_10' });
        await engine.dispatch('battle/finish', { sessionId: s10.data.sessionId, result: 'won', stars: 3 });
        const stRare = await engine.dispatch('player/state');
        const rPity = stRare.data.state.dropPities.find((p) => p.level === 0 && p.materialId === 'mat_energy_rare');
        assert.equal(rPity?.missCount, 1);

        // Overclock gives 1.0x cores (no extra cores)
        doc.inventory['booster:booster_overclock'] = 1;
        const sOc = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 1, boosterId: 'booster_overclock', requestId: 'oc_no_extra_cores' });
        const fOc = await engine.dispatch('battle/finish', { sessionId: sOc.data.sessionId, result: 'won', stars: 3 });
        assert.equal(fOc.data.overclockApplied, true);
        assert.equal(fOc.data.coresAwarded, 28 + 12); // base 28 + no-revive 12, zero core multiplier

        // Research Lab Lv.3 allows 10 common -> 1 rare direct synthesis
        doc.buildings.research_lab.level = 3;
        doc.buildings.research_lab.status = 'idle';
        doc.inventory['material:mat_circuit_common'] = 10;
        const directStart = await engine.dispatch('base/craft/start', { recipeId: 'synth_circuit_rare_direct', requestId: 'dir_1' });
        assert.equal(directStart.ok, true);
        assert.equal(doc.inventory['material:mat_circuit_common'], 0);
        nowMs += 4600 * 1000;
        const directClaim = await engine.dispatch('base/craft/claim', {
            buildingId: 'research_lab',
            entryId: directStart.data.entry.id,
            requestId: 'dir_claim_1',
        });
        assert.equal(directClaim.ok, true);
        assert.equal(directClaim.data.output.itemId, 'mat_circuit_rare');
        assert.equal(directClaim.data.newQuantity, 1);
    });
});
