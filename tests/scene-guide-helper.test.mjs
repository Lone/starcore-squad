import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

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

const { resolveSceneCompleteGuide, resolveUnlockFxWait, UNLOCK_FX_WAIT_TIMEOUT } =
    await import('../assets/scripts/core/SceneGuideHelper.ts');

const base = {
    mode: 'campaign',
    level: 20,
    isTutorial: false,
    sceneClearedCount: 20,
    levelsPerScene: 20,
    hasNextScene: true,
    nextSceneId: 'cyber_city',
    nextSceneName: '星环天区',
    nextSceneUnlocked: true,
};

describe('SceneGuideHelper 星域全通引导判定', () => {
    it('A5：战役第 20 关全通且下一星域已解锁 → 引导条 + 前往星域', () => {
        const d = resolveSceneCompleteGuide(base);
        assert.equal(d.kind, 'next_unlocked');
        assert.equal(d.nextSceneId, 'cyber_city');
        assert.equal(d.buttonText, '前往星域');
        assert.ok(d.bannerText.includes('星环天区'));
        assert.ok(d.bannerText.includes('已解锁'));
        assert.ok([...d.bannerText].length <= 30, '引导条文案不得超过 30 字');
    });

    it('非全通（19/20）不引导，即使恰好打到第 20 关（跳关刷星场景）', () => {
        const d = resolveSceneCompleteGuide({ ...base, sceneClearedCount: 19 });
        assert.equal(d.kind, 'none');
        assert.equal(d.bannerText, '');
    });

    it('无尽模式与教学关不引导', () => {
        assert.equal(resolveSceneCompleteGuide({ ...base, mode: 'endless' }).kind, 'none');
        assert.equal(resolveSceneCompleteGuide({ ...base, isTutorial: true }).kind, 'none');
    });

    it('A8：第 200 关（无下一星域）不引导，保留无尽入口', () => {
        const d = resolveSceneCompleteGuide({
            ...base,
            level: 200,
            hasNextScene: false,
            nextSceneId: null,
            nextSceneName: '',
        });
        assert.equal(d.kind, 'none');
    });

    it('A7：广告提前解锁但本星域未全通 → 不引导（弹窗保持现状）', () => {
        const d = resolveSceneCompleteGuide({
            ...base,
            level: 12,
            sceneClearedCount: 12,
            nextSceneUnlocked: true, // 广告已解锁下一星域
        });
        assert.equal(d.kind, 'none');
    });

    it('兜底：全通但服务端尚未回包（nextSceneUnlocked=false）仍引导，文案不假装已解锁', () => {
        const d = resolveSceneCompleteGuide({ ...base, nextSceneUnlocked: false });
        assert.equal(d.kind, 'next_unlocked');
        assert.equal(d.nextSceneId, 'cyber_city');
        assert.ok(d.bannerText.includes('解锁条件已达成'));
        assert.equal(d.bannerText.includes('已解锁，'), false);
    });

    it('全通判定用通关数而非关卡号：第 40 关全通同样触发', () => {
        const d = resolveSceneCompleteGuide({
            ...base,
            level: 40,
            nextSceneId: 'deep_lab',
            nextSceneName: '深空实验室',
        });
        assert.equal(d.kind, 'next_unlocked');
        assert.equal(d.nextSceneId, 'deep_lab');
    });

    it('通关数超过 20（防御越界）仍按全通处理', () => {
        const d = resolveSceneCompleteGuide({ ...base, sceneClearedCount: 21 });
        assert.equal(d.kind, 'next_unlocked');
    });
});

const waitBase = {
    unlocked: false,
    elapsed: 0,
    token: 1,
    currentToken: 1,
    onStarMap: true,
};

describe('星图解锁动画等待权威回包决策', () => {
    it('首通瞬间未解锁 → 继续等待，不提前点亮星球', () => {
        assert.equal(resolveUnlockFxWait(waitBase), 'keep');
        assert.equal(resolveUnlockFxWait({ ...waitBase, elapsed: 1.2 }), 'keep');
        assert.equal(resolveUnlockFxWait({ ...waitBase, elapsed: 2.49 }), 'keep');
    });

    it('权威回包确认解锁 → 立即播完整三幕', () => {
        assert.equal(resolveUnlockFxWait({ ...waitBase, unlocked: true, elapsed: 0.3 }), 'play');
        // 即使已超时，只要确认解锁仍走完整三幕而非兜底
        assert.equal(resolveUnlockFxWait({ ...waitBase, unlocked: true, elapsed: 9 }), 'play');
    });

    it('超时仍未解锁 → 兜底冷蓝脉冲，不假装解锁', () => {
        assert.equal(UNLOCK_FX_WAIT_TIMEOUT, 2.5);
        assert.equal(resolveUnlockFxWait({ ...waitBase, elapsed: UNLOCK_FX_WAIT_TIMEOUT }), 'fallback');
        assert.equal(resolveUnlockFxWait({ ...waitBase, elapsed: 10 }), 'fallback');
    });

    it('离开星图页 → 取消等待，不延后补播', () => {
        assert.equal(resolveUnlockFxWait({ ...waitBase, onStarMap: false }), 'cancel');
        assert.equal(resolveUnlockFxWait({ ...waitBase, onStarMap: false, unlocked: true }), 'cancel');
    });

    it('令牌失效（重建星图 / 玩家点击星图）→ 取消等待', () => {
        assert.equal(resolveUnlockFxWait({ ...waitBase, currentToken: 2 }), 'cancel');
        assert.equal(resolveUnlockFxWait({ ...waitBase, currentToken: 2, unlocked: true }), 'cancel');
        assert.equal(resolveUnlockFxWait({ ...waitBase, currentToken: 2, elapsed: 9 }), 'cancel');
    });

    it('取消优先级高于超时与解锁，避免旧等待污染新星图', () => {
        assert.equal(
            resolveUnlockFxWait({ ...waitBase, onStarMap: false, currentToken: 5, unlocked: true, elapsed: 99 }),
            'cancel'
        );
    });

    it('支持自定义超时阈值', () => {
        assert.equal(resolveUnlockFxWait({ ...waitBase, elapsed: 0.8, timeout: 1 }), 'keep');
        assert.equal(resolveUnlockFxWait({ ...waitBase, elapsed: 1, timeout: 1 }), 'fallback');
    });
});