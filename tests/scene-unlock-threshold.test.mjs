import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks, createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

// Cocos extensionless 相对导入 + 纯类型导出需要轻量适配（与 resource-levels.test.mjs 同范式）
const TYPE_STUBS = {
    'GameTypes.ts': 'SceneId PlayMode PropType SceneDefinition',
    'V2Config.ts': 'AdScene ItemType StaminaPackId BuildingId MaterialDef BuildingLevelDef SceneMilestoneReward MotherMatrixPassives',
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

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { SCENE_UNLOCK_PREV_CLEARED, LEVELS_PER_SCENE, TOTAL_CAMPAIGN_LEVELS } = await import('../assets/scripts/data/GameTypes.ts');
const { STAR_MAP_NODES } = await import('../assets/scripts/data/StarMapConfig.ts');
const { LocalGameEngine } = await import('../assets/scripts/net/LocalGameEngine.ts');
const { LocalSaveStore } = await import('../assets/scripts/net/LocalSaveStore.ts');
const { GameState } = await import('../assets/scripts/core/GameState.ts');
const cloudConfig = require('../build-templates/wechatgame/cloudfunctions/xhqb-api/config.js');

afterEach(() => {
    new LocalSaveStore().clear();
});

function seedCleared(doc, from, to, now) {
    for (let lv = from; lv <= to; lv++) {
        doc.levels[String(lv)] = { bestStars: 3, clearCount: 1, firstClearedAt: now.toISOString(), adUnlocked: false };
    }
}

describe('星域解锁阈值三端一致性（A1）', () => {
    it('客户端 / 单机 / 云端三处常量均为 20，且与每星域关卡数一致', () => {
        assert.equal(SCENE_UNLOCK_PREV_CLEARED, 20);
        assert.equal(cloudConfig.SCENE_UNLOCK_PREV_CLEARED, 20);
        assert.equal(LEVELS_PER_SCENE, 20);

        // LocalGameEngine 内部常量为模块私有，直接核对源码字面量，防止三端漂移
        const src = readFileSync(path.join(rootDir, 'assets/scripts/net/LocalGameEngine.ts'), 'utf8');
        const m = src.match(/const SCENE_UNLOCK_PREV_CLEARED = (\d+);/);
        assert.ok(m, 'LocalGameEngine.ts 必须声明 SCENE_UNLOCK_PREV_CLEARED');
        assert.equal(Number(m[1]), 20);

        // 星图节点配置全部引用常量，自动跟随
        for (const node of STAR_MAP_NODES) {
            if (node.unlockPrevSceneId) {
                assert.equal(node.unlockPrevClearedCount, 20, `${node.sceneId} 解锁阈值应为 20`);
            }
        }
    });
});

describe('单机引擎 19/20 关边界（A2）', () => {
    it('前序通 19 关下一星域仍锁；通满 20 关立即解锁；广告 unlock_scene 例外通道不受阈值限制', async () => {
        const now = new Date('2026-12-30T04:00:00.000Z');
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => now, rngFn: () => 0.99 });
        await engine.dispatch('player/state');

        // 19 关：cyber_city 仍锁定，第 21 关不可进
        seedCleared(engine.doc, 1, 19, now);
        const st19 = await engine.dispatch('player/state');
        assert.equal(st19.data.state.unlockedScenes.includes('cyber_city'), false);
        const s21a = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 21, requestId: 'th_s21_19' });
        assert.equal(s21a.ok, false);
        assert.equal(s21a.code, 'LEVEL_LOCKED');

        // 第 20 关：全通后立即解锁（无需额外请求）
        seedCleared(engine.doc, 20, 20, now);
        const st20 = await engine.dispatch('player/state');
        assert.equal(st20.data.state.unlockedScenes.includes('cyber_city'), true);
        engine.doc.account.stamina = 30;
        const s21b = await engine.dispatch('battle/start', { mode: 'campaign', levelOrWave: 21, requestId: 'th_s21_20' });
        assert.equal(s21b.ok, true);
    });

    it('广告 unlock_scene 可在未全通时永久解锁；unlock_level 对锁定星域仍返回 SCENE_LOCKED', async () => {
        const now = new Date('2026-12-30T04:00:00.000Z');
        const store = new LocalSaveStore();
        store.clear();
        const engine = new LocalGameEngine({ store, nowFn: () => now, rngFn: () => 0.99 });
        await engine.dispatch('player/state');
        seedCleared(engine.doc, 1, 10, now);

        // 未全通：广告跳 unlock 第 25 关被 SCENE_LOCKED 拒
        const adLv = await engine.dispatch('ad/reward', { adScene: 'unlock_level', targetLevel: 25, requestId: 'th_ad25' });
        assert.equal(adLv.ok, false);
        assert.equal(adLv.code, 'SCENE_LOCKED');

        // 广告主动解锁星域：例外通道保留
        const adSc = await engine.dispatch('ad/reward', { adScene: 'unlock_scene', targetSceneId: 'cyber_city', requestId: 'th_adsc' });
        assert.equal(adSc.ok, true);
        const st = await engine.dispatch('player/state');
        assert.equal(st.data.state.unlockedScenes.includes('cyber_city'), true);
        assert.equal(st.data.state.sceneUnlocks.find((u) => u.sceneId === 'cyber_city').unlockMethod, 'ad');
    });
});

describe('云端引擎 19/20 关边界（A2）', () => {
    it('前序通 19 关第 21 关 LEVEL_LOCKED；通满 20 关立即解锁', async () => {
        const { dispatch } = require('../build-templates/wechatgame/cloudfunctions/xhqb-api/engine.js');
        const players = new Map();
        const sessions = new Map();
        const idemp = new Map();
        const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
        const store = {
            async runTransaction(fn) {
                const tx = {
                    async getPlayer(openid) { return clone(players.get(openid) || null); },
                    async savePlayer(openid, doc) { players.set(openid, clone(doc)); },
                    async getSession(id) { return clone(sessions.get(id) || null); },
                    async findSessionByRequestId(openid, requestId) {
                        for (const s of sessions.values()) if (s.openid === openid && s.requestId === requestId) return clone(s);
                        return null;
                    },
                    async createSession(s) { sessions.set(s._id, clone(s)); },
                    async updateSession(s) { sessions.set(s._id, clone(s)); },
                    async getIdempotency(openid, requestId) { return clone(idemp.get(`${openid}_${requestId}`) || null); },
                    async saveIdempotency(openid, requestId, action, response) { idemp.set(`${openid}_${requestId}`, clone({ action, response })); },
                };
                return fn(tx);
            },
        };
        const now = new Date('2026-12-30T04:00:00.000Z');
        const ctx = () => ({ openid: 'wx_threshold_user', store, nowFn: () => now, rngFn: () => 0.99 });

        await dispatch('player/state', {}, ctx());
        const p = players.get('wx_threshold_user');
        seedCleared(p, 1, 19, now);

        const st19 = await dispatch('player/state', {}, ctx());
        assert.equal(st19.data.state.unlockedScenes.includes('cyber_city'), false);
        await assert.rejects(
            () => dispatch('battle/start', { mode: 'campaign', levelOrWave: 21, requestId: 'cth_s21_19' }, ctx()),
            (err) => err.code === 'LEVEL_LOCKED'
        );

        seedCleared(players.get('wx_threshold_user'), 20, 20, now);
        const st20 = await dispatch('player/state', {}, ctx());
        assert.equal(st20.data.state.unlockedScenes.includes('cyber_city'), true);
        const s21 = await dispatch('battle/start', { mode: 'campaign', levelOrWave: 21, requestId: 'cth_s21_20' }, ctx());
        assert.equal(s21.ok, true);
    });
});

describe('客户端 GameState 判定口径（A2）', () => {
    it('isSceneUnlocked 前序 19 关为 false、20 关为 true；服务端 unlockedScenes 命中优先', () => {
        const gs = new GameState();
        const mkState = (clearedTo, unlockedScenes) => ({
            account: {
                cores: 0, stamina: 30, staminaMax: 30, nextRegenInSeconds: 0,
                currentLevel: clearedTo + 1, maxClearedLevel: clearedTo, totalStars: clearedTo * 3,
                endlessBestWave: 0, endlessCurrentWave: 1, tutorialCompleted: true,
                trackedMissionId: null, endlessUnlocked: false,
            },
            user: { nickName: '测试', avatarUrl: '' },
            levels: Array.from({ length: clearedTo }, (_, i) => ({
                level: i + 1, bestStars: 3, clearCount: 1, adUnlocked: false, firstCleared: true,
            })),
            unlockedScenes,
            inventory: [], buildings: [], missions: [], dropPities: [],
        });

        gs.applyServerState(mkState(19, ['star_mine']));
        assert.equal(gs.isSceneUnlocked('cyber_city'), false);
        assert.equal(gs.getSceneUnlockProgress('cyber_city').required, 20);
        assert.equal(gs.getSceneUnlockProgress('cyber_city').cleared, 19);

        gs.applyServerState(mkState(20, ['star_mine']));
        assert.equal(gs.isSceneUnlocked('cyber_city'), true);

        // 服务端权威命中优先（广告提前解锁场景）
        gs.applyServerState(mkState(5, ['star_mine', 'cyber_city']));
        assert.equal(gs.isSceneUnlocked('cyber_city'), true);
    });
});

describe('首页全通跳转判定（A4 / D5）', () => {
    it('maxClearedLevel >= 200 才跳星图；currentLevel 不参与判定', () => {
        // 与 GameController 首页点击回调内联判定式同口径
        const shouldJumpStarMap = (maxClearedLevel) => maxClearedLevel >= TOTAL_CAMPAIGN_LEVELS;
        assert.equal(shouldJumpStarMap(199), false);
        assert.equal(shouldJumpStarMap(200), true);
        assert.equal(shouldJumpStarMap(201), true); // 防御：越界值也视为全通
        // currentLevel === 200 但未通关（例如停在最后一关未打）不得触发跳转
        const gs = new GameState();
        gs.save.currentLevel = 200;
        gs.save.maxClearedLevel = 199;
        assert.equal(shouldJumpStarMap(gs.save.maxClearedLevel), false);
    });
});