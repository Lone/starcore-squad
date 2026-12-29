'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { dispatch } = require('../engine');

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

    // 4. Level 4 costs 5 stamina, fail refunds 0 (remains 25), 30m regen restores to 30
    const s4f = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 4, requestId: 's4_fail' }, ctx());
    assert.equal(s4f.data.staminaCost, 5);
    assert.equal(s4f.data.remainingStamina, 25);
    const f4f = await dispatch('battle/finish', { sessionId: s4f.data.sessionId, result: 'failed' }, ctx());
    assert.equal(f4f.data.result, 'failed');
    assert.equal(f4f.data.staminaRefunded, 0);
    assert.equal(f4f.data.currentStamina, 25);
    currentNow = new Date(currentNow.getTime() + 30 * 60 * 1000);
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
    currentNow = new Date(currentNow.getTime() + 30 * 60 * 1000);
    await dispatch('player/state', {}, ctx());

    // 5. Repeat clear on cleared level 1 costs 5 stamina, increments seedOffset, and gives 0 firstClearBonus
    const rep = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 1, requestId: 'lv1_rep' }, ctx());
    assert.equal(rep.data.staminaCost, 5);
    assert.equal(rep.data.remainingStamina, 25);
    assert.equal(rep.data.seedOffset, 1);
    const repF = await dispatch('battle/finish', { sessionId: rep.data.sessionId, result: 'won', stars: 2 }, ctx());
    assert.equal(repF.data.isFirstClear, false);
    assert.equal(repF.data.firstClearBonus, 0);

    // 6. PRD progressive pity on level 5 (mat_mech_common: [0.55, 0.85, 1.0])
    const s4w = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 4, requestId: 's4_win' }, ctx());
    await dispatch('battle/finish', { sessionId: s4w.data.sessionId, result: 'won', stars: 3 }, ctx());

    nextRoll = 0.99;
    const s5a = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 5, requestId: 's5a_req' }, ctx());
    const f5a = await dispatch('battle/finish', { sessionId: s5a.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(f5a.data.materialsDropped.length, 0);
    assert.equal(f5a.data.pityUpdates[0].missCount, 1);
    assert.equal(f5a.data.pityUpdates[0].nextChance, 0.85);

    const s5b = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 5, requestId: 's5b_req' }, ctx());
    const f5b = await dispatch('battle/finish', { sessionId: s5b.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(f5b.data.pityUpdates[0].missCount, 2);
    assert.equal(f5b.data.pityUpdates[0].nextChance, 1.0);

    nextRoll = 0.9999;
    const s5c = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 5, requestId: 's5c_req' }, ctx());
    const f5c = await dispatch('battle/finish', { sessionId: s5c.data.sessionId, result: 'won', stars: 3 }, ctx());
    assert.equal(f5c.data.materialsDropped[0].materialId, 'mat_mech_common');
    assert.equal(f5c.data.pityUpdates[0].missCount, 0);

    // 7. Building upgrade + 20h offline yield cap (12h -> 180 cores, 2 stamina_pack_small) + use pack
    const upg = await dispatch('base/building/upgrade', { buildingId: 'research_lab', requestId: 'upg_lab1' }, ctx());
    assert.equal(upg.data.level, 1);
    currentNow = new Date(currentNow.getTime() + 20 * 3600 * 1000);
    const claim = await dispatch('base/building/claim', { buildingId: 'energy_core', requestId: 'claim_core1' }, ctx());
    assert.equal(claim.data.wasCapped, true);
    assert.equal(claim.data.claimedCores, 180);
    assert.equal(claim.data.claimedStaminaPacks, 2);

    const usePack = await dispatch('item/use', { itemId: 'stamina_pack_small', quantity: 1, requestId: 'use_p1' }, ctx());
    assert.equal(usePack.data.staminaGained, 10);
    assert.equal(usePack.data.remainingQuantity, 1);

    // 8. Crafting + workshop daily limit
    const pDoc = store._players.get('wx_test_openid_1');
    pDoc.account.cores = 2000;
    pDoc.inventory['material:mat_mech_common'] = 10;
    pDoc.inventory['material:mat_energy_common'] = 10;
    pDoc.levels['6'] = { bestStars: 3, clearCount: 1, firstClearedAt: currentNow.toISOString(), adUnlocked: false };

    await dispatch('base/building/upgrade', { buildingId: 'supply_workshop' }, ctx());
    for (let i = 0; i < 2; i++) {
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

    // 10. Prop ad rewards: consumeImmediately vs stock grant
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
  });
});
