# 核心体验 P0 / P1 优化技术方案（V2.6）

- **日期**：2026-12-31
- **基线**：`ant-app` `3e91303`
- **上游来源**：三方审查报告 `docs/player-experience-review-2026-12-31.md` 及代码/实机核验结论
- **用户决策**：
  1. 范围：同时实施第一批（规则入口提级、机制即时教学、广告与复活语义透明、全站文案口径统一）与第二批（棋盘图底微调与槽位色底、通关成品缩略图与星域征服宝箱进度）；
  2. 星级规则（方案 A）：回溯不扣星；磁铁 / 洗牌 / 扩槽 / 超频（含开局预激活）/ 复活计入扣星；
  3. 0 库存道具与锁定槽位：仅在角标明示「▶广告」，不增加二次确认弹窗。

---

## 1. 对三方报告的关键核验修正

| 报告条目 | 核验结论 |
|---|---|
| P0-1 队列机器人仅靠头盔小圆点 | 与实机不符：队列机器人背后已有完整实心大色盘 + 同色数字角标。真正薄弱的是 **① 棋盘炭黑 `#1E222A` 暗于底板 `#1C2E52`**，**② 停机槽位机器人缺少色底衬**。因此采用冷暖明度阶梯微调 + 槽位色底衬，不推翻满格方案。 |
| P1-2 洗牌不扣星 | 与代码不符：`shuffle` / `extra_slot` / `magnet` / 局内 `overclock` 均 `usedPropCount += 1`；真正漏计的是 **开局预激活超频**（`enterPlayStage` 初始化 `usedPropCount` 写死为 `0`）。 |
| 隐性文案冲突 | 额外发现 `revive_clear` 描述误写「清空槽位」（实际仅回溯 1 槽）；图鉴 `停机调度槽` 标签写 `4~6 槽` 而正文写 `3 槽`。 |
| P1-5 结算成品缩略图 | 复用已有 `createVictoryThumbnail` 方法并兼容 `LargeArtDef`（第 10/20 关 Boss 关）。 |

---

## 2. 六大改造模块与数据契约

### 模块一：规则入口提级、图标语义区分 & 首页侧边按钮可读性
- **局内 `?` 帮助按钮**：`GameController.buildPlayLayer` 在 `PlaySettingsBtn` 右侧新增 `PlayHelpBtn`（`64×64`，`x=-136`），使用与现有图标完全同风格的 3D 冰蓝问号位图 `assets/bundles/lobby/ui/icons/icon_help.png`（`96×96` RGBA，`sprite-frame`，并修复 `UIIcons.ts` `'help'` 矢量兜底弧线方向）。点击打开挂载在 `modalLayer` 的 `showCodexModal()`，**不切路由、不打断/不重开对局**。
- **首页书本按钮语义统一**：`HomeStorySideBtn` 文案由「故事」改为「图鉴」，点击进入 `CodexLayer`；`CodexLayer` 使用 `createBookmarkTabPanel` 升级为 **「玩法图鉴 / 背景故事」** 双书签 Tab。
- **底部导航「基地 / 仓库」图标彻底去重**：新增同风格 3D 冰蓝科幻指挥穹顶图标 `assets/bundles/lobby/ui/icons/icon_base.png`（`96×96` RGBA，`sprite-frame`）绑定至「基地」；原基地使用的补给箱 `icon_supply.png` 转给「仓库」，与右侧「图鉴」的 `icon_codex.png` 清晰区分。
- **侧边按钮标签清晰度**：`UIHelper.createRoundActionButton` 标签字号 `18→20`、位置下移 `6px`、新增 `#060E22F0` `2.6px` 深色描边，容器高度对应增至 `size + 42`。

### 模块二：图鉴补卡 & 关键机制首次即时教学
- **共享规则数据源**：`GameController.getCodexSections()` 统一驱动全屏 `CodexLayer` 与局内 `showCodexModal()`，扩充为 10 张卡（新增 `gem_bg_clear`「全盘清空与灰阶星核」；修正 `停机调度槽` 标签为 `3~6 槽`；术语统一为「连体双机」；星级说明与方案 A 100% 对齐）。
- **新增纯逻辑模块** `assets/scripts/core/MechanismGuideHelper.ts`：
  - 持久化存储键：`xhqb_mech_guide_seen`（JSON 数组，容错解析并过滤非法 ID）。
  - 触发矩阵（仅主线 `mode === 'campaign' && !isTutorial` 且未读时弹出 1 屏 2 句图示提示）：
    - 第 1 关 `lv1_basics`：底部连通入口 + 外围灰阶块同样需清空；
    - 第 3 关 `lv3_mystery`：黑金 `?` 盲盒机甲到第 1 排翻牌揭色；
    - 第 6 关 `lv6_ice`：冰封星核 HP 2，需往返搬运 2 次；
    - 第 15 关 `lv15_linked`：连体双机需双列同时第 1 排 + 2 空槽齐出动。

### 模块三：广告与复活入口语义透明
- `GameplayHudHelper.ts`：`resolvePropBadgeState` 与 `resolveLockedSlotBadgeState` 在 `mode === 'video'` 时统一返回 `text: '广告'`。
- `GameplayVisualView.ts`：严格遵守 **Sprite 与 Graphics 分置独立子节点** 规范，在 `mode === 'video'` 时隐藏圆形橙底 `Sprite`，启用独立 `Graphics` 子节点绘制橙色圆角胶囊 **`▶广告`**（道具按钮 `56×26`，锁定槽位 `50×24`）；矢量兜底层同步显示 `▶广告`。
- `handlePlayStuck` 复活弹窗：
  - 描述框动态展示今日剩余次数（复用 `GameState.instance.checkAdQuota('revive_clear')`）；
  - 主按钮改标 `看广告复活（回溯1槽）`（Mock 模式 `免费复活（回溯1槽）`）；
  - 回溯后校验 `this.board.isStuckFailure()`，仍死局则明确提示继续回溯或用洗牌/磁铁；
  - `FailShareBtn` 由「分享求助」改名「分享战绩」。

### 模块四：全站文案、术语与扣星口径统一
| 位置 | 改动前 | 改动后 |
|---|---|---|
| `V2Config.ts` & `cloudfunctions/xhqb-api/config.js` `booster_overclock.description` | `3 倍极速…` | `开启后默认 2× 极速（可点切 3×/1×）、派空即释槽，结算材料掉率 +20%（不增加额外晶核）。` |
| `V2Config.ts` & `cloudfunctions/xhqb-api/config.js` `revive_clear.description` | `局内续命清空槽位继续挑战` | `观看激励视频回溯 1 个槽位继续挑战` |
| `GameController.enterPlayStage` 超频 Toast | `3× 极速 · 晶核/掉率 +20%` | `2× 速（可点切 3×/1×）· 派空即释槽 · 材料掉率 +20%` |
| `GameController.enterPlayStage` `usedPropCount` | `0` | `meta?.overclockActive ? 1 : 0` |
| `TransportBoard.ts` & 图鉴 | `连锁双机` | `连体双机` |
| `BaseRequirementHelper.ts` | `今日掉落：…` / `还差 N 项条件` | 追加 `（每日轮换）` / `还差 N 项条件未满足` |
| `GameController.showBaseRequirementModal` | `✗ ${title}` | `待补齐 · ${title}` |

### 模块五：棋盘图底分层微调（方案 E）+ 槽位色底衬
- 详见同步更新的 [crystal-figure-ground-narrowed-tech-design.md](./crystal-figure-ground-narrowed-tech-design.md)：
  - 外围浅区 `#9AA6B8`（浅钛银，L 65%）/ 外围深区 `#4E4741`（暖石墨灰，L 28%）/ 内部封闭 `#647286`（精钢蓝灰，L 44%）。
- `GameplayVisualView.sync`：复用机器人后方 `sv.ringGfx` 为入槽机器人绘制圆角同色底衬（alpha 212），并根据 `isLightColor` 自动切换容量数字 `×N` 为深/白高对比度配色与描边。

### 模块六：主线通关结算成就反馈
- 扩展 `createVictoryThumbnail` 入参类型为 `Pick<PixelArtLevelDef, 'grid' | 'palette'>`，通过 `resolveStageArtPattern` 兼容普通关与第 10/20 关 Boss 大图（`getBossLargeArt`）。
- 新增 `buildVictoryMilestoneProgress`，本地即时推算通关后星域星数（`20★ / 40★ / 60★` 征服宝箱），在结算弹窗渲染紧凑进度条。
- 改用显式垂直游标 `cursorY` + `clampModalHeight` 排版，确保「有/无掉落 × 有/无全通引导」4 种状态在短屏与标准屏均无重叠裁剪。

---

## 3. 验收与回归清单

1. 单测：`node --test tests/*.test.mjs`（含新增 `tests/mechanism-guide-helper.test.mjs` 及更新的 `gameplay-hud-helper.test.mjs`、`resource-levels.test.mjs`）0 失败。
2. 云函数单测：`node --test build-templates/wechatgame/cloudfunctions/xhqb-api/test/engine.test.js` 0 失败。
3. 全量求解器回归：战役 1~200 关 + 无尽 1~10 波全部 `canSolveStage === true`，旧方案 D 三色零残留。
4. 构建与部署：Cocos 构建任务 `1797926251560` `state === 'success'` 且 0 error；部署云函数 `xhqb-api`；微信开发者工具模拟器刷新后 `grep -i error` 0 命中。
