# 《星河奇兵》无尽裂隙 V2.0 与全星域双指缩放技术方案

> 状态：已确认并实施（基于提交基线 `4d1cfbe`）  
> 关联代码：`xhqb-api/{config.js,engine.js}`、`LocalGameEngine.ts`、`ResourceLevels.ts`、`EndlessMapView.ts`、`WorldMapView.ts`、`MapCameraMath.ts`、`GameController.ts`、`WarehousePageView.ts`

---

## 1. 玩法定位与核心规则

1. **独立星域地图形态**：
   - 通关第 1 星域【星际矿场】全部 20 关后解锁。
   - 底图由 `endless_rift_map_v2.png`（`1728×2368`）缩放切分为 `1350×1850`（`1×2` 张 JPEG，`bg_0_0.jpg`、`bg_0_1.jpg`），放入微信小游戏分包 `assets/bundles/map_endless/`。
   - 5 处错落崖台归一化坐标（1 对 1 对应 5 个裂隙节点，全部直接开放可挑战）：
     - 槽位 `0`（深渊裂隙，高亮攻坚）：右上星门崖台 `(0.82, 0.25)`
     - 槽位 `1`：左上紫晶碑崖台 `(0.22, 0.30)`
     - 槽位 `2`：左中青环星坛 `(0.24, 0.51)`
     - 槽位 `3`：右中蓝晶石台 `(0.76, 0.52)`
     - 槽位 `4`：底部宽阔观星台 `(0.46, 0.80)`
2. **先选关看详情，确认再入局**：
   - 点击任意裂隙节点弹出详情弹窗：展示像素画缩略图、难度档位、棋盘规格、初始槽位、机关词缀（盲盒/冰封/连体）、晶核奖励及完整掉落清单（实时概率 `%`、保底剩余次数、`任务` 角标）。
   - 点击「开始挑战（消耗 3 能量）」才调用 `battle/start` 预扣 3 能量入局；失败/退出不退还能量；支持局内点击「超频」模块获得 `3×` 极速 + 派空即释槽 + 晶核/掉率 `+20%`。
3. **单轮进度与刷新机制（规则 1A + 2A）**：
   - 每组 5 关持久化在玩家文档 `endlessGroup`（`dayKey`、`roundIndex`、`refreshCount`、`stages[5]`），不刷新时每次进入完全一致。
   - 每日 `00:00`（`Asia/Shanghai`）由系统自动切换至新一轮 5 关。
   - 每组内单个节点 **限通 1 次**（防死刷单点）；**5 关全部通关后**底部按钮切换为「开启新一轮（免费）」，调用 `endless/next_round`。
   - 未全通时每日赠送 **2 次免费刷新**（`ENDLESS_DAILY_FREE_REFRESHES = 2`），用量持久化于玩家文档顶层 `endlessFreeRefresh = { dayKey, usedCount }`（同日 `endless/next_round` 不会重置当日剩余次数，仅在 `Asia/Shanghai` 每日 `00:00` 跨日归零）；免费次数用完后降级为观看激励视频（`endless_refresh`，`adunit-3be6bdc69c8e2027`，**每日不限次数 `dailyLimit: 0`**、冷却 `30s`）。两种刷新共用同一增量逻辑：**仅替换尚未通关的节点**，已通节点及其奖励完整保留。
   - 底部「刷新挑战」按钮右上角采用**与局内道具一致的 36×36 橙色角标**（优先加载 `gameplay/ui/prop_badge_orange` 贴图，首帧以同色 `Graphics` 兜底）：有免费次数时显示剩余数字（`2` / `1`），免费次数为 `0` 后因广告不限次数恒显示橙底白色播放三角视频图标。
   - **全站按钮与选关信息面板统一**：抽离 `UIKit` 图标缓存 + `createRoundActionButton`（`home_btn_round` + `lobby/ui/icons/*`），无尽页「榜单」、首页「设置/榜单/故事」、局内「设置」与星域地图「定位当前关」统一圆形风格；主线选关页（世界地图与列表兜底页）均移除顶部掉落图例条，点击关卡先弹出与无尽一致的信息面板（缩略图、规格、模糊探测掉落信号、`开始挑战`/未解锁广告提前解锁按钮）。

---

## 2. 难度梯度、槽位配置与求解器校验

每组 5 关图案从 200 关图库不重复抽取，并赋予确定性 `seed`：

| 档位 | 每组数量 | 网格尺寸 | 初始槽位 | 盲盒 / 冰封 / 连体 | 晶核奖励（无复活+15） | 掉落池配置 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **普通裂隙** (`normal`) | 2 关 | `14×14` | **5 槽** | `20% / 10% / 1 对` | `85` | 优秀普通材料 `45%` + 特殊材料 `25%` |
| **困难裂隙** (`hard`) | 2 关 | `16×16` | **4 槽** | `30% / 15% / 2 对` | `125` | 优秀/稀有普通材料 `40%` + 特殊材料 `40%` |
| **深渊裂隙** (`nightmare`) | 1 关 | `18×18` | **4 槽** | `35% / 20% / 3 对` | `180` | 稀有普通材料 `40%` + 特殊材料 `55%` |

- 客户端通过 `ResourceLevels.ts` 新增的 `generateEndlessNodeStage(cfg)` 生成关卡并经过 `canSolveStage(..., cfg.initialSlots)` 验证。

---

## 3. 特殊材料与新版任务系统（`4d1cfbe`）联动

### 3.1 新增 3 种无尽特殊材料（`category: 'relic'`、`quality: 'epic'`、`sourceEndless: true`）
| 材料 ID | 名称 | 保底曲线 (`pityCurve`) |
| :--- | :--- | :--- |
| `mat_rift_shard` | 裂隙星晶 | `[0.40, 0.70, 1.00]` |
| `mat_void_core` | 虚空核心碎片 | `[0.40, 0.70, 1.00]` |
| `mat_astral_essence` | 星渊暗质 | `[0.40, 0.70, 1.00]` |

- 仓库「战略材料」页标注来源为「无尽裂隙」，保底键值统一为 `0:${materialId}`，点击「前往裂隙」直跳 `{ page: 'endless', highlightMaterialId }` 并在地图上高亮对应目标节点。

### 3.2 每日委托联动与定向保障
- 解锁无尽（星际矿场通 20 关）后，`DAILY_MISSION_POOL` 开放：
  - `daily_endless_1`（无尽裂隙试炼，跳转 `{ view: 'endless' }`）
  - `daily_collect_rift_shard`（裂隙星晶采集 → 220 晶核 + 中型能量包×1）
  - `daily_collect_void_core`（虚空碎片回收 → 240 晶核 + 超频模块×1）
  - `daily_collect_astral_essence`（星渊暗质采样 → 240 晶核 + 磁吸核心×1）
- `applyEndlessMissionTargetChance()` 仅在**生成新一轮（首进当日/跨日/`endless/next_round`）或显式刷新（`endless/refresh` / 广告 `endless_refresh`）**时执行一次，普通 `player/state` 查询不会重掷既有节点；若玩家存在未完成的特殊材料采集委托，按 `ENDLESS_MISSION_APPEAR_CURVE = [0.35, 0.55, 0.72, 0.85, 0.90]`（记录在 `doc.endlessMissionMiss`，受 `MAX_DROP_CHANCE = 0.90` 硬顶限制）独立判定是否出现：
  - **命中**：确保至少 1 个未通关节点包含该材料并重置未命中计数为 `0`，在地图与详情弹窗标注「任务」。
  - **未命中**：剥离未通关节点上自然随到的该材料并累加未命中计数，下次刷新时概率提升但**最高仅 90%，永远非必然出现**。
- 无尽掉落与通关同步推进 `collect_material`、`endless_clear`、`earn_cores` 以及每日活跃全清宝箱 `dailyBonus` 与 `mission/claim_all`。

---

## 4. 接口契约增量（云函数 `xhqb-api` + `LocalGameEngine` 同构）

- **`player/state`**：返回新增 `endlessGroup`（含 `dayKey`、`roundIndex`、`refreshCount`、`freeRefreshLimit`、`freeRefreshUsed`、`freeRefreshRemaining`、`allCleared`、`nextAutoRefreshAt` 及 5 关实时概率 `effectiveChance`、`guaranteedIn`、`isTaskTarget`）。
- **`battle/start`**：`mode === 'endless'` 新增 `endlessNodeId`，已通关节点返回 `ENDLESS_NODE_CLEARED`；成功后预扣 5 能量。
- **`battle/finish`**：无尽胜利时标记节点 `cleared = true`、结算 `rewardCores` 与 `drops` PRD 保底掉落、累加 `endlessBestWave`（累计征服裂隙数，用于微信好友榜 `endless_wave`）。
- **`endless/refresh`**：幂等免费增量刷新接口；校验星际矿场通 20 关（否则 `ENDLESS_LOCKED`）、未全通（否则 `ENDLESS_ALL_CLEARED`）、当日免费剩余次数 `> 0`（否则 `NO_FREE_REFRESH`），扣除 1 次当日 `endlessFreeRefresh.usedCount`，不消耗广告次数且不触发广告冷却；返回 `{ refreshed, refreshCount, refreshedCount, freeRefreshLimit, freeRefreshUsed, freeRefreshRemaining, endlessGroup }`。
- **`ad/reward` (`endless_refresh`)**：仅替换 `cleared === false` 节点并保持未通关节点满足任务材料定向保障；若 5 关全通返回 `ENDLESS_ALL_CLEARED`。
- **`endless/next_round`**：幂等接口；校验 5 关全通后免费开启 `roundIndex + 1` 新一组 5 关（同日保留 `endlessFreeRefresh` 已用次数）。

---

## 5. 全星域双指缩放相机（`MapCameraMath.ts`）

- 抽离零引擎依赖纯数学模块 [MapCameraMath.ts](../assets/scripts/ui/MapCameraMath.ts)，统一服务于 `WorldMapView.ts`（全部主线星域）与 `EndlessMapView.ts`（无尽裂隙）：
  - `minScale = Math.max(viewW / worldW, viewH / worldH)`（精确铺满视口、不露黑边）
  - `maxScale = Math.max(1.65, minScale * 1.85)`
  - 双指移动围绕两指中点实时锚定缩放并平滑夹紧边界；抬起一指无缝交接单指拖拽且屏蔽误触；浏览器/编辑器预览额外支持 `MOUSE_WHEEL` 滚轮缩放。
