'use strict';

const crypto = require('node:crypto');
const {
  CONFIG_VERSION,
  TOTAL_CAMPAIGN_LEVELS,
  ENDLESS_UNLOCK_LEVEL,
  ENDLESS_DAILY_FREE_REFRESHES,
  ENDLESS_MISSION_APPEAR_CURVE,
  SPACE_EVENT_UNLOCK_LEVEL,
  SPACE_EVENT_DURATION_SECONDS,
  SPACE_EVENT_TRIGGER_CURVE,
  BASE_SHIELD_MAX,
  BASE_SHIELD_CHARGE_PER_COMMON,
  INITIAL_CORES,
  BASE_STAMINA_MAX,
  STAMINA_REGEN_SECONDS,
  LEVEL_STAMINA_COST,
  FAIL_STAMINA_REFUND,
  FREE_STAMINA_MAX_LEVEL,
  MAX_OFFLINE_PROD_SECONDS,
  SPEEDUP_CORES_PER_MINUTE,
  BUILDING_SPEEDUP_CORES_PER_MINUTE,
  OVERCLOCK_CORE_MULTIPLIER,
  OVERCLOCK_DROP_BONUS,
  MAX_DROP_CHANCE,
  COMMON_POOL_PITY_KEY,
  COMMON_POOL_PITY_CURVE,
  SCENE_COMMON_BIAS,
  getItemInventoryCap,
  getItemOverflowCores,
  SCENES,
  MATERIALS,
  ENDLESS_TIER_CONFIGS,
  STAMINA_PACK_ITEMS,
  BOOSTER_ITEMS,
  BUILDINGS,
  CONSTRUCTION_MISSIONS,
  DAILY_MISSION_POOL,
  DAILY_BONUS_TIERS,
  AD_SCENE_RULES,
  MATERIAL_MAP,
  BUILDING_MAP,
  RECIPE_MAP,
  MISSION_MAP,
  getSceneForLevel,
  getSceneById,
  getCommonMaterials,
  getLevelDropMaterials,
  getPublicConfigSummary,
  SCENE_MILESTONE_TIERS,
  getMotherMatrixPassives,
  getSceneMilestoneReward,
} = require('./config');

class AppError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function getDayKey(date) {
  const shanghaiMs = date.getTime() + 8 * 3600 * 1000;
  const d = new Date(shanghaiMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getNextMidnightShanghaiIso(date) {
  const shanghaiMs = date.getTime() + 8 * 3600 * 1000;
  const d = new Date(shanghaiMs);
  const nextUtcMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0) - 8 * 3600 * 1000;
  return new Date(nextUtcMs).toISOString();
}

function getActiveEndlessTargetMaterials(doc, dayKey) {
  const targets = [];
  for (const m of Object.values(doc.missions || {})) {
    if (!m || m.category !== 'daily' || m.periodKey !== dayKey || m.status !== 'active') continue;
    const tmpl = MISSION_MAP.get(m.missionId);
    if (!tmpl || tmpl.eventType !== 'collect_material' || !tmpl.targetMaterialId) continue;
    const mat = MATERIAL_MAP.get(tmpl.targetMaterialId);
    if (mat && mat.sourceEndless && !targets.includes(mat.id)) {
      targets.push(mat.id);
    }
  }
  return targets;
}

function getActiveDailyMissionTargets(doc, dayKey) {
  const materialIds = new Set();
  const qualities = new Set();
  for (const m of Object.values(doc.missions || {})) {
    if (!m || m.category !== 'daily' || m.periodKey !== dayKey || m.status !== 'active') continue;
    const tmpl = MISSION_MAP.get(m.missionId);
    if (!tmpl || tmpl.eventType !== 'collect_material') continue;
    if (tmpl.targetMaterialId) materialIds.add(tmpl.targetMaterialId);
    if (tmpl.targetQuality) qualities.add(tmpl.targetQuality);
  }
  return { materialIds, qualities };
}

function rollEndlessNodeStage(doc, slotIndex, tierKey, dayKey, roundIndex, refreshCount, usedPatterns, rng) {
  const cfg = ENDLESS_TIER_CONFIGS[tierKey] || ENDLESS_TIER_CONFIGS.normal;
  const LARGE_GALLERY_COUNT = 50;
  let patternLevel = 1 + (Math.floor(rng() * LARGE_GALLERY_COUNT) % LARGE_GALLERY_COUNT);
  let guard = 0;
  while (usedPatterns.has(patternLevel) && guard < 40) {
    patternLevel = 1 + (Math.floor(rng() * LARGE_GALLERY_COUNT) % LARGE_GALLERY_COUNT);
    guard += 1;
  }
  usedPatterns.add(patternLevel);

  const uncommonMats = MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'uncommon');
  const rareMats = MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'rare');
  const specialMats = MATERIALS.filter((m) => m.enabled && m.sourceEndless);

  const normalPool = cfg.normalPool === 'rare'
    ? rareMats
    : cfg.normalPool === 'uncommon_or_rare'
      ? [...uncommonMats, ...rareMats]
      : uncommonMats;

  const drops = [];
  if (normalPool.length > 0) {
    const nMat = normalPool[Math.floor(rng() * normalPool.length) % normalPool.length];
    drops.push({ materialId: nMat.id, baseChance: cfg.normalChance, isSpecial: false });
  }
  if (specialMats.length > 0) {
    const sMat = specialMats[Math.floor(rng() * specialMats.length) % specialMats.length];
    drops.push({ materialId: sMat.id, baseChance: cfg.specialChance, isSpecial: true });
  }

  const nodeId = `${dayKey}_r${roundIndex}_f${refreshCount}_s${slotIndex}`;
  const variants = cfg.variants || [{ gridSize: cfg.gridSize, initialSlots: cfg.initialSlots, weight: 100 }];
  const totalWeight = variants.reduce((s, v) => s + v.weight, 0);
  let pickW = rng() * totalWeight;
  let chosen = variants[0];
  for (const v of variants) {
    pickW -= v.weight;
    if (pickW <= 0) {
      chosen = v;
      break;
    }
  }
  const safeLinkedPairs = chosen.initialSlots <= 3 ? 0 : cfg.linkedPairs;
  return {
    slotIndex,
    nodeId,
    patternLevel,
    seed: stableHash(`${doc.user?.id || doc._id || 'p'}:${nodeId}:${patternLevel}`),
    tier: cfg.tier,
    gridSize: chosen.gridSize,
    initialSlots: chosen.initialSlots,
    mysteryRatio: cfg.mysteryRatio,
    iceRatio: cfg.iceRatio,
    linkedPairs: safeLinkedPairs,
    rewardCores: cfg.rewardCores,
    drops,
    cleared: false,
    clearedAt: null,
  };
}

function applyEndlessMissionTargetChance(doc, group, dayKey, rng) {
  const targets = getActiveEndlessTargetMaterials(doc, dayKey);
  if (targets.length === 0) return;
  const uncleared = group.stages.filter((s) => !s.cleared);
  if (uncleared.length === 0) return;

  if (!doc.endlessMissionMiss || doc.endlessMissionMiss.dayKey !== dayKey) {
    doc.endlessMissionMiss = { dayKey, counts: {} };
  }
  const counts = doc.endlessMissionMiss.counts || (doc.endlessMissionMiss.counts = {});
  const curve =
    ENDLESS_MISSION_APPEAR_CURVE.length > 0
      ? ENDLESS_MISSION_APPEAR_CURVE
      : [0.35, 0.55, 0.72, 0.85, 0.9];
  const specialMats = MATERIALS.filter((m) => m.enabled && m.sourceEndless);

  // 对每个进行中的任务目标材料仅判定一次，受 MAX_DROP_CHANCE (90%) 硬顶限制
  const selectedTargets = new Set();
  const deniedTargets = new Set();
  for (const matId of targets) {
    const miss = Math.max(0, Number(counts[matId] || 0));
    const p = Math.min(MAX_DROP_CHANCE, curve[Math.min(miss, curve.length - 1)]);
    if (rng() < p) {
      selectedTargets.add(matId);
      counts[matId] = 0;
    } else {
      deniedTargets.add(matId);
      counts[matId] = miss + 1;
    }
  }

  // 未命中的目标材料：替换掉自然随到的同 ID 掉落，保证总出现概率严格等于 p（最高 90%）
  if (deniedTargets.size > 0) {
    const fallbackPool = specialMats.filter(
      (m) => !deniedTargets.has(m.id) && !targets.includes(m.id)
    );
    const safePool =
      fallbackPool.length > 0
        ? fallbackPool
        : specialMats.filter((m) => !deniedTargets.has(m.id));
    if (safePool.length > 0) {
      for (const st of uncleared) {
        const drops = st.drops || [];
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          if (d.isSpecial && deniedTargets.has(d.materialId)) {
            const repl = safePool[Math.floor(rng() * safePool.length) % safePool.length];
            drops[i] = { ...d, materialId: repl.id };
          }
        }
      }
    }
  }

  // 命中的目标材料：确保至少 1 个未通关节点包含它
  for (const matId of selectedTargets) {
    const already = uncleared.some((s) => (s.drops || []).some((d) => d.materialId === matId));
    if (already) continue;
    const candidates = uncleared.filter(
      (s) => !(s.drops || []).some((d) => d.isSpecial && selectedTargets.has(d.materialId))
    );
    const pool = candidates.length > 0 ? candidates : uncleared;
    const picked = pool[Math.floor(rng() * pool.length) % pool.length];
    const cfg = ENDLESS_TIER_CONFIGS[picked.tier] || ENDLESS_TIER_CONFIGS.normal;
    const spIdx = (picked.drops || []).findIndex((d) => d.isSpecial);
    if (spIdx >= 0) {
      picked.drops[spIdx] = { materialId: matId, baseChance: cfg.specialChance, isSpecial: true };
    } else {
      picked.drops.push({ materialId: matId, baseChance: cfg.specialChance, isSpecial: true });
    }
  }
}

function generateFreshEndlessGroup(doc, dayKey, roundIndex, rng) {
  const restTiers = ['hard', 'hard', 'normal', 'normal'];
  for (let i = restTiers.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    const tmp = restTiers[i];
    restTiers[i] = restTiers[j];
    restTiers[j] = tmp;
  }
  const slotTiers = ['nightmare', ...restTiers];
  const usedPatterns = new Set();
  const stages = slotTiers.map((tierKey, idx) =>
    rollEndlessNodeStage(doc, idx, tierKey, dayKey, roundIndex, 0, usedPatterns, rng)
  );
  const group = { dayKey, roundIndex, refreshCount: 0, stages };
  applyEndlessMissionTargetChance(doc, group, dayKey, rng);
  return group;
}

function ensureEndlessGroup(doc, now, rng) {
  const dayKey = getDayKey(now);
  if (
    !doc.endlessGroup ||
    doc.endlessGroup.dayKey !== dayKey ||
    !Array.isArray(doc.endlessGroup.stages) ||
    doc.endlessGroup.stages.length !== 5
  ) {
    doc.endlessGroup = generateFreshEndlessGroup(doc, dayKey, 1, rng);
    return doc.endlessGroup;
  }
  return doc.endlessGroup;
}

function getEndlessFreeRefreshState(doc, now) {
  const dayKey = getDayKey(now);
  const limit = Math.max(0, Math.floor(Number(ENDLESS_DAILY_FREE_REFRESHES) || 0));
  const raw = doc.endlessFreeRefresh;
  const usedCount = raw && raw.dayKey === dayKey ? Math.max(0, Math.floor(Number(raw.usedCount) || 0)) : 0;
  return {
    dayKey,
    usedCount,
    limit,
    remaining: Math.max(0, limit - usedCount),
  };
}

function refreshUnclearedEndlessStages(doc, group, rng) {
  if (group.stages.every((s) => s.cleared)) {
    throw new AppError('ENDLESS_ALL_CLEARED', 'All 5 rift stages cleared; start next round for free');
  }
  const nextRefresh = (group.refreshCount || 0) + 1;
  const usedPatterns = new Set(group.stages.filter((s) => s.cleared).map((s) => s.patternLevel));
  let refreshedCount = 0;
  group.stages = group.stages.map((st) => {
    if (st.cleared) return st;
    refreshedCount += 1;
    return rollEndlessNodeStage(doc, st.slotIndex, st.tier, group.dayKey, group.roundIndex, nextRefresh, usedPatterns, rng);
  });
  group.refreshCount = nextRefresh;
  applyEndlessMissionTargetChance(doc, group, group.dayKey, rng);
  return { refreshCount: nextRefresh, refreshedCount };
}

function formatEndlessGroupPayload(doc, now, rng) {
  const group = ensureEndlessGroup(doc, now, rng);
  const dayKey = getDayKey(now);
  const freeState = getEndlessFreeRefreshState(doc, now);
  const { materialIds, qualities } = getActiveDailyMissionTargets(doc, dayKey);
  const stages = group.stages.map((st) => ({
    slotIndex: st.slotIndex,
    nodeId: st.nodeId,
    patternLevel: st.patternLevel,
    seed: st.seed,
    tier: st.tier,
    gridSize: st.gridSize,
    initialSlots: st.initialSlots,
    mysteryRatio: st.mysteryRatio,
    iceRatio: st.iceRatio,
    linkedPairs: st.linkedPairs,
    rewardCores: st.rewardCores,
    cleared: Boolean(st.cleared),
    clearedAt: st.clearedAt || null,
    drops: (st.drops || []).map((d) => {
      const mat = MATERIAL_MAP.get(d.materialId);
      const curve = mat?.pityCurve || [0.35, 0.62, 0.9];
      const missCount = doc.dropPities[`0:${d.materialId}`] || 0;
      const curveChance = curve[Math.min(missCount, curve.length - 1)];
      const effectiveChance = Math.min(MAX_DROP_CHANCE, Math.max(d.baseChance || 0, curveChance));
      const isTaskTarget = Boolean(
        materialIds.has(d.materialId) || (mat && qualities.has(mat.quality))
      );
      return {
        materialId: d.materialId,
        name: mat?.name || d.materialId,
        quality: mat?.quality || 'legendary',
        isSpecial: Boolean(d.isSpecial),
        baseChance: d.baseChance,
        missCount,
        effectiveChance,
        guaranteedIn: Math.max(1, curve.length - missCount),
        isTaskTarget,
      };
    }),
  }));
  return {
    dayKey: group.dayKey,
    roundIndex: group.roundIndex,
    refreshCount: group.refreshCount || 0,
    freeRefreshLimit: freeState.limit,
    freeRefreshUsed: freeState.usedCount,
    freeRefreshRemaining: freeState.remaining,
    allCleared: stages.every((s) => s.cleared),
    nextAutoRefreshAt: getNextMidnightShanghaiIso(now),
    stages,
  };
}

function stableHash(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getCutoffDayKey(date, daysBack) {
  return getDayKey(new Date(date.getTime() - daysBack * 86400 * 1000));
}

function genId(prefix) {
  if (typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function createInitialPlayerDoc(openid, now) {
  const nowIso = now.toISOString();
  const buildings = {};
  for (const cfg of BUILDINGS) {
    if (!cfg.enabled) continue;
    buildings[cfg.id] = {
      level: cfg.initialLevel,
      status: cfg.initialLevel > 0 ? 'idle' : 'locked',
      upgradeEndAt: null,
      prodLastClaimAt: cfg.id === 'energy_core' ? nowIso : null,
      craftQueue: [],
      dailyCraft: { dayKey: getDayKey(now), counts: {} },
    };
  }
  return {
    _id: openid,
    user: {
      id: openid,
      nickName: '星河队长',
      avatarUrl: '',
    },
    account: {
      cores: INITIAL_CORES,
      stamina: BASE_STAMINA_MAX,
      staminaMax: BASE_STAMINA_MAX,
      staminaUpdatedAt: nowIso,
      currentLevel: 1,
      maxClearedLevel: 0,
      totalStars: 0,
      endlessBestWave: 0,
      endlessCurrentWave: 1,
      tutorialCompleted: false,
      trackedMissionId: null,
    },
    sceneUnlocks: {
      star_mine: { unlockMethod: 'progress', unlockedAt: nowIso },
    },
    levels: {},
    inventory: {},
    dropPities: {},
    buildings,
    missions: {},
    dailyBonuses: {},
    adQuotas: {},
    baseShield: { charge: 0 },
    spaceEvent: null,
    spaceEventMeta: {
      lastCheckedDayKey: '',
      lastTriggeredDayKey: '',
      consecutiveQuietDays: 0,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function ensureDocShape(doc, openid, now) {
  if (!doc) {
    const fresh = createInitialPlayerDoc(openid, now);
    fresh.sceneMilestones = fresh.sceneMilestones || {};
    return fresh;
  }
  doc._id = openid;
  doc.user = doc.user || { id: openid, nickName: '星河队长', avatarUrl: '' };
  doc.account = doc.account || createInitialPlayerDoc(openid, now).account;
  doc.sceneUnlocks = doc.sceneUnlocks || { star_mine: { unlockMethod: 'progress', unlockedAt: now.toISOString() } };
  if (!doc.sceneUnlocks.star_mine) {
    doc.sceneUnlocks.star_mine = { unlockMethod: 'progress', unlockedAt: now.toISOString() };
  }
  doc.levels = doc.levels || {};
  doc.inventory = doc.inventory || {};
  doc.dropPities = doc.dropPities || {};
  doc.buildings = doc.buildings || {};
  doc.missions = doc.missions || {};
  doc.dailyBonuses = doc.dailyBonuses || {};
  doc.adQuotas = doc.adQuotas || {};
  doc.baseShield = doc.baseShield || { charge: 0 };
  doc.sceneMilestones = doc.sceneMilestones || {};
  if (doc.spaceEvent === undefined) doc.spaceEvent = null;
  doc.spaceEventMeta = doc.spaceEventMeta || {
    lastCheckedDayKey: '',
    lastTriggeredDayKey: '',
    consecutiveQuietDays: 0,
  };
  for (const cfg of BUILDINGS) {
    if (!cfg.enabled) continue;
    if (!doc.buildings[cfg.id]) {
      doc.buildings[cfg.id] = {
        level: cfg.initialLevel,
        status: cfg.initialLevel > 0 ? 'idle' : 'locked',
        upgradeEndAt: null,
        prodLastClaimAt: cfg.id === 'energy_core' ? now.toISOString() : null,
        craftQueue: [],
        dailyCraft: { dayKey: getDayKey(now), counts: {} },
      };
    }
  }
  return doc;
}

function syncStamina(doc, now) {
  const acc = doc.account;
  if (acc.stamina >= acc.staminaMax) {
    acc.staminaUpdatedAt = now.toISOString();
    return 0;
  }
  const updatedMs = Date.parse(acc.staminaUpdatedAt || now.toISOString());
  const elapsedSec = Math.floor((now.getTime() - updatedMs) / 1000);
  if (elapsedSec <= 0) {
    if (elapsedSec < -60) acc.staminaUpdatedAt = now.toISOString();
    return STAMINA_REGEN_SECONDS;
  }
  const gained = Math.floor(elapsedSec / STAMINA_REGEN_SECONDS);
  if (gained <= 0) {
    return STAMINA_REGEN_SECONDS - elapsedSec;
  }
  acc.stamina = Math.min(acc.staminaMax, acc.stamina + gained);
  if (acc.stamina >= acc.staminaMax) {
    acc.staminaUpdatedAt = now.toISOString();
    return 0;
  }
  const rem = elapsedSec % STAMINA_REGEN_SECONDS;
  acc.staminaUpdatedAt = new Date(updatedMs + gained * STAMINA_REGEN_SECONDS * 1000).toISOString();
  return STAMINA_REGEN_SECONDS - rem;
}

function getInvKey(itemType, itemId) {
  return `${itemType}:${itemId}`;
}

function getInvQty(doc, itemType, itemId) {
  return Math.max(0, Number(doc.inventory[getInvKey(itemType, itemId)] || 0));
}

function addInvQty(doc, itemType, itemId, delta) {
  const key = getInvKey(itemType, itemId);
  const cur = getInvQty(doc, itemType, itemId);
  const next = cur + delta;
  if (next < 0) {
    throw new AppError('INSUFFICIENT_ITEM', `Insufficient ${itemId}`);
  }
  doc.inventory[key] = next;
  return next;
}

function grantItemWithCap(doc, itemType, itemId, qty) {
  const cur = getInvQty(doc, itemType, itemId);
  const cap = getItemInventoryCap(itemType, itemId);
  if (cap === null) {
    const newQty = addInvQty(doc, itemType, itemId, qty);
    return { grantedQty: qty, overflowQty: 0, convertedCores: 0, newQty, cap: null };
  }
  const room = Math.max(0, cap - cur);
  const grantedQty = Math.min(qty, room);
  const overflowQty = qty - grantedQty;
  const newQty = grantedQty > 0 ? addInvQty(doc, itemType, itemId, grantedQty) : cur;
  const convertedCores = overflowQty > 0 ? overflowQty * getItemOverflowCores(itemType, itemId) : 0;
  if (convertedCores > 0) {
    doc.account.cores += convertedCores;
  }
  return { grantedQty, overflowQty, convertedCores, newQty, cap };
}

function getQueuedOutputQty(doc, itemType, itemId) {
  let total = 0;
  for (const bid of ['research_lab', 'supply_workshop']) {
    const q = doc.buildings?.[bid]?.craftQueue;
    if (!Array.isArray(q)) continue;
    for (const entry of q) {
      if (entry?.output?.itemType === itemType && entry?.output?.itemId === itemId) {
        total += Number(entry.output.quantity) || 0;
      }
    }
  }
  return total;
}

function getTotalClearedLevels(doc) {
  let count = 0;
  for (const key of Object.keys(doc.levels)) {
    if ((doc.levels[key]?.bestStars || 0) > 0) count += 1;
  }
  return count;
}

function getSceneClearedCount(doc, sceneId) {
  const sc = getSceneById(sceneId);
  if (!sc) return 0;
  let count = 0;
  for (let lv = sc.startLevel; lv <= sc.endLevel; lv++) {
    if ((doc.levels[String(lv)]?.bestStars || 0) > 0) count += 1;
  }
  return count;
}

function isSceneUnlocked(doc, sceneId) {
  const sc = getSceneById(sceneId);
  if (!sc) return false;
  if (!sc.unlockPrevSceneId || sc.unlockPrevCleared <= 0) return true;
  if (doc.sceneUnlocks[sceneId]) return true;
  return getSceneClearedCount(doc, sc.unlockPrevSceneId) >= sc.unlockPrevCleared;
}

function areAllPriorLevelsInSceneCleared(doc, level) {
  const sc = getSceneForLevel(level);
  for (let lv = sc.startLevel; lv < level; lv++) {
    if (((doc.levels[String(lv)] && doc.levels[String(lv)].bestStars) || 0) <= 0) return false;
  }
  return true;
}

function isLevelUnlocked(doc, level) {
  if (level < 1 || level > TOTAL_CAMPAIGN_LEVELS) return false;
  const sc = getSceneForLevel(level);
  if (!isSceneUnlocked(doc, sc.id)) return false;
  if (level === sc.startLevel) return true;
  const cur = doc.levels[String(level)];
  if (Boolean(cur?.adUnlocked || (cur?.bestStars || 0) > 0)) return true;
  return areAllPriorLevelsInSceneCleared(doc, level);
}

function getMatrixPassivesForDoc(doc) {
  return getMotherMatrixPassives(doc.buildings && doc.buildings.mother_matrix ? doc.buildings.mother_matrix.level || 0 : 0);
}

function getSceneStarsFromDoc(doc, sc) {
  let sum = 0;
  for (let lv = sc.startLevel; lv <= sc.endLevel; lv++) {
    sum += (doc.levels[String(lv)] && doc.levels[String(lv)].bestStars) || 0;
  }
  return sum;
}

function formatSceneMilestones(doc) {
  const claimedMap = doc.sceneMilestones || {};
  return SCENES.map((sc) => {
    const stars = getSceneStarsFromDoc(doc, sc);
    const claimed = Array.isArray(claimedMap[sc.id]) ? claimedMap[sc.id] : [];
    return {
      sceneId: sc.id,
      stars,
      tiers: SCENE_MILESTONE_TIERS.map((t) => ({
        targetStars: t,
        status: claimed.includes(t) ? 'claimed' : stars >= t ? 'claimable' : 'locked',
      })),
    };
  });
}

function computeMainlineLevel(doc) {
  for (let lv = 1; lv <= TOTAL_CAMPAIGN_LEVELS; lv++) {
    const sc = getSceneForLevel(lv);
    if (
      isSceneUnlocked(doc, sc.id) &&
      areAllPriorLevelsInSceneCleared(doc, lv) &&
      (doc.levels[String(lv)]?.bestStars || 0) <= 0
    ) {
      return lv;
    }
  }
  for (let lv = 1; lv <= TOTAL_CAMPAIGN_LEVELS; lv++) {
    if (isLevelUnlocked(doc, lv) && (doc.levels[String(lv)]?.bestStars || 0) <= 0) {
      return lv;
    }
  }
  return getTotalClearedLevels(doc) >= TOTAL_CAMPAIGN_LEVELS ? TOTAL_CAMPAIGN_LEVELS : 1;
}

function ensureDailyOverclockGift(doc, now) {
  const dk = getDayKey(now);
  if (doc.account.dailyOverclockGiftDayKey === dk) return false;
  doc.account.dailyOverclockGiftDayKey = dk;
  const g = grantItemWithCap(doc, 'booster', 'booster_overclock', 1);
  doc.account.dailyOverclockGift = {
    dayKey: dk,
    grantedQty: g.grantedQty,
    overflowConvertedCores: g.convertedCores,
  };
  return true;
}

function completeBuildingUpgrade(doc, buildingId, now) {
  const cfg = BUILDING_MAP.get(buildingId);
  const st = doc.buildings[buildingId];
  if (!cfg || !st) return [];
  const targetLv = Math.min(cfg.maxLevel, Number(st.upgradeTargetLevel) || st.level + 1);
  const nextCfg = cfg.levels.find((l) => l.level === targetLv);
  st.level = targetLv;
  st.status = 'idle';
  st.upgradeTargetLevel = null;
  st.upgradeStartedAt = null;
  st.upgradeFinishAt = null;
  st.upgradeEndAt = null;
  if (buildingId === 'energy_core') {
    if (nextCfg?.staminaMax) doc.account.staminaMax = nextCfg.staminaMax;
    if (!st.prodLastClaimAt) st.prodLastClaimAt = now.toISOString();
  }
  ensureMissions(doc, now);
  return advanceMissions(doc, { type: 'build_or_upgrade', buildingId, buildingLevel: targetLv }, now);
}

function syncBuildingUpgrades(doc, now) {
  let changed = false;
  const nowMs = now.getTime();
  for (const cfg of BUILDINGS) {
    if (!cfg.enabled) continue;
    const st = doc.buildings[cfg.id];
    if (!st) continue;
    const finIso = st.upgradeFinishAt || st.upgradeEndAt;
    if (st.status === 'upgrading' && finIso && Date.parse(finIso) <= nowMs) {
      completeBuildingUpgrade(doc, cfg.id, now);
      changed = true;
    }
  }
  return changed;
}

function syncBuildingUnlocks(doc) {
  const cleared = getTotalClearedLevels(doc);
  for (const cfg of BUILDINGS) {
    if (!cfg.enabled) continue;
    const st = doc.buildings[cfg.id];
    if (st && st.level === 0 && st.status === 'locked' && cleared >= cfg.unlockMinClearedLevels) {
      st.status = 'idle';
    }
  }
}

function isBuildingDamagedByEvent(doc, buildingId) {
  const ev = doc.spaceEvent;
  return Boolean(
    ev && ev.status === 'active' && !ev.shieldIntercepted && ev.type === 'meteor_storm' && ev.targetBuildingId === buildingId
  );
}

function isSceneBlockadedByEvent(doc, sceneId) {
  const ev = doc.spaceEvent;
  return Boolean(
    ev && ev.status === 'active' && !ev.shieldIntercepted && ev.type === 'alien_blockade' && ev.targetSceneId === sceneId
  );
}

function syncSpaceEvent(doc, now, rng) {
  if (doc.spaceEvent) {
    const expMs = Date.parse(doc.spaceEvent.expiresAt || '');
    if (!Number.isFinite(expMs) || now.getTime() >= expMs) {
      doc.spaceEvent = null;
    } else {
      return doc.spaceEvent;
    }
  }
  if ((doc.account?.maxClearedLevel || 0) < SPACE_EVENT_UNLOCK_LEVEL) {
    return null;
  }
  const dayKey = getDayKey(now);
  const meta = doc.spaceEventMeta || (doc.spaceEventMeta = {
    lastCheckedDayKey: '',
    lastTriggeredDayKey: '',
    consecutiveQuietDays: 0,
  });
  if (meta.lastCheckedDayKey === dayKey) {
    return null;
  }
  meta.lastCheckedDayKey = dayKey;

  const curve = SPACE_EVENT_TRIGGER_CURVE.length > 0 ? SPACE_EVENT_TRIGGER_CURVE : [0.5, 0.8, 0.9];
  const quietDays = Math.max(0, Number(meta.consecutiveQuietDays) || 0);
  const prob = Math.min(MAX_DROP_CHANCE, curve[Math.min(quietDays, curve.length - 1)]);
  if (rng() >= prob) {
    meta.consecutiveQuietDays = quietDays + 1;
    return null;
  }
  meta.consecutiveQuietDays = 0;
  meta.lastTriggeredDayKey = dayKey;

  const commonMats = getCommonMaterials();
  const builtBuildings = BUILDINGS.filter((b) => b.enabled && b.id !== 'mother_matrix' && (doc.buildings[b.id]?.level || 0) >= 1);
  const unlockedSceneList = SCENES.filter((sc) => isSceneUnlocked(doc, sc.id));
  const totalCommonQty = commonMats.reduce((s, m) => s + getInvQty(doc, 'material', m.id), 0);

  const eligible = [];
  if (builtBuildings.length > 0) eligible.push('meteor_storm');
  if (unlockedSceneList.length >= 2) eligible.push('alien_blockade');
  if (totalCommonQty >= 3) eligible.push('pirate_raid');
  if (eligible.length === 0) return null;

  const evType = eligible[Math.floor(rng() * eligible.length) % eligible.length];
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + SPACE_EVENT_DURATION_SECONDS * 1000).toISOString();
  const evId = genId('ev');

  doc.baseShield = doc.baseShield || { charge: 0 };
  if ((doc.baseShield.charge || 0) >= BASE_SHIELD_MAX) {
    doc.baseShield.charge = 0;
    doc.spaceEvent = {
      id: evId,
      type: evType,
      status: 'shield_intercepted',
      dayKey,
      title: '护盾拦截捷报',
      description: '基地防御护盾成功拦下深空危机，所有设施与物资安然无恙！',
      effectText: '全额拦截 · 可免费回收残骸战利品',
      createdAt,
      expiresAt,
      seizedMaterials: [],
      repairCostCores: 0,
      repairCostMaterials: [],
      rewardPreview: { cores: 60, rewardText: '随机精良材料 ×1 + 60 晶核' },
      shieldIntercepted: true,
    };
    return doc.spaceEvent;
  }

  if (evType === 'meteor_storm') {
    const target = builtBuildings[Math.floor(rng() * builtBuildings.length) % builtBuildings.length];
    const themeMatMap = {
      energy_core: 'mat_energy_common',
      research_lab: 'mat_crystal_common',
      supply_workshop: 'mat_mech_common',
      comms_tower: 'mat_circuit_common',
    };
    const effectMap = {
      energy_core: '离线晶核产速暂降至 50%',
      research_lab: '新排程合成耗时增加 30%',
      supply_workshop: '新排程制造耗时增加 30%',
      comms_tower: '每日委托晶核加成暂回 1.0×',
    };
    const matId = themeMatMap[target.id] || 'mat_mech_common';
    doc.spaceEvent = {
      id: evId,
      type: 'meteor_storm',
      status: 'active',
      dayKey,
      title: '陨石磁暴来袭',
      description: `高能陨石磁暴波及了【${target.name}】，需要紧急抢修！`,
      effectText: effectMap[target.id] || '建筑运转效率受损',
      createdAt,
      expiresAt,
      targetBuildingId: target.id,
      seizedMaterials: [],
      repairCostCores: 100,
      repairCostMaterials: [{ itemType: 'material', itemId: matId, quantity: 3 }],
      rewardPreview: { cores: 40, rewardText: '随机精良材料 ×1 + 40 晶核' },
      shieldIntercepted: false,
    };
    return doc.spaceEvent;
  }

  if (evType === 'alien_blockade') {
    const highestIdx = Math.max(...unlockedSceneList.map((s) => s.index));
    const nonFrontier = unlockedSceneList.filter((s) => s.index < highestIdx);
    const targetScene = nonFrontier[Math.floor(rng() * nonFrontier.length) % nonFrontier.length];
    const pool = commonMats.slice();
    const picked = [];
    while (picked.length < 2 && pool.length > 0) {
      const i = Math.floor(rng() * pool.length) % pool.length;
      picked.push(pool.splice(i, 1)[0].id);
    }
    doc.spaceEvent = {
      id: evId,
      type: 'alien_blockade',
      status: 'active',
      dayKey,
      title: '外星舰队封锁',
      description: `未知舰队封锁了【${targetScene.name}】航道，24 小时内暂不可抵达。`,
      effectText: `【${targetScene.name}】航道受阻（主线最新星域不受影响）`,
      createdAt,
      expiresAt,
      targetSceneId: targetScene.id,
      seizedMaterials: [],
      repairCostCores: 180,
      repairCostMaterials: picked.map((id) => ({ itemType: 'material', itemId: id, quantity: 2 })),
      rewardPreview: { cores: 60, rewardText: '精良/稀有材料 ×1 + 60 晶核' },
      shieldIntercepted: false,
    };
    return doc.spaceEvent;
  }

  const seizeTarget = Math.min(totalCommonQty, rng() < 0.5 ? 2 : 3);
  const stockList = commonMats
    .map((m) => ({ id: m.id, qty: getInvQty(doc, 'material', m.id) }))
    .filter((x) => x.qty > 0)
    .sort((a, b) => b.qty - a.qty);
  let remain = seizeTarget;
  const seizedMap = new Map();
  for (const entry of stockList) {
    if (remain <= 0) break;
    const take = Math.min(entry.qty, remain);
    if (take > 0) {
      addInvQty(doc, 'material', entry.id, -take);
      seizedMap.set(entry.id, (seizedMap.get(entry.id) || 0) + take);
      remain -= take;
    }
  }
  const seizedMaterials = Array.from(seizedMap.entries()).map(([itemId, quantity]) => ({
    itemType: 'material',
    itemId,
    quantity,
  }));
  const otherWithStock = commonMats.find((m) => !seizedMap.has(m.id) && getInvQty(doc, 'material', m.id) >= 1);
  const repairCostCores = otherWithStock ? 120 : 150;
  const repairCostMaterials = otherWithStock
    ? [{ itemType: 'material', itemId: otherWithStock.id, quantity: 1 }]
    : [];
  doc.spaceEvent = {
    id: evId,
    type: 'pirate_raid',
    status: 'active',
    dayKey,
    title: '星际海盗劫掠',
    description: '海盗突袭并劫持了一批基础材料，24 小时内未追回将永久丢失！',
    effectText: `被劫 ${seizeTarget} 个普通材料（稀有/传说与能量包安全）`,
    createdAt,
    expiresAt,
    seizedMaterials,
    repairCostCores,
    repairCostMaterials,
    rewardPreview: { cores: 0, rewardText: '全额追回被劫材料 + 随机精良材料 ×1' },
    shieldIntercepted: false,
  };
  return doc.spaceEvent;
}

function formatSpaceEventPayload(doc, now, rng) {
  const ev = syncSpaceEvent(doc, now, rng);
  if (!ev) return null;
  const remainingSeconds = Math.max(0, Math.floor((Date.parse(ev.expiresAt) - now.getTime()) / 1000));
  return { ...ev, remainingSeconds };
}

function computeEnergyCorePendingYield(bState, now, damaged = false) {
  const cfg = BUILDING_MAP.get('energy_core');
  const lvlCfg = cfg.levels.find((l) => l.level === Math.max(1, bState.level));
  if (!lvlCfg || !bState.prodLastClaimAt) {
    return { pendingCores: 0, pendingStaminaPacks: 0, elapsedSeconds: 0, capped: false };
  }
  const rawElapsed = Math.floor((now.getTime() - Date.parse(bState.prodLastClaimAt)) / 1000);
  if (rawElapsed <= 0) {
    return { pendingCores: 0, pendingStaminaPacks: 0, elapsedSeconds: 0, capped: false };
  }
  const elapsedSeconds = Math.min(rawElapsed, MAX_OFFLINE_PROD_SECONDS);
  const capped = rawElapsed >= MAX_OFFLINE_PROD_SECONDS;
  const rawCores = Math.min(lvlCfg.coresStorageCap, Math.floor((elapsedSeconds / 3600) * lvlCfg.coresPerHour));
  const pendingCores = damaged ? Math.floor(rawCores * 0.5) : rawCores;
  const packInterval = lvlCfg.staminaPackIntervalSeconds || 0;
  const packCap = lvlCfg.staminaPackStorageCap || 0;
  const pendingStaminaPacks =
    packInterval > 0 && packCap > 0
      ? Math.min(packCap, Math.floor(elapsedSeconds / packInterval))
      : 0;
  return { pendingCores, pendingStaminaPacks, elapsedSeconds, capped };
}

function getMissionKey(missionId, periodKey) {
  return `${periodKey}::${missionId}`;
}

function ensureMissions(doc, now) {
  const dayKey = getDayKey(now);
  const cutoffDayKey = getCutoffDayKey(now, 3);
  const cleared = getTotalClearedLevels(doc);

  // 清理超过 3 天的过期每日委托记录，避免单玩家文档持续膨胀
  for (const [k, m] of Object.entries(doc.missions)) {
    if (m && m.category === 'daily' && m.periodKey && m.periodKey !== dayKey && m.periodKey < cutoffDayKey) {
      delete doc.missions[k];
    }
  }
  doc.dailyBonuses = doc.dailyBonuses || {};
  for (const dk of Object.keys(doc.dailyBonuses)) {
    if (dk !== dayKey && dk < cutoffDayKey) {
      delete doc.dailyBonuses[dk];
    }
  }

  for (const tmpl of CONSTRUCTION_MISSIONS) {
    const k = getMissionKey(tmpl.id, 'permanent');
    if (doc.missions[k]) continue;
    let progress = 0;
    if (tmpl.eventType === 'clear_level') {
      progress = Math.min(tmpl.target, cleared);
    } else if (tmpl.eventType === 'build_or_upgrade' && tmpl.targetBuildingId) {
      progress = Math.min(tmpl.target, doc.buildings[tmpl.targetBuildingId]?.level || 0);
    }
    doc.missions[k] = {
      missionId: tmpl.id,
      periodKey: 'permanent',
      category: tmpl.category,
      progress,
      target: tmpl.target,
      status: progress >= tmpl.target ? 'claimable' : 'active',
    };
  }

  const commsLevel = doc.buildings.comms_tower?.level || 0;
  const commsCfg = BUILDING_MAP.get('comms_tower');
  const dailySlots = (commsCfg.levels.find((l) => l.level === commsLevel) || {}).dailyMissionSlots || 3;

  const existingDaily = Object.values(doc.missions).filter(
    (m) => m.category === 'daily' && m.periodKey === dayKey
  );
  if (existingDaily.length >= dailySlots) return;

  const existingIds = new Set(existingDaily.map((m) => m.missionId));
  const usedEventTypes = new Set(
    existingDaily.map((m) => MISSION_MAP.get(m.missionId)?.eventType).filter(Boolean)
  );
  const seedBase = `${doc.user?.id || doc._id || 'player'}:${dayKey}`;
  const reachable = DAILY_MISSION_POOL.filter((m) => {
    if (existingIds.has(m.id)) return false;
    if (m.requiredMinClearedLevels !== undefined && cleared < m.requiredMinClearedLevels) return false;
    if (m.requiredEndlessUnlocked && getSceneClearedCount(doc, 'star_mine') < ENDLESS_UNLOCK_LEVEL) return false;
    if (m.requiredSceneId && !isSceneUnlocked(doc, m.requiredSceneId)) return false;
    if (m.requiredBuildingId && (doc.buildings[m.requiredBuildingId]?.level || 0) < 1) return false;
    return true;
  }).sort((a, b) => {
    const tierDiff = (b.tier || 1) - (a.tier || 1);
    if (tierDiff !== 0) return tierDiff;
    return stableHash(`${seedBase}:${a.id}`) - stableHash(`${seedBase}:${b.id}`);
  });

  const need = dailySlots - existingDaily.length;
  const picked = [];
  const pickedIds = new Set();
  // 第一轮优先不同 eventType，避免重复类型扎堆
  for (const tmpl of reachable) {
    if (picked.length >= need) break;
    if (usedEventTypes.has(tmpl.eventType)) continue;
    picked.push(tmpl);
    pickedIds.add(tmpl.id);
    usedEventTypes.add(tmpl.eventType);
  }
  // 第二轮补齐剩余槽位
  for (const tmpl of reachable) {
    if (picked.length >= need) break;
    if (pickedIds.has(tmpl.id)) continue;
    picked.push(tmpl);
    pickedIds.add(tmpl.id);
  }

  for (const tmpl of picked) {
    const k = getMissionKey(tmpl.id, dayKey);
    doc.missions[k] = {
      missionId: tmpl.id,
      periodKey: dayKey,
      category: tmpl.category,
      progress: 0,
      target: tmpl.target,
      status: 'active',
    };
  }
}

function computeDailyBonusState(doc, now) {
  const dayKey = getDayKey(now);
  const todayDaily = Object.values(doc.missions).filter(
    (m) => m.category === 'daily' && m.periodKey === dayKey
  );
  const total = todayDaily.length;
  const completed = todayDaily.filter((m) => m.status === 'claimable' || m.status === 'claimed').length;

  let maxSceneIdx = 0;
  for (const sc of SCENES) {
    if (isSceneUnlocked(doc, sc.id) && sc.index > maxSceneIdx) {
      maxSceneIdx = sc.index;
    }
  }
  let tierDef = DAILY_BONUS_TIERS[0];
  for (const t of DAILY_BONUS_TIERS) {
    if (maxSceneIdx >= t.minSceneIndex) tierDef = t;
  }
  const pool = Array.isArray(tierDef.randomPool) && tierDef.randomPool.length > 0 ? tierDef.randomPool : [];
  const rewardItems = tierDef.fixedItems.map((it) => ({ ...it }));
  if (pool.length > 0) {
    const idx = stableHash(`${doc.user?.id || doc._id || 'player'}:${dayKey}:bonus`) % pool.length;
    const raw = pool[idx];
    const sep = raw.indexOf(':');
    if (sep > 0) {
      rewardItems.push({ itemType: raw.slice(0, sep), itemId: raw.slice(sep + 1), quantity: 1 });
    }
  }

  const claimed = Boolean(doc.dailyBonuses && doc.dailyBonuses[dayKey]?.claimed);
  const status = claimed ? 'claimed' : (total > 0 && completed >= total ? 'claimable' : 'active');
  return {
    dayKey,
    tier: tierDef.tier,
    completed,
    total,
    status,
    rewardCores: tierDef.rewardCores,
    rewardItems,
  };
}

function advanceMissions(doc, event, now) {
  const dayKey = getDayKey(now);
  const delta = event.amount === undefined ? 1 : event.amount;
  const newlyClaimable = [];

  for (const m of Object.values(doc.missions)) {
    if (m.status !== 'active') continue;
    if (m.periodKey !== 'permanent' && m.periodKey !== dayKey) continue;
    const tmpl = MISSION_MAP.get(m.missionId);
    if (!tmpl || tmpl.eventType !== event.type) continue;

    let nextProgress = m.progress;
    if (event.type === 'collect_material') {
      if (tmpl.targetMaterialId && tmpl.targetMaterialId !== event.materialId) continue;
      if (tmpl.targetQuality) {
        const matDef = MATERIAL_MAP.get(event.materialId);
        if (!matDef || matDef.quality !== tmpl.targetQuality) continue;
      }
      nextProgress = Math.min(m.target, m.progress + delta);
    } else if (event.type === 'build_or_upgrade') {
      if (tmpl.targetBuildingId && tmpl.targetBuildingId !== event.buildingId) continue;
      nextProgress = Math.min(m.target, Math.max(m.progress, event.buildingLevel || delta));
    } else {
      nextProgress = Math.min(m.target, m.progress + delta);
    }

    if (nextProgress === m.progress) continue;
    m.progress = nextProgress;
    if (m.progress >= m.target) {
      m.status = 'claimable';
      newlyClaimable.push(m.missionId);
    }
  }
  return newlyClaimable;
}

function formatStatePayload(doc, now, rng = Math.random) {
  syncBuildingUnlocks(doc);
  ensureMissions(doc, now);
  const endlessGroup = formatEndlessGroupPayload(doc, now, rng);
  const nextRegenInSeconds = syncStamina(doc, now);
  const dayKey = getDayKey(now);

  const unlockedScenes = [];
  for (const sc of SCENES) {
    if (isSceneUnlocked(doc, sc.id)) unlockedScenes.push(sc.id);
  }
  const sceneUnlocks = Object.keys(doc.sceneUnlocks).map((sceneId) => ({
    sceneId,
    unlockMethod: doc.sceneUnlocks[sceneId].unlockMethod,
    unlockedAt: doc.sceneUnlocks[sceneId].unlockedAt,
  }));

  const levels = Object.keys(doc.levels)
    .map((k) => Number(k))
    .sort((a, b) => a - b)
    .map((lv) => {
      const r = doc.levels[String(lv)];
      return {
        level: lv,
        bestStars: r.bestStars || 0,
        clearCount: r.clearCount || 0,
        adUnlocked: Boolean(r.adUnlocked),
        firstCleared: Boolean(r.firstClearedAt),
      };
    });

  const inventory = Object.keys(doc.inventory)
    .filter((k) => doc.inventory[k] > 0)
    .map((k) => {
      const idx = k.indexOf(':');
      return {
        itemType: k.slice(0, idx),
        itemId: k.slice(idx + 1),
        quantity: doc.inventory[k],
      };
    });

  const dropPities = Object.keys(doc.dropPities).map((k) => {
    const idx = k.indexOf(':');
    return {
      level: Number(k.slice(0, idx)),
      materialId: k.slice(idx + 1),
      missCount: doc.dropPities[k] || 0,
    };
  });

  const spaceEvent = formatSpaceEventPayload(doc, now, rng);
  const buildings = BUILDINGS.filter((b) => b.enabled).map((cfg) => {
    const st = doc.buildings[cfg.id];
    const queue = Array.isArray(st.craftQueue) ? st.craftQueue : [];
    const pendingYield =
      cfg.id === 'energy_core'
        ? computeEnergyCorePendingYield(st, now, isBuildingDamagedByEvent(doc, 'energy_core'))
        : null;
    const readyCraftCount = queue.filter((q) => Date.parse(q.finishAt) <= now.getTime()).length;
    const dailyCraftCounts = st.dailyCraft && st.dailyCraft.dayKey === dayKey ? st.dailyCraft.counts || {} : {};
    return {
      buildingId: cfg.id,
      level: st.level,
      status: st.status,
      upgradeEndAt: st.upgradeFinishAt || st.upgradeEndAt || null,
      upgradeTargetLevel: st.upgradeTargetLevel || null,
      upgradeStartedAt: st.upgradeStartedAt || null,
      upgradeFinishAt: st.upgradeFinishAt || st.upgradeEndAt || null,
      prodLastClaimAt: st.prodLastClaimAt || null,
      pendingYield,
      craftQueue: queue,
      readyCraftCount,
      dailyCraftCounts,
    };
  });

  const missions = Object.values(doc.missions)
    .filter((m) => m.periodKey === 'permanent' || m.periodKey === dayKey)
    .sort((a, b) => (a.category === b.category ? a.missionId.localeCompare(b.missionId) : a.category.localeCompare(b.category)))
    .map((m) => ({
      missionId: m.missionId,
      periodKey: m.periodKey,
      category: m.category,
      progress: m.progress,
      target: m.target,
      status: m.status,
      config: MISSION_MAP.get(m.missionId) || {},
    }));

  const adQuotas = Object.keys(doc.adQuotas)
    .filter((k) => doc.adQuotas[k].dayKey === dayKey)
    .map((k) => ({
      adScene: doc.adQuotas[k].adScene,
      dayKey: doc.adQuotas[k].dayKey,
      usedCount: doc.adQuotas[k].usedCount,
      lastUsedAt: doc.adQuotas[k].lastUsedAt,
    }));

  const dailyBonus = computeDailyBonusState(doc, now);
  const baseShield = {
    charge: Math.max(0, Math.min(BASE_SHIELD_MAX, Number(doc.baseShield?.charge || 0))),
    maxCharge: BASE_SHIELD_MAX,
    chargePerCommon: getMatrixPassivesForDoc(doc).shieldChargePerCommon,
  };
  const sceneMilestones = formatSceneMilestones(doc);
  const hasMilestoneClaimable = sceneMilestones.some((s) => s.tiers.some((t) => t.status === 'claimable'));
  const claimableMissionCount =
    missions.filter((m) => m.status === 'claimable').length + (dailyBonus.status === 'claimable' ? 1 : 0);
  const coreSt = buildings.find((b) => b.buildingId === 'energy_core');
  const hasBaseClaimable =
    Boolean(coreSt?.pendingYield && (coreSt.pendingYield.pendingCores >= 15 || coreSt.pendingYield.pendingStaminaPacks >= 1)) ||
    buildings.some((b) => b.readyCraftCount > 0);

  return {
    user: doc.user,
    account: {
      cores: doc.account.cores,
      stamina: doc.account.stamina,
      staminaMax: doc.account.staminaMax,
      nextRegenInSeconds,
      currentLevel: doc.account.currentLevel,
      maxClearedLevel: doc.account.maxClearedLevel,
      totalStars: doc.account.totalStars,
      endlessBestWave: doc.account.endlessBestWave,
      endlessCurrentWave: doc.account.endlessCurrentWave,
      tutorialCompleted: Boolean(doc.account.tutorialCompleted),
      trackedMissionId: doc.account.trackedMissionId || null,
      endlessUnlocked: getSceneClearedCount(doc, 'star_mine') >= ENDLESS_UNLOCK_LEVEL,
    },
    unlockedScenes,
    sceneUnlocks,
    levels,
    inventory,
    dropPities,
    buildings,
    missions,
    dailyBonus,
    dailyLoginGift: doc.account.dailyOverclockGift || null,
    endlessGroup,
    baseShield,
    spaceEvent,
    sceneMilestones,
    adQuotas,
    redDots: {
      base: hasBaseClaimable,
      mission: claimableMissionCount > 0,
      claimableMissionCount,
      event: Boolean(spaceEvent),
      sceneMilestone: hasMilestoneClaimable,
    },
  };
}

async function runIdempotent(tx, openid, requestId, action, handler) {
  if (!requestId) {
    return { result: await handler(), replayed: false };
  }
  const existing = await tx.getIdempotency(openid, requestId);
  if (existing) {
    return { result: existing.response, replayed: true };
  }
  const result = await handler();
  await tx.saveIdempotency(openid, requestId, action, result);
  return { result, replayed: false };
}

function makeBattleSessionId(openid, requestId) {
  return 'bs_' + crypto.createHash('sha1').update(`${openid}:${requestId}`).digest('hex').slice(0, 24);
}

async function dispatch(action, rawPayload, ctx) {
  const payload = rawPayload && typeof rawPayload === 'object' ? rawPayload : {};
  const now = ctx.nowFn ? ctx.nowFn() : new Date();
  const rng = ctx.rngFn || Math.random;
  const openid = ctx.openid;
  const store = ctx.store;

  if (action === 'health') {
    return { ok: true, serverTime: now.toISOString(), data: { status: 'healthy', configVersion: CONFIG_VERSION } };
  }
  if (action === 'config/summary') {
    return { ok: true, serverTime: now.toISOString(), data: getPublicConfigSummary() };
  }
  if (!openid) {
    throw new AppError('UNAUTHORIZED', 'Missing WeChat OPENID');
  }

  const data = await store.runTransaction(async (tx) => {
    const rawDoc = await tx.getPlayer(openid);
    const doc = ensureDocShape(rawDoc, openid, now);
    const isNew = !rawDoc;
    const touchSave = async () => {
      doc.updatedAt = now.toISOString();
      await tx.savePlayer(openid, doc);
    };

    if (action === 'player/state') {
      syncBuildingUpgrades(doc, now);
      ensureDailyOverclockGift(doc, now);
      doc.account.currentLevel = computeMainlineLevel(doc);
      const state = formatStatePayload(doc, now, rng);
      await touchSave();
      return { configVersion: CONFIG_VERSION, state };
    }

    if (action === 'player/profile') {
      if (typeof payload.nickName === 'string' && payload.nickName.trim()) {
        doc.user.nickName = payload.nickName.trim().slice(0, 40);
      }
      if (typeof payload.avatarUrl === 'string') {
        doc.user.avatarUrl = payload.avatarUrl.trim().slice(0, 500);
      }
      await touchSave();
      return doc.user;
    }

    if (action === 'battle/start') {
      syncBuildingUpgrades(doc, now);
      const mode = payload.mode === 'endless' ? 'endless' : payload.mode === 'event' ? 'event' : 'campaign';
      const levelOrWave = Number(payload.levelOrWave);
      const boosterId = mode === 'event' ? null : payload.boosterId === 'booster_overclock' ? 'booster_overclock' : null;
      const requestId = String(payload.requestId || '');
      if (!Number.isInteger(levelOrWave) || levelOrWave < 0 || requestId.length < 4) {
        throw new AppError('VALIDATION_ERROR', 'Invalid battle/start payload');
      }

      const deterministicId = makeBattleSessionId(openid, requestId);
      const existing = await tx.getSession(deterministicId);
      if (existing && existing.openid === openid) {
        const nextRegenInSeconds = syncStamina(doc, now);
        const rec = existing.mode === 'campaign' && existing.levelOrWave > 0 ? doc.levels[String(existing.levelOrWave)] : null;
        return {
          sessionId: existing._id,
          mode: existing.mode,
          sceneId: existing.sceneId,
          levelOrWave: existing.levelOrWave,
          endlessNodeId: existing.endlessNodeId || undefined,
          eventId: existing.eventId || undefined,
          eventType: existing.eventType || undefined,
          eventTitle: existing.eventTitle || undefined,
          staminaCost: existing.staminaCost,
          boosterId: existing.boosterId || null,
          remainingStamina: doc.account.stamina,
          nextRegenInSeconds,
          clearCount: rec?.clearCount || 0,
          seedOffset: rec?.clearCount || 0,
          replayed: true,
        };
      }

      let sceneId = 'star_mine';
      let staminaCost = LEVEL_STAMINA_COST;
      let clearCount = 0;
      let endlessNodeId = null;
      let endlessSlotIndex = null;
      let eventId = null;
      let eventType = null;
      let eventTitle = null;

      if (mode === 'campaign') {
        if (levelOrWave > TOTAL_CAMPAIGN_LEVELS) {
          throw new AppError('INVALID_LEVEL', 'Level out of range');
        }
        if (levelOrWave === 0) {
          staminaCost = 0;
        } else {
          if (!isLevelUnlocked(doc, levelOrWave)) {
            throw new AppError('LEVEL_LOCKED', 'Level is not unlocked yet');
          }
          sceneId = getSceneForLevel(levelOrWave).id;
          syncSpaceEvent(doc, now, rng);
          if (isSceneBlockadedByEvent(doc, sceneId)) {
            throw new AppError('SCENE_EVENT_BLOCKED', 'Scene is temporarily blockaded by alien fleet');
          }
          clearCount = doc.levels[String(levelOrWave)]?.clearCount || 0;
          const isFreeFirstClear = levelOrWave <= FREE_STAMINA_MAX_LEVEL && clearCount === 0;
          staminaCost =
            levelOrWave % 10 === 0
              ? levelOrWave % 20 === 0
                ? 15
                : 10
              : isFreeFirstClear
                ? 0
                : LEVEL_STAMINA_COST;
        }
      } else if (mode === 'event') {
        const ev = syncSpaceEvent(doc, now, rng);
        if (!ev || ev.shieldIntercepted || (payload.eventId && ev.id !== String(payload.eventId))) {
          throw new AppError('EVENT_NOT_FOUND', 'Space event not found or expired');
        }
        const costCores = Math.max(0, Number(ev.repairCostCores || 0));
        if (doc.account.cores < costCores) {
          throw new AppError('INSUFFICIENT_CORES', 'Not enough cores to resolve event');
        }
        for (const mat of ev.repairCostMaterials || []) {
          if (getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
            throw new AppError('INSUFFICIENT_ITEM', `Insufficient ${mat.itemId}`);
          }
        }
        staminaCost = 0;
        sceneId = ev.targetSceneId || getSceneForLevel(doc.account.currentLevel || 1).id;
        eventId = ev.id;
        eventType = ev.type;
        eventTitle = ev.title;
      } else {
        if (levelOrWave < 1) throw new AppError('INVALID_WAVE', 'Endless wave must be >= 1');
        if (getSceneClearedCount(doc, 'star_mine') < ENDLESS_UNLOCK_LEVEL) {
          throw new AppError('ENDLESS_LOCKED', 'Clear all 20 levels in star_mine first');
        }
        ensureMissions(doc, now);
        const group = ensureEndlessGroup(doc, now, rng);
        const reqNodeId = payload.endlessNodeId ? String(payload.endlessNodeId) : '';
        const targetStage = reqNodeId
          ? group.stages.find((s) => s.nodeId === reqNodeId)
          : group.stages.find((s) => s.slotIndex === levelOrWave - 1 && !s.cleared) || group.stages.find((s) => !s.cleared);
        if (!targetStage) {
          throw new AppError('ENDLESS_NODE_NOT_FOUND', 'Endless rift stage not found or refreshed');
        }
        if (targetStage.cleared) {
          throw new AppError('ENDLESS_NODE_CLEARED', 'This rift stage is already cleared in current round');
        }
        endlessNodeId = targetStage.nodeId;
        endlessSlotIndex = targetStage.slotIndex;
        const tierCfg = ENDLESS_TIER_CONFIGS[targetStage.tier] || ENDLESS_TIER_CONFIGS.normal;
        staminaCost = tierCfg.staminaCost || LEVEL_STAMINA_COST;
      }

      syncStamina(doc, now);
      if (doc.account.stamina < staminaCost) {
        throw new AppError('INSUFFICIENT_STAMINA', 'Not enough stamina');
      }
      if (staminaCost > 0) {
        if (doc.account.stamina >= doc.account.staminaMax) {
          doc.account.staminaUpdatedAt = now.toISOString();
        }
        doc.account.stamina -= staminaCost;
      }
      if (boosterId) {
        addInvQty(doc, 'booster', boosterId, -1);
        if (boosterId === 'booster_overclock') {
          ensureMissions(doc, now);
          advanceMissions(doc, { type: 'use_overclock', amount: 1 }, now);
        }
      }

      const session = {
        _id: deterministicId,
        openid,
        mode,
        sceneId,
        levelOrWave,
        endlessNodeId,
        endlessSlotIndex,
        eventId,
        eventType,
        eventTitle,
        staminaCost,
        boosterId,
        status: 'playing',
        requestId,
        createdAt: now.toISOString(),
        finishedAt: null,
      };
      const nextRegenInSeconds = syncStamina(doc, now);
      await tx.createSession(session);
      await touchSave();

      return {
        sessionId: session._id,
        mode,
        sceneId,
        levelOrWave,
        endlessNodeId: endlessNodeId || undefined,
        eventId: eventId || undefined,
        eventType: eventType || undefined,
        eventTitle: eventTitle || undefined,
        staminaCost,
        boosterId,
        remainingStamina: doc.account.stamina,
        nextRegenInSeconds,
        clearCount,
        seedOffset: clearCount,
        replayed: false,
      };
    }

    if (action === 'battle/activate_booster') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'battle_activate_booster', async () => {
        const sessionId = String(payload.sessionId || '');
        const boosterId = String(payload.boosterId || '');
        if (boosterId !== 'booster_overclock') {
          throw new AppError('INVALID_BOOSTER', 'Unsupported battle booster');
        }
        const session = await tx.getSession(sessionId);
        if (!session || session.openid !== openid) {
          throw new AppError('SESSION_NOT_FOUND', 'Battle session not found');
        }
        if (session.status !== 'playing') {
          throw new AppError('SESSION_ALREADY_SETTLED', 'Battle session already settled');
        }
        if (session.boosterId === boosterId) {
          throw new AppError('BOOSTER_ALREADY_ACTIVE', 'Overclock already active for this battle');
        }
        const remainingQuantity = addInvQty(doc, 'booster', boosterId, -1);
        session.boosterId = boosterId;
        await tx.updateSession(session);
        ensureMissions(doc, now);
        const claimableMissions = advanceMissions(doc, { type: 'use_overclock', amount: 1 }, now);
        await touchSave();
        return { sessionId, boosterId, remainingQuantity, claimableMissions };
      });
      return result;
    }

    if (action === 'battle/finish') {
      syncBuildingUpgrades(doc, now);
      const sessionId = String(payload.sessionId || '');
      const resultType =
        payload.result === 'abandoned'
          ? 'abandoned'
          : payload.result === 'failed'
            ? 'failed'
            : 'won';
      const session = await tx.getSession(sessionId);
      if (!session || session.openid !== openid) {
        throw new AppError('SESSION_NOT_FOUND', 'Battle session not found');
      }
      if (session.status !== 'playing') {
        throw new AppError('SESSION_ALREADY_SETTLED', 'Battle session already settled');
      }
      session.status = resultType;
      session.finishedAt = now.toISOString();
      await tx.updateSession(session);

      syncStamina(doc, now);
      ensureMissions(doc, now);

      if (resultType === 'failed' || resultType === 'abandoned') {
        await touchSave();
        return {
          result: resultType,
          staminaRefunded: 0,
          currentStamina: doc.account.stamina,
          coresAwarded: 0,
          firstClearBonus: 0,
          materialsDropped: [],
          pityUpdates: [],
          claimableMissions: [],
        };
      }

      const hasOverclock = session.boosterId === 'booster_overclock';
      const matrixPassives = getMatrixPassivesForDoc(doc);
      const dropBonus = (hasOverclock ? (BOOSTER_ITEMS.booster_overclock.dropRateBonus || OVERCLOCK_DROP_BONUS) : 0) + matrixPassives.dropRateBonus;
      const coreMult = (hasOverclock ? (BOOSTER_ITEMS.booster_overclock.coreMultiplier || OVERCLOCK_CORE_MULTIPLIER) : 1.0) * matrixPassives.coreRewardMultiplier;
      const starsEarned = Math.max(1, Math.min(3, Number(payload.stars) || 3));

      let baseCores = 0;
      let firstClearBonus = 0;
      let perfBonus = 0;
      let isFirstClear = false;
      const materialsDropped = [];
      const pityUpdates = [];
      const claimableMissions = [];

      if (session.mode === 'campaign') {
        if (session.levelOrWave === 0) {
          baseCores = 30;
          doc.account.tutorialCompleted = true;
          doc.account.cores += baseCores;
          await touchSave();
          return {
            result: 'won',
            isTutorial: true,
            coresAwarded: baseCores,
            firstClearBonus: 0,
            performanceBonus: 0,
            starsEarned: 3,
            materialsDropped,
            pityUpdates,
            claimableMissions,
          };
        }

        const sc = getSceneForLevel(session.levelOrWave);
        const lvKey = String(session.levelOrWave);
        const rec = doc.levels[lvKey] || { bestStars: 0, clearCount: 0, firstClearedAt: null, adUnlocked: false };
        isFirstClear = !rec.firstClearedAt;
        const prevStars = rec.bestStars || 0;
        const newBestStars = Math.max(prevStars, starsEarned);
        const starsDelta = Math.max(0, newBestStars - prevStars);
        rec.bestStars = newBestStars;
        rec.clearCount = (rec.clearCount || 0) + 1;
        if (isFirstClear) rec.firstClearedAt = now.toISOString();
        doc.levels[lvKey] = rec;

        const isBoss = session.levelOrWave > 0 && session.levelOrWave % 10 === 0;
        const bossMult = session.levelOrWave % 20 === 0 ? 5 : 3;
        baseCores = isBoss ? sc.baseClearCores * bossMult : sc.baseClearCores;
        firstClearBonus = isFirstClear ? (isBoss ? sc.firstClearBonusCores * 2 : sc.firstClearBonusCores) : 0;
        perfBonus = (payload.usedRevive ? 0 : 12) + (payload.highEfficiency ? 8 : 0);

        doc.account.totalStars += starsDelta;
        if (session.levelOrWave > doc.account.maxClearedLevel) {
          doc.account.maxClearedLevel = session.levelOrWave;
        }
        doc.account.currentLevel = computeMainlineLevel(doc);

        // 1) 普通材料通用底池（所有主线关共享全局保底 0:pool_common；命中后按星域偏向抽取 1 种）
        const commonMats = getCommonMaterials();
        if (commonMats.length > 0) {
          const poolPityKey = `0:${COMMON_POOL_PITY_KEY}`;
          const poolMiss = doc.dropPities[poolPityKey] || 0;
          const poolCurve = COMMON_POOL_PITY_CURVE;
          const poolBase = poolCurve[Math.min(poolMiss, poolCurve.length - 1)];
          const poolEff = Math.min(MAX_DROP_CHANCE, poolBase + dropBonus);
          if (rng() < poolEff) {
            const biasCat = SCENE_COMMON_BIAS[sc.id];
            const weights = commonMats.map((m) => (m.category === biasCat ? 0.4 : 0.2));
            const totalW = weights.reduce((a, b) => a + b, 0);
            let pick = rng() * totalW;
            let picked = commonMats[commonMats.length - 1];
            for (let i = 0; i < commonMats.length; i++) {
              pick -= weights[i];
              if (pick <= 0) {
                picked = commonMats[i];
                break;
              }
            }
            addInvQty(doc, 'material', picked.id, 1);
            materialsDropped.push({ materialId: picked.id, name: picked.name, quantity: 1 });
            doc.dropPities[poolPityKey] = 0;
            pityUpdates.push({ materialId: COMMON_POOL_PITY_KEY, name: '普通材料', missCount: 0, nextChance: poolCurve[0], guaranteedIn: poolCurve.length });
            claimableMissions.push(...advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: picked.id }, now));
          } else {
            const nextMiss = poolMiss + 1;
            doc.dropPities[poolPityKey] = nextMiss;
            const nextChance = poolCurve[Math.min(nextMiss, poolCurve.length - 1)];
            pityUpdates.push({ materialId: COMMON_POOL_PITY_KEY, name: '普通材料', missCount: nextMiss, nextChance, guaranteedIn: Math.max(1, poolCurve.length - nextMiss) });
          }
        }

        // 2) 指定常规关精良材料 / 攻坚关稀有材料（全局材料保底 0:<matId>，5~10 星域额外掉率加成）
        const dropDefs = getLevelDropMaterials(session.levelOrWave, getDayKey(now));
        for (const mat of dropDefs) {
          const pityKey = `0:${mat.id}`;
          const missCount = doc.dropPities[pityKey] || 0;
          const curve = mat.pityCurve;
          const tierBonus = sc.index >= 4 ? (mat.quality === 'rare' ? 0.1 : 0.05) : 0;
          const baseChance = curve[Math.min(missCount, curve.length - 1)];
          const effChance = Math.min(MAX_DROP_CHANCE, baseChance + tierBonus + dropBonus);
          if (rng() < effChance) {
            addInvQty(doc, 'material', mat.id, 1);
            materialsDropped.push({ materialId: mat.id, name: mat.name, quantity: 1 });
            doc.dropPities[pityKey] = 0;
            pityUpdates.push({ materialId: mat.id, name: mat.name, missCount: 0, nextChance: Math.min(MAX_DROP_CHANCE, curve[0] + tierBonus), guaranteedIn: curve.length });
            claimableMissions.push(...advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: mat.id }, now));
          } else {
            const nextMiss = missCount + 1;
            doc.dropPities[pityKey] = nextMiss;
            const nextChance = Math.min(MAX_DROP_CHANCE, curve[Math.min(nextMiss, curve.length - 1)] + tierBonus);
            pityUpdates.push({ materialId: mat.id, name: mat.name, missCount: nextMiss, nextChance, guaranteedIn: Math.max(1, curve.length - nextMiss) });
          }
        }
        claimableMissions.push(...advanceMissions(doc, { type: 'clear_level', amount: 1 }, now));
      } else if (session.mode === 'event') {
        const ev = syncSpaceEvent(doc, now, rng);
        if (!ev || ev.id !== session.eventId) {
          await touchSave();
          return {
            result: 'won',
            eventExpired: true,
            coresAwarded: 0,
            firstClearBonus: 0,
            performanceBonus: 0,
            materialsDropped: [],
            pityUpdates: [],
            claimableMissions: [],
          };
        }
        const costCores = Math.max(0, Number(ev.repairCostCores || 0));
        if (doc.account.cores < costCores) {
          throw new AppError('INSUFFICIENT_CORES', 'Not enough cores to resolve event');
        }
        for (const mat of ev.repairCostMaterials || []) {
          if (getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
            throw new AppError('INSUFFICIENT_ITEM', `Insufficient ${mat.itemId}`);
          }
        }
        doc.account.cores -= costCores;
        for (const mat of ev.repairCostMaterials || []) {
          addInvQty(doc, mat.itemType, mat.itemId, -mat.quantity);
        }
        const restoredMaterials = [];
        for (const sm of ev.seizedMaterials || []) {
          addInvQty(doc, sm.itemType, sm.itemId, sm.quantity);
          restoredMaterials.push({ ...sm });
        }
        const evCoresAwarded = Math.max(0, Number(ev.rewardPreview?.cores || 0));
        if (evCoresAwarded > 0) {
          doc.account.cores += evCoresAwarded;
          claimableMissions.push(...advanceMissions(doc, { type: 'earn_cores', amount: evCoresAwarded }, now));
        }
        const uncommonMats = MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'uncommon');
        const rareMats = MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'rare');
        const rewardPool =
          ev.type === 'alien_blockade' && rng() < 0.45 && rareMats.length > 0
            ? rareMats
            : uncommonMats;
        if (rewardPool.length > 0) {
          const pick = rewardPool[Math.floor(rng() * rewardPool.length) % rewardPool.length];
          addInvQty(doc, 'material', pick.id, 1);
          materialsDropped.push({ materialId: pick.id, name: pick.name, quantity: 1 });
          claimableMissions.push(...advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: pick.id }, now));
        }
        doc.spaceEvent = null;
        await touchSave();
        return {
          result: 'won',
          coresAwarded: evCoresAwarded,
          firstClearBonus: 0,
          performanceBonus: 0,
          materialsDropped,
          pityUpdates: [],
          claimableMissions: Array.from(new Set(claimableMissions)),
          eventResolution: {
            resolved: true,
            eventType: ev.type,
            eventTitle: ev.title,
            coresSpent: costCores,
            materialsSpent: (ev.repairCostMaterials || []).map((m) => ({ ...m })),
            coresAwarded: evCoresAwarded,
            restoredMaterials,
            rewardMaterials: materialsDropped.slice(),
          },
        };
      } else {
        const group = ensureEndlessGroup(doc, now, rng);
        const stage = session.endlessNodeId
          ? group.stages.find((s) => s.nodeId === session.endlessNodeId)
          : group.stages.find((s) => s.slotIndex === session.endlessSlotIndex);
        baseCores = stage ? stage.rewardCores : 100;
        perfBonus = payload.usedRevive ? 0 : 15;
        if (stage && !stage.cleared) {
          stage.cleared = true;
          stage.clearedAt = now.toISOString();
        }
        const drops = stage?.drops || [];
        for (const d of drops) {
          const mat = MATERIAL_MAP.get(d.materialId);
          if (!mat) continue;
          const pityKey = `0:${mat.id}`;
          const missCount = doc.dropPities[pityKey] || 0;
          const curve = mat.pityCurve || [0.35, 0.62, 0.9];
          const baseRoll = Math.max(d.baseChance || 0, curve[Math.min(missCount, curve.length - 1)]);
          const effChance = Math.min(MAX_DROP_CHANCE, baseRoll + dropBonus);
          if (rng() < effChance) {
            addInvQty(doc, 'material', mat.id, 1);
            materialsDropped.push({ materialId: mat.id, name: mat.name, quantity: 1 });
            doc.dropPities[pityKey] = 0;
            pityUpdates.push({ materialId: mat.id, name: mat.name, missCount: 0, nextChance: Math.max(d.baseChance || 0, curve[0]), guaranteedIn: curve.length });
            claimableMissions.push(...advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: mat.id }, now));
          } else {
            const nextMiss = missCount + 1;
            doc.dropPities[pityKey] = nextMiss;
            const nextChance = Math.max(d.baseChance || 0, curve[Math.min(nextMiss, curve.length - 1)]);
            pityUpdates.push({ materialId: mat.id, name: mat.name, missCount: nextMiss, nextChance, guaranteedIn: Math.max(1, curve.length - nextMiss) });
          }
        }
        doc.account.endlessBestWave = (doc.account.endlessBestWave || 0) + 1;
        doc.account.endlessCurrentWave = doc.account.endlessBestWave + 1;
        claimableMissions.push(...advanceMissions(doc, { type: 'endless_clear', amount: 1 }, now));
      }

      const coresAwarded = Math.round((baseCores + firstClearBonus + perfBonus) * coreMult);
      doc.account.cores += coresAwarded;
      doc.account.tutorialCompleted = true;
      claimableMissions.push(...advanceMissions(doc, { type: 'earn_cores', amount: coresAwarded }, now));
      syncBuildingUnlocks(doc);
      await touchSave();

      return {
        result: 'won',
        isFirstClear,
        starsEarned,
        coresAwarded,
        baseCores,
        firstClearBonus,
        performanceBonus: perfBonus,
        overclockApplied: hasOverclock,
        materialsDropped,
        pityUpdates,
        claimableMissions: Array.from(new Set(claimableMissions)),
      };
    }

    if (action === 'base/building/upgrade') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'building_upgrade', async () => {
        syncBuildingUpgrades(doc, now);
        const buildingId = String(payload.buildingId || '');
        const cfg = BUILDING_MAP.get(buildingId);
        if (!cfg || !cfg.enabled) throw new AppError('BUILDING_NOT_AVAILABLE', 'Building not available in V2.0');
        syncBuildingUnlocks(doc);
        ensureMissions(doc, now);

        const st = doc.buildings[buildingId];
        if (!st) throw new AppError('BUILDING_NOT_FOUND', 'Building state not initialized');
        if (st.status === 'upgrading') throw new AppError('BUILDING_UPGRADING', '该建筑正在施工中');
        if (st.level === 0 && getTotalClearedLevels(doc) < cfg.unlockMinClearedLevels) {
          throw new AppError('BUILDING_LOCKED', cfg.unlockDescription);
        }
        const nextLevel = st.level + 1;
        if (nextLevel > cfg.maxLevel) throw new AppError('MAX_LEVEL_REACHED', 'Building already max level');
        const nextCfg = cfg.levels.find((l) => l.level === nextLevel);
        if (nextCfg.requiredClearedLevels && getTotalClearedLevels(doc) < nextCfg.requiredClearedLevels) {
          throw new AppError('BUILDING_LOCKED', `Clear ${nextCfg.requiredClearedLevels} levels to unlock this tier`);
        }
        if (doc.account.cores < nextCfg.upgradeCores) throw new AppError('INSUFFICIENT_CORES', 'Not enough cores');
        for (const mat of nextCfg.upgradeMaterials) {
          if (getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
            throw new AppError('INSUFFICIENT_ITEM', `Insufficient ${mat.itemId}`);
          }
        }
        doc.account.cores -= nextCfg.upgradeCores;
        for (const mat of nextCfg.upgradeMaterials) {
          addInvQty(doc, mat.itemType, mat.itemId, -mat.quantity);
        }
        const durationSec = Math.max(0, Number(nextCfg.buildDurationSeconds) || 0);
        if (durationSec <= 0) {
          st.upgradeTargetLevel = nextLevel;
          const claimableMissions = completeBuildingUpgrade(doc, buildingId, now);
          await touchSave();
          return {
            buildingId,
            status: 'idle',
            level: st.level,
            targetLevel: st.level,
            durationSeconds: 0,
            spentCores: nextCfg.upgradeCores,
            spentMaterials: nextCfg.upgradeMaterials,
            claimableMissions,
          };
        }
        const finishIso = new Date(now.getTime() + durationSec * 1000).toISOString();
        st.status = 'upgrading';
        st.upgradeTargetLevel = nextLevel;
        st.upgradeStartedAt = now.toISOString();
        st.upgradeFinishAt = finishIso;
        st.upgradeEndAt = finishIso;
        await touchSave();
        return {
          buildingId,
          status: 'upgrading',
          level: st.level,
          targetLevel: nextLevel,
          durationSeconds: durationSec,
          upgradeStartedAt: st.upgradeStartedAt,
          upgradeFinishAt: st.upgradeFinishAt,
          spentCores: nextCfg.upgradeCores,
          spentMaterials: nextCfg.upgradeMaterials,
          claimableMissions: [],
        };
      });
      return result;
    }

    if (action === 'base/building/speedup') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'building_speedup', async () => {
        syncBuildingUpgrades(doc, now);
        const buildingId = String(payload.buildingId || '');
        const st = doc.buildings[buildingId];
        if (!st) throw new AppError('BUILDING_NOT_FOUND', '建筑不存在');
        if (st.status !== 'upgrading' || !(st.upgradeFinishAt || st.upgradeEndAt)) {
          return {
            buildingId,
            completed: true,
            alreadyCompleted: true,
            level: st.level,
            usedCard: false,
            speedupCoresSpent: 0,
            remainingSeconds: 0,
            claimableMissions: [],
          };
        }
        const finishIso = st.upgradeFinishAt || st.upgradeEndAt;
        const remainingMs = Math.max(0, Date.parse(finishIso) - now.getTime());
        if (payload.useCard) {
          if (getInvQty(doc, 'booster', 'booster_build_speedup') < 1) {
            throw new AppError('INSUFFICIENT_ITEM', '工坊加速卡不足');
          }
          addInvQty(doc, 'booster', 'booster_build_speedup', -1);
          const reduceSec = BOOSTER_ITEMS.booster_build_speedup.buildSpeedupSeconds || 1800;
          const newFinishMs = Date.parse(finishIso) - reduceSec * 1000;
          if (newFinishMs <= now.getTime()) {
            const claimableMissions = completeBuildingUpgrade(doc, buildingId, now);
            await touchSave();
            return {
              buildingId,
              completed: true,
              level: st.level,
              usedCard: true,
              speedupCoresSpent: 0,
              remainingSeconds: 0,
              claimableMissions,
            };
          }
          const nextIso = new Date(newFinishMs).toISOString();
          st.upgradeFinishAt = nextIso;
          st.upgradeEndAt = nextIso;
          await touchSave();
          return {
            buildingId,
            completed: false,
            level: st.level,
            targetLevel: st.upgradeTargetLevel,
            upgradeFinishAt: nextIso,
            remainingSeconds: Math.ceil((newFinishMs - now.getTime()) / 1000),
            usedCard: true,
            speedupCoresSpent: 0,
            claimableMissions: [],
          };
        }
        if (payload.speedupWithCores) {
          const cost = Math.max(1, Math.ceil(remainingMs / 60000)) * BUILDING_SPEEDUP_CORES_PER_MINUTE;
          if (doc.account.cores < cost) {
            throw new AppError('INSUFFICIENT_CORES', '晶核不足，无法加速');
          }
          doc.account.cores -= cost;
          const claimableMissions = completeBuildingUpgrade(doc, buildingId, now);
          await touchSave();
          return {
            buildingId,
            completed: true,
            level: st.level,
            usedCard: false,
            speedupCoresSpent: cost,
            remainingSeconds: 0,
            claimableMissions,
          };
        }
        throw new AppError('INVALID_SPEEDUP_MODE', '请指定加速方式');
      });
      return result;
    }

    if (action === 'base/building/claim') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'building_claim', async () => {
        syncBuildingUpgrades(doc, now);
        const buildingId = payload.buildingId;
        if (buildingId !== 'energy_core') throw new AppError('INVALID_BUILDING', 'Only energy_core produces offline yield');
        const st = doc.buildings.energy_core;
        if (!st || st.level < 1) throw new AppError('BUILDING_NOT_BUILT', 'Central energy core not active');
        ensureMissions(doc, now);

        syncSpaceEvent(doc, now, rng);
        const pending = computeEnergyCorePendingYield(st, now, isBuildingDamagedByEvent(doc, 'energy_core'));
        if (pending.pendingCores <= 0 && pending.pendingStaminaPacks <= 0) {
          throw new AppError('NOTHING_TO_CLAIM', 'No offline yield ready yet');
        }
        if (pending.pendingCores > 0) doc.account.cores += pending.pendingCores;
        let claimedStaminaPacks = 0;
        let overflowConvertedCores = 0;
        if (pending.pendingStaminaPacks > 0) {
          const g = grantItemWithCap(doc, 'stamina_pack', 'stamina_pack_small', pending.pendingStaminaPacks);
          claimedStaminaPacks = g.grantedQty;
          overflowConvertedCores = g.convertedCores;
        }
        st.prodLastClaimAt = now.toISOString();

        const claimableMissions = advanceMissions(doc, { type: 'claim_base_prod', amount: 1 }, now);
        if (pending.pendingCores > 0) {
          claimableMissions.push(...advanceMissions(doc, { type: 'earn_cores', amount: pending.pendingCores }, now));
        }
        await touchSave();
        return {
          buildingId,
          claimedCores: pending.pendingCores,
          claimedStaminaPacks,
          overflowConvertedCores,
          elapsedSeconds: pending.elapsedSeconds,
          wasCapped: pending.capped,
          claimableMissions: Array.from(new Set(claimableMissions)),
        };
      });
      return result;
    }

    if (action === 'base/craft/start') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'craft_start', async () => {
        syncBuildingUpgrades(doc, now);
        const dayKey = getDayKey(now);
        const recipe = RECIPE_MAP.get(String(payload.recipeId || ''));
        if (!recipe) throw new AppError('RECIPE_NOT_FOUND', 'Craft recipe not found');
        const bCfg = BUILDING_MAP.get(recipe.buildingId);
        const st = doc.buildings[recipe.buildingId];
        if (!st || st.level < recipe.minBuildingLevel) {
          throw new AppError('BUILDING_LEVEL_TOO_LOW', `Requires ${bCfg.name} Lv.${recipe.minBuildingLevel}`);
        }
        const lvlCfg = bCfg.levels.find((l) => l.level === st.level);
        st.craftQueue = Array.isArray(st.craftQueue) ? st.craftQueue : [];
        if (st.craftQueue.length >= (lvlCfg.queueSlots || 1)) {
          throw new AppError('QUEUE_FULL', 'Craft queue is full');
        }
        if (!st.dailyCraft || st.dailyCraft.dayKey !== dayKey) {
          st.dailyCraft = { dayKey, counts: {} };
        }
        const usedToday = st.dailyCraft.counts[recipe.id] || 0;
        if (recipe.dailyLimit > 0 && usedToday >= recipe.dailyLimit) {
          throw new AppError('DAILY_CRAFT_LIMIT', 'Daily craft limit reached for this recipe');
        }
        const outCap = getItemInventoryCap(recipe.output.itemType, recipe.output.itemId);
        if (outCap !== null) {
          const ownedOut = getInvQty(doc, recipe.output.itemType, recipe.output.itemId);
          const queuedOut = getQueuedOutputQty(doc, recipe.output.itemType, recipe.output.itemId);
          if (ownedOut + queuedOut + recipe.output.quantity > outCap) {
            throw new AppError('ITEM_CAP_REACHED', `Item cap reached (${outCap})`);
          }
        }
        if (doc.account.cores < recipe.costCores) throw new AppError('INSUFFICIENT_CORES', 'Not enough cores');
        for (const mat of recipe.costMaterials) {
          if (getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
            throw new AppError('INSUFFICIENT_ITEM', `Insufficient ${mat.itemId}`);
          }
        }
        doc.account.cores -= recipe.costCores;
        for (const mat of recipe.costMaterials) {
          addInvQty(doc, mat.itemType, mat.itemId, -mat.quantity);
        }
        syncSpaceEvent(doc, now, rng);
        const damageMult = isBuildingDamagedByEvent(doc, recipe.buildingId) ? 1.3 : 1.0;
        const durationSec = Math.max(30, Math.round(recipe.durationSeconds * (lvlCfg.craftTimeMultiplier || 1.0) * damageMult * getMatrixPassivesForDoc(doc).craftTimeMultiplier));
        const entry = {
          id: genId('craft'),
          recipeId: recipe.id,
          output: recipe.output,
          startedAt: now.toISOString(),
          finishAt: new Date(now.getTime() + durationSec * 1000).toISOString(),
        };
        st.craftQueue.push(entry);
        st.dailyCraft.counts[recipe.id] = usedToday + 1;
        await touchSave();
        return { buildingId: recipe.buildingId, entry, dailyUsed: st.dailyCraft.counts[recipe.id], dailyLimit: recipe.dailyLimit };
      });
      return result;
    }

    if (action === 'base/craft/claim') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'craft_claim', async () => {
        syncBuildingUpgrades(doc, now);
        const buildingId = payload.buildingId;
        const entryId = String(payload.entryId || '');
        const st = doc.buildings[buildingId];
        if (!st || (buildingId !== 'research_lab' && buildingId !== 'supply_workshop')) {
          throw new AppError('BUILDING_NOT_FOUND', 'Building not found');
        }
        ensureMissions(doc, now);
        const queue = Array.isArray(st.craftQueue) ? st.craftQueue : [];
        const idx = queue.findIndex((q) => q.id === entryId);
        if (idx < 0) throw new AppError('QUEUE_ENTRY_NOT_FOUND', 'Craft job not found');
        const entry = queue[idx];
        const remainingMs = Date.parse(entry.finishAt) - now.getTime();
        let speedupCoresSpent = 0;
        if (remainingMs > 0) {
          if (!payload.speedupWithCores) throw new AppError('CRAFT_NOT_READY', 'Craft job is still in progress');
          speedupCoresSpent = Math.ceil(remainingMs / 60000) * SPEEDUP_CORES_PER_MINUTE;
          if (doc.account.cores < speedupCoresSpent) throw new AppError('INSUFFICIENT_CORES', 'Not enough cores to speed up');
          doc.account.cores -= speedupCoresSpent;
        }
        const outCap = getItemInventoryCap(entry.output.itemType, entry.output.itemId);
        if (outCap !== null) {
          const ownedOut = getInvQty(doc, entry.output.itemType, entry.output.itemId);
          if (ownedOut + entry.output.quantity > outCap) {
            throw new AppError('ITEM_CAP_REACHED', `Item cap reached (${outCap}); kept in queue`);
          }
        }
        queue.splice(idx, 1);
        const newQuantity = addInvQty(doc, entry.output.itemType, entry.output.itemId, entry.output.quantity);
        const claimableMissions = advanceMissions(doc, { type: 'craft_item', amount: 1 }, now);
        await touchSave();
        return { buildingId, entryId, output: entry.output, newQuantity, speedupCoresSpent, claimableMissions };
      });
      return result;
    }

    if (action === 'mission/track') {
      doc.account.trackedMissionId = payload.missionId ? String(payload.missionId) : null;
      await touchSave();
      return { trackedMissionId: doc.account.trackedMissionId };
    }

    if (action === 'mission/claim') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'mission_claim', async () => {
        syncBuildingUpgrades(doc, now);
        ensureMissions(doc, now);
        const missionId = String(payload.missionId || '');
        const periodKey = String(payload.periodKey || 'permanent');
        const m = doc.missions[getMissionKey(missionId, periodKey)];
        if (!m) throw new AppError('MISSION_NOT_FOUND', 'Mission not found');
        if (m.status === 'claimed') throw new AppError('MISSION_ALREADY_CLAIMED', 'Mission already claimed');
        if (m.status !== 'claimable') throw new AppError('MISSION_NOT_COMPLETE', 'Mission is not ready to claim');
        const tmpl = MISSION_MAP.get(missionId);
        syncSpaceEvent(doc, now, rng);
        const commsLv = doc.buildings.comms_tower?.level || 0;
        const commsMult =
          (m.category === 'daily' && !isBuildingDamagedByEvent(doc, 'comms_tower')
            ? (BUILDING_MAP.get('comms_tower').levels.find((l) => l.level === commsLv) || {}).missionRewardMultiplier || 1.0
            : 1.0) * (m.category === 'daily' ? getMatrixPassivesForDoc(doc).coreRewardMultiplier : 1.0);
        const coresReward = Math.round(tmpl.rewardCores * commsMult);
        m.status = 'claimed';
        doc.account.cores += coresReward;
        const itemsGranted = [];
        let overflowConvertedCores = 0;
        for (const it of tmpl.rewardItems || []) {
          const g = grantItemWithCap(doc, it.itemType, it.itemId, it.quantity);
          if (g.grantedQty > 0) itemsGranted.push({ itemType: it.itemType, itemId: it.itemId, quantity: g.grantedQty });
          overflowConvertedCores += g.convertedCores;
        }
        await touchSave();
        return { missionId, periodKey, coresReward, rewardMultiplier: commsMult, itemsGranted, overflowConvertedCores };
      });
      return result;
    }

    if (action === 'mission/claim_daily_bonus') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'mission_claim_daily_bonus', async () => {
        ensureMissions(doc, now);
        const bonus = computeDailyBonusState(doc, now);
        if (bonus.status === 'claimed') {
          throw new AppError('BONUS_ALREADY_CLAIMED', 'Daily bonus chest already claimed');
        }
        if (bonus.status !== 'claimable') {
          throw new AppError('BONUS_NOT_READY', 'Complete all daily missions first');
        }
        doc.dailyBonuses = doc.dailyBonuses || {};
        doc.dailyBonuses[bonus.dayKey] = { claimed: true, claimedAt: now.toISOString() };
        doc.account.cores += bonus.rewardCores;
        const itemsGranted = [];
        let overflowConvertedCores = 0;
        for (const it of bonus.rewardItems) {
          const g = grantItemWithCap(doc, it.itemType, it.itemId, it.quantity);
          if (g.grantedQty > 0) itemsGranted.push({ itemType: it.itemType, itemId: it.itemId, quantity: g.grantedQty });
          overflowConvertedCores += g.convertedCores;
        }
        await touchSave();
        return { dayKey: bonus.dayKey, tier: bonus.tier, coresReward: bonus.rewardCores, itemsGranted, overflowConvertedCores };
      });
      return result;
    }

    if (action === 'mission/claim_all') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'mission_claim_all', async () => {
        syncBuildingUpgrades(doc, now);
        ensureMissions(doc, now);
        const dayKey = getDayKey(now);
        syncSpaceEvent(doc, now, rng);
        const commsLv = doc.buildings.comms_tower?.level || 0;
        const dailyMult = (isBuildingDamagedByEvent(doc, 'comms_tower')
          ? 1.0
          : (BUILDING_MAP.get('comms_tower').levels.find((l) => l.level === commsLv) || {}).missionRewardMultiplier || 1.0) * getMatrixPassivesForDoc(doc).coreRewardMultiplier;

        let totalCoresReward = 0;
        const claimedMissionIds = [];
        const itemAgg = new Map();
        let overflowConvertedCores = 0;
        const pushItem = (it) => {
          const g = grantItemWithCap(doc, it.itemType, it.itemId, it.quantity);
          overflowConvertedCores += g.convertedCores;
          if (g.grantedQty <= 0) return;
          const k = `${it.itemType}:${it.itemId}`;
          const prev = itemAgg.get(k);
          if (prev) {
            prev.quantity += g.grantedQty;
          } else {
            itemAgg.set(k, { itemType: it.itemType, itemId: it.itemId, quantity: g.grantedQty });
          }
        };

        for (const m of Object.values(doc.missions)) {
          if (m.status !== 'claimable') continue;
          if (m.periodKey !== 'permanent' && m.periodKey !== dayKey) continue;
          const tmpl = MISSION_MAP.get(m.missionId);
          if (!tmpl) continue;
          const mult = m.category === 'daily' ? dailyMult : 1.0;
          totalCoresReward += Math.round(tmpl.rewardCores * mult);
          m.status = 'claimed';
          claimedMissionIds.push(m.missionId);
          for (const it of tmpl.rewardItems || []) {
            pushItem(it);
          }
        }

        let dailyBonusClaimed = false;
        const bonus = computeDailyBonusState(doc, now);
        if (bonus.status === 'claimable') {
          doc.dailyBonuses = doc.dailyBonuses || {};
          doc.dailyBonuses[bonus.dayKey] = { claimed: true, claimedAt: now.toISOString() };
          totalCoresReward += bonus.rewardCores;
          for (const it of bonus.rewardItems) {
            pushItem(it);
          }
          dailyBonusClaimed = true;
        }

        if (claimedMissionIds.length === 0 && !dailyBonusClaimed) {
          throw new AppError('NOTHING_TO_CLAIM', 'No claimable missions');
        }
        doc.account.cores += totalCoresReward;
        await touchSave();
        return {
          claimedCount: claimedMissionIds.length + (dailyBonusClaimed ? 1 : 0),
          claimedMissionIds,
          dailyBonusClaimed,
          totalCoresReward,
          overflowConvertedCores,
          itemsGranted: Array.from(itemAgg.values()),
        };
      });
      return result;
    }

    if (action === 'item/use') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'item_use', async () => {
        const itemId = String(payload.itemId || '');
        const quantity = Math.max(1, Math.min(10, Math.floor(Number(payload.quantity) || 1)));
        const pack = STAMINA_PACK_ITEMS[itemId];
        if (!pack) throw new AppError('INVALID_ITEM', 'Unsupported stamina pack');
        const remainingQuantity = addInvQty(doc, 'stamina_pack', itemId, -quantity);
        syncStamina(doc, now);
        const staminaGained = pack.staminaAmount * quantity;
        doc.account.stamina = Math.min(doc.account.staminaMax + 100, doc.account.stamina + staminaGained);
        await touchSave();
        return { itemId, usedQuantity: quantity, remainingQuantity, staminaGained, currentStamina: doc.account.stamina, staminaMax: doc.account.staminaMax };
      });
      return result;
    }

    if (action === 'ad/reward') {
      const dayKey = getDayKey(now);
      const adScene = String(payload.adScene || '');
      const requestId = String(payload.requestId || '');
      const rule = AD_SCENE_RULES[adScene];
      if (!rule || requestId.length < 4) throw new AppError('VALIDATION_ERROR', 'Invalid ad/reward payload');

      const { result, replayed } = await runIdempotent(tx, openid, requestId, `ad_${adScene}`, async () => {
        const qKey = `${adScene}:${dayKey}`;
        const log = doc.adQuotas[qKey];
        if (rule.dailyLimit > 0 && log && log.usedCount >= rule.dailyLimit) {
          throw new AppError('AD_DAILY_LIMIT', 'Daily ad quota reached for this placement');
        }
        if (log && rule.cooldownSeconds > 0) {
          const elapsed = (now.getTime() - Date.parse(log.lastUsedAt)) / 1000;
          if (elapsed < rule.cooldownSeconds) {
            throw new AppError('AD_COOLDOWN', `Please wait ${Math.ceil(rule.cooldownSeconds - elapsed)}s`);
          }
        }
        let grant = {};
        if (adScene === 'stamina_refill') {
          syncStamina(doc, now);
          const gain = rule.staminaAmount || 10;
          doc.account.stamina = Math.min(doc.account.staminaMax + 50, doc.account.stamina + gain);
          grant = { staminaGained: gain, currentStamina: doc.account.stamina };
        } else if (rule.propId) {
          if (payload.consumeImmediately) {
            grant = {
              propId: rule.propId,
              consumedImmediately: true,
              quantity: getInvQty(doc, 'prop', rule.propId),
            };
          } else {
            const cap = getItemInventoryCap('prop', rule.propId);
            const cur = getInvQty(doc, 'prop', rule.propId);
            if (cap !== null && cur >= cap) {
              throw new AppError('ITEM_CAP_REACHED', `Item cap reached (${cap})`);
            }
            const qty = addInvQty(doc, 'prop', rule.propId, 1);
            grant = { propId: rule.propId, quantity: qty };
          }
        } else if (rule.boosterId) {
          if (payload.consumeImmediately) {
            const sessionId = String(payload.sessionId || '');
            const session = sessionId ? await tx.getSession(sessionId) : null;
            if (!session || session.openid !== openid) {
              throw new AppError('SESSION_NOT_FOUND', 'Battle session not found');
            }
            if (session.status !== 'playing') {
              throw new AppError('SESSION_ALREADY_SETTLED', 'Battle session already settled');
            }
            if (session.boosterId === rule.boosterId) {
              throw new AppError('BOOSTER_ALREADY_ACTIVE', 'Overclock already active for this battle');
            }
            session.boosterId = rule.boosterId;
            await tx.updateSession(session);
            ensureMissions(doc, now);
            const claimableMissions = advanceMissions(doc, { type: 'use_overclock', amount: 1 }, now);
            grant = {
              boosterId: rule.boosterId,
              consumedImmediately: true,
              sessionId: session._id,
              quantity: getInvQty(doc, 'booster', rule.boosterId),
              claimableMissions,
            };
          } else {
            const cap = getItemInventoryCap('booster', rule.boosterId);
            const cur = getInvQty(doc, 'booster', rule.boosterId);
            if (cap !== null && cur >= cap) {
              throw new AppError('ITEM_CAP_REACHED', `Item cap reached (${cap})`);
            }
            const qty = addInvQty(doc, 'booster', rule.boosterId, 1);
            grant = { boosterId: rule.boosterId, quantity: qty };
          }
        } else if (adScene === 'revive_clear') {
          grant = { revived: true };
        } else if (adScene === 'endless_refresh') {
          ensureMissions(doc, now);
          const group = ensureEndlessGroup(doc, now, rng);
          const { refreshCount, refreshedCount } = refreshUnclearedEndlessStages(doc, group, rng);
          grant = { refreshed: true, refreshCount, refreshedCount };
        } else if (adScene === 'unlock_scene') {
          const sc = getSceneById(String(payload.targetSceneId || ''));
          if (!sc) throw new AppError('INVALID_SCENE_ID', 'Unknown sceneId');
          doc.sceneUnlocks[sc.id] = { unlockMethod: 'ad', unlockedAt: now.toISOString() };
          grant = { unlockedSceneId: sc.id, permanent: true };
        } else if (adScene === 'unlock_level') {
          const lv = Number(payload.targetLevel);
          if (!Number.isInteger(lv) || lv < 1 || lv > TOTAL_CAMPAIGN_LEVELS) {
            throw new AppError('INVALID_LEVEL', 'Invalid targetLevel');
          }
          const sc = getSceneForLevel(lv);
          if (!isSceneUnlocked(doc, sc.id)) {
            throw new AppError('SCENE_LOCKED', 'Cannot unlock a level inside a locked scene');
          }
          const lvKey = String(lv);
          doc.levels[lvKey] = doc.levels[lvKey] || { bestStars: 0, clearCount: 0, firstClearedAt: null, adUnlocked: false };
          doc.levels[lvKey].adUnlocked = true;
          grant = { unlockedLevel: lv, sceneId: sc.id, permanent: true };
        }

        doc.adQuotas[qKey] = {
          adScene,
          dayKey,
          usedCount: (log ? log.usedCount : 0) + 1,
          lastUsedAt: now.toISOString(),
        };
        await touchSave();
        return { adScene, usedCount: doc.adQuotas[qKey].usedCount, dailyLimit: rule.dailyLimit, grant };
      });
      return { ...result, replayed };
    }

    if (action === 'scene/milestone/claim') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'scene_milestone_claim', async () => {
        const sceneId = String(payload.sceneId || '');
        const targetStars = Math.floor(Number(payload.targetStars));
        const sc = SCENES.find((s) => s.id === sceneId);
        const reward = sc ? getSceneMilestoneReward(sceneId, targetStars) : null;
        if (!sc || !reward) throw new AppError('INVALID_MILESTONE', 'Invalid scene milestone');
        doc.sceneMilestones = doc.sceneMilestones || {};
        const claimed = Array.isArray(doc.sceneMilestones[sceneId]) ? doc.sceneMilestones[sceneId] : [];
        if (claimed.includes(targetStars)) throw new AppError('MILESTONE_ALREADY_CLAIMED', 'Milestone already claimed');
        if (getSceneStarsFromDoc(doc, sc) < targetStars) throw new AppError('MILESTONE_NOT_READY', 'Not enough stars in this scene');
        ensureMissions(doc, now);
        claimed.push(targetStars);
        doc.sceneMilestones[sceneId] = claimed;
        doc.account.cores += reward.cores;
        const itemsGranted = [];
        let overflowConvertedCores = 0;
        for (const it of reward.items) {
          const g = grantItemWithCap(doc, it.itemType, it.itemId, it.quantity);
          if (g.grantedQty > 0) itemsGranted.push({ itemType: it.itemType, itemId: it.itemId, quantity: g.grantedQty });
          overflowConvertedCores += g.convertedCores;
        }
        const claimableMissions = advanceMissions(doc, { type: 'earn_cores', amount: reward.cores }, now);
        await touchSave();
        return { sceneId, targetStars, coresReward: reward.cores, itemsGranted, overflowConvertedCores, claimableMissions };
      });
      return result;
    }

    if (action === 'event/shield_charge') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'event_shield_charge', async () => {
        const materialId = String(payload.materialId || '');
        const mat = MATERIAL_MAP.get(materialId);
        if (!mat || !mat.enabled || mat.quality !== 'common') {
          throw new AppError('INVALID_ITEM', 'Only common materials can charge base shield');
        }
        doc.baseShield = doc.baseShield || { charge: 0 };
        const curCharge = Math.max(0, Math.min(BASE_SHIELD_MAX, Number(doc.baseShield.charge || 0)));
        if (curCharge >= BASE_SHIELD_MAX) {
          throw new AppError('SHIELD_ALREADY_FULL', 'Base shield is already at 100%');
        }
        const perCommon = getMatrixPassivesForDoc(doc).shieldChargePerCommon;
        const maxNeed = Math.ceil((BASE_SHIELD_MAX - curCharge) / perCommon);
        const requestedQty = Math.max(1, Math.min(10, Math.floor(Number(payload.quantity) || 1)));
        const usedQuantity = Math.min(requestedQty, maxNeed);
        const remainingMaterialQuantity = addInvQty(doc, 'material', materialId, -usedQuantity);
        const nextCharge = Math.min(BASE_SHIELD_MAX, curCharge + usedQuantity * perCommon);
        doc.baseShield.charge = nextCharge;
        await touchSave();
        return {
          charge: nextCharge,
          maxCharge: BASE_SHIELD_MAX,
          materialId,
          usedQuantity,
          remainingMaterialQuantity,
        };
      });
      return result;
    }

    if (action === 'event/resolve') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'event_resolve', async () => {
        ensureMissions(doc, now);
        const ev = syncSpaceEvent(doc, now, rng);
        if (!ev || (payload.eventId && ev.id !== String(payload.eventId))) {
          throw new AppError('EVENT_NOT_FOUND', 'Space event not found or expired');
        }

        const uncommonMats = MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'uncommon');
        const rareMats = MATERIALS.filter((m) => m.enabled && !m.sourceEndless && m.quality === 'rare');
        const rewardMaterials = [];
        const restoredMaterials = [];
        const claimableMissions = [];

        if (ev.shieldIntercepted) {
          const coresAwarded = Number(ev.rewardPreview?.cores || 60);
          doc.account.cores += coresAwarded;
          claimableMissions.push(...advanceMissions(doc, { type: 'earn_cores', amount: coresAwarded }, now));
          if (uncommonMats.length > 0) {
            const pick = uncommonMats[Math.floor(rng() * uncommonMats.length) % uncommonMats.length];
            addInvQty(doc, 'material', pick.id, 1);
            rewardMaterials.push({ materialId: pick.id, name: pick.name, quantity: 1 });
            claimableMissions.push(...advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: pick.id }, now));
          }
          doc.spaceEvent = null;
          await touchSave();
          return {
            resolved: true,
            eventType: ev.type,
            shieldIntercepted: true,
            coresAwarded,
            restoredMaterials,
            rewardMaterials,
            claimableMissions: Array.from(new Set(claimableMissions)),
          };
        }

        const costCores = Math.max(0, Number(ev.repairCostCores || 0));
        if (doc.account.cores < costCores) {
          throw new AppError('INSUFFICIENT_CORES', 'Not enough cores to resolve event');
        }
        for (const mat of ev.repairCostMaterials || []) {
          if (getInvQty(doc, mat.itemType, mat.itemId) < mat.quantity) {
            throw new AppError('INSUFFICIENT_ITEM', `Insufficient ${mat.itemId}`);
          }
        }
        doc.account.cores -= costCores;
        for (const mat of ev.repairCostMaterials || []) {
          addInvQty(doc, mat.itemType, mat.itemId, -mat.quantity);
        }

        for (const sm of ev.seizedMaterials || []) {
          addInvQty(doc, sm.itemType, sm.itemId, sm.quantity);
          restoredMaterials.push({ ...sm });
        }

        const coresAwarded = Math.max(0, Number(ev.rewardPreview?.cores || 0));
        if (coresAwarded > 0) {
          doc.account.cores += coresAwarded;
          claimableMissions.push(...advanceMissions(doc, { type: 'earn_cores', amount: coresAwarded }, now));
        }

        const rewardPool =
          ev.type === 'alien_blockade' && rng() < 0.45 && rareMats.length > 0
            ? rareMats
            : uncommonMats;
        if (rewardPool.length > 0) {
          const pick = rewardPool[Math.floor(rng() * rewardPool.length) % rewardPool.length];
          addInvQty(doc, 'material', pick.id, 1);
          rewardMaterials.push({ materialId: pick.id, name: pick.name, quantity: 1 });
          claimableMissions.push(...advanceMissions(doc, { type: 'collect_material', amount: 1, materialId: pick.id }, now));
        }

        doc.spaceEvent = null;
        await touchSave();
        return {
          resolved: true,
          eventType: ev.type,
          shieldIntercepted: false,
          coresAwarded,
          restoredMaterials,
          rewardMaterials,
          claimableMissions: Array.from(new Set(claimableMissions)),
        };
      });
      return result;
    }

    if (action === 'endless/refresh') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'endless_refresh_free', async () => {
        if (getSceneClearedCount(doc, 'star_mine') < ENDLESS_UNLOCK_LEVEL) {
          throw new AppError('ENDLESS_LOCKED', 'Clear all 20 levels in star_mine first');
        }
        ensureMissions(doc, now);
        const group = ensureEndlessGroup(doc, now, rng);
        const freeState = getEndlessFreeRefreshState(doc, now);
        if (freeState.remaining <= 0) {
          throw new AppError('NO_FREE_REFRESH', 'No daily free refreshes remaining');
        }
        const { refreshCount, refreshedCount } = refreshUnclearedEndlessStages(doc, group, rng);
        doc.endlessFreeRefresh = {
          dayKey: freeState.dayKey,
          usedCount: freeState.usedCount + 1,
        };
        await touchSave();
        const endlessGroup = formatEndlessGroupPayload(doc, now, rng);
        return {
          refreshed: true,
          refreshCount,
          refreshedCount,
          freeRefreshLimit: endlessGroup.freeRefreshLimit,
          freeRefreshUsed: endlessGroup.freeRefreshUsed,
          freeRefreshRemaining: endlessGroup.freeRefreshRemaining,
          endlessGroup,
        };
      });
      return result;
    }

    if (action === 'endless/next_round') {
      const { result } = await runIdempotent(tx, openid, payload.requestId, 'endless_next_round', async () => {
        if (getSceneClearedCount(doc, 'star_mine') < ENDLESS_UNLOCK_LEVEL) {
          throw new AppError('ENDLESS_LOCKED', 'Clear all 20 levels in star_mine first');
        }
        ensureMissions(doc, now);
        const cur = ensureEndlessGroup(doc, now, rng);
        if (!cur.stages.every((s) => s.cleared)) {
          throw new AppError('ENDLESS_ROUND_INCOMPLETE', 'Clear all 5 stages before starting next round');
        }
        doc.endlessGroup = generateFreshEndlessGroup(doc, getDayKey(now), (cur.roundIndex || 1) + 1, rng);
        await touchSave();
        return formatEndlessGroupPayload(doc, now, rng);
      });
      return result;
    }

    if (isNew) {
      await touchSave();
    }
    throw new AppError('UNKNOWN_ACTION', `Unsupported action: ${action}`);
  });

  return { ok: true, serverTime: now.toISOString(), data };
}

module.exports = {
  AppError,
  getDayKey,
  createInitialPlayerDoc,
  dispatch,
};
