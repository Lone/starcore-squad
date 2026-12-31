'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { dispatch } = require('../engine');
const { getMaterialDropLevels } = require('../config');

function createMemoryStore() {
  const players = new Map();
  const sessions = new Map();
  const idemp = new Map();
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  return {
    async runTransaction(fn) {
      const tx = {
        async getPlayer(openid) {
          return clone(players.get(openid) || null);
        },
        async savePlayer(openid, doc) {
          players.set(openid, clone(doc));
        },
        async getSession(sessionId) {
          return clone(sessions.get(sessionId) || null);
        },
        async findSessionByRequestId(openid, requestId) {
          for (const s of sessions.values()) {
            if (s.openid === openid && s.requestId === requestId) return clone(s);
          }
          return null;
        },
        async createSession(session) {
          sessions.set(session._id, clone(session));
        },
        async updateSession(session) {
          sessions.set(session._id, clone(session));
        },
        async getIdempotency(openid, requestId) {
          return clone(idemp.get(`${openid}_${requestId}`) || null);
        },
        async saveIdempotency(openid, requestId, action, response) {
          idemp.set(`${openid}_${requestId}`, clone({ action, response }));
        },
      };
      return fn(tx);
    },
    _players: players,
  };
}

describe('xhqb-api cloud function engine', () => {
  it('runs complete V2.0 lifecycle with stamina, PRD pity, offline yield cap, crafting, missions, and ad unlocks', async () => {
    const store = createMemoryStore();
    let currentNow = new Date('2026-12-28T04:00:00.000Z');
    let nextRoll = 0.01;
    const ctx = () => ({ openid: 'wx_test_openid_1', store, nowFn: () => new Date(currentNow.getTime()), rngFn: () => nextRoll });

    // 1. Health & config
    const h = await dispatch('health', {}, ctx());
    assert.equal(h.ok, true);
    const cfg = await dispatch('config/summary', {}, ctx());
    assert.equal(cfg.data.gameName, '星河奇兵');

    // 2. Init player state + newbie mission reachability check
    const st0 = await dispatch('player/state', {}, ctx());
    assert.equal(st0.data.state.account.cores, 120);
    assert.equal(st0.data.state.account.stamina, 30);
    const daily = st0.data.state.missions.filter((m) => m.category === 'daily');
    assert.equal(daily.length, 3);
    for (const m of daily) {
      assert.equal(m.config.requiredBuildingId, undefined);
      assert.equal(m.config.requiredMinClearedLevels || 0, 0);
    }

    // 3. Levels 1..3 free, replay protection
    for (const lv of [1, 2, 3]) {
      const s = await dispatch('battle/start', { mode: 'campaign', levelOrWave: lv, requestId: `start_${lv}` }, ctx());
      assert.equal(s.data.staminaCost, 0);
      nextRoll = 0.01;
      const f = await dispatch('battle/finish', { sessionId: s.data.sessionId, result: 'won', stars: 3 }, ctx());
      assert.equal(f.data.isFirstClear, true);
      await assert.rejects(
        () => dispatch('battle/finish', { sessionId: s.data.sessionId, result: 'won', stars: 3 }, ctx()),
        (err) => err.code === 'SESSION_ALREADY_SETTLED'
      );
    }

    // 4. Level 4 costs 5 stamina, fail refunds 0 (remains 25), 40m regen restores to 30
    const s4f = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 4, requestId: 's4_fail' }, ctx());
    assert.equal(s4f.data.staminaCost, 5);
    assert.equal(s4f.data.remainingStamina, 25);
    const f4f = await dispatch('battle/finish', { sessionId: s4f.data.sessionId, result: 'failed' }, ctx());
    assert.equal(f4f.data.result, 'failed');
    assert.equal(f4f.data.staminaRefunded, 0);
    assert.equal(f4f.data.currentStamina, 25);
    currentNow = new Date(currentNow.getTime() + 40 * 60 * 1000);
    const stRegen = await dispatch('player/state', {}, ctx());
    assert.equal(stRegen.data.state.account.stamina, 30);

    // 4b. Abandoned exit also refunds 0 stamina
    const s4a = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 4, requestId: 's4_abandon' }, ctx());
    assert.equal(s4a.data.staminaCost, 5);
    assert.equal(s4a.data.remainingStamina, 25);
    const f4a = await dispatch('battle/finish', { sessionId: s4a.data.sessionId, result: 'abandoned' }, ctx());
    assert.equal(f4a.data.result, 'abandoned');
    assert.equal(f4a.data.staminaRefunded, 0);
    assert.equal(f4a.data.currentStamina, 25);
    currentNow = new Date(currentNow.getTime() + 40 * 60 * 1000);
    await dispatch('player/state', {}, ctx());

    // 5. Repeat clear on cleared level 1 costs 5 stamina, increments seedOffset, and gives 0 firstClearBonus
    const rep = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 1, requestId: 'lv1_rep' }, ctx());
    assert.equal(rep.data.staminaCost, 5);
    assert.equal(rep.data.remainingStamina, 25);
    assert.equal(rep.data.seedOffset, 1);
    const repF = await dispatch('battle/finish', { sessionId: rep.data.sessionId, result: 'won', stars: 2 }, ctx());
    assert.equal(repF.data.isFirstClear, false);
    assert.equal(repF.data.firstClearBonus, 0);

    // 6. V2.2 capped 90% progressive drop chance on today's rotated drop level (never hits 1.0 even after misses!)
    const s4w = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 4, requestId: 's4_win' }, ctx());
    await dispatch('battle/finish', { sessionId: s4w.data.sessionId, result: 'won', stars: 3 }, ctx());

    const mechLv = getMaterialDropLevels('mat_mech_uncommon', '2026-12-28')[0];
    const pForMech = store._players.get('wx_test_openid_1');
    for (let lv = 1; lv <= mechLv; lv++) {
      pForMech.levels[String(lv)] = pForMech.levels[String(lv)] || { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };
    }
    pForMech.account.stamina = 30;

    nextRoll = 0.95; // Above 90% cap -> MUST still miss even at top pity tier
    const s5a = await dispatch('battle/start', { mode: 'campaign', levelOrWave: mechLv, requestId: 's5a_req' }, ctx());
    const f5a = await dispatch('battle/finish', { sessionId: s5a.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(f5a.data.materialsDropped.length, 0);
    const poolA = f5a.data.pityUpdates.find((u) => u.materialId === 'pool_common');
    const mechA = f5a.data.pityUpdates.find((u) => u.materialId === 'mat_mech_uncommon');
    assert.equal(poolA.missCount, 1);
    assert.equal(poolA.nextChance, 0.72);
    assert.equal(mechA.missCount, 1);
    assert.equal(mechA.nextChance, 0.55);

    const s5b = await dispatch('battle/start', { mode: 'campaign', levelOrWave: mechLv, requestId: 's5b_req' }, ctx());
    const f5b = await dispatch('battle/finish', { sessionId: s5b.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(f5b.data.pityUpdates.find((u) => u.materialId === 'pool_common').nextChance, 0.9);
    assert.equal(f5b.data.pityUpdates.find((u) => u.materialId === 'mat_mech_uncommon').nextChance, 0.75);

    const s5c = await dispatch('battle/start', { mode: 'campaign', levelOrWave: mechLv, requestId: 's5c_req' }, ctx());
    const f5c = await dispatch('battle/finish', { sessionId: s5c.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(f5c.data.materialsDropped.length, 0, '0.95 roll must still miss at 90% cap');
    assert.equal(f5c.data.pityUpdates.find((u) => u.materialId === 'mat_mech_uncommon').nextChance, 0.9);

    nextRoll = 0.89; // Below 90% cap -> hits!
    const s5d = await dispatch('battle/start', { mode: 'campaign', levelOrWave: mechLv, requestId: 's5d_req' }, ctx());
    const f5d = await dispatch('battle/finish', { sessionId: s5d.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.ok(f5d.data.materialsDropped.some((d) => d.materialId === 'mat_mech_uncommon'));
    assert.equal(f5d.data.pityUpdates.find((u) => u.materialId === 'mat_mech_uncommon').missCount, 0);

    // 7. Building upgrade + 20h offline yield cap (Lv.1 energy_core: 180 cores, 0 packs!) + Lv.3 slow pack regen
    const pUp = store._players.get('wx_test_openid_1');
    pUp.inventory['material:mat_crystal_common'] = Math.max(pUp.inventory['material:mat_crystal_common'] || 0, 2);
    const upg = await dispatch('base/building/upgrade', { buildingId: 'research_lab', requestId: 'upg_lab1' }, ctx());
    assert.equal(upg.data.status, 'upgrading');
    assert.equal(upg.data.targetLevel, 1);
    currentNow = new Date(currentNow.getTime() + 20 * 3600 * 1000);
    const claim = await dispatch('base/building/claim', { buildingId: 'energy_core', requestId: 'claim_core1' }, ctx());
    assert.equal(claim.data.wasCapped, true);
    assert.equal(claim.data.claimedCores, 180);
    assert.equal(claim.data.claimedStaminaPacks, 0);
    assert.equal(store._players.get('wx_test_openid_1').buildings.research_lab.level, 1);

    store._players.get('wx_test_openid_1').inventory['stamina_pack:stamina_pack_small'] = 1;
    const usePack = await dispatch('item/use', { itemId: 'stamina_pack_small', quantity: 1, requestId: 'use_p1' }, ctx());
    assert.equal(usePack.data.staminaGained, 10);
    assert.equal(usePack.data.remainingQuantity, 0);

    // 8. Crafting + workshop daily limit (V2.1 craft_prop_undo requires mat_mech_common + mat_circuit_common, dailyLimit = 3)
    const pDoc = store._players.get('wx_test_openid_1');
    pDoc.account.cores = 2000;
    pDoc.inventory['material:mat_mech_common'] = 10;
    pDoc.inventory['material:mat_circuit_common'] = 10;
    pDoc.inventory['material:mat_energy_common'] = 10;
    pDoc.levels['6'] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };

    await dispatch('base/building/upgrade', { buildingId: 'supply_workshop' }, ctx());
    currentNow = new Date(currentNow.getTime() + 125 * 1000);
    await dispatch('player/state', {}, ctx());
    for (let i = 0; i < 3; i++) {
      const c = await dispatch('base/craft/start', { recipeId: 'craft_prop_undo' }, ctx());
      currentNow = new Date(currentNow.getTime() + 6 * 60 * 1000);
      await dispatch('base/craft/claim', { buildingId: 'supply_workshop', entryId: c.data.entry.id }, ctx());
    }
    await assert.rejects(
      () => dispatch('base/craft/start', { recipeId: 'craft_prop_undo' }, ctx()),
      (err) => err.code === 'DAILY_CRAFT_LIMIT'
    );

    // 9. Mission claim double-claim guard & ad idempotency / permanent unlock
    await dispatch('mission/track', { missionId: 'con_clear_3' }, ctx());
    const mc = await dispatch('mission/claim', { missionId: 'con_clear_3', periodKey: 'permanent' }, ctx());
    assert.equal(mc.data.coresReward, 120);
    await assert.rejects(
      () => dispatch('mission/claim', { missionId: 'con_clear_3', periodKey: 'permanent' }, ctx()),
      (err) => err.code === 'MISSION_ALREADY_CLAIMED'
    );

    await assert.rejects(
      () => dispatch('ad/reward', { adScene: 'unlock_level', targetLevel: 25, requestId: 'ad_bad_25' }, ctx()),
      (err) => err.code === 'SCENE_LOCKED'
    );
    const ad1 = await dispatch('ad/reward', { adScene: 'unlock_level', targetLevel: 18, requestId: 'ad_lv18' }, ctx());
    assert.equal(ad1.data.grant.permanent, true);
    const adRep = await dispatch('ad/reward', { adScene: 'unlock_level', targetLevel: 18, requestId: 'ad_lv18' }, ctx());
    assert.equal(adRep.data.replayed, true);
    await assert.rejects(
      () => dispatch('ad/reward', { adScene: 'unlock_level', targetLevel: 19, requestId: 'ad_lv19_cool' }, ctx()),
      (err) => err.code === 'AD_COOLDOWN'
    );

    const adSceneUnlock = await dispatch('ad/reward', { adScene: 'unlock_scene', targetSceneId: 'cyber_city', requestId: 'ad_cyber' }, ctx());
    assert.equal(adSceneUnlock.data.grant.unlockedSceneId, 'cyber_city');

    // 10. Prop ad rewards: cap guard at 3, then consumeImmediately vs stock grant
    await assert.rejects(
      () => dispatch('ad/reward', { adScene: 'prop_undo', requestId: 'ad_undo_cap' }, ctx()),
      (err) => err.code === 'ITEM_CAP_REACHED'
    );
    store._players.get('wx_test_openid_1').inventory['prop:undo'] = 0;
    const beforeUndo = (store._players.get('wx_test_openid_1').inventory['prop:undo'] || 0);
    const adUndo = await dispatch('ad/reward', { adScene: 'prop_undo', requestId: 'ad_undo_1' }, ctx());
    assert.equal(adUndo.data.grant.propId, 'undo');
    assert.equal(adUndo.data.grant.quantity, beforeUndo + 1);
    assert.equal(adUndo.data.usedCount, 1);

    const beforeMagnet = (store._players.get('wx_test_openid_1').inventory['prop:magnet'] || 0);
    const adMagnet = await dispatch('ad/reward', { adScene: 'prop_magnet', consumeImmediately: true, requestId: 'ad_mag_1' }, ctx());
    assert.equal(adMagnet.data.grant.propId, 'magnet');
    assert.equal(adMagnet.data.grant.consumedImmediately, true);
    assert.equal(adMagnet.data.grant.quantity, beforeMagnet);
    assert.equal(store._players.get('wx_test_openid_1').inventory['prop:magnet'] || 0, beforeMagnet);
    assert.equal(adMagnet.data.usedCount, 1);

    // 11. Overclock ad claim -> in-battle activate -> duplicate guard -> settlement +20% cores
    // Earlier login + 20h day rollover granted daily overclock gifts; reset stock to test 0 -> 1 -> 0 -> ad immediate flow
    const ocBeforeReset = store._players.get('wx_test_openid_1').inventory['booster:booster_overclock'] || 0;
    assert.ok(ocBeforeReset >= 1, 'daily login gift should grant at least 1 overclock');
    store._players.get('wx_test_openid_1').inventory['booster:booster_overclock'] = 0;
    const adOc = await dispatch('ad/reward', { adScene: 'booster_overclock', requestId: 'ad_oc_stock' }, ctx());
    assert.equal(adOc.data.grant.boosterId, 'booster_overclock');
    assert.equal(adOc.data.grant.quantity, 1);
    assert.equal(adOc.data.dailyLimit, 5);

    const sOc = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 1, requestId: 's_oc_1' }, ctx());
    const actOc = await dispatch('battle/activate_booster', { sessionId: sOc.data.sessionId, boosterId: 'booster_overclock', requestId: 'act_oc_1' }, ctx());
    assert.equal(actOc.data.boosterId, 'booster_overclock');
    assert.equal(actOc.data.remainingQuantity, 0);
    await assert.rejects(
      () => dispatch('battle/activate_booster', { sessionId: sOc.data.sessionId, boosterId: 'booster_overclock', requestId: 'act_oc_dup' }, ctx()),
      (err) => err.code === 'BOOSTER_ALREADY_ACTIVE'
    );
    const fOc = await dispatch('battle/finish', { sessionId: sOc.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(fOc.data.overclockApplied, true);
    assert.equal(fOc.data.coresAwarded, 28 + 12); // V2.1: overclock grants +20% drop rate, 1.0x cores

    // 12. Zero-stock in-battle ad overclock binding (does not add stock)
    currentNow = new Date(currentNow.getTime() + 60 * 1000);
    const sOcAd = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 2, requestId: 's_oc_ad' }, ctx());
    const actOcAd = await dispatch('ad/reward', { adScene: 'booster_overclock', consumeImmediately: true, sessionId: sOcAd.data.sessionId, requestId: 'ad_oc_now' }, ctx());
    assert.equal(actOcAd.data.grant.consumedImmediately, true);
    assert.equal(actOcAd.data.grant.sessionId, sOcAd.data.sessionId);
    assert.equal(store._players.get('wx_test_openid_1').inventory['booster:booster_overclock'] || 0, 0);
    const fOcAd = await dispatch('battle/finish', { sessionId: sOcAd.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(fOcAd.data.overclockApplied, true);
  });

  it('stratifies daily missions by stage, prunes expired history, scopes comms multiplier to daily, and supports claim_all + daily bonus chest', async () => {
    const store = createMemoryStore();
    const baseTime = new Date('2026-12-28T04:00:00.000Z');
    const ctx = (now = baseTime) => ({ openid: 'wx_late_player', store, nowFn: () => new Date(now.getTime()), rngFn: () => 0.01 });

    await dispatch('player/state', {}, ctx());
    const p = store._players.get('wx_late_player');
    // Simulate late-game player: 50 cleared levels, star_mine + cyber_city + deep_lab unlocked, comms_tower Lv.5 (5 slots, 1.4x)
    for (let lv = 1; lv <= 50; lv++) {
      p.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: baseTime.toISOString(), adUnlocked: false };
    }
    p.sceneUnlocks.cyber_city = { unlockMethod: 'progress', unlockedAt: baseTime.toISOString() };
    p.sceneUnlocks.deep_lab = { unlockMethod: 'progress', unlockedAt: baseTime.toISOString() };
    p.buildings.comms_tower.level = 5;
    p.buildings.comms_tower.status = 'idle';
    p.buildings.research_lab.level = 2;
    p.buildings.research_lab.status = 'idle';
    p.buildings.supply_workshop.level = 2;
    p.buildings.supply_workshop.status = 'idle';
    // Inject stale daily record (>3 days old) and clear today's missions to force fresh stratified sampling
    p.missions = {
      '2026-12-20::daily_clear_2': { missionId: 'daily_clear_2', periodKey: '2026-12-20', category: 'daily', progress: 0, target: 2, status: 'active' },
    };

    const st = await dispatch('player/state', {}, ctx());
    const daily = st.data.state.missions.filter((m) => m.category === 'daily');
    assert.equal(daily.length, 5);
    // Must include high-tier tasks instead of always taking first 5 Tier 1 entries
    assert.ok(daily.some((m) => (m.config.tier || 1) >= 3), 'expected at least one Tier 3 daily mission');
    assert.equal(Boolean(store._players.get('wx_late_player').missions['2026-12-20::daily_clear_2']), false);
    assert.equal(st.data.state.dailyBonus.tier, 2);
    assert.equal(st.data.state.dailyBonus.total, 5);

    // Mark all 5 daily missions claimable and verify claim_all grants daily * 1.4 + bonus chest, while construction stays 1.0x
    const p2 = store._players.get('wx_late_player');
    for (const m of Object.values(p2.missions)) {
      if (m.category === 'daily') {
        m.progress = m.target;
        m.status = 'claimable';
      }
    }
    const con20 = p2.missions['permanent::con_clear_20'];
    assert.equal(con20.status, 'claimable');
    const conClaim = await dispatch('mission/claim', { missionId: 'con_clear_20', periodKey: 'permanent', requestId: 'c20_1' }, ctx());
    assert.equal(conClaim.data.rewardMultiplier, 1.0);
    assert.equal(conClaim.data.coresReward, 280);

    const stReady = await dispatch('player/state', {}, ctx());
    assert.equal(stReady.data.state.dailyBonus.status, 'claimable');
    assert.equal(stReady.data.state.redDots.mission, true);

    const coresBefore = store._players.get('wx_late_player').account.cores;
    const claimAll = await dispatch('mission/claim_all', { requestId: 'call_1' }, ctx());
    assert.equal(claimAll.data.dailyBonusClaimed, true);
    assert.ok(claimAll.data.claimedMissionIds.length >= 5);
    assert.equal(
      store._players.get('wx_late_player').account.cores,
      coresBefore + claimAll.data.totalCoresReward + (claimAll.data.overflowConvertedCores || 0)
    );

    const stAfter = await dispatch('player/state', {}, ctx());
    assert.equal(stAfter.data.state.dailyBonus.status, 'claimed');
  });

  it('supports endless rift 5-stage group, daily auto-refresh, incremental ad refresh, special material pity, and free next round', async () => {
    const store = createMemoryStore();
    let currentNow = new Date('2026-12-29T04:00:00.000Z');
    const ctx = () => ({ openid: 'wx_endless_user', store, nowFn: () => new Date(currentNow.getTime()), rngFn: () => 0.05 });

    await dispatch('player/state', {}, ctx());
    const p = store._players.get('wx_endless_user');
    for (let lv = 1; lv <= 20; lv++) {
      p.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };
    }
    p.account.stamina = 30;
    p.endlessGroup = null;
    p.missions['2026-12-29::daily_collect_void_core'] = {
      missionId: 'daily_collect_void_core',
      periodKey: '2026-12-29',
      category: 'daily',
      progress: 0,
      target: 1,
      status: 'active',
    };

    const st1 = await dispatch('player/state', {}, ctx());
    const grp1 = st1.data.state.endlessGroup;
    assert.equal(grp1.stages.length, 5);
    assert.equal(grp1.stages[0].tier, 'nightmare');
    assert.equal(grp1.freeRefreshLimit, 2);
    assert.equal(grp1.freeRefreshUsed, 0);
    assert.equal(grp1.freeRefreshRemaining, 2);
    const voidNodes = grp1.stages.filter((s) => s.drops.some((d) => d.materialId === 'mat_void_core')).length;
    assert.ok(voidNodes >= 1, `expected >=1 node dropping mat_void_core when rng=0.05, got ${voidNodes}`);

    // Clear node 0 and verify duplicate entry guard
    const node0 = grp1.stages[0];
    const s0 = await dispatch('battle/start', { mode: 'endless', levelOrWave: 1, endlessNodeId: node0.nodeId, requestId: 'ce_s0' }, ctx());
    assert.equal(s0.data.staminaCost, 12);
    const f0 = await dispatch('battle/finish', { sessionId: s0.data.sessionId, result: 'won' }, ctx());
    assert.ok(f0.data.materialsDropped.length >= 1);
    assert.equal(store._players.get('wx_endless_user').account.endlessBestWave, 1);

    await assert.rejects(
      () => dispatch('battle/start', { mode: 'endless', levelOrWave: 1, endlessNodeId: node0.nodeId, requestId: 'ce_s0_dup' }, ctx()),
      (err) => err.code === 'ENDLESS_NODE_CLEARED'
    );

    // Two daily free refreshes keep cleared node 0, do not consume adQuotas, then block 3rd free call
    const free1 = await dispatch('endless/refresh', { requestId: 'ce_free_1' }, ctx());
    assert.equal(free1.data.refreshedCount, 4);
    assert.equal(free1.data.freeRefreshUsed, 1);
    assert.equal(free1.data.freeRefreshRemaining, 1);
    assert.equal(free1.data.endlessGroup.stages[0].nodeId, node0.nodeId);
    assert.equal(free1.data.endlessGroup.stages[0].cleared, true);

    const free2 = await dispatch('endless/refresh', { requestId: 'ce_free_2' }, ctx());
    assert.equal(free2.data.refreshedCount, 4);
    assert.equal(free2.data.freeRefreshUsed, 2);
    assert.equal(free2.data.freeRefreshRemaining, 0);
    const stAfterFree = await dispatch('player/state', {}, ctx());
    assert.equal(stAfterFree.data.state.adQuotas.filter((q) => q.adScene === 'endless_refresh').length, 0);

    await assert.rejects(
      () => dispatch('endless/refresh', { requestId: 'ce_free_3' }, ctx()),
      (err) => err.code === 'NO_FREE_REFRESH'
    );

    // Fallback ad refresh keeps cleared node 0 and replaces the 4 un-cleared nodes
    const ref = await dispatch('ad/reward', { adScene: 'endless_refresh', requestId: 'ce_ref_1' }, ctx());
    assert.equal(ref.data.grant.refreshedCount, 4);
    const stRef = await dispatch('player/state', {}, ctx());
    assert.equal(stRef.data.state.endlessGroup.stages[0].nodeId, node0.nodeId);
    assert.equal(stRef.data.state.endlessGroup.stages[0].cleared, true);
    assert.notEqual(stRef.data.state.endlessGroup.stages[1].nodeId, free2.data.endlessGroup.stages[1].nodeId);

    // Clear remaining 4 nodes -> cannot ad-refresh when all cleared -> free next_round preserves freeRefreshUsed
    for (const st of stRef.data.state.endlessGroup.stages.slice(1)) {
      currentNow = new Date(currentNow.getTime() + 480 * 1000 * 15);
      const bs = await dispatch('battle/start', { mode: 'endless', levelOrWave: st.slotIndex + 1, endlessNodeId: st.nodeId, requestId: `ce_${st.slotIndex}` }, ctx());
      await dispatch('battle/finish', { sessionId: bs.data.sessionId, result: 'won' }, ctx());
    }
    currentNow = new Date(currentNow.getTime() + 31 * 1000);
    await assert.rejects(
      () => dispatch('ad/reward', { adScene: 'endless_refresh', requestId: 'ce_ref_full' }, ctx()),
      (err) => err.code === 'ENDLESS_ALL_CLEARED'
    );
    const nextR = await dispatch('endless/next_round', { requestId: 'ce_next_1' }, ctx());
    assert.equal(nextR.data.roundIndex, 2);
    assert.equal(nextR.data.allCleared, false);
    assert.equal(nextR.data.freeRefreshUsed, 2);
    assert.equal(nextR.data.freeRefreshRemaining, 0);

    // Cross midnight resets dayKey, roundIndex, and freeRefreshRemaining back to 2
    currentNow = new Date(currentNow.getTime() + 86400 * 1000);
    const stNextDay = await dispatch('player/state', {}, ctx());
    assert.equal(stNextDay.data.state.endlessGroup.dayKey, '2026-12-30');
    assert.equal(stNextDay.data.state.endlessGroup.roundIndex, 1);
    assert.equal(stNextDay.data.state.endlessGroup.freeRefreshUsed, 0);
    assert.equal(stNextDay.data.state.endlessGroup.freeRefreshRemaining, 2);
  });

  it('supports unlimited endless ad refresh with cooldown and caps mission target appearance at 90%', async () => {
    const store = createMemoryStore();
    let currentNow = new Date('2026-12-29T04:00:00.000Z');
    let nextRoll = 0.95;
    const ctx = () => ({ openid: 'wx_endless_prob', store, nowFn: () => new Date(currentNow.getTime()), rngFn: () => nextRoll });

    await dispatch('player/state', {}, ctx());
    const p = store._players.get('wx_endless_prob');
    for (let lv = 1; lv <= 20; lv++) {
      p.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };
    }
    p.endlessGroup = null;
    p.missions['2026-12-29::daily_collect_void_core'] = {
      missionId: 'daily_collect_void_core',
      periodKey: '2026-12-29',
      category: 'daily',
      progress: 0,
      target: 1,
      status: 'active',
    };

    const stInit = await dispatch('player/state', {}, ctx());
    assert.equal(
      stInit.data.state.endlessGroup.stages.some((s) => s.drops.some((d) => d.materialId === 'mat_void_core')),
      false
    );
    assert.equal(store._players.get('wx_endless_prob').endlessMissionMiss.counts.mat_void_core, 1);

    // Read-only state check must not re-roll
    const stReadAgain = await dispatch('player/state', {}, ctx());
    assert.deepEqual(stReadAgain.data.state.endlessGroup.stages, stInit.data.state.endlessGroup.stages);
    assert.equal(store._players.get('wx_endless_prob').endlessMissionMiss.counts.mat_void_core, 1);

    await dispatch('endless/refresh', { requestId: 'cu_free_1' }, ctx());
    await dispatch('endless/refresh', { requestId: 'cu_free_2' }, ctx());

    for (let i = 1; i <= 6; i++) {
      const adOk = await dispatch('ad/reward', { adScene: 'endless_refresh', requestId: `cu_ad_${i}` }, ctx());
      assert.equal(adOk.ok, true);
      const st = await dispatch('player/state', {}, ctx());
      assert.equal(
        st.data.state.endlessGroup.stages.some((s) => s.drops.some((d) => d.materialId === 'mat_void_core')),
        false
      );
      if (i === 1) {
        currentNow = new Date(currentNow.getTime() + 10 * 1000);
        await assert.rejects(
          () => dispatch('ad/reward', { adScene: 'endless_refresh', requestId: 'cu_ad_cool' }, ctx()),
          (err) => err.code === 'AD_COOLDOWN'
        );
        currentNow = new Date(currentNow.getTime() + 21 * 1000);
      } else {
        currentNow = new Date(currentNow.getTime() + 31 * 1000);
      }
    }

    nextRoll = 0.89;
    await dispatch('ad/reward', { adScene: 'endless_refresh', requestId: 'cu_ad_hit' }, ctx());
    const stHit = await dispatch('player/state', {}, ctx());
    assert.equal(
      stHit.data.state.endlessGroup.stages.some((s) => s.drops.some((d) => d.materialId === 'mat_void_core')),
      true
    );
    assert.equal(store._players.get('wx_endless_prob').endlessMissionMiss.counts.mat_void_core, 0);
  });

  it('supports space events (unlock>=40, meteor debuff, blockade guard, pirate expire, shield intercept)', async () => {
    const store = createMemoryStore();
    let currentNow = new Date('2026-12-29T04:00:00.000Z');
    let nextRoll = 0.01;
    const ctx = () => ({ openid: 'wx_event_user', store, nowFn: () => new Date(currentNow.getTime()), rngFn: () => nextRoll });

    const stLow = await dispatch('player/state', {}, ctx());
    assert.equal(stLow.data.state.spaceEvent, null);

    const p = store._players.get('wx_event_user');
    p.account.maxClearedLevel = 45;
    p.account.cores = 2000;
    for (let lv = 1; lv <= 45; lv++) {
      p.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };
    }
    p.sceneUnlocks.cyber_city = { unlockMethod: 'progress', unlockedAt: currentNow.toISOString() };
    p.sceneUnlocks.deep_lab = { unlockMethod: 'progress', unlockedAt: currentNow.toISOString() };
    p.inventory['material:mat_energy_common'] = 10;
    p.inventory['material:mat_mech_common'] = 10;
    p.inventory['material:mat_crystal_common'] = 10;
    p.inventory['material:mat_circuit_common'] = 10;
    p.buildings.energy_core.prodLastClaimAt = new Date(currentNow.getTime() - 4 * 3600 * 1000).toISOString();
    p.spaceEventMeta.lastCheckedDayKey = '';

    const stEv = await dispatch('player/state', {}, ctx());
    const ev = stEv.data.state.spaceEvent;
    assert.equal(ev.type, 'meteor_storm');
    assert.equal(ev.targetBuildingId, 'energy_core');
    assert.equal(stEv.data.state.buildings.find((b) => b.buildingId === 'energy_core').pendingYield.pendingCores, 30);

    const res1 = await dispatch('event/resolve', { eventId: ev.id, requestId: 'cev_r1' }, ctx());
    assert.equal(res1.data.coresAwarded, 40);

    // Blockade guard
    const p2 = store._players.get('wx_event_user');
    p2.spaceEvent = {
      id: 'cev_blk',
      type: 'alien_blockade',
      status: 'active',
      dayKey: '2026-12-29',
      title: '外星舰队封锁',
      description: 'test',
      effectText: 'test',
      createdAt: currentNow.toISOString(),
      expiresAt: new Date(currentNow.getTime() + 24 * 3600 * 1000).toISOString(),
      targetSceneId: 'star_mine',
      seizedMaterials: [],
      repairCostCores: 180,
      repairCostMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 2 }],
      rewardPreview: { cores: 60, rewardText: 'test' },
      shieldIntercepted: false,
    };
    await assert.rejects(
      () => dispatch('battle/start', { mode: 'campaign', levelOrWave: 1, requestId: 'cev_blk_s' }, ctx()),
      (err) => err.code === 'SCENE_EVENT_BLOCKED'
    );
    await dispatch('event/resolve', { eventId: 'cev_blk', requestId: 'cev_blk_r' }, ctx());

    // Shield charge & interception
    const ch = await dispatch('event/shield_charge', { materialId: 'mat_crystal_common', quantity: 4, requestId: 'csh_1' }, ctx());
    assert.equal(ch.data.charge, 100);
    await assert.rejects(
      () => dispatch('event/shield_charge', { materialId: 'mat_crystal_common', quantity: 1, requestId: 'csh_2' }, ctx()),
      (err) => err.code === 'SHIELD_ALREADY_FULL'
    );

    const p3 = store._players.get('wx_event_user');
    p3.spaceEvent = null;
    p3.spaceEventMeta.lastCheckedDayKey = '';
    const stSh = await dispatch('player/state', {}, ctx());
    assert.equal(stSh.data.state.spaceEvent.shieldIntercepted, true);
    assert.equal(stSh.data.state.baseShield.charge, 0);
    const resSh = await dispatch('event/resolve', { eventId: stSh.data.state.spaceEvent.id, requestId: 'cev_sh_r' }, ctx());
    assert.equal(resSh.data.shieldIntercepted, true);
    assert.equal(resSh.data.coresAwarded, 60);
  });

  it('supports scene star milestones (20/40/60) and mother_matrix 5-tier passives', async () => {
    const store = createMemoryStore();
    let currentNow = new Date('2026-12-30T04:00:00.000Z');
    let nextRoll = 0.92;
    const ctx = () => ({ openid: 'wx_endgame_user', store, nowFn: () => new Date(currentNow.getTime()), rngFn: () => nextRoll });

    await dispatch('player/state', {}, ctx());
    const doc = store._players.get('wx_endgame_user');
    doc.account.cores = 50000;
    doc.account.maxClearedLevel = 100;
    for (let lv = 1; lv <= 100; lv++) {
      doc.levels[String(lv)] = {
        bestStars: lv === 20 ? 2 : 3,
        clearCount: 1,
        firstClearedAt: currentNow.toISOString(),
        adUnlocked: false,
      };
    }
    for (const mId of [
      'mat_energy_common', 'mat_energy_rare', 'mat_mech_rare', 'mat_crystal_rare', 'mat_circuit_rare',
      'mat_rift_shard', 'mat_void_core', 'mat_astral_essence', 'mat_genesis_relic',
    ]) {
      doc.inventory[`material:${mId}`] = 20;
    }
    doc.buildings.research_lab.level = 1;

    const st0 = await dispatch('player/state', {}, ctx());
    const ms1 = st0.data.state.sceneMilestones.find((s) => s.sceneId === 'star_mine');
    assert.equal(ms1.stars, 59);
    assert.equal(ms1.tiers.find((t) => t.targetStars === 20).status, 'claimable');
    assert.equal(ms1.tiers.find((t) => t.targetStars === 60).status, 'locked');

    const c20 = await dispatch('scene/milestone/claim', { sceneId: 'star_mine', targetStars: 20, requestId: 'cms_20' }, ctx());
    assert.equal(c20.data.coresReward, 220);
    await assert.rejects(
      () => dispatch('scene/milestone/claim', { sceneId: 'star_mine', targetStars: 20, requestId: 'cms_20_dup' }, ctx()),
      (err) => err.code === 'MILESTONE_ALREADY_CLAIMED'
    );

    const u1 = await dispatch('base/building/upgrade', { buildingId: 'mother_matrix', requestId: 'cmm_1' }, ctx());
    assert.equal(u1.data.status, 'upgrading');
    assert.equal(u1.data.targetLevel, 1);
    currentNow = new Date(currentNow.getTime() + 901 * 1000);
    await dispatch('player/state', {}, ctx());
    const sh = await dispatch('event/shield_charge', { materialId: 'mat_energy_common', quantity: 1, requestId: 'cmm_sh' }, ctx());
    assert.equal(sh.data.charge, 35);

    await dispatch('base/building/upgrade', { buildingId: 'mother_matrix', requestId: 'cmm_2' }, ctx());
    currentNow = new Date(currentNow.getTime() + 1801 * 1000);
    await dispatch('player/state', {}, ctx());
    const cr = await dispatch('base/craft/start', { recipeId: 'synth_energy_uncommon', requestId: 'cmm_cr' }, ctx());
    assert.equal((Date.parse(cr.data.entry.finishAt) - Date.parse(cr.data.entry.startedAt)) / 1000, 1020);

    for (let t = 3; t <= 5; t++) {
      await dispatch('base/building/upgrade', { buildingId: 'mother_matrix', requestId: `cmm_${t}` }, ctx());
      currentNow = new Date(currentNow.getTime() + 7201 * 1000);
      await dispatch('player/state', {}, ctx());
    }

    nextRoll = 0.905;
    const bs = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 20, requestId: 'cmm_bs' }, ctx());
    const bf = await dispatch('battle/finish', { sessionId: bs.data.sessionId, result: 'won', stars: 3, usedRevive: true }, ctx());
    assert.equal(bf.data.materialsDropped.length, 0);
    assert.equal(bf.data.coresAwarded, Math.round(140 * 1.15));
  });

  it('prevents ad-unlocked jump level from chaining unlock and supports event battle mode', async () => {
    const store = createMemoryStore();
    const currentNow = new Date('2026-12-31T01:00:00.000Z');
    const ctx = () => ({ openid: 'wx_jump_event_user', store, nowFn: () => new Date(currentNow.getTime()), rngFn: () => 0.1 });

    await dispatch('player/state', {}, ctx());
    const doc = store._players.get('wx_jump_event_user');
    doc.account.stamina = 100;
    doc.levels['1'] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };
    doc.account.currentLevel = 2;

    await dispatch('ad/reward', { adScene: 'unlock_level', targetLevel: 12, requestId: 'cad_j12' }, ctx());
    const s12 = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 12, requestId: 'cbs_j12' }, ctx());
    await dispatch('battle/finish', { sessionId: s12.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(store._players.get('wx_jump_event_user').account.currentLevel, 2);
    await assert.rejects(
      () => dispatch('battle/start', { mode: 'campaign', levelOrWave: 13, requestId: 'cbs_j13' }, ctx()),
      (err) => err.code === 'LEVEL_LOCKED'
    );

    const docSeq = store._players.get('wx_jump_event_user');
    for (let lv = 2; lv <= 10; lv++) {
      docSeq.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };
    }
    docSeq.account.currentLevel = 11;
    const s11 = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 11, requestId: 'cbs_s11' }, ctx());
    await dispatch('battle/finish', { sessionId: s11.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(store._players.get('wx_jump_event_user').account.currentLevel, 13);
    const s13Ok = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 13, requestId: 'cbs_s13_ok' }, ctx());
    assert.equal(s13Ok.data.levelOrWave, 13);

    // Event battle mode: 0 stamina, no pre-deduction, fail keeps event, win deducts & resolves
    const docEv = store._players.get('wx_jump_event_user');
    docEv.account.stamina = 0;
    docEv.account.cores = 500;
    docEv.inventory['material:mat_energy_common'] = 5;
    docEv.spaceEvent = {
      id: 'cev_battle_1',
      type: 'meteor_storm',
      status: 'active',
      dayKey: '2026-12-31',
      title: '陨石磁暴来袭',
      description: 'test',
      effectText: 'test',
      createdAt: currentNow.toISOString(),
      expiresAt: new Date(currentNow.getTime() + 24 * 3600 * 1000).toISOString(),
      targetBuildingId: 'energy_core',
      seizedMaterials: [],
      repairCostCores: 100,
      repairCostMaterials: [{ itemType: 'material', itemId: 'mat_energy_common', quantity: 3 }],
      rewardPreview: { cores: 40, rewardText: 'test' },
      shieldIntercepted: false,
    };

    const evS1 = await dispatch('battle/start', { mode: 'event', levelOrWave: 0, eventId: 'cev_battle_1', requestId: 'cev_bs1' }, ctx());
    assert.equal(evS1.data.staminaCost, 0);
    assert.equal(store._players.get('wx_jump_event_user').account.cores, 500);
    assert.equal(store._players.get('wx_jump_event_user').inventory['material:mat_energy_common'], 5);

    await dispatch('battle/finish', { sessionId: evS1.data.sessionId, result: 'failed' }, ctx());
    assert.equal(store._players.get('wx_jump_event_user').account.cores, 500);
    assert.ok(store._players.get('wx_jump_event_user').spaceEvent);

    const evS2 = await dispatch('battle/start', { mode: 'event', levelOrWave: 0, eventId: 'cev_battle_1', requestId: 'cev_bs2' }, ctx());
    const evWin = await dispatch('battle/finish', { sessionId: evS2.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(evWin.data.eventResolution.resolved, true);
    assert.equal(store._players.get('wx_jump_event_user').account.cores, 440); // 500 - 100 + 40
    assert.equal(store._players.get('wx_jump_event_user').inventory['material:mat_energy_common'], 2);
    assert.equal(store._players.get('wx_jump_event_user').spaceEvent, null);
  });

  it('supports concurrent building timers, speedup card/cores, daily overclock gift, and mainline self-healing', async () => {
    const store = createMemoryStore();
    let currentNow = new Date('2026-12-31T02:00:00.000Z');
    const ctx = () => ({ openid: 'wx_timer_gift_user', store, nowFn: () => new Date(currentNow.getTime()), rngFn: () => 0.1 });

    const s1 = await dispatch('player/state', {}, ctx());
    assert.equal(s1.data.state.dailyLoginGift.grantedQty, 1);
    assert.equal(store._players.get('wx_timer_gift_user').inventory['booster:booster_overclock'], 1);

    await dispatch('player/state', {}, ctx());
    assert.equal(store._players.get('wx_timer_gift_user').inventory['booster:booster_overclock'], 1);

    const p = store._players.get('wx_timer_gift_user');
    p.inventory['booster:booster_overclock'] = 3;
    const coresBefore = p.account.cores;
    currentNow = new Date(currentNow.getTime() + 24 * 3600 * 1000);
    const s2 = await dispatch('player/state', {}, ctx());
    assert.equal(s2.data.state.dailyLoginGift.grantedQty, 0);
    assert.equal(s2.data.state.dailyLoginGift.overflowConvertedCores, 50);
    assert.equal(store._players.get('wx_timer_gift_user').account.cores, coresBefore + 50);

    // Self-heal corrupted currentLevel
    const pHeal = store._players.get('wx_timer_gift_user');
    pHeal.levels['1'] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };
    pHeal.levels['12'] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: true };
    pHeal.account.currentLevel = 13;
    const sHeal = await dispatch('player/state', {}, ctx());
    assert.equal(sHeal.data.state.account.currentLevel, 2);

    // Concurrent construction/upgrade + card speedup + core speedup
    const pBld = store._players.get('wx_timer_gift_user');
    for (let lv = 1; lv <= 6; lv++) {
      pBld.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };
    }
    pBld.account.cores = 5000;
    pBld.inventory['material:mat_crystal_common'] = 10;
    pBld.inventory['material:mat_energy_common'] = 10;
    pBld.inventory['booster:booster_build_speedup'] = 1;

    await dispatch('base/building/upgrade', { buildingId: 'energy_core', requestId: 'cu_ec' }, ctx());
    await dispatch('base/building/upgrade', { buildingId: 'research_lab', requestId: 'cu_rl' }, ctx());

    const spd1 = await dispatch('base/building/speedup', { buildingId: 'energy_core', useCard: true, requestId: 'cs_ec' }, ctx());
    assert.equal(spd1.data.completed, true);
    assert.equal(spd1.data.level, 2);

    const coresPre = store._players.get('wx_timer_gift_user').account.cores;
    const spd2 = await dispatch('base/building/speedup', { buildingId: 'research_lab', speedupWithCores: true, requestId: 'cs_rl' }, ctx());
    assert.equal(spd2.data.completed, true);
    assert.equal(spd2.data.speedupCoresSpent, 10);
    assert.equal(store._players.get('wx_timer_gift_user').account.cores, coresPre - 10);
  });
});
