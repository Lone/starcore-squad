# 星域全通解锁 + 通关引导与星图解锁动画技术方案

**版本：V2.4｜状态：已实施并完成实机联调取证（单测 71/71 + 云函数 5/5、Cocos 构建 success 0 error、模拟器运行期 0 error）；云函数部署待开发者工具内确认｜编写日期：2026-12-30**

> V1.0 曾建议「本轮不改解锁阈值」，用户已明确选择**一起改成 20 关（全通才解锁，广告主动解锁除外）**，本版据此重写影响面。
> V2.1：用户确认**游戏尚未发布、不考虑存量用户**，删除 grandfather 迁移；补充「200 关全通后首页开始闯关去向」分析（§3.9）。
> V2.2：用户拍板 §3.9 = **只改跳转路径**（全通后主按钮点击跳星图），按钮样式/文字/体力角标/进度胶囊一律不动（胶囊本就任务优先、无任务才显示关卡进度）；取消 HomeEntryHelper 与遮罩标签设计。
> V2.4：联调期新增 **D6「等结算回包再播动画」**（§3.7.1）；修正引导条布局重叠、弹跳缩放累乘、切页清理时序三处实机缺陷（§3.4/§3.7）；补充路由栈与两分支行为实测结论（§6.1）。

---

## 1. 需求与现状核查

### 1.1 确认后的需求

1. **星域解锁规则改为「前一星域 20 关全通」**，看激励视频主动永久解锁的路径保持不变（例外通道）。
2. 一个星域关卡全部完成时，在**通关弹窗**里引导到**星域页面**，并在星图**展示解锁星域动画**。
3. **失败弹窗补「返回首页」**（本轮一并做）。

### 1.2 现状事实（已逐处核对代码）

| 项 | 现状 | 位置 |
|---|---|---|
| 星域结构 | 10 星域 × 20 关 = 200 关 | `data/GameTypes.ts:140-150` |
| 解锁阈值 | `SCENE_UNLOCK_PREV_CLEARED = 15`，**三处各自硬编码** | `data/GameTypes.ts:142`、`net/LocalGameEngine.ts:60`、`cloudfunctions/xhqb-api/config.js:9` |
| 客户端判定 | `isSceneUnlocked()` = 服务端 `unlockedScenes` 命中 **或** 前序星域通关数 ≥ 阈值 | `core/GameState.ts:490-516` |
| 服务端判定 | `isSceneUnlocked(doc,id)` = `doc.sceneUnlocks[id]` 存在 **或** 前序通关数 ≥ 阈值；`battle/finish` **不写** `sceneUnlocks`，只有 `ad/reward(unlock_scene)` 写 `unlockMethod:'ad'` | `engine.js:571-577、2019-2022` |
| 单机判定 | 同服务端口径 | `LocalGameEngine.ts:560-566` |
| 通关弹窗 | 已两段式（同步弹窗 + 后台结算回填）；主按钮恒为「第 N+1 关」，200 关为「进入无尽裂隙」 | `GameController.ts:6038-6224` |
| 失败弹窗 | 只有「复活 / 分享求助 / 重开本关」，**无返回首页** | `GameController.ts:6436-6545` |
| 星图 | 未解锁星球降暗 + 锁铭牌「X 通 15 关解锁」+「进入星域」置灰（点击弹广告解锁弹窗）；已解锁有呼吸暖光与斜向流光 | `GameController.ts:2780-3437、7811-7874` |
| 既有动画能力 | 星球浮动 / 景深焦点缩放 / 选中光环 + 轨道环旋转 / 航道流光 + 中点涟漪 / 缩略图 back-ease 弹跳 | `GameController.ts:8020-8098` |
| 路由 | `starmap` 支持 `focusSceneId`；`replace` 只换栈顶，返回精准回到进局前页面 | `core/NavigationRouter.ts:76-111` |
| 无尽解锁 | `ENDLESS_UNLOCK_LEVEL = 20`（首星域全通），**与新阈值天然对齐** | `GameTypes.ts:143` |

### 1.3 改成 20 关的影响评估（回答「影响大吗」）

**结论：游戏尚未发布、无存量用户，改动量小（3 个常量 + 文案自动跟随），无需任何数据迁移。**

| # | 影响 | 程度 | 处理 |
|---|---|---|---|
| 1 | ~~存量玩家回退~~ | — | **已取消**：未发布无存量用户，不做 grandfather 迁移，`engine.js` 零改动 |
| 2 | **广告解锁关卡前置校验**：`ad/reward(unlock_level)` 要求目标关所在星域已解锁（`SCENE_LOCKED`）。阈值提高后，玩家想广告跳unlock 第 25 关必须先全通首星域 | 中 | 保持现有校验不变（符合「全通才解锁」语义）；云端测试第 9 步 `targetLevel:25 → SCENE_LOCKED` 断言仍成立 |
| 3 | **每日任务 / 每日宝箱 / 太空事件分层**：均按 `isSceneUnlocked` 过滤（`requiredSceneId`、`maxSceneIdx`、`unlockedSceneList`）。阈值提高后中期玩家可见任务与宝箱档位下降 | 中 | 属规则收紧的预期结果，不额外补偿 |
| 4 | **材料掉落关可达性**：精良/稀有掉落关分布在 15/25/35/45/50… 跨星域。第 25/35/45 关需前序全通才可达，中期材料获取节奏变慢 | 中 | 不改掉落表（避免牵动材料经济）；合成与无尽通道仍可补齐，观察后再调 |
| 5 | **文案与文档口径**：星图铭牌「X 通 15 关解锁」、广告解锁弹窗「通关 X 15 关」、`docs/standalone-mode-design.md` 等 | 低 | 全部改为读常量渲染，文档同步 |
| 6 | **客户端/云端/单机三处常量必须同值**，否则本地预判与服务端权威不一致（本地显示已解锁、进关被 `LEVEL_LOCKED` 拒） | **高** | 三处同步改 20，并新增跨端一致性单测断言三者相等 |

**不改的东西**：`battle/finish` 与 `ad/reward` 接口契约、寻路与队列容量、晶核色板、关卡生成、掉落表、无尽解锁阈值。

---

## 2. 目标与验收项（客观可验）

| 编号 | 验收项 | 判定方式 |
|---|---|---|
| A1 | 客户端 / 云端 / 单机三处解锁阈值均为 20，且跨端一致性断言通过 | 单测 |
| A2 | 前序星域通 19 关时下一星域仍锁定；通满 20 关后立即解锁（无需额外请求） | 单测（三端各一组） |
| A3 | 广告 `unlock_scene` 仍可在全通前永久解锁；`unlock_level` 对锁定星域仍返回 `SCENE_LOCKED` | 云端单测 |
| A4 | 200 关全通后：首页主按钮**点击跳星图聚焦创世奇点**，按钮皮肤/文字/体力角标/进度胶囊与现状完全一致；未全通时点击仍进 `currentLevel` 关卡；`startCampaignLevel` 其余调用点不受影响 | 单测 + 实机 |
| A5 | 战役关卡通关且本星域 20 关全通时，弹窗出现星域引导条 + 主按钮「前往星域」 | 单测 + 实机第 20/40 关 |
| A6 | 跳星图后聚焦目标星球并播放 2.2s 解锁动画；动画可点击跳过、切页即清理、结束后状态正确 | 实机 |
| A7 | 广告提前解锁导致「本星域未全通但下一星域已解锁」时，弹窗保持现状（不出引导条） | 单测 |
| A8 | 第 200 关全通不出星域引导，保留「进入无尽裂隙」；非全通关卡弹窗与现状一致 | 单测 + 实机 |
| A9 | 失败弹窗新增「返回首页」，点击立即切页、结算后台跑（不阻塞） | 实机 + 代码核查 |
| A10 | 弹窗两段式回填与 `winSettleToken`/`activeWinPanel` 校验不被破坏 | 单测 + 实机 |
| A11 | 全量单测通过（在途 material 哈希失败单独标注）、Cocos 构建 `success` 且 0 error、微信模拟器运行期 0 error | 项目标准闭环 |

---

## 3. 方案设计

### 3.1 解锁阈值统一为 20（三处同步）

| 文件 | 改动 |
|---|---|
| `assets/scripts/data/GameTypes.ts:142` | `SCENE_UNLOCK_PREV_CLEARED = 20`，注释改为「前一星域全部 20 关通关才解锁下一星域（广告主动解锁除外）」 |
| `assets/scripts/net/LocalGameEngine.ts:60` | 同值 20 |
| `build-templates/wechatgame/cloudfunctions/xhqb-api/config.js:9` | 同值 20 |

`StarMapConfig.ts` 各节点 `unlockPrevClearedCount` 已引用常量，自动跟随；星图铭牌与广告解锁弹窗文案均取 `prog.required`，自动显示 20，无需逐处改字符串。

### 3.2 存量迁移：不做（V2.1 已取消）

游戏尚未发布，无存量用户，**不需要 grandfather 迁移**：`engine.js` / `LocalGameEngine.ts` 的 `ensurePlayerDoc` 不新增任何迁移代码，`unlockMethod` 不新增 `progress_legacy` 枚举，`player/state` 结构零变化。阈值常量三处同改即可（§3.1）。

### 3.3 触发判定：新增零引擎依赖纯函数 helper

新建 `assets/scripts/core/SceneGuideHelper.ts`（与 `GameplayHudHelper.ts` 同范式）：

```ts
export type SceneGuideKind = 'none' | 'next_unlocked';

export interface SceneGuideInput {
    mode: 'campaign' | 'endless';
    level: number;
    isTutorial: boolean;
    sceneClearedCount: number;   // 本星域已通关数（含本局首通）
    levelsPerScene: number;      // 20
    hasNextScene: boolean;
    nextSceneId: string | null;
    nextSceneName: string;
    nextSceneUnlocked: boolean;
}

export interface SceneGuideDecision {
    kind: SceneGuideKind;
    nextSceneId: string | null;
    bannerText: string;   // 单行 <= 30 字
    buttonText: string;
    toastText: string;
}

export function resolveSceneCompleteGuide(input: SceneGuideInput): SceneGuideDecision;
```

规则（全部本地可算，零新增请求）：

1. `mode !== 'campaign'` 或 `isTutorial` → `none`；
2. `sceneClearedCount < levelsPerScene` → `none`（**严格全通**，用 `getSceneClearedCount()` 而非 `level % 20 === 0`，避免跳关刷星误判）；
3. `!hasNextScene`（第 200 关）→ `none`；
4. `nextSceneUnlocked` → `next_unlocked`：「【X】已解锁，前往星图继续远征」/ 按钮「前往星域」；
5. `!nextSceneUnlocked`（服务端回包前的极短窗口或数据不一致）→ 仍出引导条，文案「【X】解锁条件已达成，前往星图查看」，按 `next_unlocked` 同样跳转（**不做「假装解锁」的视觉**）。

> **本局通关数口径**：`handlePlayVictory` 时服务端未回包，`getSceneClearedCount()` 不含本局，调用方按 `count = gs.getSceneClearedCount(sceneId) + (gs.isLevelCleared(level) ? 0 : 1)` 计算，第 20 关首通即可立即判定全通，符合「弹窗不等网络」原则。

> 阈值改 20 后，「本星域全通」与「下一星域解锁」成为同一时刻，因此 V1.0 的 `next_locked` 分支收敛为兜底文案，不再需要「还需补通 N 关」引导。

### 3.4 通关弹窗改造（`showVictoryModal` 战役分支）

- 新增引导条 `WinSceneGuideBox`（`496 × 56`，圆角 14，底 `#0B1C42E8`，描边取目标星域 `accentHex`，左 `icon_planet` 22px + 单行 18px 文案），位于星级行下方、奖励详情框上方；
- `panelH` 在现有基础 `+64`（有掉落 `688 → 752`，无掉落 `516 → 580`）；小屏按 `Math.min(panelH, fullHeight - safeTop - safeBot - 24)` 收敛，超限时隐藏分享下划线链接而非压缩主按钮；
- **布局修正（V2.4，实机取证后定稿）**：引导态 `guideShift = 32`，星级行 **上移** `+guideShift`（有掉落 y=264 / 无掉落 y=190），掉落卡片、奖励详情、按钮行、游戏圈链接整体 **下移** `-guideShift`；引导条 y **固定**（有掉落 200 / 无掉落 124），不随 shift 浮动。四组合实测无重叠：有掉落+引导 panelH=752（引导条 [172,228]、掉落卡 [4,160]，间隙 12px）、无掉落+引导 580、无引导 516/688 与现状一致。初版「其余元素统一 +32」曾导致引导条与掉落卡重叠 48px，已废弃；
- 主按钮由「第 N+1 关」改为「前往星域」（`icon:'planet'`，`skin:'btn_primary'`）；次按钮行改为「继续第 N+1 关 / 返回首页」，分享战绩下沉为底部下划线链接（与游戏圈链接同排左右分布），**续打路径不丢失**；
- 第 200 关 `AllClearBtn` 分支完全不动；
- 回填兼容：引导条由同一函数按同一 helper 结果重建，**不依赖 settle 数据**，有掉落重建弹窗后引导条仍在；无掉落分支只改 `WinDetail` 文案；`winSettleToken` / `activeWinPanel` 校验不变。

### 3.5 失败弹窗补「返回首页」

`handlePlayStuck`（`GameController.ts:6436`）次按钮行由「分享求助 / 重开本关」改为三按钮等距排布：

| 按钮 | 宽 × 高 | 位置（分享能力开启时） | 行为 |
|---|---|---|---|
| 分享求助 | 168 × 54 | `(-176, -110)` | 现状不变 |
| 重开本关 | 168 × 54 | `(0, -110)` | 现状不变（能量不足弹补给） |
| **返回首页** | 168 × 54 | `(176, -110)` | `const settle = this.settleBattleExitIfNeeded('failed'); this.navigateHome(); void settle;` |

- 无分享能力时：「重开本关 / 返回首页」两按钮 `(-116, 116)`，宽 210；
- 面板高度 `476 → 490`，游戏圈下划线链接 `y: -182 → -190`，避免与按钮行重叠；
- 复用已落地的「立即切页 + 后台结算 + `settleGate` 顺序闸门」链路，**不新增网络等待**；
- 教学关与无尽模式同样适用（`navigateHome` 内部已处理路由清栈）。

### 3.6 跳转与聚焦

```ts
private gotoStarMapForSceneGuide(sceneId: SceneId): void {
    this.closeModal();
    this.pendingStarMapUnlockFx = { sceneId, startedAt: 0 };
    this.navigateReplace({ page: 'starmap', focusSceneId: sceneId });
}
```

- 用 `navigateReplace`：对局栈顶替换为星图，返回精准回到进局前页面，避免返回又落到已结束对局；
- `rebuildStarMapUI()` 末尾消费 pending：`selectStarMapScene(sceneId)` + `scrollStarMapToScene(sceneId, 0.36)` + 启动动画计时器，消费后立即清空，防止下次进星图重播；
- 动画期间不弹任何模态，不打断惯性滚动与视差。

### 3.7 星图解锁动画（纯 Graphics + 既有节点，零新增素材）

新增 `starMapUnlockFx: { sceneId, t, duration } | null`，在 `update()` 的 `phase === 'starmap'` 分支推进。总时长 **2.2s**，三幕：

| 幕 | 时间 | 表现 | 实现 |
|---|---|---|---|
| ① 航道点亮 | 0 ~ 0.7s | 前一星球 → 目标星球的贝塞尔航道上，跃迁光球沿曲线飞行并拖出渐亮尾迹 | 复用 `starMapRoutesData[i]` 的 `p0/c/p2`，在 `starMapRouteFxGfx` 上按 `t` 插值画光球 + 3 段尾迹 |
| ② 星球觉醒 | 0.5 ~ 1.5s | 星球由降暗恢复全彩、back-ease 弹跳（1.0 → 1.18 → 1.0），外围扩散 2 圈主题色冲击波 | `Sprite.color` 由 `(180,196,222)` 插值到 `Color.WHITE`；复用缩略图弹跳同款 `c1=1.70158` 公式；新增临时 `StarMapUnlockWave` Graphics，半径 `pSize*0.4 → pSize*1.1`、透明度 `220 → 0` |
| ③ 铭牌翻转 | 1.2 ~ 2.2s | 锁图标淡出，铭牌由「X 通 20 关解锁」切换为星数铭牌；顶部浮现「【X】已解锁」浮标，2.0s 后淡出 | 抽出 `buildStarMapBadge(ref, cfg, unlocked)` 复用现有两套绘制分支，只替换 `badgeNode` 子节点，`starMapNodeRefs.badgeNode` 引用与 `update()` 缩放逻辑零改动 |

收尾与健壮性：
- 结束时销毁临时节点、`starMapUnlockFx = null`、调用 `refreshStarMapSelection()` 回到权威状态；
- **可跳过**：动画期间任意点击星图立即跳终态并清理；
- **失效保护**：每帧校验 `starMapNodeRefs` 与 `isValid`；`phase !== 'starmap'` 立即清理；`rebuildStarMapUI` 开头统一重置；
- **切页清理时序修正（V2.4）**：清理逻辑必须放在 `update()` **最开头**（各 phase 提前 return 之前）。初版放在 starmap 分支末尾，`phase === 'home'` 分支提前 return 会跳过清理，导致回首页后等待残留、结算回包后延后补播；实测修正后切页即 `wait=null`、`token+1`、不补播；
- **弹跳缩放修正（V2.4）**：`starMapUnlockFx` 启动时快照 `baseScale = ref.planetNode.scale.x`，帧内 `setScale(baseScale * bounce)` **绝对赋值**。初版逐帧读当前 scale 累乘导致弹跳停在 1.509 不回落；修正后实测 1.07 → 1.255 → 1.07 完整回弹；
- 若目标星域因数据不一致仍锁定：星球**保持降暗**、铭牌保留锁与条件，只播冷蓝引导脉冲并让置灰「进入星域」按钮做一次 0.94 → 1.0 按压提示，引导走既有广告解锁弹窗；**严禁提前点亮星球/翻转铭牌**（曾试做 `awakenVisual` 提前点亮，与底部置灰「进入星域」自相矛盾，已完整回退）；
- 音效复用 `AudioManager.playSfx('prop', 0.8)`（第②幕）与 `playVictory()`（第③幕），**不新增音频资源，首包体积零增长**。

### 3.7.1 等结算回包再播动画（D6，V2.4 新增）

**问题**：首通第 20 关瞬间 `battle/finish` 未回包，`isSceneUnlocked(next)` 仍为 false。若立即播三幕，星球点亮/铭牌翻星数版会与底部置灰「进入星域」按钮自相矛盾（违反 §3.7「不做假装解锁的视觉」）。

**用户拍板**：等结算回包确认解锁后再播完整动画（非乐观更新、非直接兜底）。

**实现**（`SceneGuideHelper.resolveUnlockFxWait` 纯函数 + `GameController` 等待状态机）：

```ts
// SceneGuideHelper.ts（零引擎依赖，配套单测）
export const UNLOCK_FX_WAIT_TIMEOUT = 2.5; // 秒
export type UnlockFxWaitAction = 'keep' | 'play' | 'fallback' | 'cancel';
export function resolveUnlockFxWait(input: {
    unlocked: boolean; elapsed: number;
    token: number; currentToken: number;
    onStarMap: boolean; timeout?: number;
}): UnlockFxWaitAction;
// 判定顺序：!onStarMap || token 失配 → cancel；unlocked → play；
// elapsed >= timeout → fallback；否则 keep
```

- `rebuildStarMapUI` 消费 pending 时：已解锁 → 直接 `startStarMapUnlockFx`；未解锁 → 先 `selectStarMapScene + scrollStarMapToScene(0.36)` 聚焦滚动，挂 `starMapUnlockFxWait = { sceneId, token: ++waitToken, elapsed: 0 }`；
- `update()` starmap 分支每帧 `stepStarMapUnlockFxWait(dt)`：`play` → `refreshStarMapSelection()` 后播完整三幕；`fallback`（2.5s 超时仍未回包）→ 按 §3.7 兜底分支播冷蓝脉冲（浮标文案「解锁条件已达成」）；`cancel` → 静默清理；
- **token 竞态防护**：切页（update 开头）、`rebuildStarMapUI`、玩家点击星图（`onStarMapUnlockFxSkip`）都会 `waitToken += 1` 使旧等待失效，**绝不延后补播**；等待期间点击星图 = 放弃等待（不跳终态，因为动画尚未开始）。

**四条路径实机取证全部通过**：①回包后三幕完整且 `enterBtnGray=false`；②超时 2.5s（25 帧）走兜底「解锁条件已达成」；③等待中回首页不补播（token+1、fx=false）；④等待中点击星图放弃等待。

### 3.8 明确不做

- 不改 `battle/finish` / `ad/reward` 接口契约、不新增云函数调用；
- 不改材料掉落表、寻路、队列容量、晶核色板、关卡生成、无尽解锁阈值；
- 不做任何存量数据迁移（未发布）；
- 不动在途的母星矩阵 / 星域里程碑代码与配置（`V2Config.ts`、`ServiceContract.ts` 及 `engine.js`/`LocalGameEngine.ts` 中相关段落）。

### 3.9 200 关全通后「开始闯关」去向（已拍板：方案 C「前往星域」）

**现状（已核对代码）**：

| 位置 | 行为 |
|---|---|
| 胜利结算推进 `currentLevel`（云端 `engine.js` / 单机 `LocalGameEngine.ts:1838-1843`） | `min(200, level+1)`，通完第 200 关后 `currentLevel` 停在 **200** |
| 首页主按钮（`GameController.ts:1270-1273` → `startCampaignLevel:5060-5063`） | 用 `currentLevel` 且 clamp ≤ 200 → **反复重打第 200 关**；重打仍扣能量（首通免费仅限 ≤ `freeMaxLevel`），有重复掉落，但无「下一关」 |
| 顶部进度胶囊（`updateLevelHintPill`） | 恒显示「创世奇点 · 第 200 关」，无全通标识 |
| 第 200 关通关弹窗（`GameController.ts:6196-6200`） | 已有「进入无尽裂隙」主按钮，出口正确 |

**问题**：主循环终点后首页主按钮退化为「重复刷最后一关」，与 200 关通关弹窗的「进入无尽裂隙」出口不一致。

**拍板结论（D5，V2.2 修订）：全通后首页主按钮只改跳转路径 → 星图总览；按钮样式、文字、角标、进度胶囊一律不动。**

实现细节（全部客户端，零服务端改动）：

| 项 | 做法 |
|---|---|
| 判定 | `gs.save.maxClearedLevel >= TOTAL_CAMPAIGN_LEVELS`（权威、幂等）；**不用** `currentLevel === 200`（未通 200 关时也可能等于 200） |
| 主按钮点击 | **仅改首页按钮点击回调这一处**（`GameController.ts:1270-1273`）：全通态走 `showStarMap(getSceneById('genesis_singularity').id)`（聚焦最终星域「创世奇点」），未全通保持 `startCampaignLevel(currentLevel)` 不变。**不改 `startCampaignLevel` 本体**——选关页、失败重开、路由恢复等其余 5 处调用点行为不变 |
| 按钮样式 | **不动**：`home_btn_start.png` 皮肤、烘焙文字「开始闯关」、呼吸金晕、扫光、`HomePlayCostPill` 体力角标全部保持现状（用户明确约束） |
| 进度胶囊 | **不动**：现有逻辑已是「有追踪/可领取任务 → 任务胶囊；无任务 → `updateLevelHintPill` 显示关卡进度」（`refreshHomeHUD:2121-2127`），全通后自然显示「创世奇点 · 第 200 关」，不新增全通文案分支 |
| 次按钮「无尽裂隙」 | 不动（首星域全通即已解锁，全通态必然可用） |

> 重打刷星/材料路径不丢：进度胶囊（无任务时点击进选关页）与底部导航「星域」→ 星图 → 进入星域 → 选关页均可达；第 200 关通关弹窗「进入无尽裂隙」分支不动。
> 判定为单行布尔表达式，直接内联在点击回调与单测断言中，**不再新增 HomeEntryHelper**（V2.1 曾计划，因样式/文案全不动而失去必要）。

---

## 4. 影响面清单

| 文件 | 改动 | 说明 |
|---|---|---|
| `assets/scripts/data/GameTypes.ts` | **改** | 阈值 15 → 20 + 注释 |
| `assets/scripts/net/LocalGameEngine.ts` | **改** | 仅阈值 15 → 20 一处（**避开在途改动段落**） |
| `build-templates/wechatgame/cloudfunctions/xhqb-api/config.js` | **改** | 阈值 15 → 20 |
| `build-templates/wechatgame/cloudfunctions/xhqb-api/engine.js` | **不改** | 无存量迁移（V2.1 取消） |
| `assets/scripts/core/SceneGuideHelper.ts` (+`.meta`) | **新增** | 零引擎依赖判定 + 文案；V2.4 追加 `resolveUnlockFxWait` / `UNLOCK_FX_WAIT_TIMEOUT`（§3.7.1） |
| `assets/scripts/game/GameController.ts` | **改** | 引导条与主按钮、`gotoStarMapForSceneGuide`、pending 消费、`buildStarMapBadge` 抽取、`starMapUnlockFx`（含 `baseScale` 快照）与 `update()` 推进、`starMapUnlockFxWait` 等待状态机与 token 竞态防护、update 开头统一切页清理、失败弹窗返回首页、§3.9 首页主按钮点击回调全通分支（**仅此一处，样式/胶囊不动**） |
| `tests/scene-guide-helper.test.mjs` | **新增** | A5/A7/A8 全分支与边界 + A4 首页全通跳转判定（199/200 边界、`currentLevel` 不参与）+ §3.7.1 等待决策（超时/竞态/提前解锁）；判定式内联于点击回调，无独立 HomeEntryHelper 文件 |
| `tests/scene-unlock-threshold.test.mjs` | **新增** | A1/A2：三端阈值一致性、19/20 关边界（三端各一组） |
| `build-templates/wechatgame/cloudfunctions/xhqb-api/test/engine.test.js` | **不改** | 云端 19/20 边界由 `tests/scene-unlock-threshold.test.mjs` 直接 import `config.js`/`engine.js` 覆盖；现有 `SCENE_LOCKED` 断言保持，5/5 通过 |
| `docs/scene-complete-guide-tech-design.md` | **新增** | 本方案 |
| `docs/gameplay-ui-v2-integration.md` | **改** | 追加「§11 星域全通解锁与引导动画」 |
| `docs/v2-cloudbase-tech-design.md` | **改** | 星域解锁阈值口径 15 → 20（无迁移、无新枚举） |
| `docs/standalone-mode-design.md` | **改** | 「前序星域通 15 关自动解锁」→ 20 关 |
| `docs/ui-responsive-settle-tech-design.md` | **改** | 状态行更新为已实施（失败弹窗返回首页复用其结算闸门链路） |

> **提交隔离（已执行）**：在途母星矩阵改动已整体 `git stash`（`stash@{0}`），本轮 diff 纯净。`settings/.mcp-port.json`、`settings/mcp-server.json`（本地 MCP 状态）与 24 个资源 `.meta` 裁剪抖动（offsetX/trimX 等编辑器重导入产物，非本轮功能改动）**一律不暂存**。历史遗留：48 个已跟踪资源/脚本在 git 中缺 `.meta` 记录（磁盘均已存在），本轮一并补齐入库（含 `net.meta` 目录 meta），消除新克隆后 Cocos 重新生成 uuid 导致引用漂移的风险。

---

## 5. 风险与规避

| 风险 | 影响 | 规避 |
|---|---|---|
| 三端阈值不同步 | 高：本地显示已解锁但进关被 `LEVEL_LOCKED` 拒 | 三处同改 + 跨端一致性单测；构建后 grep 产物确认 |
| 中期材料获取变慢 | 中：第 25/35/45 关需前序全通 | 不改掉落表，合成与无尽通道兜底；上线后看数据再调 |
| 每日任务/宝箱档位下降 | 中：中期玩家奖励感知变弱 | 属规则收紧预期结果，不额外补偿 |
| 全通后首页主按钮语义 | 中：重复刷第 200 关与通关弹窗出口不一致 | §3.9：全通后点击跳星图（样式不动）；重打路径经胶囊/星图/选关页保留 |
| 全通判定误用 currentLevel | 中：未通 200 关时 currentLevel 也可能等于 200，导致提前跳星图 | 统一用 `maxClearedLevel >= TOTAL_CAMPAIGN_LEVELS`；单测覆盖 199/200 边界 |
| 弹窗加高 64px 小屏裁切 | 中 | 按安全区收敛高度，超限隐藏分享链接而非压主按钮 |
| 动画期间快速切页 | 中：临时节点残留 | 每帧 `isValid` + `phase` 变更即清理 + rebuild 开头重置 |
| 本局首通 +1 推算与服务端短暂不一致 | 低 | 引导只依赖本地星数（与选关页同源）；结算失败已有 toast；后台刷新后按权威渲染，动画不重播 |
| 与在途母星矩阵改动混提 | 高：提交污染 | 按 hunk 精确暂存；material 哈希失败在汇报中单独标注为在途问题 |

---

## 6. 验证方式（项目标准闭环）

1. `node --test tests/*.test.mjs` + `node --test build-templates/wechatgame/cloudfunctions/xhqb-api/test/engine.test.js`：新增断言全绿；在途 material 哈希失败单独标注，不掩盖。
2. Cocos：`console_clear` → `refresh-asset` 变更脚本 → `recompile-task 1797926251560` → `query-task` 确认 `state === 'success'` → `console_logs(logType:'error')` 0 命中。
3. 微信开发者工具：`check_wechatide_status --skill-version 0.3.16` 门禁 → `simulator_refresh` → `get_simulator_console --command "grep -i error"` 0 命中 → `simulator_screenshot` 取证第 20 关弹窗、星图动画三幕、失败弹窗返回首页。
4. 云函数部署：`wechatide cloud_fn_deploy`（返回 `pending + taskId` 时提醒用户在开发者工具内手动确认，**严禁自动轮询**）或 `tcb fn deploy`（严禁 `tcb deploy`）。**阈值必须部署到云端后才对线上生效**（仅 `config.js` 一行常量，无迁移）。
5. 实机定点：第 19 关（下一星域仍锁）、第 20 关（全通 + 引导 + 动画）、第 40 关、第 200 关（弹窗「进入无尽裂隙」+ 回首页后主按钮样式不变、点击跳星图聚焦创世奇点）、失败弹窗返回首页。
6. `git diff` 自查 → 按 hunk 仅暂存本轮改动 → `git commit` → `git push origin main`，汇报 commit hash 与推送结果。

### 6.1 实机联调取证结论（2026-12-30，单机通道 + 微信模拟器）

> 取证方式说明：模拟器真实触摸事件在 wx/canvas 层可收到但引擎 input 未派发（`_eventProcessor` 无回调），故按钮触发采用节点 Button 组件 `_onTouchBegan/_onTouchEnded` 真实回调；路由/布局/动画状态均读运行时权威对象，非静态推断。

| 取证项 | 结果 |
|---|---|
| 三端阈值 | 20/200 一致；第 19 关无引导、第 20 关有掉落引导态、第 40 关无掉落引导、第 200 关「进入无尽裂隙」 |
| 引导条布局 | 四组合无重叠（§3.4 修正后） |
| 首页全通跳转 | 按钮 488×142 文案/皮肤/角标未变，点击跳星图聚焦创世奇点 |
| 失败弹窗 | 三按钮 168×54，返回首页后 `stack=['home']`，结算后台跑 |
| 解锁动画 | 三幕完整、弹跳 1.07→1.255→1.07 回弹、可跳过、切页即清理 |
| 等待逻辑（D6） | 四路径全通过（§3.7.1） |
| 构建与运行期 | Cocos `state=success`，编辑器与模拟器 error 均 0 条 |
| 单测 | 前端 71/71、云函数 5/5 |

**路由栈实测**（第 20 关通关 → 前往星域 → 进入星域 → 选关 → 进局）：

| 步骤 | 路由操作 | 栈 |
|---|---|---|
| 通关弹窗 | — | `home → play:20` |
| 前往星域 | `navigateReplace` | `home → starmap:cyber_city`（play:20 被顶替） |
| 进入星域 | `navigateTo` | `home → starmap → select:cyber_city` |
| 关卡详情弹窗 | 不入栈 | 同上（ModalLayer 浮层） |
| 开始挑战 | `router.push` | `home → starmap → select → play:21`（深度 4，`needsQuickHome=true` 出现回首页快捷按钮） |

返回逐级精准：play→select→starmap（**动画不重播**，pending 已消费）→home；局内续打第 22 关走 `replace(play)` 栈深仍 4。

**「返回首页」分支对照**（只读实测）：弹窗点「返回首页」走 `showHome()→resetToHome()` 清成 `['home']`，**不预约动画**；回包后「开始闯关」直接进第 21 关（扣 5 能量），「星域」聚焦 cyber_city 无动画、底部不置灰；首通瞬间未回包时短暂旧态（重打第 20 关、星环天区置灰），`refreshHudAfterBackgroundSettle()` 回包后自动纠正。

**云端阻塞记录**：模拟器云端通道曾报 -501000；诊断为云函数产物缺 `node_modules`（`index.js` 顶层 `require('wx-server-sdk')`），已提交 `--remote-npm-install` 部署（taskId `confirmation_cloud_fn_deploy_edd0efad-…`），**待用户在开发者工具内手动确认，严禁自动轮询**。本轮实机取证走单机通道（`RuntimeConfig`/`ServiceAdapterFactory`），规则与云端 100% 同构。

---

## 7. 已确认决策

| 编号 | 决策 | 结论 |
|---|---|---|
| D1 | 解锁阈值 15 → 20（全通才解锁，广告主动解锁除外） | **已确认实施**；未发布无存量用户，**不做迁移**（V2.1） |
| D2 | 全通时主按钮改「前往星域」，「继续第 N+1 关」下沉次按钮 | **已确认实施** |
| D3 | 失败弹窗补「返回首页」 | **已确认本轮一并做** |
| D4 | 材料掉落表 / 每日任务档位是否补偿中期节奏 | **本轮不改**，上线后看数据再评审 |
| D5 | 200 关全通后首页「开始闯关」去向（§3.9） | **已确认（V2.2）：只改跳转路径**——全通后主按钮点击跳星图聚焦创世奇点；按钮样式/文字/体力角标/进度胶囊一律不动（胶囊任务优先、无任务才显示关卡进度，现状已满足）；次按钮无尽入口不动 |
| D6 | 首通全通瞬间结算未回包时动画时序（§3.7.1） | **已确认（V2.4）：等结算回包再播动画**——先聚焦滚动，权威确认解锁后播完整三幕；2.5s 超时走兜底冷蓝脉冲；切页/点击/重建即取消等待不补播。否决乐观更新与直接兜底两个备选 |
| D7 | 云函数部署方式 | **已确认：用户在微信开发者工具内手动确认部署**（`--remote-npm-install` 修复 wx-server-sdk 缺失），严禁自动轮询 |

---

**收尾口径：上线前以微信官方文档最新要求为准核对类目、资质与包体限制。**
