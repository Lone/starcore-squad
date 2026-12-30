/**
 * 星域全通引导判定（零引擎依赖纯函数，配套单测 tests/scene-guide-helper.test.mjs）。
 *
 * 触发口径：战役关卡通关且「本星域 20 关严格全通」时，在通关弹窗引导前往星图。
 * 全部输入本地可算，零新增网络请求；本局首通由调用方按
 * `count = getSceneClearedCount(sceneId) + (isLevelCleared(level) ? 0 : 1)` 推算。
 */

export type SceneGuideKind = 'none' | 'next_unlocked';

export interface SceneGuideInput {
    mode: 'campaign' | 'endless';
    level: number;
    isTutorial: boolean;
    /** 本星域已通关数（含本局首通推算） */
    sceneClearedCount: number;
    /** 每星域关卡数（20） */
    levelsPerScene: number;
    hasNextScene: boolean;
    nextSceneId: string | null;
    nextSceneName: string;
    nextSceneUnlocked: boolean;
}

export interface SceneGuideDecision {
    kind: SceneGuideKind;
    nextSceneId: string | null;
    /** 引导条单行文案（<= 30 字） */
    bannerText: string;
    buttonText: string;
    toastText: string;
}

const NONE: SceneGuideDecision = {
    kind: 'none',
    nextSceneId: null,
    bannerText: '',
    buttonText: '',
    toastText: '',
};

export function resolveSceneCompleteGuide(input: SceneGuideInput): SceneGuideDecision {
    // 1) 非战役 / 教学关不引导
    if (input.mode !== 'campaign' || input.isTutorial) return NONE;
    // 2) 严格全通：用通关数判定，避免跳关刷星误判（level % 20 === 0 不可靠）
    if (input.sceneClearedCount < input.levelsPerScene) return NONE;
    // 3) 第 200 关（无下一星域）保留「进入无尽裂隙」出口，不引导
    if (!input.hasNextScene || !input.nextSceneId) return NONE;

    // 4) 全通即引导：下一星域已解锁（阈值 20 后与全通同时刻）
    if (input.nextSceneUnlocked) {
        return {
            kind: 'next_unlocked',
            nextSceneId: input.nextSceneId,
            bannerText: `【${input.nextSceneName}】已解锁，前往星图继续远征`,
            buttonText: '前往星域',
            toastText: `新星域【${input.nextSceneName}】已解锁`,
        };
    }

    // 5) 兜底：服务端回包前的极短窗口或数据不一致，仍出引导但不做「假装解锁」视觉
    return {
        kind: 'next_unlocked',
        nextSceneId: input.nextSceneId,
        bannerText: `【${input.nextSceneName}】解锁条件已达成，前往星图查看`,
        buttonText: '前往星域',
        toastText: `前往星图查看【${input.nextSceneName}】`,
    };
}

/** 星图解锁动画等待权威回包的最长时长（秒），超时按兜底分支播冷蓝引导脉冲 */
export const UNLOCK_FX_WAIT_TIMEOUT = 2.5;

export type UnlockFxWaitAction = 'keep' | 'play' | 'fallback' | 'cancel';

export interface UnlockFxWaitInput {
    /** 权威判定：目标星域是否已解锁 */
    unlocked: boolean;
    /** 已等待秒数 */
    elapsed: number;
    /** 等待发起时的令牌 */
    token: number;
    /** 当前令牌（切页 / 重建星图 / 玩家点击星图会自增，使旧等待失效） */
    currentToken: number;
    /** 当前是否仍在星图页 */
    onStarMap: boolean;
    timeout?: number;
}

/**
 * 星图解锁动画的等待决策（零引擎依赖纯函数，配套单测 tests/scene-guide-helper.test.mjs）。
 * 首通全通瞬间服务端未回包时先聚焦滚动，等权威确认解锁再播完整三幕，
 * 避免星球点亮 / 铭牌翻转与底部置灰「进入星域」按钮自相矛盾。
 */
export function resolveUnlockFxWait(input: UnlockFxWaitInput): UnlockFxWaitAction {
    if (!input.onStarMap || input.token !== input.currentToken) return 'cancel';
    if (input.unlocked) return 'play';
    const limit = input.timeout ?? UNLOCK_FX_WAIT_TIMEOUT;
    if (input.elapsed >= limit) return 'fallback';
    return 'keep';
}