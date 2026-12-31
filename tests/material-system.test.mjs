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
    getDropSignalHint,
    getItemInventoryCap,
    getLevelDropMaterials,
    getMaterialDropLevels,
    getQualityColor,
    getQualityLabel,
    ITEM_INVENTORY_CAPS,
    MAX_DROP_CHANCE,
    SCENE_COMMON_BIAS,
    V2_AD_RULES,
    V2_BOOSTERS,
    V2_BUILDINGS,
    V2_CRAFT_RECIPES,
    V2_MATERIALS,
    V2_STAMINA_RULES,
} = await import('../assets/scripts/data/V2Config.ts');
const { MATERIAL_PIXEL_ARTS, WAREHOUSE_ITEM_PIXEL_ARTS, getMaterialPixelArt, getWarehouseItemPixelArt } = await import('../assets/scripts/data/MaterialPixelArt.ts');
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

        // Total building upgrade core sink: 4 base buildings (30,080) + mother_matrix 5 tiers (33,000) = 63,080
        const totalCores = V2_BUILDINGS.reduce(
            (sum, b) => sum + b.levels.reduce((s, l) => s + l.upgradeCores, 0),
            0
        );
        assert.equal(totalCores, 63080);

        // Daily rotating drop parity across multiple days + uniqueness + early-access constraints
        const testDays = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'];
        for (const dk of testDays) {
            for (const m of V2_MATERIALS) {
                assert.deepEqual(
                    getMaterialDropLevels(m.id, dk),
                    cloudCfg.getMaterialDropLevels(m.id, dk),
                    `drop levels mismatch for ${m.id} on ${dk}`
                );
            }
            for (let lv = 1; lv <= 200; lv++) {
                assert.deepEqual(
                    getLevelDropMaterials(lv, dk).map((x) => x.id),
                    cloudCfg.getLevelDropMaterials(lv, dk).map((x) => x.id),
                    `level ${lv} drops mismatch on ${dk}`
                );
            }
            const seenUncommon = new Set();
            const seenRare = new Set();
            for (let lv = 1; lv <= 80; lv++) {
                for (const m of getLevelDropMaterials(lv, dk)) {
                    if (m.quality === 'uncommon') seenUncommon.add(m.id);
                    if (m.quality === 'rare') seenRare.add(m.id);
                }
            }
            assert.equal(seenUncommon.size, 4, `first 4 scenes must cover all uncommon on ${dk}`);
            assert.equal(seenRare.size, 4, `first 4 scenes must cover all rare on ${dk}`);
            assert.equal(getLevelDropMaterials(1, dk).length, 0, 'Lv.1 must stay free of targeted drops');
            assert.equal(getLevelDropMaterials(2, dk).length, 0, 'Lv.2 must stay free of targeted drops');
            for (let scIdx = 0; scIdx < 10; scIdx++) {
                const start = scIdx * 20 + 1;
                const end = start + 19;
                let uEarly = 0;
                let rMid = 0;
                let total = 0;
                for (let lv = start; lv <= end; lv++) {
                    const ms = getLevelDropMaterials(lv, dk);
                    assert.ok(ms.length <= 1, `scene ${scIdx} lv ${lv} must not overlap drops`);
                    total += ms.length;
                    const offset = lv - start + 1;
                    for (const m of ms) {
                        if (m.quality === 'uncommon' && offset <= 9) uEarly += 1;
                        if (m.quality === 'rare' && offset >= 6 && offset <= 12) rMid += 1;
                    }
                }
                assert.equal(total, 4, `scene ${scIdx} should have 2 uncommon + 2 rare on ${dk}`);
                assert.equal(uEarly, 1, `scene ${scIdx} should have 1 early uncommon on ${dk}`);
                assert.equal(rMid, 1, `scene ${scIdx} should have 1 mid rare on ${dk}`);
            }
        }
        // Consecutive days genuinely rotate drop locations
        const dayDiffs = V2_MATERIALS
            .filter((m) => m.quality === 'uncommon' || m.quality === 'rare')
            .filter((m) => JSON.stringify(getMaterialDropLevels(m.id, '2026-12-28')) !== JSON.stringify(getMaterialDropLevels(m.id, '2026-12-29')));
        assert.ok(dayDiffs.length > 0, 'daily drop rotation must change positions across days');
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

        const whKeys = [
            'stamina_pack_small', 'stamina_pack_medium', 'stamina_refill', 'booster_build_speedup',
        ];
        for (const id of whKeys) {
            const art = getWarehouseItemPixelArt(id);
            assert.ok(art, `missing warehouse item pixel art for ${id}`);
            assert.equal(art.grid.length, 16, `${id} must have 16 rows`);
            for (const [r, line] of art.grid.entries()) {
                assert.equal(line.length, 16, `${id} row ${r} must have 16 cols`);
                for (const ch of line) {
                    if (ch === '.') continue;
                    assert.ok(art.palette[ch], `${id} uses undefined palette char '${ch}'`);
                    assert.match(art.palette[ch], hexRe, `${id} invalid hex ${art.palette[ch]}`);
                }
            }
        }
        assert.equal(Object.keys(WAREHOUSE_ITEM_PIXEL_ARTS).length, 4);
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

        rngVal = 0.89; // Below 90% cap guarantees common drop, then 0.89 picks a common material
        const s3 = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 3, requestId: 'cp_hit_3' });
        const f3 = await engine.dispatch('battle/finish', { sessionId: s3.data.sessionId, result: 'won', stars: 3 });
        assert.equal(f3.data.materialsDropped.length, 1);
        const droppedCommon = V2_MATERIALS.find((m) => m.id === f3.data.materialsDropped[0].materialId);
        assert.equal(droppedCommon?.quality, 'common');

        // Cross-scene rare pity: miss mat_energy_rare at today's first rotated drop level -> inherited globally!
        const rareLevels = getMaterialDropLevels('mat_energy_rare', '2026-12-30');
        assert.ok(rareLevels.length >= 2);
        rngVal = 0.99;
        const sRare = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: rareLevels[0], requestId: 'rare_miss_rot' });
        await engine.dispatch('battle/finish', { sessionId: sRare.data.sessionId, result: 'won', stars: 3 });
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

    it('enforces V2.2 90% drop cap, scarce stamina packs, fuzzy hints, and item inventory caps with overflow conversion', async () => {
        // Dual-end V2.2 constants parity
        assert.equal(MAX_DROP_CHANCE, 0.9);
        assert.equal(cloudCfg.MAX_DROP_CHANCE, 0.9);
        assert.equal(V2_STAMINA_RULES.levelCost, 5);
        assert.equal(cloudCfg.LEVEL_STAMINA_COST, 5);
        assert.equal(V2_STAMINA_RULES.regenSeconds, 480);
        assert.equal(cloudCfg.STAMINA_REGEN_SECONDS, 480);
        assert.equal(V2_AD_RULES.stamina_refill.dailyLimit, 3);
        assert.equal(V2_AD_RULES.stamina_refill.staminaAmount, 10);
        assert.deepEqual(ITEM_INVENTORY_CAPS, cloudCfg.ITEM_INVENTORY_CAPS);
        assert.equal(getItemInventoryCap('stamina_pack', 'stamina_pack_small'), 5);
        assert.equal(getItemInventoryCap('prop', 'undo'), 3);
        assert.equal(getItemInventoryCap('prop', 'magnet'), 3);
        assert.equal(getItemInventoryCap('prop', 'extra_slot'), 3);
        assert.equal(getItemInventoryCap('prop', 'shuffle'), 3);
        assert.equal(getItemInventoryCap('booster', 'booster_overclock'), 3);
        assert.equal(getItemInventoryCap('booster', 'booster_build_speedup'), 3);

        // No daily mission awards stamina packs
        for (const dm of cloudCfg.DAILY_MISSION_POOL) {
            const hasPack = (dm.rewardItems || []).some((it) => it.itemType === 'stamina_pack');
            assert.equal(hasPack, false, `daily mission ${dm.id} must not award stamina_pack`);
        }

        // No material pity curve exceeds 0.90
        for (const m of V2_MATERIALS) {
            assert.ok(m.pityCurve.every((p) => p <= 0.9), `${m.id} pityCurve exceeds 0.90`);
        }
        assert.ok(COMMON_POOL_PITY_CURVE.every((p) => p <= 0.9));

        // Fuzzy hint copy never contains exact guarantee wording
        for (const v of [0.2, 0.4, 0.6, 0.9]) {
            const h = getDropSignalHint(v);
            assert.ok(!/必得|必出|%/.test(h.hintText + h.levelLabel), `fuzzy hint leaked exact wording: ${h.hintText}`);
        }

        // Inventory cap enforcement: ad blocked, workshop start checks queued count, mission converts overflow to cores, legacy over-cap kept
        let nowMs = Date.parse('2026-12-30T06:00:00.000Z');
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => new Date(nowMs), rngFn: () => 0.95 });
        await engine.dispatch('player/state');
        const doc = engine.doc;

        // Legacy over-cap stock is NOT deducted
        doc.inventory['prop:shuffle'] = 8;
        const stLegacy = await engine.dispatch('player/state');
        const shuffleItem = stLegacy.data.state.inventory.find((i) => i.itemId === 'shuffle');
        assert.equal(shuffleItem.quantity, 8);

        // Ad reward blocked at cap
        const adCap = await engine.dispatch('ad/reward', { adScene: 'prop_shuffle', requestId: 'ad_sh_cap' });
        assert.equal(adCap.ok, false);
        assert.equal(adCap.code, 'ITEM_CAP_REACHED');

        // Workshop start blocks when owned + queued reaches cap (undo cap = 3; use Lv.2 for 2 queue slots)
        doc.buildings.supply_workshop.level = 2;
        doc.buildings.supply_workshop.status = 'idle';
        doc.account.cores = 2000;
        doc.inventory['material:mat_mech_common'] = 10;
        doc.inventory['material:mat_circuit_common'] = 10;
        doc.inventory['prop:undo'] = 2;
        const u1 = await engine.dispatch('base/craft/start', { recipeId: 'craft_prop_undo', requestId: 'u_cap_1' });
        assert.equal(u1.ok, true);
        const u2 = await engine.dispatch('base/craft/start', { recipeId: 'craft_prop_undo', requestId: 'u_cap_2' });
        assert.equal(u2.ok, false);
        assert.equal(u2.code, 'ITEM_CAP_REACHED');

        // Craft claim keeps item in queue if stock became full meanwhile
        doc.inventory['prop:undo'] = 3;
        nowMs += 400 * 1000;
        const uClaim = await engine.dispatch('base/craft/claim', {
            buildingId: 'supply_workshop',
            entryId: u1.data.entry.id,
            requestId: 'u_cap_claim',
        });
        assert.equal(uClaim.ok, false);
        assert.equal(uClaim.code, 'ITEM_CAP_REACHED');
        assert.equal(doc.buildings.supply_workshop.craftQueue.length, 1);

        // Mission claim converts overflow stamina_pack_small (cap 5) into +120 cores
        doc.inventory['stamina_pack:stamina_pack_small'] = 5;
        doc.missions['permanent::con_build_research_lab'] = {
            missionId: 'con_build_research_lab',
            periodKey: 'permanent',
            category: 'construction',
            progress: 1,
            target: 1,
            status: 'claimable',
        };
        const coresBefore = doc.account.cores;
        const mClaim = await engine.dispatch('mission/claim', {
            missionId: 'con_build_research_lab',
            periodKey: 'permanent',
            requestId: 'm_ov_1',
        });
        assert.equal(mClaim.ok, true);
        assert.equal(mClaim.data.overflowConvertedCores, 120);
        assert.equal(mClaim.data.itemsGranted.length, 0);
        assert.equal(doc.inventory['stamina_pack:stamina_pack_small'], 5);
        assert.equal(doc.account.cores, coresBefore + 150 + 120);

        // Energy core Lv.3 slowly yields 1 small pack after 12h
        doc.buildings.energy_core.level = 3;
        doc.buildings.energy_core.prodLastClaimAt = new Date(nowMs - 13 * 3600 * 1000).toISOString();
        const stLv3 = await engine.dispatch('player/state');
        const coreB = stLv3.data.state.buildings.find((b) => b.buildingId === 'energy_core');
        assert.equal(coreB.pendingYield.pendingStaminaPacks, 1);
    });
});
