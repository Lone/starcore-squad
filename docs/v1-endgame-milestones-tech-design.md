# 《星河奇兵》V1.0 首发闭环技术方案：星域征服度里程碑 & 母星核心矩阵

**版本：V1.0｜状态：已接入双端引擎与 UI｜更新日期：2026-12-30**

---

## 1. 业务目标

1. **星域征服度里程碑（`20★ / 40★ / 60★` 补三星宝箱）**：从第 1 星域首日（D1）起赋予关卡星级真实回报，在推图受阻或碎片时间驱动玩家回头补刷三星。
2. **母星核心矩阵（`mother_matrix` 5 阶奇观）**：为无尽裂隙产出的金色传说材料、以及 4 座基础建筑满 5 级后的多余晶核提供终局消耗口，呼应开场“拯救母星”主线并在不破坏能量稀缺性的前提下提供永久策略成长。

---

## 2. 星域征服度里程碑契约与数值

- **存档字段**：`doc.sceneMilestones: Record<SceneId, number[]>`（记录每个星域已领取的星数档位）。
- **档位与奖励**（1~10 星域通用，严格受 `ITEM_INVENTORY_CAPS` 与溢出转晶核控制）：
  - **20★（星域探索）**：晶核 `220 + idx × 60` + 对应偏向精良材料 ×1 + 超频模块 ×1
  - **40★（星域压制）**：晶核 `450 + idx × 90` + 对应偏向稀有材料 ×1 + 磁铁/扩槽 ×1 + 小型能量包 ×1
  - **60★（完美征服）**：晶核 `850 + idx × 130` + 对应偏向稀有材料 ×2 + 洗牌 ×1 + 能量包 ×1（第 1~3 星域小型，第 4~10 星域中型）
- **新增 RPC**：`scene/milestone/claim`（`{ sceneId, targetStars, requestId }`），`runIdempotent` 幂等保护，校验 `MILESTONE_ALREADY_CLAIMED` 与 `MILESTONE_NOT_READY`；领奖计入 `earn_cores` 任务。
- **状态与红点**：`player/state` 下发 `sceneMilestones` 数组及 `redDots.sceneMilestone`，联动首页底部「星域」Tab 红点、星图右下「宝箱」入口、星域大地图 `WorldMapView` 左下「宝箱」入口与兜底选关页入口。

---

## 3. 母星核心矩阵（`mother_matrix`）5 阶规格与被动

直接作为 `enabled: true` 建筑接入 `V2_BUILDINGS` 与 `base/building/upgrade`（不参与陨石磁暴随机受损）。

| 阶数 | 通关门槛 | 消耗晶核 | 消耗材料 | 永久被动效果（累加生效） |
|---:|---:|---:|---|---|
| Lv.1 | 20 关 | `2500` | 裂隙星晶 ×1 + 量子充能芯 ×2 | 基地护盾每次普通材料充能 `25% → 35%` |
| Lv.2 | 40 关 | `4000` | 虚空核心碎片 ×1 + 智脑中枢元件 ×2 | 研究站/工坊新排程耗时永久 `-15%` |
| Lv.3 | 60 关 | `6000` | 星渊暗质 ×2 + 高纯量子魔方 ×3 | 关卡精良/稀有材料掉率 `+5%`（仍严格封顶 `90%`） |
| Lv.4 | 80 关 | `8500` | 创世奇点印 ×2 + 星核矩阵芯片 ×3 | 每局免费回溯次数上限 `2 → 3` |
| Lv.5 | 100 关 | `12000` | 4 种传说材料各 ×2 | 每日委托与通关晶核收益永久 `+15%` |

---

## 4. 关键实现文件

- 双端配置：[V2Config.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/data/V2Config.ts)、[config.js](file:///d:/Lone/CrumbColony/ant-app/build-templates/wechatgame/cloudfunctions/xhqb-api/config.js)
- 双端引擎与契约：[engine.js](file:///d:/Lone/CrumbColony/ant-app/build-templates/wechatgame/cloudfunctions/xhqb-api/engine.js)、[LocalGameEngine.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/net/LocalGameEngine.ts)、[ServiceContract.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/net/ServiceContract.ts)、[ApiClient.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/net/ApiClient.ts)
- 状态与防死路引导：[GameState.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/core/GameState.ts)、[BaseRequirementHelper.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/core/BaseRequirementHelper.ts)
- 界面表现：[BasePageView.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/ui/BasePageView.ts)、[WorldMapView.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/ui/WorldMapView.ts)、[GameController.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/game/GameController.ts)
