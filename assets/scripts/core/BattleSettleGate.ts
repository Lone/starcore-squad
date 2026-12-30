/**
 * 对局结算顺序闸门（纯逻辑，零引擎依赖，便于 Node 单测）
 *
 * 治理原则：
 * 1. UI 交互（通关弹窗、退出回退、重开本关）不再等待云端结算，结算在后台串行执行；
 * 2. 上一局 battle/finish 必须先于下一局 battle/start 落地，避免会话未结算、体力扣错；
 * 3. 单次结算失败不阻塞后续结算与开局，业务侧通过 sessionId 保证幂等。
 */
export class BattleSettleGate {
    private pending: Promise<void> | null = null;

    /** 串行排队执行结算任务；返回的 Promise 会透传该次任务的异常 */
    public enqueue(task: () => Promise<void>): Promise<void> {
        const prev = this.pending;
        const run = (async () => {
            if (prev) await prev.catch(() => {});
            await task();
        })();
        this.pending = run;
        return run.finally(() => {
            if (this.pending === run) this.pending = null;
        });
    }

    /** 供 battle/start 之前等待，确保当前在途结算已落地 */
    public waitPending(): Promise<void> {
        return this.pending ? this.pending.catch(() => {}) : Promise.resolve();
    }

    public get hasPending(): boolean {
        return this.pending !== null;
    }
}
