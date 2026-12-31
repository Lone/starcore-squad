import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./_ts-loader.mjs', import.meta.url));

const {
    DEFAULT_RUNTIME_MODE,
    getRuntimeMode,
    isStandaloneMode,
    setRuntimeMode,
    resetRuntimeMode,
} = await import('../assets/scripts/core/RuntimeConfig.ts');
const {
    Platform,
    setPlatformAdapter,
    resetPlatformAdapter,
} = await import('../assets/scripts/platform/Platform.ts');
const { WechatPlatformAdapter } = await import('../assets/scripts/platform/adapters/WechatPlatformAdapter.ts');
const {
    getServiceAdapter,
    resetServiceAdapter,
} = await import('../assets/scripts/net/ServiceAdapterFactory.ts');
const { LocalGameServiceAdapter } = await import('../assets/scripts/net/adapters/LocalGameServiceAdapter.ts');
const { WechatCloudServiceAdapter } = await import('../assets/scripts/net/adapters/WechatCloudServiceAdapter.ts');
const {
    LocalSaveStore,
    STANDALONE_SAVE_KEY,
    STANDALONE_SAVE_BACKUP_KEY,
} = await import('../assets/scripts/net/LocalSaveStore.ts');
const { LocalGameEngine } = await import('../assets/scripts/net/LocalGameEngine.ts');

afterEach(() => {
    resetRuntimeMode();
    resetServiceAdapter();
    resetPlatformAdapter();
    new LocalSaveStore().clear();
});

describe('LocalGameEngine standalone lifecycle', () => {
    it('supports full V2.0 parity: stamina, PRD pity, offline yield cap, buildings, crafting, missions, and ad quotas', async () => {
        let nowMs = Date.parse('2026-12-29T04:00:00.000Z');
        let rngVal = 0.99;
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({
            store,
            nowFn: () => new Date(nowMs),
            rngFn: () => rngVal,
        });

        // 1. Initial state
        const initRes = await engine.dispatch('player/state');
        assert.equal(initRes.ok, true);
        assert.equal(initRes.data.state.account.cores, 120);
        assert.equal(initRes.data.state.account.stamina, 30);
        assert.equal(initRes.data.state.user.nickName, '星河队长');
        assert.equal(initRes.data.state.missions.filter((m) => m.category === 'daily').length, 3);

        // 2. Tutorial & early free levels (1~3 free first clear)
        const tutStart = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 0, requestId: 'req_tut_1' });
        assert.equal(tutStart.ok, true);
        assert.equal(tutStart.data.staminaCost, 0);
        const tutWin = await engine.dispatch('battle/finish', { sessionId: tutStart.data.sessionId, result: 'won', stars: 3 });
        assert.equal(tutWin.ok, true);
        assert.equal(tutWin.data.coresAwarded, 30);

        // Level 1: first clear free, force miss -> pity increases
        const l1Start = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 1, requestId: 'req_l1_1' });
        assert.equal(l1Start.data.staminaCost, 0);
        const l1Win = await engine.dispatch('battle/finish', { sessionId: l1Start.data.sessionId, result: 'won', stars: 3, highEfficiency: true });
        assert.equal(l1Win.ok, true);
        assert.equal(l1Win.data.performanceBonus, 20);
        assert.equal(l1Win.data.materialsDropped.length, 0);
        assert.equal(l1Win.data.pityUpdates[0].missCount, 1);

        // Replay level 1 costs 5 stamina (V2.2), idempotent requestId returns same session
        const l1Replay = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 1, requestId: 'req_l1_r1' });
        assert.equal(l1Replay.data.staminaCost, 5);
        assert.equal(l1Replay.data.remainingStamina, 25);
        const l1ReplayDup = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 1, requestId: 'req_l1_r1' });
        assert.equal(l1ReplayDup.data.replayed, true);
        assert.equal(l1ReplayDup.data.sessionId, l1Replay.data.sessionId);

        // Force drop hit
        rngVal = 0.01;
        const l1Win2 = await engine.dispatch('battle/finish', { sessionId: l1Replay.data.sessionId, result: 'won', stars: 3 });
        assert.equal(l1Win2.data.materialsDropped.length, 1);
        assert.equal(l1Win2.data.pityUpdates[0].missCount, 0);

        // 3. Clear levels 2 & 3 to unlock research_lab and con_clear_3
        const l2s = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 2, requestId: 'req_l2_1' });
        await engine.dispatch('battle/finish', { sessionId: l2s.data.sessionId, result: 'won', stars: 3 });
        const l3s = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 3, requestId: 'req_l3_1' });
        await engine.dispatch('battle/finish', { sessionId: l3s.data.sessionId, result: 'won', stars: 3 });

        const after3 = await engine.dispatch('player/state');
        const con3 = after3.data.state.missions.find((m) => m.missionId === 'con_clear_3');
        assert.equal(con3.status, 'claimable');
        const claimCon3 = await engine.dispatch('mission/claim', { missionId: 'con_clear_3', periodKey: 'permanent', requestId: 'm_con3' });
        assert.equal(claimCon3.ok, true);
        assert.equal(claimCon3.data.coresReward, 120);
        assert.equal(claimCon3.data.itemsGranted[0].itemId, 'mat_crystal_common');

        // 4. Advance clock 24h -> Lv.1 energy_core produces 180 cores capped at 12h and 0 stamina packs (Lv.3 unlocks slow pack regen)
        nowMs += 24 * 3600 * 1000;
        const claimProd = await engine.dispatch('base/building/claim', { buildingId: 'energy_core', requestId: 'clm_prod_1' });
        assert.equal(claimProd.ok, true);
        assert.equal(claimProd.data.wasCapped, true);
        assert.equal(claimProd.data.claimedCores, 180);
        assert.equal(claimProd.data.claimedStaminaPacks, 0);

        // Nothing to claim immediately afterwards
        const claimProdAgain = await engine.dispatch('base/building/claim', { buildingId: 'energy_core', requestId: 'clm_prod_2' });
        assert.equal(claimProdAgain.ok, false);
        assert.equal(claimProdAgain.code, 'NOTHING_TO_CLAIM');

        // Use stamina pack granted by upgrading/mission later: seed 1 small pack to verify item/use
        engine.doc.inventory['stamina_pack:stamina_pack_small'] = 1;
        const usePack = await engine.dispatch('item/use', { itemId: 'stamina_pack_small', quantity: 1, requestId: 'use_p1' });
        assert.equal(usePack.ok, true);
        assert.equal(usePack.data.staminaGained, 10);

        // 5. Build research_lab (timed construction 60s) -> speedup / advance -> craft recipe
        const buildLab = await engine.dispatch('base/building/upgrade', { buildingId: 'research_lab', requestId: 'upg_lab_1' });
        assert.equal(buildLab.ok, true);
        assert.equal(buildLab.data.status, 'upgrading');
        assert.equal(buildLab.data.targetLevel, 1);
        assert.equal(buildLab.data.durationSeconds, 60);
        // Duplicate upgrade while upgrading is rejected
        const buildLabDup = await engine.dispatch('base/building/upgrade', { buildingId: 'research_lab', requestId: 'upg_lab_dup' });
        assert.equal(buildLabDup.ok, false);
        assert.equal(buildLabDup.code, 'BUILDING_UPGRADING');
        nowMs += 61 * 1000;
        await engine.dispatch('player/state');
        assert.equal(engine.doc.buildings.research_lab.level, 1);

        // Build research_lab spends 2 mat_crystal_common -> verify shortage before farming more
        const craftShort = await engine.dispatch('base/craft/start', { recipeId: 'synth_crystal_uncommon', requestId: 'crf_short' });
        assert.equal(craftShort.ok, false);
        assert.equal(craftShort.code, 'INSUFFICIENT_ITEM');

        // Replay level 1 until we have 3 mat_crystal_common (cost of synth_crystal_uncommon)
        engine.doc.inventory['material:mat_crystal_common'] = 3;
        engine.doc.account.cores = 1000;

        const craft1 = await engine.dispatch('base/craft/start', { recipeId: 'synth_crystal_uncommon', requestId: 'crf_1' });
        assert.equal(craft1.ok, true);
        const craftFull = await engine.dispatch('base/craft/start', { recipeId: 'synth_crystal_uncommon', requestId: 'crf_2' });
        assert.equal(craftFull.ok, false);
        assert.equal(craftFull.code, 'QUEUE_FULL');

        // Speedup claim before finish
        const craftClaim = await engine.dispatch('base/craft/claim', {
            buildingId: 'research_lab',
            entryId: craft1.data.entry.id,
            speedupWithCores: true,
            requestId: 'crf_clm_1',
        });
        assert.equal(craftClaim.ok, true);
        assert.ok(craftClaim.data.speedupCoresSpent > 0);
        assert.equal(craftClaim.data.newQuantity, 1);

        // 6. Ad reward quotas, cooldown, consumeImmediately, and unlock_level
        const ad1 = await engine.dispatch('ad/reward', { adScene: 'prop_magnet', requestId: 'ad_m1', consumeImmediately: true });
        assert.equal(ad1.ok, true);
        assert.equal(ad1.data.grant.consumedImmediately, true);
        assert.equal(ad1.data.grant.quantity, 0);

        const adCooldown = await engine.dispatch('ad/reward', { adScene: 'prop_magnet', requestId: 'ad_m2' });
        assert.equal(adCooldown.ok, false);
        assert.equal(adCooldown.code, 'AD_COOLDOWN');

        const stateWithAd = await engine.dispatch('player/state');
        assert.equal(stateWithAd.data.state.adQuotas.length, 1);
        assert.equal(stateWithAd.data.state.adQuotas[0].usedCount, 1);

        const adUnlock = await engine.dispatch('ad/reward', { adScene: 'unlock_level', targetLevel: 12, requestId: 'ad_ul12' });
        assert.equal(adUnlock.ok, true);
        const lockedStart = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 12, requestId: 'req_l12' });
        assert.equal(lockedStart.ok, true);

        // Advance past 30s cooldown, then locked scene level should fail with SCENE_LOCKED
        nowMs += 31 * 1000;
        const lockedSceneAd = await engine.dispatch('ad/reward', { adScene: 'unlock_level', targetLevel: 25, requestId: 'ad_ul25' });
        assert.equal(lockedSceneAd.ok, false);
        assert.equal(lockedSceneAd.code, 'SCENE_LOCKED');
    });

    it('protects against device clock rollback (monotonic watermark)', async () => {
        let nowMs = Date.parse('2026-12-29T08:00:00.000Z');
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => new Date(nowMs) });

        await engine.dispatch('player/state');
        const ad1 = await engine.dispatch('ad/reward', { adScene: 'stamina_refill', requestId: 'ad_sr_1' });
        assert.equal(ad1.ok, true);

        // Roll device clock backward by 2 days
        nowMs -= 2 * 86400 * 1000;
        const adRollback = await engine.dispatch('ad/reward', { adScene: 'stamina_refill', requestId: 'ad_sr_2' });
        assert.equal(adRollback.ok, false);
        assert.equal(adRollback.code, 'AD_COOLDOWN');
    });

    it('recovers automatically from backup key when primary save is corrupted', async () => {
        const store = new LocalSaveStore();
        store.clear();
        const engine1 = new LocalGameEngine({ store });
        await engine1.dispatch('player/profile', { nickName: '备份指挥官' });

        // Corrupt primary key
        Platform.storage.setItem(STANDALONE_SAVE_KEY, '{invalid-json');
        assert.ok(Platform.storage.getItem(STANDALONE_SAVE_BACKUP_KEY));

        const engine2 = new LocalGameEngine({ store });
        const state = await engine2.dispatch('player/state');
        assert.equal(state.ok, true);
        assert.equal(state.data.state.user.nickName, '备份指挥官');
    });

    it('manages endless rift 5-stage persistence, incremental ad refresh, single-clear guard, and free next round', async () => {
        let nowMs = Date.parse('2026-12-29T04:00:00.000Z');
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => new Date(nowMs), rngFn: () => 0.05 });

        await engine.dispatch('player/state');
        const doc = engine.doc;
        for (let lv = 1; lv <= 20; lv++) {
            doc.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: new Date(nowMs).toISOString(), adUnlocked: false };
        }
        doc.account.stamina = 30;

        // Inject an active special-material daily mission and regenerate fresh group (player/state alone must NOT re-roll)
        doc.endlessGroup = null;
        doc.missions['2026-12-29::daily_collect_rift_shard'] = {
            missionId: 'daily_collect_rift_shard',
            periodKey: '2026-12-29',
            category: 'daily',
            progress: 0,
            target: 1,
            status: 'active',
        };

        const st1 = await engine.dispatch('player/state');
        const grp1 = st1.data.state.endlessGroup;
        assert.equal(grp1.stages.length, 5);
        assert.equal(grp1.stages[0].tier, 'nightmare');
        assert.equal(grp1.freeRefreshLimit, 2);
        assert.equal(grp1.freeRefreshUsed, 0);
        assert.equal(grp1.freeRefreshRemaining, 2);
        const targetCount = grp1.stages.filter((s) => s.drops.some((d) => d.materialId === 'mat_rift_shard')).length;
        assert.ok(targetCount >= 1, `expected >=1 node dropping mat_rift_shard when rng=0.05, got ${targetCount}`);

        // Clear node 0
        const node0 = grp1.stages[0];
        const s0 = await engine.dispatch('battle/start', { mode: 'endless', levelOrWave: 1, endlessNodeId: node0.nodeId, requestId: 'e_s0' });
        assert.equal(s0.ok, true);
        assert.equal(s0.data.staminaCost, 12);
        const f0 = await engine.dispatch('battle/finish', { sessionId: s0.data.sessionId, result: 'won' });
        assert.equal(f0.ok, true);
        assert.ok(f0.data.materialsDropped.length >= 1);

        // Cannot re-enter already cleared node 0 in same round (Rule 1A)
        const s0Again = await engine.dispatch('battle/start', { mode: 'endless', levelOrWave: 1, endlessNodeId: node0.nodeId, requestId: 'e_s0_dup' });
        assert.equal(s0Again.ok, false);
        assert.equal(s0Again.code, 'ENDLESS_NODE_CLEARED');

        // Two daily free refreshes replace ONLY un-cleared 4 nodes without touching adQuotas
        const free1 = await engine.dispatch('endless/refresh', { requestId: 'e_free_1' });
        assert.equal(free1.ok, true);
        assert.equal(free1.data.refreshedCount, 4);
        assert.equal(free1.data.freeRefreshUsed, 1);
        assert.equal(free1.data.freeRefreshRemaining, 1);
        assert.equal(free1.data.endlessGroup.stages[0].nodeId, node0.nodeId);
        assert.equal(free1.data.endlessGroup.stages[0].cleared, true);
        assert.notEqual(free1.data.endlessGroup.stages[1].nodeId, grp1.stages[1].nodeId);

        const free2 = await engine.dispatch('endless/refresh', { requestId: 'e_free_2' });
        assert.equal(free2.ok, true);
        assert.equal(free2.data.refreshedCount, 4);
        assert.equal(free2.data.freeRefreshUsed, 2);
        assert.equal(free2.data.freeRefreshRemaining, 0);
        const stAfterFree = await engine.dispatch('player/state');
        assert.equal(stAfterFree.data.state.adQuotas.filter((q) => q.adScene === 'endless_refresh').length, 0);

        // 3rd free refresh fails with NO_FREE_REFRESH
        const free3 = await engine.dispatch('endless/refresh', { requestId: 'e_free_3' });
        assert.equal(free3.ok, false);
        assert.equal(free3.code, 'NO_FREE_REFRESH');

        // Fallback ad refresh replaces ONLY un-cleared 4 nodes (Rule 2A)
        const ref = await engine.dispatch('ad/reward', { adScene: 'endless_refresh', requestId: 'e_ref_1' });
        assert.equal(ref.ok, true);
        assert.equal(ref.data.grant.refreshedCount, 4);
        const stRef = await engine.dispatch('player/state');
        assert.equal(stRef.data.state.endlessGroup.stages[0].nodeId, node0.nodeId);
        assert.equal(stRef.data.state.endlessGroup.stages[0].cleared, true);
        assert.notEqual(stRef.data.state.endlessGroup.stages[1].nodeId, free2.data.endlessGroup.stages[1].nodeId);

        // Clear remaining 4 nodes then verify free endless/next_round preserves daily free refresh usage
        for (const st of stRef.data.state.endlessGroup.stages.slice(1)) {
            nowMs += 480 * 1000 * 15;
            const bs = await engine.dispatch('battle/start', { mode: 'endless', levelOrWave: st.slotIndex + 1, endlessNodeId: st.nodeId, requestId: `e_slot_${st.slotIndex}` });
            assert.equal(bs.ok, true);
            const bf = await engine.dispatch('battle/finish', { sessionId: bs.data.sessionId, result: 'won' });
            assert.equal(bf.ok, true);
        }
        const nextRound = await engine.dispatch('endless/next_round', { requestId: 'e_next_1' });
        assert.equal(nextRound.ok, true);
        assert.equal(nextRound.data.roundIndex, 2);
        assert.equal(nextRound.data.allCleared, false);
        assert.equal(nextRound.data.freeRefreshUsed, 2);
        assert.equal(nextRound.data.freeRefreshRemaining, 0);

        // Cross midnight auto-refreshes to next dayKey round 1 and resets free refreshes back to 2
        nowMs += 86400 * 1000;
        const stNextDay = await engine.dispatch('player/state');
        assert.equal(stNextDay.data.state.endlessGroup.dayKey, '2026-12-30');
        assert.equal(stNextDay.data.state.endlessGroup.roundIndex, 1);
        assert.equal(stNextDay.data.state.endlessGroup.freeRefreshUsed, 0);
        assert.equal(stNextDay.data.state.endlessGroup.freeRefreshRemaining, 2);
    });

    it('supports unlimited endless ad refresh with cooldown and caps mission target appearance at 90%', async () => {
        let nowMs = Date.parse('2026-12-29T04:00:00.000Z');
        let nextRoll = 0.95;
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => new Date(nowMs), rngFn: () => nextRoll });

        await engine.dispatch('player/state');
        const doc = engine.doc;
        for (let lv = 1; lv <= 20; lv++) {
            doc.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: new Date(nowMs).toISOString(), adUnlocked: false };
        }
        doc.endlessGroup = null;
        doc.missions['2026-12-29::daily_collect_rift_shard'] = {
            missionId: 'daily_collect_rift_shard',
            periodKey: '2026-12-29',
            category: 'daily',
            progress: 0,
            target: 1,
            status: 'active',
        };

        // Initial roll with rng=0.95 (> 90% cap) MUST NOT include target material
        const stInit = await engine.dispatch('player/state');
        const initHasTarget = stInit.data.state.endlessGroup.stages.some((s) =>
            s.drops.some((d) => d.materialId === 'mat_rift_shard')
        );
        assert.equal(initHasTarget, false, 'mission target must not be forced when rng=0.95');
        assert.equal(doc.endlessMissionMiss.counts.mat_rift_shard, 1);

        // Read-only player/state must not alter stages or miss count
        const stReadAgain = await engine.dispatch('player/state');
        assert.deepEqual(stReadAgain.data.state.endlessGroup.stages, stInit.data.state.endlessGroup.stages);
        assert.equal(doc.endlessMissionMiss.counts.mat_rift_shard, 1);

        // Consume 2 free refreshes + 6 ad refreshes (> old dailyLimit=5) with cooldown enforced
        await engine.dispatch('endless/refresh', { requestId: 'u_free_1' });
        await engine.dispatch('endless/refresh', { requestId: 'u_free_2' });

        for (let i = 1; i <= 6; i++) {
            const adOk = await engine.dispatch('ad/reward', { adScene: 'endless_refresh', requestId: `u_ad_${i}` });
            assert.equal(adOk.ok, true, `ad refresh #${i} should succeed (unlimited dailyLimit)`);
            const st = await engine.dispatch('player/state');
            assert.equal(
                st.data.state.endlessGroup.stages.some((s) => s.drops.some((d) => d.materialId === 'mat_rift_shard')),
                false,
                `refresh #${i} with rng=0.95 must still respect 90% cap`
            );
            if (i === 1) {
                nowMs += 10 * 1000;
                const cool = await engine.dispatch('ad/reward', { adScene: 'endless_refresh', requestId: 'u_ad_cool' });
                assert.equal(cool.ok, false);
                assert.equal(cool.code, 'AD_COOLDOWN');
                nowMs += 21 * 1000;
            } else {
                nowMs += 31 * 1000;
            }
        }

        // Switching rng below 90% cap hits at the top curve tier and resets miss count
        nextRoll = 0.89;
        const adHit = await engine.dispatch('ad/reward', { adScene: 'endless_refresh', requestId: 'u_ad_hit' });
        assert.equal(adHit.ok, true);
        const stHit = await engine.dispatch('player/state');
        assert.equal(
            stHit.data.state.endlessGroup.stages.some((s) => s.drops.some((d) => d.materialId === 'mat_rift_shard')),
            true
        );
        assert.equal(doc.endlessMissionMiss.counts.mat_rift_shard, 0);
    });

    it('supports space events (unlock>=40, meteor debuff, blockade guard, pirate seize/expire, shield intercept)', async () => {
        let nowMs = Date.parse('2026-12-29T04:00:00.000Z');
        let nextRoll = 0.01;
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => new Date(nowMs), rngFn: () => nextRoll });

        // Below Lv.40: never triggers space event
        const stLow = await engine.dispatch('player/state');
        assert.equal(stLow.data.state.spaceEvent, null);
        assert.equal(stLow.data.state.redDots.event, false);

        const doc = engine.doc;
        doc.account.maxClearedLevel = 45;
        doc.account.cores = 2000;
        for (let lv = 1; lv <= 45; lv++) {
            doc.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: new Date(nowMs).toISOString(), adUnlocked: false };
        }
        doc.sceneUnlocks.cyber_city = { unlockMethod: 'progress', unlockedAt: new Date(nowMs).toISOString() };
        doc.sceneUnlocks.deep_lab = { unlockMethod: 'progress', unlockedAt: new Date(nowMs).toISOString() };
        doc.inventory['material:mat_energy_common'] = 10;
        doc.inventory['material:mat_mech_common'] = 10;
        doc.inventory['material:mat_crystal_common'] = 10;
        doc.inventory['material:mat_circuit_common'] = 10;
        doc.buildings.energy_core.prodLastClaimAt = new Date(nowMs - 4 * 3600 * 1000).toISOString();

        // 1) meteor_storm (rng=0.01 picks first eligible type meteor_storm + energy_core)
        doc.spaceEventMeta.lastCheckedDayKey = '';
        const stEv = await engine.dispatch('player/state');
        const ev = stEv.data.state.spaceEvent;
        assert.ok(ev, 'expected space event after Lv.40');
        assert.equal(ev.type, 'meteor_storm');
        assert.equal(ev.targetBuildingId, 'energy_core');
        assert.equal(stEv.data.state.redDots.event, true);
        const coreB = stEv.data.state.buildings.find((b) => b.buildingId === 'energy_core');
        assert.equal(coreB.pendingYield.pendingCores, 30); // 4h * 15 = 60, damaged -50% => 30

        const res1 = await engine.dispatch('event/resolve', { eventId: ev.id, requestId: 'ev_res_1' });
        assert.equal(res1.ok, true);
        assert.equal(res1.data.coresAwarded, 40);
        assert.equal(res1.data.rewardMaterials.length, 1);

        // 2) alien_blockade never locks frontier scene (deep_lab), blocks star_mine battle/start
        doc.spaceEvent = {
            id: 'ev_blk_test',
            type: 'alien_blockade',
            status: 'active',
            dayKey: '2026-12-29',
            title: '外星舰队封锁',
            description: 'test',
            effectText: 'test',
            createdAt: new Date(nowMs).toISOString(),
            expiresAt: new Date(nowMs + 24 * 3600 * 1000).toISOString(),
            targetSceneId: 'star_mine',
            seizedMaterials: [],
            repairCostCores: 180,
            repairCostMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 2 }],
            rewardPreview: { cores: 60, rewardText: 'test' },
            shieldIntercepted: false,
        };
        const blkStart = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 1, requestId: 'blk_s1' });
        assert.equal(blkStart.ok, false);
        assert.equal(blkStart.code, 'SCENE_EVENT_BLOCKED');
        const resBlk = await engine.dispatch('event/resolve', { eventId: 'ev_blk_test', requestId: 'ev_res_blk' });
        assert.equal(resBlk.ok, true);

        // 3) pirate_raid seizes common materials, restores on resolve, loses on 24h expiry
        doc.spaceEvent = null;
        doc.spaceEventMeta.lastCheckedDayKey = '';
        nextRoll = 0.7; // with quietDays=0? force hit with quietDays=2 (0.90)
        doc.spaceEventMeta.consecutiveQuietDays = 2;
        const beforeCommon = doc.inventory['material:mat_energy_common'];
        // Directly construct pirate_raid via high index rng sequence
        let seq = [0.1, 0.9, 0.9];
        let sIdx = 0;
        const engPirate = new LocalGameEngine({
            store,
            nowFn: () => new Date(nowMs),
            rngFn: () => seq[sIdx++ % seq.length],
        });
        doc.spaceEventMeta.lastCheckedDayKey = '';
        engPirate.doc = doc;
        const stPirate = await engPirate.dispatch('player/state');
        const pEv = stPirate.data.state.spaceEvent;
        assert.equal(pEv.type, 'pirate_raid');
        assert.ok(pEv.seizedMaterials.length >= 1);
        const seizedSum = pEv.seizedMaterials.reduce((s, x) => s + x.quantity, 0);
        assert.ok(seizedSum >= 2 && seizedSum <= 3);
        const afterSeize = doc.inventory['material:mat_energy_common'];
        assert.ok(afterSeize <= beforeCommon);

        // Expire pirate event -> seized materials remain gone (suppress next-day re-roll to assert pure expiry)
        const totalCommonAfterSeize = ['mat_energy_common', 'mat_mech_common', 'mat_crystal_common', 'mat_circuit_common']
            .reduce((sum, id) => sum + (doc.inventory[`material:${id}`] || 0), 0);
        doc.spaceEventMeta.lastCheckedDayKey = '2026-12-30';
        nowMs += 25 * 3600 * 1000;
        const stExpired = await engPirate.dispatch('player/state');
        assert.equal(stExpired.data.state.spaceEvent, null);
        const totalCommonAfterExpire = ['mat_energy_common', 'mat_mech_common', 'mat_crystal_common', 'mat_circuit_common']
            .reduce((sum, id) => sum + (doc.inventory[`material:${id}`] || 0), 0);
        assert.equal(totalCommonAfterExpire, totalCommonAfterSeize);

        // 4) Shield charge (4 common -> 100%) intercepts next crisis into free shield_intercepted reward
        const ch1 = await engine.dispatch('event/shield_charge', { materialId: 'mat_crystal_common', quantity: 4, requestId: 'sh_1' });
        assert.equal(ch1.ok, true);
        assert.equal(ch1.data.charge, 100);
        const chFull = await engine.dispatch('event/shield_charge', { materialId: 'mat_crystal_common', quantity: 1, requestId: 'sh_2' });
        assert.equal(chFull.ok, false);
        assert.equal(chFull.code, 'SHIELD_ALREADY_FULL');

        nextRoll = 0.01;
        doc.spaceEvent = null;
        doc.spaceEventMeta.lastCheckedDayKey = '';
        const stShieldEv = await engine.dispatch('player/state');
        assert.equal(stShieldEv.data.state.spaceEvent.shieldIntercepted, true);
        assert.equal(stShieldEv.data.state.baseShield.charge, 0);
        const resShield = await engine.dispatch('event/resolve', {
            eventId: stShieldEv.data.state.spaceEvent.id,
            requestId: 'ev_res_shield',
        });
        assert.equal(resShield.ok, true);
        assert.equal(resShield.data.shieldIntercepted, true);
        assert.equal(resShield.data.coresAwarded, 60);
    });

    it('supports scene star milestones (20/40/60) and mother_matrix 5-tier passives', async () => {
        let nowMs = Date.parse('2026-12-30T04:00:00.000Z');
        let rngVal = 0.92;
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => new Date(nowMs), rngFn: () => rngVal });

        await engine.dispatch('player/state');
        const doc = engine.doc;
        doc.account.cores = 50000;
        doc.account.stamina = 30;
        doc.account.maxClearedLevel = 100;
        // 19 关 * 3 星 + 第 20 关 2 星 = 59 星（已达 20★ / 40★，未达 60★）；21~100 关已通用于验证 5 阶门槛
        for (let lv = 1; lv <= 100; lv++) {
            doc.levels[String(lv)] = {
                bestStars: lv === 20 ? 2 : 3,
                clearCount: 1,
                firstClearedAt: new Date(nowMs).toISOString(),
                adUnlocked: false,
            };
        }
        // 当前星域总星数 = 59 星

        const stBefore = await engine.dispatch('player/state');
        const ms1 = stBefore.data.state.sceneMilestones.find((s) => s.sceneId === 'star_mine');
        assert.equal(ms1.stars, 59);
        assert.equal(ms1.tiers.find((t) => t.targetStars === 20).status, 'claimable');
        assert.equal(ms1.tiers.find((t) => t.targetStars === 40).status, 'claimable');
        assert.equal(ms1.tiers.find((t) => t.targetStars === 60).status, 'locked');
        assert.equal(stBefore.data.state.redDots.sceneMilestone, true);

        // 领取 20★ 宝箱（含幂等防重领）
        const c20 = await engine.dispatch('scene/milestone/claim', { sceneId: 'star_mine', targetStars: 20, requestId: 'ms_20_1' });
        assert.equal(c20.ok, true);
        assert.equal(c20.data.coresReward, 220);
        const c20Dup = await engine.dispatch('scene/milestone/claim', { sceneId: 'star_mine', targetStars: 20, requestId: 'ms_20_2' });
        assert.equal(c20Dup.ok, false);
        assert.equal(c20Dup.code, 'MILESTONE_ALREADY_CLAIMED');

        // 60★ 未达标不可领
        const c60Fail = await engine.dispatch('scene/milestone/claim', { sceneId: 'star_mine', targetStars: 60, requestId: 'ms_60_fail' });
        assert.equal(c60Fail.ok, false);
        assert.equal(c60Fail.code, 'MILESTONE_NOT_READY');

        // 补充全部稀有与传说材料，测试 mother_matrix 1~5 阶升级及 5 项被动
        for (const mId of [
            'mat_energy_common', 'mat_energy_rare', 'mat_mech_rare', 'mat_crystal_rare', 'mat_circuit_rare',
            'mat_rift_shard', 'mat_void_core', 'mat_astral_essence', 'mat_genesis_relic',
        ]) {
            doc.inventory[`material:${mId}`] = 20;
        }
        doc.buildings.research_lab.level = 1; // craftTimeMultiplier = 1.0

        // 升至 Lv.1：护盾单次 +25% -> +35%（推进施工时间自动完工）
        const u1 = await engine.dispatch('base/building/upgrade', { buildingId: 'mother_matrix', requestId: 'mm_u1' });
        assert.equal(u1.ok, true);
        assert.equal(u1.data.status, 'upgrading');
        assert.equal(u1.data.targetLevel, 1);
        nowMs += 901 * 1000;
        const stLv1 = await engine.dispatch('player/state');
        assert.equal(stLv1.data.state.baseShield.chargePerCommon, 35);
        const sh = await engine.dispatch('event/shield_charge', { materialId: 'mat_energy_common', quantity: 1, requestId: 'mm_sh1' });
        assert.equal(sh.data.charge, 35);

        // 升至 Lv.2：制造耗时 -15%（1200s * 0.85 = 1020s）
        assert.equal((await engine.dispatch('base/building/upgrade', { buildingId: 'mother_matrix', requestId: 'mm_u2' })).ok, true);
        nowMs += 1801 * 1000;
        await engine.dispatch('player/state');
        const craft = await engine.dispatch('base/craft/start', { recipeId: 'synth_energy_uncommon', requestId: 'mm_cr1' });
        assert.equal(craft.ok, true);
        assert.equal((Date.parse(craft.data.entry.finishAt) - Date.parse(craft.data.entry.startedAt)) / 1000, 1020);

        // 升至 Lv.3~5
        for (let t = 3; t <= 5; t++) {
            assert.equal((await engine.dispatch('base/building/upgrade', { buildingId: 'mother_matrix', requestId: `mm_u${t}` })).ok, true);
            nowMs += 7201 * 1000;
            await engine.dispatch('player/state');
        }

        // Lv.5: 掉率 +5% 仍封顶 90%，通关晶核 +15%
        rngVal = 0.905; // 必须 > 0.90（即使有 +5% 加成也不能超过 90% 上限）
        const bs = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 20, requestId: 'mm_b1' });
        const bf = await engine.dispatch('battle/finish', { sessionId: bs.data.sessionId, result: 'won', stars: 3, usedRevive: true });
        assert.equal(bf.ok, true);
        assert.equal(bf.data.materialsDropped.length, 0);
        // 第 20 关为 32×32 攻坚关：baseCores = 28*5 = 140，非首通无 perfBonus，×1.15 = Math.round(140 * 1.15) = 161
        assert.equal(bf.data.coresAwarded, Math.round(140 * 1.15));
    });
});

describe('RuntimeConfig online/standalone switching', () => {
    it('defaults to online mode and isolates cloud & rank when switched to standalone while keeping rewarded ads', async () => {
        assert.equal(DEFAULT_RUNTIME_MODE, 'online');
        assert.equal(getRuntimeMode(), 'online');
        assert.equal(isStandaloneMode(), false);

        let cloudInitCalls = 0;
        let rankSyncCalls = 0;
        const mockWx = {
            getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 812, screenWidth: 375, screenHeight: 812 }),
            shareAppMessage: () => {},
            getOpenDataContext: () => ({ canvas: {}, postMessage: () => {} }),
            setUserCloudStorage: () => { rankSyncCalls += 1; },
            createRewardedVideoAd: () => ({ onLoad: () => {}, onClose: () => {}, onError: () => {}, load: async () => {}, show: async () => {} }),
            cloud: {
                init: () => { cloudInitCalls += 1; },
                callFunction: () => {},
            },
        };
        setPlatformAdapter(new WechatPlatformAdapter({ wxApi: mockWx, requirePluginFn: null }));

        // Online mode -> WeChat Cloud + OpenData rank
        assert.equal(Platform.caps.cloudFunction, true);
        assert.equal(Platform.caps.friendRank, 'open_data');
        assert.equal(Platform.caps.rewardedAd, true);
        assert.ok(getServiceAdapter() instanceof WechatCloudServiceAdapter);

        // Standalone mode -> LocalGameServiceAdapter + self_only rank + ZERO cloud/rank calls + ads kept!
        setRuntimeMode('standalone');
        resetServiceAdapter();
        assert.equal(isStandaloneMode(), true);
        assert.equal(Platform.caps.cloudFunction, false);
        assert.equal(Platform.caps.friendRank, 'self_only');
        assert.equal(Platform.caps.rewardedAd, true);
        assert.ok(getServiceAdapter() instanceof LocalGameServiceAdapter);

        assert.equal(Platform.network.isCloudAvailable(), false);
        assert.equal(Platform.network.initCloud('env'), false);
        assert.equal(Platform.rank.syncScore({ maxLevel: 5, totalStars: 12, totalCores: 300, bestWave: 0 }), false);
        assert.equal(cloudInitCalls, 0);
        assert.equal(rankSyncCalls, 0);
    });
});

describe('Ad-unlock sequential mainline & Event battle flow', () => {
    it('does not chain-unlock next level or skip currentLevel when clearing an ad-unlocked jump level', async () => {
        const store = new LocalSaveStore();
        store.clear();
        const nowMs = Date.parse('2026-12-31T01:00:00.000Z');
        const engine = new LocalGameEngine({
            store,
            nowFn: () => new Date(nowMs),
            rngFn: () => 0.5,
        });
        await engine.dispatch('player/state');
        const doc = engine.doc;
        doc.account.stamina = 100;
        // 仅通关第 1 关，正常主线应停在第 2 关
        doc.levels['1'] = { bestStars: 3, clearCount: 1, firstClearedAt: new Date(nowMs).toISOString(), adUnlocked: false };
        doc.account.currentLevel = 2;
        doc.account.maxClearedLevel = 1;

        // 广告解锁第 12 关并通关
        const ul = await engine.dispatch('ad/reward', { adScene: 'unlock_level', targetLevel: 12, requestId: 'ad_jmp_12' });
        assert.equal(ul.ok, true);
        const s12 = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 12, requestId: 'bs_jmp_12' });
        assert.equal(s12.ok, true);
        const f12 = await engine.dispatch('battle/finish', { sessionId: s12.data.sessionId, result: 'won', stars: 3 });
        assert.equal(f12.ok, true);

        const stAfterJump = await engine.dispatch('player/state');
        assert.equal(stAfterJump.data.state.account.currentLevel, 2, 'currentLevel must remain on normal mainline');
        // 第 13 关不得被跳关顺带解锁
        const s13Locked = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 13, requestId: 'bs_jmp_13' });
        assert.equal(s13Locked.ok, false);
        assert.equal(s13Locked.code, 'LEVEL_LOCKED');

        // 补通 2~10 后仍锁 13；再通第 11 关时自动跳过已通的 12，主线推进至 13 并解锁 13
        for (let lv = 2; lv <= 10; lv++) {
            doc.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: new Date(nowMs).toISOString(), adUnlocked: false };
        }
        doc.account.currentLevel = 11;
        const s11 = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 11, requestId: 'bs_seq_11' });
        assert.equal(s11.ok, true);
        await engine.dispatch('battle/finish', { sessionId: s11.data.sessionId, result: 'won', stars: 3 });
        const stAfterSeq = await engine.dispatch('player/state');
        assert.equal(stAfterSeq.data.state.account.currentLevel, 13);
        const s13Unlocked = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 13, requestId: 'bs_seq_13' });
        assert.equal(s13Unlocked.ok, true);
    });

    it('runs space event battle with 0 stamina, deducts only on win, and resolves crisis atomically', async () => {
        const store = new LocalSaveStore();
        store.clear();
        const nowMs = Date.parse('2026-12-31T01:00:00.000Z');
        const engine = new LocalGameEngine({
            store,
            nowFn: () => new Date(nowMs),
            rngFn: () => 0.1,
        });
        await engine.dispatch('player/state');
        const doc = engine.doc;
        doc.account.stamina = 0;
        doc.account.cores = 500;
        doc.inventory['material:mat_energy_common'] = 5;
        doc.spaceEvent = {
            id: 'ev_battle_1',
            type: 'pirate_raid',
            status: 'active',
            dayKey: '2026-12-31',
            title: '星际海盗劫掠',
            description: 'test',
            effectText: 'test',
            createdAt: new Date(nowMs).toISOString(),
            expiresAt: new Date(nowMs + 24 * 3600 * 1000).toISOString(),
            seizedMaterials: [{ itemType: 'material', itemId: 'mat_mech_common', quantity: 2 }],
            repairCostCores: 120,
            repairCostMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 1 }],
            rewardPreview: { cores: 0, rewardText: '全额追回被劫材料 + 随机精良材料 ×1' },
            shieldIntercepted: false,
        };

        // 0 能量也可进入，且进局不预扣晶核/材料
        const evStart1 = await engine.dispatch('battle/start', { mode: 'event', levelOrWave: 0, eventId: 'ev_battle_1', requestId: 'ev_b1' });
        assert.equal(evStart1.ok, true);
        assert.equal(evStart1.data.staminaCost, 0);
        assert.equal(doc.account.cores, 500);
        assert.equal(doc.inventory['material:mat_energy_common'], 5);

        // 失败不扣物资、事件仍存在
        const evFail = await engine.dispatch('battle/finish', { sessionId: evStart1.data.sessionId, result: 'failed' });
        assert.equal(evFail.ok, true);
        assert.equal(doc.account.cores, 500);
        assert.equal(doc.inventory['material:mat_energy_common'], 5);
        assert.ok(doc.spaceEvent);

        // 再次出击并通关：扣除 120 晶核 + 1 个能量材料，追回 2 个机械材料，发放 1 个奖励材料并解除危机
        const evStart2 = await engine.dispatch('battle/start', { mode: 'event', levelOrWave: 0, eventId: 'ev_battle_1', requestId: 'ev_b2' });
        assert.equal(evStart2.ok, true);
        const evWin = await engine.dispatch('battle/finish', { sessionId: evStart2.data.sessionId, result: 'won', stars: 3 });
        assert.equal(evWin.ok, true);
        assert.equal(evWin.data.eventResolution.resolved, true);
        assert.equal(evWin.data.eventResolution.coresSpent, 120);
        assert.equal(doc.account.cores, 380);
        assert.equal(doc.inventory['material:mat_energy_common'], 4);
        assert.equal(doc.inventory['material:mat_mech_common'], 2);
        assert.equal(evWin.data.eventResolution.rewardMaterials.length, 1);
        assert.equal(doc.spaceEvent, null);
    });

    it('supports concurrent building timers, speedup card/cores, daily overclock gift, and mainline self-healing', async () => {
        let nowMs = Date.parse('2026-12-31T02:00:00.000Z');
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => new Date(nowMs), rngFn: () => 0.1 });

        // First login grants +1 booster_overclock
        const s1 = await engine.dispatch('player/state');
        assert.equal(s1.data.state.dailyLoginGift.grantedQty, 1);
        assert.equal(engine.doc.inventory['booster:booster_overclock'], 1);
        // Same day re-login does NOT grant again
        await engine.dispatch('player/state');
        assert.equal(engine.doc.inventory['booster:booster_overclock'], 1);
        // Next day at cap (3/3) converts gift to +50 cores
        engine.doc.inventory['booster:booster_overclock'] = 3;
        const coresBefore = engine.doc.account.cores;
        nowMs += 24 * 3600 * 1000;
        const sNextDay = await engine.dispatch('player/state');
        assert.equal(sNextDay.data.state.dailyLoginGift.grantedQty, 0);
        assert.equal(sNextDay.data.state.dailyLoginGift.overflowConvertedCores, 50);
        assert.equal(engine.doc.account.cores, coresBefore + 50);

        // Corrupted currentLevel (e.g. from legacy jump unlock) self-heals to strict mainline level
        const doc = engine.doc;
        doc.levels['1'] = { bestStars: 3, clearCount: 1, firstClearedAt: new Date(nowMs).toISOString(), adUnlocked: false };
        doc.levels['12'] = { bestStars: 3, clearCount: 1, firstClearedAt: new Date(nowMs).toISOString(), adUnlocked: true };
        doc.account.currentLevel = 13;
        const sHealed = await engine.dispatch('player/state');
        assert.equal(sHealed.data.state.account.currentLevel, 2);

        // Concurrent building upgrades (Option B): energy_core -> Lv2 (5m) and research_lab -> Lv1 (1m) simultaneously!
        for (let lv = 1; lv <= 6; lv++) {
            doc.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: new Date(nowMs).toISOString(), adUnlocked: false };
        }
        doc.account.cores = 5000;
        doc.inventory['material:mat_crystal_common'] = 10;
        doc.inventory['material:mat_energy_common'] = 10;
        doc.inventory['material:mat_mech_common'] = 10;
        doc.inventory['booster:booster_build_speedup'] = 1;

        const uCore = await engine.dispatch('base/building/upgrade', { buildingId: 'energy_core', requestId: 'c_u_core' });
        const uLab = await engine.dispatch('base/building/upgrade', { buildingId: 'research_lab', requestId: 'c_u_lab' });
        assert.equal(uCore.ok, true);
        assert.equal(uCore.data.status, 'upgrading');
        assert.equal(uLab.ok, true);
        assert.equal(uLab.data.status, 'upgrading');

        // Speedup card completes energy_core immediately (5m <= 30m)
        const spdCard = await engine.dispatch('base/building/speedup', { buildingId: 'energy_core', useCard: true, requestId: 'c_spd_card' });
        assert.equal(spdCard.ok, true);
        assert.equal(spdCard.data.completed, true);
        assert.equal(spdCard.data.usedCard, true);
        assert.equal(spdCard.data.level, 2);
        assert.equal(doc.account.staminaMax, 35);

        // Core speedup completes research_lab (1m * 10 = 10 cores)
        const coresPreSpd = doc.account.cores;
        const spdCore = await engine.dispatch('base/building/speedup', { buildingId: 'research_lab', speedupWithCores: true, requestId: 'c_spd_core' });
        assert.equal(spdCore.ok, true);
        assert.equal(spdCore.data.completed, true);
        assert.equal(spdCore.data.speedupCoresSpent, 10);
        assert.equal(doc.account.cores, coresPreSpd - 10);
        assert.equal(doc.buildings.research_lab.level, 1);
    });
});
