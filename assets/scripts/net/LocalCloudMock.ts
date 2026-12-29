import { Platform } from '../platform/Platform';
import { getSceneById, getSceneForLevel, SCENES, TOTAL_CAMPAIGN_LEVELS } from '../data/GameTypes';
import {
    getLevelDropMaterials,
    V2_BUILDINGS,
    V2_CONFIG_VERSION,
    V2_MATERIALS,
    V2_STAMINA_PACKS,
    V2_STAMINA_RULES,
    V2_BOOSTERS,
    type StaminaPackId,
} from '../data/V2Config';

const MOCK_STORAGE_KEY = 'xhqb_preview_cloud_mock_v2';

const CONSTRUCTION_MISSIONS = [
    { id: 'con_clear_3', category: 'construction', tier: 1, title: '星域先遣勘探', description: '完成 3 个星域关卡，解锁能源研究站蓝图。', eventType: 'clear_level', target: 3, rewardCores: 120, rewardItems: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 2 }], jumpTarget: { view: 'select', sceneId: 'star_mine', level: 1 } },
    { id: 'con_build_research_lab', category: 'construction', tier: 1, title: '建造能源研究站', description: '在星际基地建造「能源研究站」，开启材料加工合成。', eventType: 'build_or_upgrade', target: 1, targetBuildingId: 'research_lab', targetBuildingLevel: 1, rewardCores: 150, rewardItems: [{ itemType: 'stamina_pack', itemId: 'stamina_pack_small', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'research_lab' } },
    { id: 'con_upgrade_energy_core_2', category: 'construction', tier: 1, title: '扩容中央能源核心', description: '收集粗制晶矿簇与基础能源电池，将中央能源核心升至 2 级。', eventType: 'build_or_upgrade', target: 2, targetBuildingId: 'energy_core', targetBuildingLevel: 2, rewardCores: 200, rewardItems: [{ itemType: 'stamina_pack', itemId: 'stamina_pack_small', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'energy_core' } },
    { id: 'con_build_supply_workshop', category: 'construction', tier: 2, title: '建造战术补给工坊', description: '通关 6 关后建造「战术补给工坊」，可限量制造局内道具与超频模块。', eventType: 'build_or_upgrade', target: 1, targetBuildingId: 'supply_workshop', targetBuildingLevel: 1, rewardCores: 220, rewardItems: [{ itemType: 'booster', itemId: 'booster_overclock', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'supply_workshop' } },
    { id: 'con_build_comms_tower', category: 'construction', tier: 2, title: '建造星际通讯塔', description: '通关 10 关后建造「星际通讯塔」，扩展每日委托槽位并提升奖励。', eventType: 'build_or_upgrade', target: 1, targetBuildingId: 'comms_tower', targetBuildingLevel: 1, rewardCores: 260, rewardItems: [{ itemType: 'stamina_pack', itemId: 'stamina_pack_medium', quantity: 1 }], jumpTarget: { view: 'base', buildingId: 'comms_tower' } },
];

const DAILY_MISSION_POOL = [
    { id: 'daily_clear_2', category: 'daily', tier: 1, title: '日常巡航闯关', description: '今日成功通关任意 2 个星域关卡。', eventType: 'clear_level', target: 2, rewardCores: 80, rewardItems: [{ itemType: 'material', itemId: 'mat_crystal_common', quantity: 1 }], jumpTarget: { view: 'starmap' } },
    { id: 'daily_earn_cores_100', category: 'daily', tier: 1, title: '收集晶核资源', description: '今日累计获取 100 晶核。', eventType: 'earn_cores', target: 100, rewardCores: 70, rewardItems: [{ itemType: 'stamina_pack', itemId: 'stamina_pack_small', quantity: 1 }], jumpTarget: { view: 'starmap' } },
    { id: 'daily_claim_prod', category: 'daily', tier: 1, title: '基地产出巡检', description: '前往基地领取 1 次中央能源核心离线产出。', eventType: 'claim_base_prod', target: 1, rewardCores: 60, jumpTarget: { view: 'base', buildingId: 'energy_core' } },
];

const AD_QUOTAS: Record<string, { dailyLimit: number; cooldownSeconds: number; staminaAmount?: number; propId?: string }> = {
    stamina_refill: { dailyLimit: 5, cooldownSeconds: 120, staminaAmount: 15 },
    prop_undo: { dailyLimit: 5, cooldownSeconds: 30, propId: 'undo' },
    prop_shuffle: { dailyLimit: 5, cooldownSeconds: 30, propId: 'shuffle' },
    prop_extra_slot: { dailyLimit: 5, cooldownSeconds: 30, propId: 'extra_slot' },
    prop_magnet: { dailyLimit: 5, cooldownSeconds: 30, propId: 'magnet' },
    revive_clear: { dailyLimit: 10, cooldownSeconds: 15 },
    unlock_scene: { dailyLimit: 2, cooldownSeconds: 60 },
    unlock_level: { dailyLimit: 5, cooldownSeconds: 30 },
    endless_refresh: { dailyLimit: 5, cooldownSeconds: 30 },
};

function dayKey(now: Date): string {
    const d = new Date(now.getTime() + 8 * 3600 * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function createInitialDoc(now: Date): any {
    const iso = now.toISOString();
    const buildings: Record<string, any> = {};
    for (const cfg of V2_BUILDINGS) {
        buildings[cfg.id] = {
            level: cfg.initialLevel,
            status: cfg.initialLevel > 0 ? 'idle' : 'locked',
            upgradeEndAt: null,
            prodLastClaimAt: cfg.id === 'energy_core' ? iso : null,
            craftQueue: [],
            dailyCraft: { dayKey: dayKey(now), counts: {} },
        };
    }
    return {
        user: { id: 'preview_local', nickName: '预览队长', avatarUrl: '' },
        account: {
            cores: 120,
            stamina: V2_STAMINA_RULES.baseMax,
            staminaMax: V2_STAMINA_RULES.baseMax,
            staminaUpdatedAt: iso,
            currentLevel: 1,
            maxClearedLevel: 0,
            totalStars: 0,
            endlessBestWave: 0,
            endlessCurrentWave: 1,
            tutorialCompleted: false,
            trackedMissionId: null,
        },
        sceneUnlocks: { star_mine: { unlockMethod: 'progress', unlockedAt: iso } },
        levels: {},
        inventory: {},
        dropPities: {},
        buildings,
        missions: {},
        adQuotas: {},
        sessions: {},
    };
}

/**
 * 仅用于浏览器预览环境（无微信云开发上下文）的同构本地模拟引擎，
 * 真实微信小游戏 / 开发者工具环境完全走云函数 xhqb-api。
 */
class LocalCloudMockImpl {
    private doc: any = null;

    private load(now: Date): any {
        if (!this.doc) {
            try {
                const raw = Platform.storage.getItem(MOCK_STORAGE_KEY);
                this.doc = raw ? JSON.parse(raw) : createInitialDoc(now);
            } catch {
                this.doc = createInitialDoc(now);
            }
        }
        if (!this.doc.sessions) this.doc.sessions = {};
        return this.doc;
    }

    private save(): void {
        try {
            Platform.storage.setItem(MOCK_STORAGE_KEY, JSON.stringify(this.doc));
        } catch {
            // ignore
        }
    }

    private ensureMissions(doc: any, now: Date): void {
        const dk = dayKey(now);
        for (const tmpl of CONSTRUCTION_MISSIONS) {
            const k = `permanent::${tmpl.id}`;
            if (!doc.missions[k]) {
                doc.missions[k] = { missionId: tmpl.id, periodKey: 'permanent', category: tmpl.category, progress: 0, target: tmpl.target, status: 'active' };
            }
        }
        for (const tmpl of DAILY_MISSION_POOL) {
            const k = `${dk}::${tmpl.id}`;
            if (!doc.missions[k]) {
                doc.missions[k] = { missionId: tmpl.id, periodKey: dk, category: tmpl.category, progress: 0, target: tmpl.target, status: 'active' };
            }
        }
    }

    private syncStamina(doc: any, now: Date): number {
        const acc = doc.account;
        if (acc.stamina >= acc.staminaMax) {
            acc.staminaUpdatedAt = now.toISOString();
            return 0;
        }
        const regenSec = V2_STAMINA_RULES.regenSeconds || 360;
        const elapsed = Math.floor((now.getTime() - Date.parse(acc.staminaUpdatedAt || now.toISOString())) / 1000);
        if (elapsed <= 0) return regenSec;
        const gained = Math.floor(elapsed / regenSec);
        if (gained <= 0) return regenSec - elapsed;
        acc.stamina = Math.min(acc.staminaMax, acc.stamina + gained);
        if (acc.stamina >= acc.staminaMax) {
            acc.staminaUpdatedAt = now.toISOString();
            return 0;
        }
        acc.staminaUpdatedAt = new Date(Date.parse(acc.staminaUpdatedAt) + gained * regenSec * 1000).toISOString();
        return regenSec - (elapsed % regenSec);
    }

    private formatState(doc: any, now: Date): any {
        this.ensureMissions(doc, now);
        const nextRegenInSeconds = this.syncStamina(doc, now);
        const dk = dayKey(now);
        const clearedCount = Object.values(doc.levels).filter((r: any) => (r.bestStars || 0) > 0).length;
        for (const cfg of V2_BUILDINGS) {
            const st = doc.buildings[cfg.id];
            if (st && st.level === 0 && st.status === 'locked' && clearedCount >= cfg.unlockMinClearedLevels) {
                st.status = 'idle';
            }
        }

        const levels = Object.keys(doc.levels).map(Number).sort((a, b) => a - b).map((lv) => {
            const r = doc.levels[String(lv)];
            return { level: lv, bestStars: r.bestStars || 0, clearCount: r.clearCount || 0, adUnlocked: Boolean(r.adUnlocked), firstCleared: Boolean(r.firstClearedAt) };
        });
        const inventory = Object.keys(doc.inventory).filter((k) => doc.inventory[k] > 0).map((k) => {
            const i = k.indexOf(':');
            return { itemType: k.slice(0, i), itemId: k.slice(i + 1), quantity: doc.inventory[k] };
        });
        const dropPities = Object.keys(doc.dropPities).map((k) => {
            const i = k.indexOf(':');
            return { level: Number(k.slice(0, i)), materialId: k.slice(i + 1), missCount: doc.dropPities[k] || 0 };
        });
        const buildings = V2_BUILDINGS.map((cfg) => {
            const st = doc.buildings[cfg.id];
            const lvlCfg = cfg.levels.find((l) => l.level === Math.max(1, st.level));
            let pendingYield: any = null;
            if (cfg.id === 'energy_core' && lvlCfg && st.prodLastClaimAt) {
                const rawEl = Math.max(0, Math.floor((now.getTime() - Date.parse(st.prodLastClaimAt)) / 1000));
                const el = Math.min(rawEl, 12 * 3600);
                pendingYield = {
                    pendingCores: Math.min(lvlCfg.coresStorageCap || 180, Math.floor((el / 3600) * (lvlCfg.coresPerHour || 15))),
                    pendingStaminaPacks: Math.min(lvlCfg.staminaPackStorageCap || 2, Math.floor(el / (lvlCfg.staminaPackIntervalSeconds || 14400))),
                    elapsedSeconds: el,
                    capped: rawEl >= 12 * 3600,
                };
            }
            return {
                buildingId: cfg.id,
                level: st.level,
                status: st.status,
                upgradeEndAt: null,
                prodLastClaimAt: st.prodLastClaimAt || null,
                pendingYield,
                craftQueue: st.craftQueue || [],
                readyCraftCount: 0,
                dailyCraftCounts: {},
            };
        });
        const allTmpl = new Map<string, any>([...CONSTRUCTION_MISSIONS, ...DAILY_MISSION_POOL].map((m) => [m.id, m]));
        const missions = Object.values(doc.missions)
            .filter((m: any) => m.periodKey === 'permanent' || m.periodKey === dk)
            .map((m: any) => ({ ...m, config: allTmpl.get(m.missionId) || {} }));
        const claimableMissionCount = missions.filter((m: any) => m.status === 'claimable').length;
        const coreB = buildings.find((b) => b.buildingId === 'energy_core');

        return {
            user: doc.user,
            account: {
                ...doc.account,
                nextRegenInSeconds,
                endlessUnlocked: SCENES[0] && levels.filter((l) => l.level <= 20 && l.bestStars > 0).length >= 20,
            },
            unlockedScenes: Object.keys(doc.sceneUnlocks),
            sceneUnlocks: Object.keys(doc.sceneUnlocks).map((sceneId) => ({ sceneId, ...doc.sceneUnlocks[sceneId] })),
            levels,
            inventory,
            dropPities,
            buildings,
            missions,
            adQuotas: [],
            redDots: {
                base: Boolean(coreB?.pendingYield && (coreB.pendingYield.pendingCores >= 15 || coreB.pendingYield.pendingStaminaPacks >= 1)),
                mission: claimableMissionCount > 0,
                claimableMissionCount,
            },
        };
    }

    public async dispatch(action: string, payload: any = {}): Promise<{ ok: boolean; serverTime: string; data?: any; code?: string; message?: string }> {
        const now = new Date();
        const doc = this.load(now);
        const fail = (code: string, message: string) => ({ ok: false, serverTime: now.toISOString(), code, message });
        const ok = (data: any) => {
            this.save();
            return { ok: true, serverTime: now.toISOString(), data };
        };

        if (action === 'health') return ok({ status: 'healthy', configVersion: V2_CONFIG_VERSION });
        if (action === 'config/summary') {
            return ok({
                gameName: '星河奇兵',
                currencyName: '晶核',
                configVersion: V2_CONFIG_VERSION,
                stamina: V2_STAMINA_RULES,
                materials: V2_MATERIALS,
                buildings: V2_BUILDINGS,
                staminaPacks: V2_STAMINA_PACKS,
                boosters: V2_BOOSTERS,
            });
        }
        if (action === 'player/state') {
            return ok({ configVersion: V2_CONFIG_VERSION, state: this.formatState(doc, now) });
        }
        if (action === 'player/profile') {
            if (payload.nickName) doc.user.nickName = String(payload.nickName).slice(0, 40);
            if (payload.avatarUrl !== undefined) doc.user.avatarUrl = String(payload.avatarUrl);
            return ok(doc.user);
        }
        if (action === 'battle/start') {
            const lv = Number(payload.levelOrWave);
            const mode = payload.mode === 'endless' ? 'endless' : 'campaign';
            const cost = mode === 'campaign' && lv <= V2_STAMINA_RULES.freeMaxLevel ? 0 : V2_STAMINA_RULES.levelCost;
            this.syncStamina(doc, now);
            if (doc.account.stamina < cost) return fail('INSUFFICIENT_STAMINA', '能量不足');
            doc.account.stamina -= cost;
            const sid = `mock_bs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
            const clearCount = mode === 'campaign' && lv > 0 ? (doc.levels[String(lv)]?.clearCount || 0) : 0;
            doc.sessions[sid] = { mode, levelOrWave: lv, staminaCost: cost, boosterId: payload.boosterId || null, status: 'playing' };
            return ok({ sessionId: sid, mode, sceneId: lv > 0 ? getSceneForLevel(lv).id : 'star_mine', levelOrWave: lv, staminaCost: cost, boosterId: payload.boosterId || null, remainingStamina: doc.account.stamina, clearCount, seedOffset: clearCount, replayed: false });
        }
        if (action === 'battle/finish') {
            const ses = doc.sessions[payload.sessionId];
            if (!ses || ses.status !== 'playing') return fail('SESSION_ALREADY_SETTLED', '会话已结算');
            ses.status = payload.result === 'failed' ? 'failed' : 'won';
            if (ses.status === 'failed') {
                const refund = ses.staminaCost > 0 ? Math.min(ses.staminaCost, V2_STAMINA_RULES.failRefund) : 0;
                doc.account.stamina += refund;
                return ok({ result: 'failed', staminaRefunded: refund, currentStamina: doc.account.stamina, coresAwarded: 0, firstClearBonus: 0, materialsDropped: [], pityUpdates: [], claimableMissions: [] });
            }
            if (ses.mode === 'campaign' && ses.levelOrWave === 0) {
                doc.account.tutorialCompleted = true;
                doc.account.cores += 30;
                return ok({ result: 'won', isTutorial: true, coresAwarded: 30, firstClearBonus: 0, performanceBonus: 0, starsEarned: 3, materialsDropped: [], pityUpdates: [], claimableMissions: [] });
            }
            const stars = Math.max(1, Math.min(3, Number(payload.stars) || 3));
            let coresAwarded = 40;
            let firstClearBonus = 0;
            const materialsDropped: any[] = [];
            const pityUpdates: any[] = [];
            if (ses.mode === 'campaign') {
                const sc = getSceneForLevel(ses.levelOrWave);
                const k = String(ses.levelOrWave);
                const rec = doc.levels[k] || { bestStars: 0, clearCount: 0, firstClearedAt: null, adUnlocked: false };
                const isFirst = !rec.firstClearedAt;
                doc.account.totalStars += Math.max(0, stars - rec.bestStars);
                rec.bestStars = Math.max(rec.bestStars, stars);
                rec.clearCount += 1;
                if (isFirst) rec.firstClearedAt = now.toISOString();
                doc.levels[k] = rec;
                if (ses.levelOrWave > doc.account.maxClearedLevel) doc.account.maxClearedLevel = ses.levelOrWave;
                if (ses.levelOrWave >= doc.account.currentLevel) doc.account.currentLevel = Math.min(TOTAL_CAMPAIGN_LEVELS, ses.levelOrWave + 1);
                firstClearBonus = isFirst ? 45 + sc.index * 15 : 0;
                coresAwarded = 28 + sc.index * 10 + firstClearBonus + (payload.usedRevive ? 0 : 12);
                for (const mat of getLevelDropMaterials(ses.levelOrWave)) {
                    const pk = `${ses.levelOrWave}:${mat.id}`;
                    const miss = doc.dropPities[pk] || 0;
                    const chance = mat.pityCurve[Math.min(miss, mat.pityCurve.length - 1)];
                    if (Math.random() < chance) {
                        const ik = `material:${mat.id}`;
                        doc.inventory[ik] = (doc.inventory[ik] || 0) + 1;
                        doc.dropPities[pk] = 0;
                        materialsDropped.push({ materialId: mat.id, name: mat.name, quantity: 1 });
                        pityUpdates.push({ materialId: mat.id, name: mat.name, missCount: 0, nextChance: mat.pityCurve[0], guaranteedIn: mat.pityCurve.length });
                    } else {
                        const nm = miss + 1;
                        doc.dropPities[pk] = nm;
                        pityUpdates.push({ materialId: mat.id, name: mat.name, missCount: nm, nextChance: mat.pityCurve[Math.min(nm, mat.pityCurve.length - 1)], guaranteedIn: Math.max(1, mat.pityCurve.length - nm) });
                    }
                }
            } else {
                if (ses.levelOrWave > doc.account.endlessBestWave) doc.account.endlessBestWave = ses.levelOrWave;
                doc.account.endlessCurrentWave = Math.max(doc.account.endlessCurrentWave, ses.levelOrWave + 1);
                coresAwarded = 70;
            }
            doc.account.cores += coresAwarded;
            return ok({ result: 'won', isFirstClear: firstClearBonus > 0, starsEarned: stars, coresAwarded, firstClearBonus, performanceBonus: 12, materialsDropped, pityUpdates, claimableMissions: [] });
        }
        if (action === 'base/building/upgrade') {
            const cfg = V2_BUILDINGS.find((b) => b.id === payload.buildingId);
            if (!cfg) return fail('BUILDING_NOT_AVAILABLE', '建筑不存在');
            const st = doc.buildings[cfg.id];
            const nextLv = st.level + 1;
            const nextCfg = cfg.levels.find((l) => l.level === nextLv);
            if (!nextCfg) return fail('MAX_LEVEL_REACHED', '已满级');
            if (doc.account.cores < nextCfg.upgradeCores) return fail('INSUFFICIENT_CORES', '晶核不足');
            for (const m of nextCfg.upgradeMaterials) {
                if ((doc.inventory[`${m.itemType}:${m.itemId}`] || 0) < m.quantity) return fail('INSUFFICIENT_ITEM', '材料不足');
            }
            doc.account.cores -= nextCfg.upgradeCores;
            for (const m of nextCfg.upgradeMaterials) doc.inventory[`${m.itemType}:${m.itemId}`] -= m.quantity;
            st.level = nextLv;
            st.status = 'idle';
            if (cfg.id === 'energy_core' && nextCfg.staminaMax) doc.account.staminaMax = nextCfg.staminaMax;
            return ok({ buildingId: cfg.id, level: nextLv });
        }
        if (action === 'base/building/claim') {
            const st = doc.buildings.energy_core;
            st.prodLastClaimAt = now.toISOString();
            doc.account.cores += 15;
            return ok({ buildingId: 'energy_core', claimedCores: 15, claimedStaminaPacks: 0 });
        }
        if (action === 'mission/track') {
            doc.account.trackedMissionId = payload.missionId || null;
            return ok({ trackedMissionId: doc.account.trackedMissionId });
        }
        if (action === 'mission/claim') {
            const k = `${payload.periodKey || 'permanent'}::${payload.missionId}`;
            const m = doc.missions[k];
            if (!m || m.status !== 'claimable') return fail('MISSION_NOT_COMPLETE', '任务未完成');
            m.status = 'claimed';
            doc.account.cores += 100;
            return ok({ missionId: payload.missionId, coresReward: 100 });
        }
        if (action === 'item/use') {
            const pack = V2_STAMINA_PACKS[payload.itemId as StaminaPackId];
            if (!pack) return fail('INVALID_ITEM', '无效道具');
            const ik = `stamina_pack:${payload.itemId}`;
            if ((doc.inventory[ik] || 0) < (payload.quantity || 1)) return fail('INSUFFICIENT_ITEM', '库存不足');
            doc.inventory[ik] -= (payload.quantity || 1);
            const gain = pack.staminaAmount * (payload.quantity || 1);
            doc.account.stamina += gain;
            return ok({ itemId: payload.itemId, staminaGained: gain, remainingQuantity: doc.inventory[ik], currentStamina: doc.account.stamina });
        }
        if (action === 'ad/reward') {
            const rule = AD_QUOTAS[payload.adScene];
            if (!rule) return fail('VALIDATION_ERROR', '无效广告位');
            const dk = dayKey(now);
            const qKey = `${payload.adScene}:${dk}`;
            doc.adQuotas = doc.adQuotas || {};
            const log = doc.adQuotas[qKey];
            if (log && log.usedCount >= rule.dailyLimit) {
                return fail('AD_DAILY_LIMIT', '今日该广告次数已达上限，请明天再来');
            }
            if (log && rule.cooldownSeconds > 0) {
                const elapsed = (now.getTime() - Date.parse(log.lastUsedAt)) / 1000;
                if (elapsed < rule.cooldownSeconds) {
                    return fail('AD_COOLDOWN', `冷却中，请 ${Math.ceil(rule.cooldownSeconds - elapsed)} 秒后再试`);
                }
            }
            let grant: any = { ok: true };
            if (payload.adScene === 'stamina_refill') {
                const gain = rule.staminaAmount || 15;
                doc.account.stamina += gain;
                grant = { staminaGained: gain, currentStamina: doc.account.stamina };
            } else if (rule.propId) {
                const ik = `prop:${rule.propId}`;
                if (payload.consumeImmediately) {
                    grant = { propId: rule.propId, consumedImmediately: true, quantity: doc.inventory[ik] || 0 };
                } else {
                    doc.inventory[ik] = (doc.inventory[ik] || 0) + 1;
                    grant = { propId: rule.propId, quantity: doc.inventory[ik] };
                }
            } else if (payload.adScene === 'unlock_scene' && payload.targetSceneId && getSceneById(payload.targetSceneId)) {
                doc.sceneUnlocks[payload.targetSceneId] = { unlockMethod: 'ad', unlockedAt: now.toISOString() };
                grant = { unlockedSceneId: payload.targetSceneId, permanent: true };
            } else if (payload.adScene === 'unlock_level' && payload.targetLevel) {
                const k = String(payload.targetLevel);
                doc.levels[k] = doc.levels[k] || { bestStars: 0, clearCount: 0, firstClearedAt: null, adUnlocked: false };
                doc.levels[k].adUnlocked = true;
                grant = { unlockedLevel: payload.targetLevel, permanent: true };
            }
            doc.adQuotas[qKey] = {
                adScene: payload.adScene,
                dayKey: dk,
                usedCount: (log ? log.usedCount : 0) + 1,
                lastUsedAt: now.toISOString(),
            };
            return ok({ adScene: payload.adScene, usedCount: doc.adQuotas[qKey].usedCount, dailyLimit: rule.dailyLimit, grant });
        }
        return fail('UNKNOWN_ACTION', `预览模式暂未模拟动作: ${action}`);
    }
}

export const LocalCloudMock = new LocalCloudMockImpl();
