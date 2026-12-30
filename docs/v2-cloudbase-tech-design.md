# 《星河奇兵》V2.0 微信云开发与好友榜技术方案

> 状态：已确认并实施（替代原自建 Node/Fastify/Nginx 方案）  
> 小游戏 AppID：`wxbfcbf6f8f1e56ec6`  
> 微信云开发环境 ID：`ruling-toad-d5g86ydtn93235819`  
> 游戏名 / 货币 / 能量口径：统一使用 **《星河奇兵》**、**晶核** 与 **能量**（内部字段/接口保持 `stamina` 兼容，微信后台广告位名称保留为「体力」）

---

## 1. 架构总览

放弃自建域名服务器（原 `xhqb.chunziwang.com` / `ant-server` 已停服清理），全面切换为 **微信云开发（CloudBase）+ 微信开放数据域好友榜**，实现零服务器运维、免 `AppSecret`/JWT、天然真实微信好友同榜。

```mermaid
flowchart LR
    APP["ant-app 客户端 (Cocos 3.8.8)"] -->|"wx.cloud.callFunction('xhqb-api')"| CF["微信云函数 xhqb-api (单函数路由)"]
    CF -->|"cloud.getWXContext().OPENID"| DB["微信云开发数据库 (3 集合)"]
    APP -->|"wx.setUserCloudStorage"| WXCLOUD["微信托管云存储"]
    APP -->|"postMessage + sharedCanvas"| ODC["开放数据域 openDataContext"]
    PREVIEW["Cocos 浏览器预览 (无 wx 环境)"] -->|"同构本地引擎"| MOCK["LocalCloudMock (localStorage)"]
```

### 目录结构
- **云函数**：`build-templates/wechatgame/cloudfunctions/xhqb-api/`
  - `index.js`：云函数入口，注入 `cloud.getWXContext().OPENID`
  - `config.js`：V2.0 全量规则与配置镜像（10 星域、体力、9 材料、4 启用建筑 + 4 预留、配方、任务池、9 广告位）
  - `engine.js`：纯业务状态机与动作分发器（与存储层解耦，便于单元测试）
  - `cloudDbStore.js`：微信云数据库事务适配器
  - `test/engine.test.js`：零依赖 `node:test` 全流程单元测试
- **开放数据域**：`build-templates/wechatgame/openDataContext/index.js`
- **客户端适配（已升级为多平台中间层与服务适配层，详见 [platform-middleware-architecture.md](./platform-middleware-architecture.md)）**：
  - `assets/scripts/platform/`：`Platform` 门面、`WechatPlatformAdapter`（云开发初始化、云函数调用、开放数据域消息与 `sharedCanvas`、`wx.setUserCloudStorage`、激励视频、分享与游戏圈、传感器等）与 `WebPlatformAdapter`
  - `assets/scripts/net/ServiceAdapterFactory.ts` + `adapters/`：服务适配层（微信环境自动选 `WechatCloudServiceAdapter`，非云开发平台选 `HttpServiceAdapter`，预览环境选 `LocalMockServiceAdapter`）
  - `assets/scripts/net/ApiClient.ts`：统一业务动作层（通过服务适配层转发请求）
  - `assets/scripts/net/LocalCloudMock.ts`：仅用于浏览器预览的本地同构状态引擎（通过 `Platform.storage` 持久化在 `xhqb_preview_cloud_mock_v2`）
  - `assets/scripts/core/GameState.ts`：客户端权威状态同步仓
  - `assets/scripts/game/GameController.ts`：通过 `Platform.caps` 控制微信专属能力显隐；好友榜 `sharedCanvas` 渲染/滑动/维度切换 + 胜利上报

---

## 2. 微信云数据库集合设计（3 集合聚合模型）

为显著节省微信云数据库读写次数，采用 **单玩家聚合文档 + 战斗票据 + 幂等日志** 3 集合模型：

| 集合名 | 文档 `_id` | 核心内容 | 建议索引 / 权限 |
| :--- | :--- | :--- | :--- |
| `players` | `openid` | 单玩家全量聚合文档：`user`、`account`、`levels`（Record）、`sceneUnlocks`（Record）、`inventory`（分类计数）、`dropPities`（关卡+材料连续未掉落数）、`buildings`、`missions`、`adQuotas` | 仅云函数读写（默认「所有用户不可读写」/仅创建者不可直接写） |
| `battle_sessions` | `sessionId` | 单次进关票据：`openid`、`mode`、`sceneId`、`levelOrWave`、`staminaCost`、`boosterId`、`status`(`playing`/`won`/`failed`/`abandoned`)、`requestId`、`createdAt`、`finishedAt` | 建议给 `requestId` 建唯一或普通索引；仅云函数读写 |
| `idempotency_logs` | `${openid}_${requestId}` | 写接口幂等去重：`action`、`response`、`createdAt` | 仅云函数读写 |

> **部署前置条件**：在微信开发者工具「云开发控制台 → 数据库」中手动创建上述 **3 个集合**：`players`、`battle_sessions`、`idempotency_logs`（数据库权限建议设为「仅管理员可读写」或云函数安全规则拒绝客户端直写）。

---

## 3. 云函数 `xhqb-api` 动作契约

所有请求统一通过 `wx.cloud.callFunction({ name: 'xhqb-api', data: { action, payload } })` 调用。

统一响应格式：
- 成功：`{ ok: true, serverTime: ISOString, data: ... }`
- 失败：`{ ok: false, serverTime: ISOString, code: string, message: string }`

| `action` | 关键参数 | 核心职责与防作弊约束 |
| :--- | :--- | :--- |
| `health` | 无 | 健康检查与配置版本返回 |
| `config/summary` | 无 | 下发客户端只读展示配置（体力/星域/材料/建筑/配方/广告规则） |
| `player/state` | 无 | 不存在则自动初始化；惰性结算自然体力恢复；同步建筑解锁与今日可达任务；返回全量状态与红点 |
| `player/profile` | `nickName?`, `avatarUrl?` | 更新玩家展示昵称与头像 URL |
| `battle/start` | `mode`, `levelOrWave`, `boosterId?`, `requestId` | 校验星域/关卡解锁与体力；`requestId` 幂等；预扣体力（1~3 关免费，常规 5 点）；返回 `sessionId` 与 `seedOffset` |
| `battle/finish` | `sessionId`, `result`, `stars?`, `usedRevive?`, `usedPropCount?`, `highEfficiency?` | 单次核销票据（防重放）；失败退还 3 点体力（净扣 2）；胜利按星域递增发晶核（首通独立奖、正常用道具不惩罚）、结算定向材料 **PRD 渐进保底掉落** 并推进任务进度 |
| `base/building/upgrade` | `buildingId`, `requestId?` | 校验解锁与材料/晶核；扣除并升级；中央能源核心同步提升体力上限 |
| `base/building/claim` | `buildingId: 'energy_core'`, `requestId?` | 按权威时间计算离线晶核与 `stamina_pack_small` 产出，严格封顶 12 小时与仓储上限 |
| `base/craft/start` | `recipeId`, `requestId?` | 校验建筑等级、队列空位、每日限量与材料/晶核，入队生产（无刷关造体力包永动机） |
| `base/craft/claim` | `buildingId`, `entryId`, `speedupWithCores?`, `requestId?` | 到期免费领取；未到期可选消耗晶核加速领取 |
| `battle/activate_booster` | `sessionId`, `boosterId` (`'booster_overclock'`), `requestId?` | 幂等；校验对局处于 `playing` 且未重复开启超频 → 扣 1 库存并绑定 `session.boosterId` → 推进 `use_overclock` 任务 |
| `mission/track` | `missionId \| null` | 切换首页追踪目标 |
| `mission/claim` | `missionId`, `periodKey`, `requestId?` | 防止重复领奖；星际通讯塔奖励倍率**仅加成 `daily` 每日委托** |
| `mission/claim_all` | `requestId?` | 幂等；一键领取当前全部可领委托及已达标的每日全清活跃宝箱 |
| `mission/claim_daily_bonus` | `requestId?` | 幂等；当日全部每日委托完成后领取动态星域档位活跃宝箱（每自然日 1 次） |
| `item/use` | `itemId`, `quantity`, `requestId?` | 消耗体力包恢复体力（允许临时软溢出上限） |
| `ad/reward` | `adScene`, `requestId`, `targetSceneId?`, `targetLevel?`, `consumeImmediately?`, `sessionId?` | `requestId` 幂等；分场景每日上限与冷却校验；支持补体力、补道具、**补超频模块**（`consumeImmediately: true` 且传 `sessionId` 时不入库并直接绑定本局超频）、复活、**无尽未通关节点增量刷新**、**永久解锁星域/指定后续关卡** |
| `endless/next_round` | `requestId?` | 幂等；校验当前轮次 5 个无尽裂隙节点全部通关后，免费开启 `roundIndex + 1` 新一组随机 5 关 |

> 完整无尽裂隙 V2.0（5 关随机组、3 种特殊材料、任务定向保底、崖台坐标与全星域双指缩放）见 [endless-rift-tech-design.md](./endless-rift-tech-design.md)。

> **星域解锁阈值口径（2026-12-30 修订）**：`SCENE_UNLOCK_PREV_CLEARED` 由 15 改为 **20**（前一星域全部 20 关通关才自动解锁下一星域），三处同值：客户端 `GameTypes.ts`、单机 `LocalGameEngine.ts`、云函数 `config.js`；跨端一致性由 `tests/scene-unlock-threshold.test.mjs` 断言。广告 `ad/reward(unlock_scene)` 主动永久解锁通道不变（写 `sceneUnlocks[id].unlockMethod:'ad'`）；`unlock_level` 对锁定星域仍返回 `SCENE_LOCKED`。`battle/finish` 不写 `sceneUnlocks`，解锁判定始终按前序通关数实时计算。**未发布无存量用户，不做任何迁移，`engine.js` 零改动、无新枚举**。完整方案见 [scene-complete-guide-tech-design.md](./scene-complete-guide-tech-design.md)。

---

## 3.1 微信激励视频广告位与客户端接入规范

| 微信广告位名称 | 广告位 ID | 映射 `AdScene` | 每日上限 / 冷却（`config.js`） |
| :--- | :--- | :--- | :--- |
| **场景关卡解锁** | `adunit-3be6bdc69c8e2027` | `unlock_scene`、`unlock_level`、`endless_refresh` | `unlock_scene`: 2 次 / 60s；`unlock_level`: 5 次 / 30s；`endless_refresh`: 5 次 / 30s |
| **体力**（游戏内称「能量」） | `adunit-4614673339354da7` | `stamina_refill` | 5 次 / 120s（恢复 +15 能量） |
| **道具** | `adunit-88b3fcbc93021185` | `prop_undo`、`prop_shuffle`、`prop_extra_slot`、`prop_magnet`、`booster_overclock`、`revive_clear` | 道具及超频模块各 5 次 / 30s；`revive_clear`: 10 次 / 15s |

客户端约束（`assets/scripts/core/AdService.ts` + `GameState.ts`）：
- **环境自适应**：检测到 `wx.createRewardedVideoAd` 时走真实激励视频；浏览器预览环境自动降级为 mock（文案显示「免费领」）。
- **单例复用与防重入**：按 `adUnitId` 缓存复用 `RewardedVideoAd` 实例（最多 3 个），`onClose`/`onError` 仅绑定一次并通过 `activeSession` 路由回调，防止重复发奖或连点重入。
- **音频联动与失败重试**：播放前暂停 BGM（不改变玩家开关偏好），关闭或失败后恢复；`show()` 失败时自动 `load().then(() => show())` 重试一次，无合适广告（`1004`）等错误明确提示且绝不发奖。
- **错峰预加载与看后补货**：首屏进入后调用 `AdService.preloadAll()` 按 `0ms / 500ms / 1000ms` 错峰静默预加载能量 / 道具 / 解锁 3 个广告位；打开补能、解锁弹窗或进入关卡时补充 `preloadScene()` 预热；带在途 `load()` 去重，每次 `onClose` 结束后延迟 `800ms` 自动重新预加载下一条。
- **前置配额校验**：拉起广告前由 `GameState.checkAdQuota(adScene)` 检查 `Asia/Shanghai` 当日剩余次数与冷却秒数，避免看完广告后再被云函数拒绝。
- **严格完播判断**：仅 `(res && res.isEnded) || res === undefined` 时触发发奖与云端 `ad/reward` 记账。

---

## 3.2 首页底部 4 Tab 独立全屏页架构（Phase 3）

底部 4 个入口全部改为 **独立全屏页**（不再使用弹窗摘要），并统一采用左上角 `← 返回` 回首页（方案 A）：

| 底部 Tab | `GamePhase` | 图层 / 模块 | 核心功能 |
| :--- | :--- | :--- | :--- |
| **基地** | `'base'` | `BaseLayer` / `assets/scripts/ui/BasePageView.ts` | 全屏背景 `assets/bundles/lobby/bg_base.jpg`（裁去概念图底部 10% 纯色边带并压缩为 `720×1280` JPEG）；页内双标签：`建筑建设`（离线产出领取、4 栋启用建筑升级/缺材料直跳掉落关、4 栋远期规划预览）与 `研究与工坊`（实时队列倒计时、免费/加速领取、11 条合成与每日限量制造配方） |
| **星域** | `'starmap'` | `StarMapLayer`（既有） | 10 星域纵向惯性星图 + 未解锁星域激励视频永久解锁；**前一星域 20 关全通自动解锁下一星域**（2026-12-30 起阈值 15→20，见下方口径说明） |
| **任务** | `'mission'` | `MissionLayer` / `assets/scripts/ui/MissionPageView.ts` | 通讯塔每日倍率汇总 + **一键领取**；页内双标签：`建设委托`（15 条阶段里程碑） / `每日委托`（12 条分层确定性抽样池 + 过期 3 天自动清理 + **每日全清活跃宝箱**）；默认智能切至可领/未完 Tab |
| **仓库** | `'warehouse'` | `WarehouseLayer` / `assets/scripts/ui/WarehousePageView.ts` | 页内三标签：`战略材料`（9 种材料网格 + PRD 保底详情 + 前往刷关）、`能量与加速`（能量包直用、工坊加速卡、广告补能量）、`道具与图鉴`（4 种道具 + **超频模块** 广告领取卡 + 探险图鉴入口） |

> 同步在 `assets/scripts/data/V2Config.ts` 补齐 `CraftRecipeDef` 与 `V2_CRAFT_RECIPES`（镜像云函数 11 条配方），并在 `applyRemoteConfigSummary` 中接收服务端 `recipes`。

#### 基地建设与工坊条件缺口提示及弹窗引导（`BaseRequirementHelper.ts`）
- **纯逻辑评估模块**：[BaseRequirementHelper.ts](../assets/scripts/core/BaseRequirementHelper.ts)（零 `cc` 依赖，配套单测 `tests/base-requirement-helper.test.mjs`），提供 `evaluateBuildingUpgrade` 与 `evaluateCraftStart` 两个评估入口及 `resolveCoresGuideAction` / `resolveMaterialGuide` 智能引导决策。
- **解锁口径一致性**：建筑解锁进度 `clearedLevels` 按实际通关的不同关卡数（`Object.keys(gs.save.levelStars).length`）统计，与服务端 `getTotalClearedLevels` 保持严格一致。
- **三态按钮与零无效请求**：
  - 「建筑建设」与「研究与工坊」按钮区分三态：**已满级 / 今日已满**（置灰仅 Toast）、**满足全部条件**（亮橙主按钮直接提交请求）、**条件不足**（琥珀描边提示态，点击不发起无效网络请求，直接拉起统一引导弹窗）。
  - 建筑卡片上的材料芯片点击也复用 `resolveMaterialGuide`，避免盲跳尚未解锁的星域。
- **防死路引导优先级**（弹窗内未满足项排前、`已满足` 项排后，动态计算高度并支持滚动）：
  - 通关数不足 → 「前往闯关」（聚焦当前可挑战关卡）；
  - 晶核不足 → ① 中央能源核心有待领产出（弹窗内一键「领取产出」）→ ② 有可领任务奖励（「领任务奖」）→ ③ 「前往闯关」；
  - 材料不足 → ① 无尽材料（「无尽裂隙」）→ ② 优先已解锁关卡/已解锁星域掉落关（「前往第 N 关」）→ ③ 能源研究站已满足合成等级（「前往合成」切至工坊 Tab）→ ④ 「前往星图」聚焦目标星域；
  - 工坊前置建筑等级不足 / 队列已满且可扩槽 → 切回「建筑建设」Tab 并自动滚动高亮对应建筑（若有已完成成品则提示在顶部队列免费领取）。

---

## 3.3 全局页面路由治理（`NavigationRouter`）

统一收口到 [NavigationRouter.ts](../assets/scripts/core/NavigationRouter.ts)（纯逻辑、零引擎依赖，配套单测 `tests/navigation-router.test.mjs`），遵循三条硬性原则：

1. **从哪来退回哪里去**：所有跳转通过 `navigateTo`（入栈）、`navigateReplace`（替换栈顶）、`navigateBack`（出栈）、`navigateHome`（清栈回首页）执行；进入下一页前通过 `updateCurrent` 保存页内子标签/选中项（如仓库「道具与图鉴」→ 探险图鉴 → 返回自动还原至「道具与图鉴」）。
2. **明确的「回首页」快捷入口**：当 `router.needsQuickHome()` 为 `true`（当前页非首页且上一页也非首页，即栈深 `>= 3`）时，`createGlobalPageHeader` 在标题条右侧自动渲染圆形 **「首页」按钮**；对局页 `PlayLayer` 为保持顶部精简仅保留「返回」与「设置」，快捷 **「返回首页」** 入口收口至局内 **系统设置** 弹窗底部。
3. **对局内连续关卡不压栈**：进入对局（仅在 `ApiClient.startBattle` 成功后入栈）保留「进局前页面」；在局内点击「下一关 / 下一波 / 进入无尽裂隙 / 重开本关」统一执行 **`router.replace()`**，不记录上一关路由；退出对局（左上角返回或结算右上角关闭 `×`）精准回到进入对局前的页面；结算弹窗底部保留明确「返回首页」按钮。
4. **防循环去重**：与栈顶同 `page` 自动 `replace`；非 `play` 页面若已存在于历史栈中则截断回该层，避免 `基地 ↔ 选关` 无限叠栈。

---

## 3.4 对局页固定 6 槽与 HUD 布局规范

- **固定 6 调度槽位**：主线初始开放槽位按棋盘尺寸递进（`12×12` / `14×14` 关卡即第 1~75 关开放 **`3` 槽**、`16×16` 即第 76~140 关开放 **`4` 槽**、`18×18` 即第 141~200 关开放 **`5` 槽**；新手教学关固定 `4` 槽保证任意顺序可通；无尽裂隙普通 `5` 槽 / 困难与深渊 `4` 槽），视觉上统一居中排布全部 `MAX_DOCK_SLOTS = 6` 个槽位。超出 `maxSlots` 的槽位展示为暗色锁定态（锁头居中，**去掉「广告解锁 / 解锁」文字**，右上角挂载 `30×30` 橙色角标：有 `extra_slot` 库存显示数量、0 库存显示向右视频播放小三角；教学关不显示角标）。
- **点击锁定槽位解锁**：非教学关下点击任意锁定槽位等同于触发 `extra_slot` 扩容道具——优先消耗背包 `extra_slot` 库存，库存不足时执行配额预检并拉起激励视频广告（`prop_extra_slot` → `adunit-88b3fcbc93021185`）；`useUndo()` 回溯时保留已解锁槽位数量（`Math.max(this.maxSlots, snap.maxSlots)`），防止误锁。
- **顶部操作栏精简**：仅保留 `PlayBackBtn` 与 `PlaySettingsBtn` 两枚按钮，尺寸统一为 `64×64`（与全局返回按钮 `createGlobalBackButton` 默认尺寸一致）。
- **道具栏 5 键与统一角标语义**：棋盘上方横排「回溯 / 洗牌 / 扩槽 / 磁铁 / 超频」，角标统一放大至 **`36×36`**（字号 `22` 加粗高对比）：有库存显示数量，**0 库存（含回溯，已补齐 `prop_undo` 局内视频广告）统一显示白色向右播放小三角**（`扩槽` 满 6 槽显示 `满`、`磁铁` 选槽态显示 `×`）；**超频**激活后主图标使用 `icon_prop_speed_1x/2x/3x.png` 区分倍率（默认 `1×`，激活即切 `2×`，本局内再点不扣道具循环切 `2× → 3× → 1×`），右上角角标始终仅表示超频库存数 / 播放小三角；教学关隐藏道具栏并展示提示文案。
- **队列区下沉至底部安全区**：队列第 1 排（可点击出击）保持在底部安全区上方舒适点击区域；第 2/3 排等纯展示排队机器人自然向下延伸至底部安全区，为上方棋盘释放垂直空间。

---

## 4. 微信开放数据域好友榜协议

彻底移除服务端排行榜接口，全部走微信托管数据 API：

### 4.1 主域上报（`wx.setUserCloudStorage`）
在胜利结算后及打开榜单页时调用 `Platform.rank.syncScore(stats, onDone)`，写入 4 个键值（上报成功回调中若仍在榜单页则自动发送 `refresh: true` 重绘）：
- `max_level`：最高已通关卡编号（字符串整数）
- `total_stars`：累计星级总数（字符串整数）
- `total_cores`：累计晶核数量（字符串整数）
- `endless_wave`：无尽裂隙最高波次（字符串整数）

### 4.2 主域 → 开放数据域消息（`openDataContext.postMessage`）
- `{ type: 'renderRank', tab: 'level' | 'stars' | 'endless', width: number, height: number, selfNickName: string }`：按维度拉取 `wx.getFriendCloudStorage` 并重绘 `sharedCanvas`
- `{ type: 'scroll', deltaY: number }`：主域转发触摸滑动增量，子域平滑滚动好友列表
- `{ type: 'clear' }`：离开榜单页时清空画布

### 4.3 渲染与兼容
- 子域仅使用标准 2D `sharedCanvas.getContext('2d')` 绘制，兼容微信与鸿蒙微信；**禁止在开放数据域内修改 `sharedCanvas.width/height`**（仅主域允许调整尺寸）。
- 主域使用 Cocos `ImageAsset` + `Texture2D`（`packable = false`）绑定 `sharedCanvas` 到 `Sprite`，在 `phase === 'rank'` 期间按 ~15 FPS 调用 `rankSharedImg.reset(sc)` + `rankSharedTex.uploadData(sc)` 原地刷新像素。**严禁在尺寸未变时每帧调用 `Texture2D.reset()`**：Cocos 3.8.8 下 `reset()` 会重建 `_gfxTexture` 但不更新 `_textureHash` / `batcher2D` `DescriptorSet` 缓存，导致 `Sprite` 一直采样首帧空白纹理。
- 浏览器预览环境无 `wx.getOpenDataContext`，自动降级为本人战绩卡提示。

---

## 5. 核心经济与规则速查

- **能量**（字段名 `stamina`）：初始上限 `30`（随中央能源核心升至 `35/40/45/50`），每 `6 分钟`自然恢复 `1` 点；教学与第 `1~3` 关首通免费（已通关重复刷关同样扣 `3` 点）；常规关、无尽关及重开一律预扣 `3` 点，失败与中途退出均不退还（`FAIL_STAMINA_REFUND = 0`）。
- **渐进保底（PRD）**：
  - 普通材料：`[55%, 85%, 100%]`（最多 3 把必出）
  - 优秀材料：`[35%, 60%, 85%, 100%]`（最多 4 把必出）
  - 稀有材料：`[20%, 40%, 65%, 100%]`（最多 4 把必出）
- **4 栋首期建筑**：`energy_core`（中央能源核心）、`research_lab`（能源研究站）、`supply_workshop`（战术补给工坊）、`comms_tower`（星际通讯塔）；另预留 `trade_station` / `relic_institute` / `expedition_hub` / `mech_hangar`（`enabled: false`）。
- **机器人定位**：局内保持纯益智搬运，不生产、不消耗、不升级机器人。

---

## 6. 微信开发者工具部署清单与 MCP 编译联调流程

### 6.1 首次云端部署清单
1. 在 Cocos Creator 中执行微信小游戏构建（`build-templates/wechatgame/` 会自动拷入 `cloudfunctions/xhqb-api/`、`openDataContext/`、`game.json`、`project.config.json`）。
2. 打开微信开发者工具并导入构建目录 `build/wechatgame`。
3. 打开「云开发控制台」，确认当前环境为 **`ruling-toad-d5g86ydtn93235819`**，在数据库中创建 3 个集合：
   - `players`
   - `battle_sessions`
   - `idempotency_logs`
4. 在文件树右键 `cloudfunctions/xhqb-api` → **上传并部署：云端安装依赖（不上传 node_modules）**（或通过 `wechatide cloud_fn_deploy` / `tcb fn deploy` 部署，禁止 `tcb deploy`）。
5. 真机预览/体验版验证：登录拉取状态、闯关/重开扣 3 点能量与退出不退还、材料掉落保底、基地领产出与升级、微信好友榜展示。

### 6.2 Cocos MCP + 微信开发者工具日常编译联调闭环
1. **单测校验**：`node --test tests/*.test.mjs`；云函数变动时同步执行 `node --test build-templates/wechatgame/cloudfunctions/xhqb-api/test/engine.test.js`。
2. **Cocos 刷新与构建**（MCP：`cocos-creator`，`http://127.0.0.1:3000/mcp`；任务 ID：`1797926251560`）：
   - `cocos_editor` `console_clear` 清空日志。
   - 使用 `cocos_devtools` `eval_main` 调用 `Editor.Message.request('asset-db', 'refresh-asset', ...)` 与 `Editor.Message.request('builder', 'recompile-task', '1797926251560')`（注意 `cocos_editor` `build` 仅打开构建面板，不执行构建）。
   - 等待 `30~65s` 后通过 `query-task` 确认 `state === 'success'`，并检查 `console_logs`（`logType: "error"`）为 0 错误。
3. **微信开发者工具刷新与取证**（`wechatide.cmd -c Antigravity`，新会话先执行 `check_wechatide_status --skill-version 0.3.16`）：
   - 执行 `simulator_refresh --project "d:\Lone\CrumbColony\ant-app\build\wechatgame"`。
   - 执行 `get_simulator_console --command "grep -i error"` 确认 0 运行期报错；需视觉验收时调用 `simulator_screenshot`。
   - 若遇到旧缓存未更新，按 `debug_clear_cache --action cleanAll` → `close_project_window` → `open_project_window` 清理重载。
   - 云函数部署若返回 `pending + taskId`，提醒用户在开发者工具内确认，**严禁自动轮询**。
