# 通关弹窗与页面回退响应优化技术方案

**版本：V1.0｜状态：已确认并实施，构建与实机联调中｜编写日期：2026-12-29**

---

## 1. 问题现象与根因定位

真机反馈：① 关卡完成后通关弹窗出现很慢；② 对局内点「返回」按钮后有延迟。

逐链路核查 `assets/scripts/game/GameController.ts`、`ApiClient.ts`、`WechatCloudServiceAdapter.ts`、`WechatPlatformAdapter.ts` 后确认：**主因不是 UI 渲染或动画耗时，而是交互结果被串行云端 RPC 阻塞**。

微信小游戏侧每次 `ApiClient` 调用最终落到 `wx.cloud.callFunction('xhqb-api')`（`WechatCloudServiceAdapter.ts:27-36` → `WechatPlatformAdapter.ts:1071-1092`），一次网络 RTT 通常数百毫秒，云函数冷启动可达秒级。当前两处交互都把「等云端结算完成」放在「界面反馈」之前：

| 交互 | 当前链路 | 界面反馈时机 | 预计延迟 |
|---|---|---|---|
| 通关弹窗 | `handlePlayVictory()`（4726）→ `finalize()`（4740）：`await ApiClient.finishBattle`（4744）→ `await GameState.refreshFromServer()`（4756）→ 才 `clearAndShowModal`（4776 / 4844） | 两次云函数**串行全部返回后** | ≈ 2 × 云函数 RTT |
| 对局内「← 返回」 | `PlayBackBtn`（3592）→ 退出确认 → `void settleBattleExitIfNeeded('abandoned').finally(() => this.navigateBack())`（3598）；`settleBattleExitIfNeeded`（3804）内同样串行 `finishBattle` + `refreshFromServer` | 两次云函数**串行全部返回后**才切页 | ≈ 2 × 云函数 RTT |
| 设置页「返回首页」/「重开本关」、失败弹窗「重开本关」 | 5368 / 5404 / 5161，同样是 `.finally(() => navigateHome/startXXX)` | 同上 | ≈ 2 × 云函数 RTT |

**次因（本轮不处理）**：全局各页面 header 的返回按钮是同步 `navigateBack()`，但会 `removeAllChildren + rebuild` 重建星图 / 关卡选择整页 UI；若优化主因后真机仍有百毫秒级卡顿，再单独评估页面节点缓存。

---

## 2. 优化原则

**乐观 UI + 后台串行结算 + 顺序闸门**：

1. 用户点击后立即给出界面反馈，不再等待网络；
2. 服务端权威结算语义完全保留（`battle/finish` 必发、由 `sessionId` 关联、幂等），绝不跳过结算或伪造奖励；
3. 用单槽 Promise 闸门保证「上一局 `battle/finish`」先于「下一局 `battle/start`」到达服务端，防止快连点导致会话未结算、体力扣错；
4. 结算结果返回后**原地回填**界面，不重复弹窗、不重建整页。

---

## 3. 详细设计

### 3.1 新增纯逻辑顺序闸门 `BattleSettleGate`

位置：`assets/scripts/core/BattleSettleGate.ts`（零 `cc` 依赖，与 `NavigationRouter.ts` 同风格，便于 Node 单测）。

```ts
export class BattleSettleGate {
    private pending: Promise<void> | null = null;

    /** 串行排队结算；相同 session 的重复调用由调用方幂等标记拦截 */
    public enqueue(task: () => Promise<void>): Promise<void> {
        const prev = this.pending;
        const run = (async () => {
            if (prev) await prev.catch(() => {});
            await task();
        })();
        this.pending = run.finally(() => {
            if (this.pending === run) this.pending = null;
        });
        return this.pending;
    }

    /** 供 battle/start 之前等待，确保上一局结算已落地 */
    public waitPending(): Promise<void> {
        return this.pending ? this.pending.catch(() => {}) : Promise.resolve();
    }
}
```

`GameController` 持有 `private settleGate = new BattleSettleGate()`；`requestAndEnterBattle()`（4141）在 `this.battleRequestPending` 守卫之后、`ApiClient.startBattle()` 之前执行 `await this.settleGate.waitPending()`。

### 3.2 通关弹窗：先出后补

`handlePlayVictory()` 改为两段式：

1. **同步段（点击当帧完成，零网络等待）**
   - 保留 `this.session.finished = true`、`clearAnimations()`、`AudioManager.playVictory()`、震动、`stars` 计算；
   - 立即 `clearAndShowModal(...)` 展示通关弹窗：标题、星级、缩略图（战役有掉落分支）、「下一关 / 返回首页 / 分享」等按钮全部使用本地已知数据；
   - 奖励文案区先显示「奖励结算中…」占位（`WinDetail` / `WinEndlessDesc`）；
   - 保存 `this.activeWinPanel` 引用与结算版本号 `this.winSettleToken`，用于异步回填与失效校验。

2. **异步段（经 `settleGate.enqueue` 后台执行）**
   - `finishBattle`（含 `stars`、`usedRevive`、`usedPropCount`、`highEfficiency`）→ 成功后 `void GameState.instance.refreshFromServer().catch(() => {})` 后台刷新（仍保持「先 finish 后 refresh」的数据顺序，但不再被 UI 等待）；
   - 若 `this.activeWinPanel?.isValid` 且 token 未变，则**原地更新** `WinDetail.string` / `WinEndlessDesc.string`，有掉落时按既有布局补充缩略图与掉落标题（推荐保持现有 516/688 两种高度：先按 516 立即弹出，结算返回确有掉落时仅重建弹窗内容区一次，遮罩与按钮不重复弹出；无掉落关卡视觉零变化）；
   - `Platform.rank.syncScore(...)` 仍在结算后执行；
   - `finishBattle` 失败时：**不展示任何确定性奖励数字**，弹 toast「结算同步失败，请稍后刷新」，保留弹窗按钮可点击；用户点击「下一关」时由 `settleGate` 保证顺序、服务端 `battle/start` 权威校验。

> 教学关分支（`ses.isTutorial`）：`completeTutorial()` 与回首页也移到同步段，云结算后台执行，避免教学结束卡住。

### 3.3 回退 / 重开：立即切页，结算后台跑

| 调用点 | 现状 | 优化后 |
|---|---|---|
| `PlayBackBtn` 确认回调（3598） | `void settleBattleExitIfNeeded().finally(() => this.navigateBack())` | `this.navigateBack(); void this.settleBattleExitIfNeeded('abandoned');` |
| 设置页「返回首页」（5368） | `.finally(() => this.navigateHome())` | `this.navigateHome(); void this.settleBattleExitIfNeeded('abandoned');` |
| 设置页「重开本关」（5404） | `.finally(() => startXXX())` | `void this.settleBattleExitIfNeeded('abandoned');` 后直接 `startXXX()`；`requestAndEnterBattle` 通过 `settleGate.waitPending()` 保证顺序 |
| 失败弹窗「重开本关」（5161） | `.finally(() => startXXX())` | 同上 |

`settleBattleExitIfNeeded` 内部改造：

- `ses.finished = true` 幂等守卫保留，防止连点重复结算；
- 通过 `settleGate.enqueue` 串行执行 `ApiClient.finishBattle({ sessionId, result })`；
- **去掉内部 `await GameState.instance.refreshFromServer()`**，改为 `void GameState.instance.refreshFromServer().catch(() => {})` 后台刷新（回退后目标页在 `renderCurrentRoute` 时读取当前本地状态，结算完成后由后台刷新同步，不阻断切页）；
- 异常吞掉并 toast 轻提示，不阻断退出。

---

## 4. 影响面清单

| 文件 | 改动 | 说明 |
|---|---|---|
| `assets/scripts/core/BattleSettleGate.ts` | **新增** | 纯逻辑结算顺序闸门，零引擎依赖 |
| `assets/scripts/game/GameController.ts` | **改** | `handlePlayVictory` 两段式、`settleBattleExitIfNeeded` 后台化、4 处调用点、`requestAndEnterBattle` 接入闸门 |
| `tests/battle-settle-gate.test.mjs` | **新增** | 覆盖串行顺序、并发去重、失败不阻塞后续、等待语义 |
| `docs/ui-responsive-settle-tech-design.md` | **新增** | 本文档 |
| `docs/platform-middleware-architecture.md` | **同步索引** | 追加结算响应优化的文档指针 |

**不改**：云函数 `xhqb-api`、`ApiClient` 契约、寻路 / 队列 / 关卡数据 / 图底色板、界面贴图与布局常量、`settings/.mcp-port.json`。

---

## 5. 风险与规避

| 风险 | 规避方式 |
|---|---|
| 玩家在结算返回前点「下一关」，导致 `battle/start` 早于 `battle/finish` | `BattleSettleGate.waitPending()` 在 `startBattle` 前 await 上一局结算，保证服务端顺序 |
| 弹窗异步回填时节点已销毁（用户先点了返回首页） | `activeWinPanel?.isValid` + `winSettleToken` 双重校验，失效即跳过回填 |
| 结算失败却显示奖励数字造成误导 | 占位期间只显示「奖励结算中…」，失败仅 toast，不填确定性数值 |
| 后台 `refreshFromServer` 与后续 `startBattle` 返回的状态互相覆盖 | `refreshFromServer` 仅 `applyServerState`，`startBattle` 后也有自身刷新；服务端状态为权威，最终一致 |
| 回退后目标页短暂显示旧进度（体力/晶核） | 后台 `refreshFromServer` 完成后调用已存在的 `onStateChanged` 钩子刷新 HUD；对局结算本身由服务端落库，不影响数据正确性 |

---

## 6. 客观验收清单

1. 通关瞬间（本地一帧内，不等网络）弹出通关弹窗，标题 / 星级 / 缩略图 / 按钮完整，奖励区显示「奖励结算中…」。
2. `finishBattle` 返回后奖励区原地更新为实际晶核、首通、掉落与探测度文案，弹窗不重复弹出、不闪退。
3. `finishBattle` 失败时弹窗保持可用、toast 提示、奖励区不出现假数值。
4. 对局内点「← 返回」→ 确认退出后立即切回上一页（无网络等待）；服务端 `session` 最终为 `abandoned`。
5. 快速连续「退出 → 开新关」「失败 → 重开」：`battle/finish` 先于下一次 `battle/start` 到达服务端，无「会话未结算」报错、无重复扣体力。
6. `node --test tests/*.test.mjs` 全通过；Cocos 构建 `success` 且编辑器 0 error；微信开发者工具模拟器控制台 0 error。

---

**一道红线**：保留服务端权威结算与幂等语义，只把「等待网络」从用户交互关键路径上移走，不改变任何玩法数值、关卡生成、图底色板与奖励公式。

**收尾口径：上线前以微信官方文档最新要求为准核对类目、资质与包体限制。**
