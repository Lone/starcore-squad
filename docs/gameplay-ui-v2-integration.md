# 《星河奇兵》局内 UI V2 正式拆图与工程接入方案

**版本：V2.0｜状态：已接入 `ant-app` 源码与 `gameplay` 分包**

---

## 1. 接入目标与确认项

基于正式视觉稿及三批拆图产物，在不篡改核心搬运/寻路/连锁/盲盒玩法的前提下完成局内视觉升级：

1. **全局统一背景（2026-12-29 收口）**：原 `gameplay/bg_gameplay_day.jpg` 迁至首屏加载分包 **`assets/bundles/lobby/bg_common.jpg`**（`720×1280`，`121.2 KB`，保留 UUID），通过 `UIHelper.attachCommonPageBackground()` 统一服务对局页（`PlayLayer`，顶部极轻渐变保持晴空通透）、任务页（`MissionLayer`）、仓库页（`WarehouseLayer`）、图鉴页（`CodexLayer`）、榜单页（`RankLayer`）、第 5~10 星域兜底选关页（`SelectLayer`）及后续新建页面。仅首页（`bg_home.jpg`）、星际基地（`bg_base.jpg`）、星域探索（`bg_starmap.jpg`）和前 4 大星域大地图保留专属背景。
2. **废弃页面与图片清理（释放 ~411 KB）**：
   - 删除无入口死页 `SupplyLayer`（`showSupply / renderSupply / rebuildSupplyUI` 及 `GameState / NavigationRouter` 中的 `'supply'` 路由）；
   - 删除 4 张旧版星域背景：`bg_ore.jpg`、`bg_cyber.jpg`、`bg_lab.jpg`、`bg_fortress.jpg`（及 `GameTypes.bgAssetKey` / `bgFrames` / `applySceneBackground`）；
   - 删除 5 张 V2.1 改版后不再使用的旧队列贴图：`queue_card_normal.png`、`queue_card_active.png`、`icon_chain_badge.png`、`queue_dot_color.png`、`queue_dot_mystery.png`。
2. **顶部导航区不动**：保留现有 `PlayBackBtn`、`PlaySettingsBtn`、`PlayTitle`、`PlaySub` 及其位置与交互。
3. **棋盘与回收舰合图**：使用 `board_ship_composite.png`（`700×620`），内部保留严格 `1:1` 正方形空白深蓝区域（`x=50, y=26, 515×515`，零烘焙网格线），网格线由 `TransportBoard.drawBoardOverlay()` 按关卡 `rows × cols` 动态绘制。
4. **双层可染色 2D 精灵（V2.2 晶核可读性升级）**：
   - 晶核：`crystal_tile_base.png` 重绘为饱满切面八角宝石（`78.1%` 不透明填充、中性高亮度灰白切面 `mean RGB ≈ 220.5`，无偏蓝底色）；`crystal_tile_specular.png` 重绘为克制的纯白左上高光边 + 单颗小星点（`3.7%` 占比），所有晶核/携带晶核 `Sprite` 强制关闭 `trim` 防止高光错位拉伸，`gemSize = 0.94 × cellSize`；
   - 机器人：`robot_body_base.png`（白机身/黑面罩/蓝眼/灰履带，**永不染色**）+ `robot_armor_mask.png`（局部肩/胸/头顶装甲白模遮罩，按 `colorHex` 染色），兼容全部 200 关动态色板。
   - **高饱和亮色盘与格数优化**：`ResourceLevels.ts` 弃用原暗沉 `ZONE_COLOR_POOL`，改用 11 色高亮宝石色盘 `VIVID_GEM_PALETTE`，对前景暗色/撞色执行 `sanitizePaletteColors` 清洗，背景分区同步替换为高亮远色（前 25 关 `bgZones = 2`、后续与无尽 `bgZones = 3`）；网格递进调整为 `12×12（1~25关）→ 14×14（26~75关）→ 16×16（76~140关）→ 18×18（141~200关）`，无尽 `16×16 / 18×18`。（注：此处为 V2.2 已接入状态；后续图底分层收窄版将把背景分区改为低彩度冷雾色并统一 `bgZones = 2`，详见第 7 节与 [crystal-figure-ground-narrowed-tech-design.md](./crystal-figure-ground-narrowed-tech-design.md)。）
5. **棋盘上方横排 5 个道具按钮**：`回溯 (undo)`、`洗牌 (shuffle)`、`扩槽 (extra_slot)`、`磁铁 (magnet)`、`加速 (speed 1×/2×/3×)`，横排居中于棋盘上方（单键约 `129×66`，间距 `10`），左图标右中文标题、右上角橙色角标，教学关同位置替换为 `TutorialTipLabel`。
6. **停机槽位无标题、满屏宽、动态调格宽、移除黄色连线**：去掉“六个槽位”标题，6 格等分铺满 `panelW = min(fullWidth - 32, 760)`；**移除槽位间黄色连线**（保留队列连锁徽章及底层联合派遣/共同离场逻辑）。
7. **底部悬浮纵深队列（V2.1 / 可读性增强）**：去掉深蓝外框与深蓝列卡，4 列直接悬浮在 `bg_gameplay_day.jpg` 明亮的浅银白地面上（仅保留极轻薄的浅白磨砂跑道衬底），底部适度下探进安全区（`bottomPad = Math.max(12, Math.round(safeBottom * 0.4))`），高度 `262`（大屏）/ `242`（紧凑屏）。每列采用 4 层现版双层机器人精灵纵向递缩排列（大屏 `[86, 62, 48, 38]`，小屏 `[80, 58, 45, 36]`），**全部 4 层（`d=0..3`）** 均显示清晰容量角标（尺寸 `[38, 30, 26, 24]`、字号 `[20, 16, 15, 14]`，外移至右侧偏下避免被下方机器人遮挡，盲盒隐藏角标）；每个机器人背后配实色圆形光盘，光盘、角标外环与数字色均按明度自适应（深色系配亮白边+白字，浅色系配深海军蓝边+深字，盲盒保持黑金 `?`）；相邻列同排连锁双机绘制金色能量链与双环锁扣；超过 4 个时底部显示加大的深蓝亮边胶囊 `+N`（`68×26` / `68×24`，`18px` 加粗亮黄 `#FEF08A`）。
8. **边框满屏宽缩放与回收舰交付消失**：按 `board_ship_composite.png` 金属外框实测尺寸（`x=17..596, w=580, centerX=306.5`；`y=4..617, h=614`）居中缩放至占满屏幕宽度（右侧回收舰超出屏幕暂不裁切）；搬运机器人取到晶核后沿原路退回底部灰槽 `troughY`（`srcY=576`），右行驶入回收舰发光舱门 `shipDoorWorld`（`srcX=588, srcY=531`）后消失并扣减槽位剩余数。
9. **联动双动画（队首跳槽 + 整列前移 + 盲盒翻转）**：点击派发后队首机器人沿抛物线弧线跃入对应空槽（`0.22s`，起跳拉长→落地微压回弹，飞行中目标槽隐藏静态机器人并延迟派车避免双影）；同帧整列后排向上滑动并逐级放大补位（`0.18s`，第 5 排淡入）；原第 2 排盲盒滑到队首时触发水平翻转揭晓（`scaleX: 1 → 0 → 1`）；连锁双机同步起跳、两列连同金链一起同步前移。

---

## 2. 节点分层（严格隔离 `Sprite` 与 `Graphics`）

遵循 `UIKit.ts` 约定，绝不在同一 Cocos 3.8 `Node` 上混挂 `Sprite` 与 `Graphics`：

1. `PlayBgImage`（`Sprite`，统一 `lobby/bg_common.jpg`）
2. `PlayThemeBg`（`Graphics`，仅顶部导航区极轻暗渐变，保证晴空背景通透）
3. `PlayBackBtn / PlaySettingsBtn / PlayTitle / PlaySub`（保留现有节点）
4. `BoardShipComposite`（`Sprite`，`board_ship_composite.png`）
5. `BoardGridOverlayGfx`（`Graphics`，动态 `rows×cols` 细网格线）
6. `CrystalPoolLayer`（对象池：双层晶核精灵节点）
7. `RunnerPoolLayer`（对象池：双层小车机器人精灵 + 携带晶核）
8. `BoardFxOverlayGfx`（`Graphics`，冰封 `hp>=2` 霜层 + 磁铁吸附光束）
9. `SlotsPanelV2`（9-slice `panel_glass_blue` + 6 个动态槽位子节点）
10. `QueuePanelV2`（无外框，直接悬浮于浅银白地面：浅白磨砂跑道层 `QueueLaneGfx` + 4 列递缩双层机器人堆栈 + 跨列金链层 `QueueLinksGfx`）
11. `JumpAnimLayer`（顶层抛物线跳槽动画对象池）
12. 上方横排 5 个道具按钮：`UndoBtn / Prop_shuffle / Prop_extra_slot / Prop_magnet / SpeedPropBtn`
13. `TransportBoardGfx / DockAndQueueGfx`（异步加载完成前的矢量兜底层，贴图就绪后自动清空隐藏）

---

## 3. 素材清单（统一背景 `lobby/bg_common.jpg` + `gameplay/ui/` 19 个运行时 PNG）

| 路径 | 尺寸 | 9-slice (`L, R, T, B`) | 染色 | 用途 |
|---|---:|---|---|---|
| `lobby/bg_common.jpg` | `720×1280` | — | 否 | 全局统一通用背景（首屏预加载，零延迟） |
| `ui/board_ship_composite.png` | `700×620` | — | 否 | 棋盘金属框（`515×515` 无内线）+ 底槽 + 右下回收舰 |
| `ui/crystal_tile_base.png` | `128×128` | — | 是 | 饱满八角切面晶核灰白底图（`78.1%` 填充，中性亮灰） |
| `ui/crystal_tile_specular.png` | `128×128` | — | 否 | 晶核左上细锐高光边 + 单颗小星点（`3.7%`，`trim=false`） |
| `ui/robot_body_base.png` | `256×256` | — | 否 | 白色机身/面罩/蓝眼/灰履带 |
| `ui/robot_armor_mask.png` | `256×256` | — | 是 | 局部肩/胸/头顶装甲遮罩 |
| `ui/blind_box_cube.png` | `256×256` | — | 否 | 金黄发光 `?` 盲盒方块 |
| `ui/panel_glass_blue.png` | `160×160` | `32, 32, 32, 32` | 否 | 6 槽位外框 |
| `ui/slot_cell_bg.png` | `128×128` | `24, 24, 24, 24` | 否 | 单个停机槽位凹槽底框 |
| `ui/slot_glow_ring.png` | `160×64` | — | 是 | 槽位底部全息椭圆发光环 |
| `ui/icon_slot_lock.png` | `96×96` | — | 否 | 锁定槽位银灰挂锁 |
| `ui/badge_count_circle.png` | `64×64` | — | 是 | 搬运数量圆底球体填充 |
| `ui/badge_count_rim.png` | `64×64` | — | 否 | 数量圆底白边与外阴影 |
| `ui/prop_btn_bg.png` | `128×128` | `24, 24, 24, 24` | 否 | 上方道具磨砂蓝按钮底 |
| `ui/prop_badge_orange.png` | `48×48` | — | 否 | 上方道具橙色角标底 |
| `ui/icon_prop_undo.png` | `96×96` | — | 否 | 回溯时钟图标 |
| `ui/icon_prop_shuffle.png` | `96×96` | — | 否 | 洗牌 3D 白骰子图标 |
| `ui/icon_prop_expand.png` | `96×96` | — | 否 | 扩槽翠绿 `+` 方块图标 |
| `ui/icon_prop_magnet.png` | `96×96` | — | 否 | 磁铁红银马蹄图标 |
| `ui/icon_prop_speed.png` | `96×96` | — | 否 | 加速金色双箭头 `>>` 图标 |

---

## 4. 关键脚本改动

- **修改** `assets/scripts/game/GameplayVisualView.ts`：
  - 新增 `isLightColor` / `drawColorDisc` 明度自适应光盘描边与角标文字色切换；
  - 将 `QueuePanelV2` 改造为直接悬浮于浅银白地面的 4 列递缩双层机器人堆栈，保留连锁能量链与 `+N` 深色胶囊，并强化槽位彩色边框/高光环对比度；
  - 新增 `triggerDispatchAnim`、`stepAnimations`、`hasActiveAnimations`、`clearAnimations` 驱动抛物线跳槽（`0.22s`）、整列前移补位（`0.18s`）、盲盒翻转揭晓与槽位落地回弹（`0.14s`）。
- **修改** `assets/scripts/game/TransportBoard.ts`：
  - 新增 `DispatchedBotEvent`、`DispatchResult`；`dispatchFromQueue(colIdx, landingDelay)` 返回派发事件、实际前移列与揭晓盲盒列，并支持为新落槽机器人设置 `initialCooldown = landingDelay`；
  - 新增 `setCustomLayout(slotXs, queueXs, deliveryTarget, troughY)`，支持 `getSlotWorldPos` / `getQueueItemWorldPos` 读取真实动态屏宽坐标；
  - `loadStage` 调整 `outerPad = 2`、上限 `cellSize = 84`，让 `12×12 ~ 18×18` 关卡撑满全屏宽正方内框；
  - `buildPassablePath` 支持回程经 `customTroughY` 底部灰槽驶向 `deliveryTarget`（回收舰发光舱门）后消失并扣减 `docked.remaining`；
  - 新增 `drawBoardOverlay(gridGfx, fxGfx)` 仅绘制动态网格细线、冰封霜层与磁铁光束；
  - 移除兜底 `drawDockAndQueues` 中的槽位内黄色连线。
- **修改** `assets/scripts/game/GameController.ts`：
  - 统一加载与应用 `bg_gameplay_day`；顶部导航区保持原样；
  - `onQueueColumnClick` 传入 `landingDelay` 并触发 `triggerDispatchAnim`；`update` 驱动 `stepAnimations(dt)` 并保护判负弹窗等待跳槽落地；`enterPlayStage / onUseUndo / shuffle / handlePlayVictory` 调用 `clearAnimations()`；
  - 教学引导指针 `liftY` 自动适配新的悬浮纵深队首高度。

---

## 5. 自适应布局公式（`720×1280` 基准 / 全面屏自适应）

- `panelW = Math.min(fullWidth - 32, 760)`
- `bottomPad = Math.max(12, Math.round(safeBottom * 0.4))`（下探进入安全区但不贴底）
- `queueH = fullHeight >= 1380 ? 262 : 242`（无外框，直接悬浮于浅银白地面）
- `slotsH = fullHeight >= 1380 ? 124 : 114`（位于队列上方 `12px`）
- `slotW = floor((panelW - 32 - 5×8) / 6)`，`slotH = slotsH - 28`
- 悬浮队列 4 列：`queueCardW = floor((panelW - 20 - 3×10) / 4)`；4 层机器人尺寸 `queueH >= 255 ? [86, 62, 48, 38] : [80, 58, 45, 36]`，纵坐标 `[84, 15, -35, -75]` / `[76, 12, -34, -71]`，`+N` 胶囊位于 `-114` / `-106`
- 横排 5 道具：`propGap = 10`，`propBtnW = floor((panelW - 4×10) / 5)`，`propBtnH = 66`，`propY = boardTopY - 33 - 4`
- 棋盘外框满宽缩放：`boardScale = Math.min(fullWidth / 580, availBoardH / 614)`，`boardShipCenterX = (350 - 306.5) * boardScale`（使外框水平居中占满屏宽，飞船超出右侧暂不裁切）
- `innerSize = 515 * boardScale`（恒为 `1:1` 正方形），`troughY` 对应 `srcY=576`，`shipDoorWorld` 对应 `(588, 531)`。

---

## 6. 验收清单

- [ ] 在 Cocos Creator 中打开工程确认自动重导入 25 个新资源无 UUID 冲突或缺失警告；
- [ ] 进入新手关及普通关（含冰封/盲盒/连体关卡）核对：
  - 统一晴空底图全关卡生效；
  - 顶部返回/设置与标题副标题正常；
  - 棋盘外框占满屏幕宽度（高屏比满宽，短屏按可用高度等比收敛），内框为严格正方形且网格线贴合晶核与机器人；
  - 双层机器人与晶核染色正确，白机身/黑面罩/蓝眼/灰履带不染色；
  - 搬运机器人取晶核后退回底部灰槽并驶入右侧回收舰舱门消失，槽位剩余数正确扣减并自动离场；
  - 棋盘上方 5 个横排道具（回溯/洗牌/扩槽/磁铁/加速）点击、角标及磁铁脉冲环正常；
  - 6 槽位无标题铺满屏宽、无黄色连线，彩色边框/亮边清晰，锁定槽点击扩槽正常；
  - 4 列悬浮纵深队列直接落于浅银白地面、无大外框与深蓝列卡，深浅色光盘描边与角标文字色清晰，连锁金链与 `+N` 胶囊正确；
  - 点击队伍触发抛物线跳槽 + 整列前移 + 盲盒翻转揭晓动画，落地回弹且无双影，连续快点与回溯不卡手。

---

## 7. 结算展示与能量规则补充（2026-12-29）

- **图底分层落地方案**：详见 [crystal-figure-ground-narrowed-tech-design.md](./crystal-figure-ground-narrowed-tech-design.md)（收窄版方案二，代码已实施；`ResourceLevels.ts` 外围背景分区由 V2.2 高亮色替换为两档提亮的低彩度冷雾色 `#B5B9DC` 浅雾紫蓝 / `#7C9CB2` 深雾青蓝，内部封闭 `S` 独立为 `#4B5D7A`，前景高亮宝石色盘与槽位数不变；原始设计溯源见 [crystal-figure-ground-plan-v2.md](./crystal-figure-ground-plan-v2.md)）。
- **通关弹窗像素画显隐与样式统一**：
  - 仅在本次结算有物品掉落（`materialsDropped.length > 0`）时展示像素画缩略图及「获得『xxx』掉落物品」标题；无掉落（及无尽模式）隐藏缩略图并自动收紧弹窗高度。
  - 缩略图改为直接读取 `getCampaignLevel(level)`，采用与关卡列表 `WorldMapView.drawPixelArt(..., 'cleared')` 一致的风格（剔除外边界主导背景字符 `bgSym`，仅绘纯净前景像素，深蓝底 `#1E3A5FF0` + 金边 `#FBBF24`），去除旧版裂纹/残缺效果。
- **能量消耗与不退还契约（前后端及云函数 `xhqb-api` 同步）**：
  - 第 1~3 关仅**首通前免费**（`clearCount === 0`），任意已通关关卡（含 1~3 关）重复刷关一律消耗 `3` 能量；
  - `battle/finish` 扩展支持 `'won' | 'failed' | 'abandoned'`，无论主动中途退出（`abandoned`）还是槽满失败重开（`failed`）均严格 `staminaRefunded = 0`（`FAIL_STAMINA_REFUND = 0`）；
  - 局内点击顶部返回（`PlayBackBtn`）或设置中返回首页（`SettingsHomeBtn`）弹出二次确认弹窗，明确提示不退回已消耗的能量；
  - 设置与失败弹窗的「重开本关」按钮直接标注能量消耗（如 `重开本关(-3能量)` / `重开(-3能量)`），能量不足时直接打开能量补给弹窗且不提前终止当前对局。

---

## 8. 超频模块闭环与任务系统 P0/P1 升级（2026-12-29）

- **局内第 5 格「超频」按钮 & 道具/锁定槽位角标规范（已更新）**：
  - 默认搬运速度为 `1×`；棋盘上方 5 个道具按钮角标放大至 **`36×36`**（字号 `22` 加粗 + 深暖棕描边 `#7C2D12`），`> 0` 显示库存数，**`0` 库存（含「回溯」）统一显示白色向右播放小三角图标**（`扩槽` 已满 6 槽显示 `满`、`磁铁` 选槽态显示 `×`）。
  - **回溯补齐 0 库存视频广告**：`onUseUndo()` 先校验 `this.board.canUndo()` 再依次消耗本局免费次数 / 背包 `undo` 库存 / 拉起 `prop_undo` 激励视频直回溯并上报 `ad/reward`。
  - **超频三态图标（`icon_prop_speed_1x/2x/3x.png`）与自由调速**：未激活显示冰蓝单箭头 `1×`；消耗 `booster_overclock` 库存或看 `booster_overclock` 视频激活后亮起金环并切至金黄双箭头 **`2×`**，本局内再次点击**不重复扣道具**，按 **`2× → 3×（炽热三箭头）→ 1× → 2×`** 自由切换（超频增益持续生效：派空即释槽 + 结算晶核/掉率 `+20%`）。**右上角角标不再显示 `3×`**，始终统一只表示库存数 / 0 库存播放三角。
  - **短宽屏 `fullHeight` 与三档紧凑队列适配（`resolveQueueLayoutTier`）**：
  - `GameController.ts` `onLoad()` 将 `fullHeight` 下限由 `DESIGN_HEIGHT (1280)` 改为 `Math.max(960, Math.floor(vis.height))`，避免短宽屏（如 `HUAWEI VOL-AL00` `440×744` → `720×1217`）被虚增高度导致顶部偏移、底部队列裁切。
  - 队列与槽位改为三档紧凑规格（略微压低队列高度、适度增加 4 层机器人纵向叠加度，`+N` 胶囊统一读取 `depthPillH` 完整落在跑道内）：
    - 短屏档（`< 1260`）：`queueH=200` / `slotsH=108` / 机器人 `[74,54,42,32]` / 纵坐标 `[58,8,-28,-57]` / 胶囊 `-85`（高 `24`）；
    - 标准档（`1260~1379`）：`queueH=216` / `slotsH=112` / 机器人 `[78,56,44,34]` / 纵坐标 `[64,10,-29,-61]` / 胶囊 `-92`（高 `24`）；
    - 长屏档（`>= 1380`）：`queueH=238` / `slotsH=122` / 机器人 `[84,60,46,36]` / 纵坐标 `[72,12,-31,-66]` / 胶囊 `-101`（高 `26`）。
- **锁定槽位角标化**：移除锁定槽位底部的 `解锁 / 广告解锁` 文字，锁头居中，右上角挂载 `30×30` 橙色角标（非教学关：有 `extra_slot` 库存显示数量，0 库存显示播放小三角）。
  - **派空即释槽防死档**：连体双机需双方均 `dispatchLeft <= 0` 后同步释放；`TransportBoard.pushSnapshot()` 自动将已释槽但在途 `to_cell` 机器人的工作量折算进快照，确保开启超频后使用回溯不丢失容量、不死档。
  - **零库存广告直开 & 仓库领取**：新增 `AdScene = 'booster_overclock'`（复用道具广告位 `adunit-88b3fcbc93021185`，每日 `5` 次 / 冷却 `30s`），局内 0 库存点击可看广告直开并绑定本局 `sessionId`；仓库「道具与图鉴」页同步新增「超频模块」`看广告 +1` 领取卡（并移除「能量与加速」Tab 中的重复静态卡）。
- **任务系统 P0 + P1 升级（云函数 `xhqb-api` 与单机同构引擎 `LocalGameEngine.ts` 同步）**：
  - 扩充至 **15 条建设/里程碑委托**（覆盖 1~120 关及建筑 1~5 级）与 **12 条每日委托池**（新增 `use_overclock`、`collect_material(targetQuality)` 与 6 关推进）；
  - 每日委托改为 **按玩家可达阶段分层（Tier 优先 + 同日确定性哈希 + 优先不同 `eventType`）** 抽样，并自动清理超过 3 天的历史记录；
  - 通讯塔倍率**仅加成 `daily` 每日委托**，任务卡片实时展示加成后晶核，领奖 Toast 展示完整晶核与物品；
  - 新增 **每日全清活跃宝箱**（按解锁最高星域动态定档，含晶核 + 能量包 + 道具/超频/对应品质材料）与 **「一键领取」**（`mission/claim_all`）；
  - 精准化 `jumpTarget`（`BasePageView` 高亮并滚动至 `highlightBuildingId`，`WorldMapView` 聚焦至 `initialFocusLevel`）及智能默认 Tab。

---

## 9. 弹窗 UI 美化、质感 3D 按钮与全站统一图标体系（2026-12-30）

### 9.1 全站 22 枚统一风格 3D 图标（`assets/bundles/lobby/ui/icons/`）
- 统一采用 **冰青白高光 + 晴空/钴蓝切面 + 柔和靛紫/蓝紫轮廓与内阴影** 的光泽 3D 卡通科幻风格（`96×96 RGBA`，主体居中适应 `78×78` 安全框，绿幕 `#00FF00` 抠图去溢色）：
  - **保留 6 枚原有一致图标**：`icon_rank`、`icon_settings`、`icon_planet`、`icon_supply`、`icon_codex`、`icon_core`；
  - **替换 2 枚风格不一致图标**：`icon_lock`（原冷灰扁平挂锁）、`icon_star`（原粉晕五角星）；
  - **新增 14 枚通用 UI 图标**：`icon_play`、`icon_replay`、`icon_revive`、`icon_share`、`icon_home`、`icon_close`、`icon_infinity`、`icon_alert`、`icon_shield`、`icon_energy`、`icon_music`、`icon_sound_on`、`icon_sound_off`、`icon_vibrate`。
- 均已通过 Cocos Creator 资产库注册为 `sprite-frame`（`hasSubFrame: true`），由 `UIKit.ts` 的 `ALL_UI_ICON_KEYS` 与 `UI_ICON_TO_ASSET_KEY` 集中管理与预加载。

### 9.2 升级 9-Slice 金属质感按钮与装甲弹窗框架（`assets/bundles/lobby/ui/`）
- **5 款 3D 斜切金属质感按钮底板（`180×68 RGBA`，`SKIN_INSETS: [26, 26, 15, 16]`）**：
  - `btn_primary.png`（琥珀金主操作）、`btn_secondary.png`（蓝钢青次操作）、`btn_success.png`（翡翠绿正向/开启）、`btn_purple.png`（皇家紫无尽/特殊）、`btn_disabled.png`（冷钢灰弱化/禁用/退出）。
- **装甲科幻弹窗框架（`panel_modal.png`，`320×220 RGBA`，`SKIN_INSETS: [52, 52, 52, 52]`）**：
  - 钢蓝倒角边框 + 冰青发光四角护甲 + 均匀深午夜蓝 `#0B1836` 内屏，支持短/高弹窗无畸变九宫格拉伸。

### 9.3 通用组件与弹窗主次层级规范（`UIKit.ts` / `UIHelper.ts` / `GameController.ts`）
- **`UIKit.ts`**：新增 `ALL_UI_ICON_KEYS`、`UI_ICON_TO_ASSET_KEY`、`resolveIconAssetKey()`、`preloadIcons()` 与 `bindIconControlled()`（支持 `sound_on ↔ sound_off`、`alert ↔ shield` 等动态切换且严格隔离 `Sprite` 与兜底 `Graphics`）。
- **`UIHelper.ts`**：
  - `createButton()` 增加 `inferButtonSkin(bgHex)` 自动皮肤推断（省略 `skin` 时也会自动挂载质感 3D 按钮）；避开两侧斜切倒角的加大安全内边距；已映射图标自动通过 `UIKit.bindIconControlled` 渲染 3D 图片图标（矢量兜底）；亮色按钮文字自动开启深色投影增强对比。
  - `createIconButton()` 同样支持自动绑定已映射的 3D 图片图标。
- **`GameController.ts` 弹窗规范**：
  - **统一弹窗框架（`clearAndShowModal`）**：深色遮罩（`alpha=212`）+ 顶部装饰标题带 + 强调色发光分割线与菱形端饰 + `30px` 带投影标题 + 右上角 `52×52` `home_btn_round` 圆形关闭按钮（`icon_close.png`）。
  - **首页危机警报按钮（`HomeEventAlertBtn`）**：切至 `bindIconControlled`（`icon_alert` / `icon_shield`）。
  - **多按钮主次层级**：
    - `showQuitBattleConfirmModal`：内嵌文案底框；左弱次要「确认退出」（`188×56` `btn_disabled`）+ 右大主操作「继续挑战」（`260×66` `btn_primary` + `icon_play`）。
    - `showSettingsModal`：三行设置改用 `icon_music` / `icon_sound_on` / `icon_sound_off` / `icon_vibrate` 图片图标；局内双层排版（顶部全宽主操作「继续游戏」`420×68` `btn_primary` + 底部并列次级「重开本关」`220×54` `btn_secondary` 与「返回首页」`220×54` `btn_disabled`）。
    - `showStaminaRefillModal`：顶部状态胶囊配 `icon_energy` + 双列能量包卡片（`228×134`）+ 底部全宽主按钮（`468×72` `btn_primary`）。
    - `showVictoryModal`（主线/无尽）与 `handlePlayStuck`：说明文案置入深色内嵌底框；主 CTA 加宽至 `392×74`，次级操作行下沉并收窄至 `210×54`。
    - `showSpaceEventModal`、`tryShowDailyBriefingModal`、`showNetworkRetryModal`、`showUnlockSceneAdModal`、`showUnlockLevelAdModal`：统一内嵌底框、白字投影主按钮，简报弹窗去除 Emoji 前缀改用统一 3D 图片图标。

---

## 10. 进局延迟治理与秒进优化（2026-12-30）

针对首页、星域详情、无尽详情、胜利下一关、重开本关等全部入口存在的 `0.5s~2s` 进局延迟，实施 P0 + P1 四项优化：

1. **乐观秒进 + 后台权威校验（`GameController.ts` / `GameState.ts`）**：
   - `requestAndEnterBattle()` 先在本地执行解锁、星域封锁（`alien_blockade`）、能量是否足够等快速预检，随后**同帧**构造/命中缓存棋盘、乐观预扣本地体力并立即切入对局页渲染；
   - `prevSettleWait -> ApiClient.startBattle()` 在后台异步回填 `sessionId` 与服务端权威体力快照（`remainingStamina` / `nextRegenInSeconds`），取消开局后的冗余 `refreshFromServer()`；
   - `settleBattleExitIfNeeded`、`enqueueVictorySettle`、`onUseOverclock` 均支持安全等待 `sessionReadyPromise` 解析，确保秒退/秒开超频/极速通关均不丢账、不乱序；若云端罕见拒绝开局（体力不足/封锁/断网），则回退至原页面并弹出对应提示或补给/危机弹窗。
   - 顺手修复 `enqueueVictorySettle` 无掉落时嵌套查找 `WinDetailBox/WinDetail` 与 `WinEndlessDescBox/WinEndlessDesc` 失败的问题。
2. **关卡求解 LRU 缓存与空闲预生成（`ResourceLevels.ts`）**：
   - 为 `generateCampaignStage(level, seedOffset)` 与 `generateEndlessNodeStage(cfg)` 增加容量 `12` 的 LRU 模板缓存，并强制深拷贝 `cells` 与 `queues` 防止对局状态污染缓存；
   - 新增 `prewarmCampaignStage` / `prewarmEndlessNodeStage`，在首页停留、打开关卡/无尽详情弹窗、通关弹窗（下一关）时通过 `setTimeout(60ms)` 空闲预热，消除主线程 `70~120ms`（手机端 `200~500ms`）求解阻塞。
3. **晶核/小车/跳槽对象池分帧预热（`GameplayVisualView.ts`）**：
   - 新增 `prewarmPoolsStep(324, 36)`，非对局期间在 `update()` 中分帧预创建 `324` 个晶核、`12` 个小车与 `4` 个跳槽节点，消除首次进入 `16×16/18×18` 大棋盘时的节点创建尖峰。
4. **云函数 `battle/start` 事务瘦身（`xhqb-api/engine.js` / `LocalGameEngine.ts` / `ApiClient.ts`）**：
   - `battle/start` 改用基于 `sha1(openid:requestId)` 的确定性主键 `bs_<24hex>` 执行 `tx.getSession(id)` O(1) 幂等点查，替代事务内 `where({ openid, requestId }).limit(1).get()` 扫描；
   - 扣减体力后直接计算并返回 `nextRegenInSeconds`，双端 `LocalGameEngine.ts` 保持 100% 契约同步。

---

## 11. 仓库「能量与加速 / 道具与图鉴」图标与排版修复（2026-12-31）

- **「能量与加速」4 枚 16×16 透明底像素画图标（`MaterialPixelArt.ts` `WAREHOUSE_ITEM_PIXEL_ARTS`）**：`stamina_pack_small`（小型能量包）、`stamina_pack_medium`（中型能量包）、`stamina_refill`（紧急能量补给）、`booster_build_speedup`（工坊加速卡）。
- **「道具与图鉴」复用已有正式图标贴图（`WarehousePageView.ts` `createFramedBundleIcon`）**：直接复用 `gameplay/ui/icon_prop_undo.png`、`icon_prop_shuffle.png`、`icon_prop_expand.png`、`icon_prop_magnet.png`、`icon_prop_speed_2x.png` 与 `lobby/ui/icons/icon_codex.png`（矢量 `drawUIIcon` 兜底）。
- **`MaterialIconView.ts`**：抽取共享 `drawPixelArtGrid()`，支持 `borderHex` 与像素画复用 `createMaterialIconNode()`。
- **`WarehousePageView.ts` 排版修复**：修复 `buildStaminaTab` 卡片高度 `130` 与步进 `126`/`128` 导致的 2~4px 重叠错位，统一改为 `132px` 高 + `14px` 间距（`146px` 步进），并为「能量与加速」「道具与图鉴」全部卡片统一配置左侧 `80×80` 图标框 + 中间 `360px` 左对齐文案 + 右侧操作按钮。

---

## 11. 星域全通解锁与引导动画（2026-12-30）

完整方案见 [scene-complete-guide-tech-design.md](./scene-complete-guide-tech-design.md)（V2.4，已实施并实机取证）。与本文档 UI 体系相关的落点：

1. **解锁阈值 15 → 20（三端同步）**：`GameTypes.ts` / `LocalGameEngine.ts` / 云函数 `config.js` 的 `SCENE_UNLOCK_PREV_CLEARED` 统一为 20（前一星域全通才解锁，广告主动解锁除外）；星图铭牌与广告解锁弹窗文案读常量自动跟随。未发布无存量用户，不做迁移。
2. **通关弹窗引导态（`showVictoryModal` 战役分支）**：本星域 20 关严格全通时新增 `WinSceneGuideBox` 引导条（496×56，描边取目标星域 accentHex），主按钮改「前往星域」、次按钮行「继续第 N+1 关 / 返回首页」，分享战绩下沉底部下划线链接。panelH +64（752/580），星级行上移 32、其余元素下移 32、引导条 y 固定（200/124），四组合实测无重叠。第 200 关保留「进入无尽裂隙」分支不动。
3. **失败弹窗补「返回首页」（`handlePlayStuck`）**：三按钮 168×54 等距排布（分享求助/重开本关/返回首页），panelH 476→490；复用 §10 的「立即切页 + 后台结算 + settleGate」链路，不新增网络等待。
4. **星图解锁动画（2.2s 三幕，零新增素材）**：航道点亮（贝塞尔光球+尾迹）→ 星球觉醒（降暗恢复全彩 + back-ease 弹跳 + 2 圈冲击波）→ 铭牌翻转（锁→星数 + 顶部浮标）。弹跳用启动时 `baseScale` 快照绝对赋值防累乘；可点击跳过；`update()` 开头统一切页清理（防 home 分支提前 return 跳过）。
5. **等结算回包再播（D6）**：首通瞬间未回包时先聚焦滚动并挂 `starMapUnlockFxWait`（token 竞态防护），`resolveUnlockFxWait` 纯函数判定 play/fallback/cancel/keep；2.5s 超时走兜底冷蓝脉冲（不做假装解锁视觉）；切页/点击/重建即取消不补播。
6. **首页全通跳转（D5，只改路径）**：`maxClearedLevel >= 200` 时主按钮点击跳星图聚焦创世奇点；按钮皮肤/文字/体力角标/进度胶囊一律不动（胶囊任务优先、无任务才显示关卡进度）。
7. **路由契约**：「前往星域」走 `navigateReplace`（play 栈顶被星图顶替，返回精准回进局前页面）；完整链路 `home → starmap → select → play` 深度 4 时选关/对局页出现回首页快捷按钮；关卡详情弹窗不入栈。

---

## 12. 能量补给续进、跳关主线保护、危机行动对局与星图顶边滚动（2026-12-31）

1. **能量补给后自动进入对局（`GameController.ts`）**：
   - `showStaminaRefillModal(pendingEntry?: PendingStaminaEntry)` 支持携带 `{ requiredStamina, onReady }`；覆盖战役、无尽、服务器拒绝兜底、失败重开与设置重开全部入口（首页主动点击能量条不传参）。
   - 使用能量包或激励视频恢复后，若实时能量 `>= requiredStamina` 则自动关闭补给弹窗并直接进入目标对局；若仍不足则更新缺口提示并保留续进上下文。
   - `getStageStaminaCost` 统一对齐 `getCampaignStaminaCost` 与 `getEndlessStaminaCost(tier)`，并对 `event` 模式返回 `0`。
2. **广告跳关不连锁解锁 & 回星域（三端同步）**：
   - `GameState.ts`、`LocalGameEngine.ts` 与云函数 `xhqb-api/engine.js` 同步移除 `isLevelUnlocked` 中对 `level - 1` 的直接放行，改为 `areAllPriorLevelsInSceneCleared` / `isLevelSequential` 严格按星域内连续顺序解锁（仅星域首关、广告解锁关、已通关关例外）。
   - `battle/finish` 仅在当前关之前同星域关卡均已通关时推进 `account.currentLevel`，并自动跳过已通过的广告跳关；跳关本身不改变 `currentLevel` 且不顺带解锁 `level + 1`。
   - 战役通关弹窗检测到非主线顺序跳关时，主按钮改为 **`返回星域`**（`navigateReplace` 回到该星域），次按钮行提供 **`主线第 X 关`** 与 **`返回首页`**。
3. **突发危机改为随机对局（`mode: 'event'`，三端同步）**：
   - `GameTypes.ts`、`NavigationRouter.ts`、`ApiClient.ts`、`LocalGameEngine.ts`、`xhqb-api/engine.js` 新增 `event` 对局模式；护盾满充拦截捷报仍保留直接领取 `event/resolve`。
   - `ResourceLevels.ts` 新增 `generateEventStage` / `createEventStageStepper`：固定 **16×16 画幅 + 6 初始槽位**，`0` 能量消耗，隐藏超频模块按钮。
   - 点击危机弹窗出击按钮时仅校验晶核与材料足够、**不预扣**；失败/退出零损失且事件保留并可「再次出击」；**通关后原子扣除修复物资、追回被劫材料、发放事件回报并解除危机**，专属结算弹窗主按钮 **`完成修复`** 返回首页。
4. **星域页面上方星域从屏幕顶端显现（`GameController.ts`）**：
   - `StarMapScrollView` 视口上边界拉至 `this.fullHeight / 2`，将 `StarMapHeader`、`StarMapBottomPanel`、`StarMapMilestoneBtn` 置顶于滚动视口之上。
   - 保留 `starMapFocusVy` 对选中星球的视觉居中停靠，并将对称 `edgeFade` 改为非对称淡出（仅底部面板侧提前柔隐，顶部星域从屏幕最顶端完整滑入）。
5. **全量弹窗排版规范审查与修复（`GameController.ts`）**：
   - 全局高度钳制：`clearAndShowModal` 统一通过 `clampModalHeight` 限制在 `MODAL_MIN_HEIGHT = 420` ~ `MODAL_MAX_HEIGHT = 860`（且不超过屏幕安全区可用高度），防止短弹窗过扁或长弹窗溢出；单条简报/引导等短动态弹窗正文区在标题与底按钮之间垂直居中。
   - 统一硬性边距约束：标题栏底线 `ModalHeaderBand` 位于 `+panelH / 2 - 76`，正文顶边 `<= +panelH / 2 - 90`（`>= 14px` 间隙），底部元素底边 `>= -panelH / 2 + 30`，相邻区块间距 `>= 12px`。
   - 修复 9 处弹窗重叠或贴边问题：`showBaseShieldChargeModal`（护盾充能）、`tryShowDailyBriefingModal`（星河领航简报）、`showBaseRequirementModal`（基地建造/升级引导）、`showSpaceEventModal`（突发危机事件）、`showStaminaRefillModal`（能量补给）、`showUnlockSceneAdModal` / `showUnlockLevelAdModal`（广告解锁）、`showCampaignLevelDetailModal` / `showEndlessNodeDetailModal`（关卡/裂隙详情）及 `showVictoryModal`（事件/无尽/战役结算）。

---

## 13. 柔和圆润按钮体系与书签卡统一导航升级（2026-12-31）

1. **9-slice 贴图资产升级（`assets/bundles/lobby/ui/`，4× 超采样透明底 RGBA）**：
   - 重制 5 张全站通用圆润轻立体按钮贴图（`220 × 64`，圆角 `r = 14.5px` 保留 `25px` 垂直平直边，`SKIN_INSETS = [22, 22, 20, 24]`，四角隐形 `alpha=1` 锚点防 auto-trim 偏移）：`btn_primary`（暖橙琥珀）、`btn_secondary`（极光天蓝）、`btn_success`（翡翠薄荷）、`btn_purple`（星云幻紫）、`btn_disabled`（雾蓝磨砂）。确保最小按钮高度 `44px` 时无任何尖角压缩失真。
   - 新增 2 张书签卡贴图（`240 × 76`，`SKIN_INSETS = [30, 30, 30, 4]`）：`tab_bookmark_active`（极光青蓝玻璃高光，底边无硬框无缝过渡）、`tab_bookmark_inactive`（深空磨砂蓝）。已注册至 `UIKit.ts` 并通过 Cocos Creator `sprite-frame` 元数据校验。
2. **复用组件抽象（`UIHelper.ts`）**：
   - `drawSoftGlassCard`：统一 `20px` 圆角半透明磨砂底 + 柔和细描边 + 顶部 `1.4px` 玻璃反光丝。
   - `drawGlowProgressBar`：统一深空凹槽 + 发光填充 + 顶部高光丝胶囊进度条。
   - `createBookmarkTabPanel`：统一「凸起书签卡 + 无缝衔接玻璃内容承接框」组件（选中书签下沿打通发光边线融进内容区，待领/成品数量改为右上角悬浮珊瑚红圆角数字徽标）。
3. **四页视觉统一改造**：
   - **星际基地（`BasePageView.ts`）**：顶部资源条升级磨砂胶囊并替换为 `icon_energy` / `icon_core` 正式图标；2 项书签卡（`研究与工坊` 含悬浮徽标）；全部卡片、护盾进度条与按钮统一新皮肤。
   - **任务委托（`MissionPageView.ts`）**：顶部摘要条升级磨砂胶囊，「一键领取」挂 `btn_primary`；2 项书签卡（含悬浮红点徽标）；全清宝箱、任务卡片、进度条与按钮统一新皮肤。
   - **战略仓库（`WarehousePageView.ts`）**：3 项书签卡；二级品质筛选升级轻量圆润药丸（带品质色小光点）；材料卡、详情面板、能量与加速卡、道具与图鉴卡统一柔和玻璃与新按钮皮肤。
   - **好友榜单（`GameController.ts`）**：3 维度切换升级为统一书签卡与玻璃承接框，与上述三页视觉完全一致。
   - **星域探索底部按钮与交互引导（`GameController.ts`）**：`EnterSectorBtn` 改为新圆润 `btn_primary` + 动态文案（`进入星域` / `解锁星域` / `解除封锁`）；未解锁星域不再置灰并持续保留呼吸光效与斜向流光，右上角挂载与局内道具同款的 `36×36` 橙色视频角标（`gameplay/ui/prop_badge_orange`）；切换星域时底部按钮轻弹提示，再次点击已选中星域时弹出跳动气泡箭头引导玩家点击底部按钮。

---

## 14. 全 10 星域全景选关大地图补齐（星域 5~10，2026-12-31）

1. **资源生成与分包切片（`qwen-image-3.0-pro`，`1024*1536` → `1200 × 1800` `1 × 2` 切片，JPEG Q84）**：
   - 补齐 6 个中后期星域的全景选关大地图分包，均配置为微信小游戏 `subpackage`（按需加载）并通过 `nodeSkinBundle` 复用既有节点三态框（节省包体并保持风格统一）：
     | 星域 | 关卡 | 分包名 | 复用节点框 (`nodeSkinBundle`) | 切片合计 | 主环境光 |
     |---|---|---|---|---|---|
     | 5. 流光星云 `luminous_nebula` | 81~100 | `map_nebula` | `map_cyber` | `447.6 KB` | `#F472B6` |
     | 6. 双星回廊 `binary_corridor` | 101~120 | `map_binary` | `map_mine` | `443.7 KB` | `#FB923C` |
     | 7. 脉冲星渊 `pulsar_abyss` | 121~140 | `map_pulsar` | `map_lab` | `410.5 KB` | `#22D3EE` |
     | 8. 失落星穹 `lost_ruins` | 141~160 | `map_ruins` | `map_lab` | `452.8 KB` | `#34D399` |
     | 9. 视界边缘 `event_horizon` | 161~180 | `map_horizon` | `map_cyber` | `383.6 KB` | `#A78BFA` |
     | 10. 创世奇点 `genesis_singularity` | 181~200 | `map_genesis` | `map_fortress` | `577.0 KB` | `#FDE047` |
   - 6 个新分包底图合计 **`2.65 MB`**（`2715.2 KB`）。
2. **坐标精校与配置注册（`WorldMapConfig.ts`）**：
   - 全部 120 个新增关卡节点（含 12 个攻坚 Boss 位：`90/100/110/120/130/140/150/160/170/180/190/200`）与 `routeWaypoints` 均经 `10×10` 归一化标尺图与 pin 叠加图逐一核对，确保落于真实圆台/桥梁之上且无节点重叠或路径交叉。
   - `WORLD_MAP_CONFIGS` 现完整覆盖全部 10/10 星域（1~200 关）。
3. **完整性单测（`tests/world-map-config.test.mjs`）**：
   - 校验 10 个星域均已配置 `WorldMapSceneConfig`、每星域严格覆盖 20 关且第 10/20 关为 Boss、200 个节点与拐点在安全边界内且间距 `>= nodeSize * 0.85`、全部底图切片/节点三态框文件与分包 `.meta` 均正确配置。

---

## 15. 主线自愈、榜单防空白、多建筑并发施工计时、引导统一与道具上限/每日超频（2026-12-31）

1. **首页主线入口自愈（`GameState.ts` / `LocalGameEngine.ts` / `xhqb-api/engine.js` / `GameController.ts`）**：
   - 三端统一 `computeMainlineLevel` / `getMainlineLevel()`：优先返回首个「星域已解锁 + 前置全通 + 未通关」的主线顺序关卡。
   - `player/state` 与 `battle/finish` 自动校正并自愈历史异常 `account.currentLevel`（解决非主线广告解锁关导致首页“开始闯关”误报未解锁的问题）；200 关全通判断改为 `Object.keys(levelStars).length >= 200`。
2. **好友榜偶现空白修复（`openDataContext/index.js` / `GameController.ts`）**：
   - 开放数据域冷启动立即绘制深空底色与加载文案，`wx.getFriendCloudStorage` 增加防重入与 `8s` 超时兜底。
   - 主域切 Tab/刷新不再先发 `clear`；仅在尺寸真实变化时修改 `sharedCanvas.width/height`；底层增加占位文案，在 `0.25s` / `0.9s` 各轻量补发一次 `renderRank`（复用缓存不重复拉取）并在 `uploadData` 后调用 `markForUpdateRenderData()`。
3. **基地建造与升级耗时（方案 B：多建筑同时独立倒计时）**：
   - `V2Config.ts` 与 `xhqb-api/config.js` 新增 `buildDurationSeconds` 与 `BUILDING_SPEEDUP_CORES_PER_MINUTE = 10`（工坊队列仍保持 `4 晶核/分钟`）：
     - 建造 Lv.0→1：研究站 `60s` / 工坊 `120s` / 通讯塔 `180s`
     - 升级 Lv.1→5：`5 / 15 / 30 / 60 分钟`；母星核心矩阵 1~5 阶：`15 / 30 / 60 / 90 / 120 分钟`
   - 施工中建筑保留既有离线产出/排产功能，禁止同建筑重复发起升级（`BUILDING_UPGRADING`）；多栋建筑可同时倒计时，到点自动完工并推进任务进度。
   - 新增幂等接口 **`base/building/speedup`**（`ServiceContract.ts` / `ApiClient.ts` / 双端引擎）：优先支持消耗 1 张 `booster_build_speedup` 立减 `30 分钟`，否则支持按剩余分钟向上取整 `× 10 晶核/分钟` 立即完工。
   - `BasePageView.ts` 建筑卡片新增施工标签、实时倒计时与发光进度条，完工自动同步刷新；未施工卡片按钮下方标注耗时。
4. **任务与基建引导跳转规则统一（`BaseRequirementHelper.ts` / `GameController.ts` / `WorldMapView.ts` / 双端任务配置）**：
   - **指定关卡** → 进该星域选关页定位该关并显示 `3.5s` 脉冲定位环（星域未解锁则进星图聚焦）。
   - **指定星域（无指定关）** → 已解锁进该星域选关页，未解锁进星图聚焦。
   - **无指定** → 统一跳至主线顺序已解锁位置（`jumpToMainlineLevelSelect`）。
   - 质量掉落任务（`daily_collect_uncommon` / `daily_collect_rare`）动态定位当日已解锁掉落关，无则落主线顺序位置。
5. **全道具上限统一为 `3` + 每日上线赠 1 个超频**：
   - `ITEM_INVENTORY_CAPS`（双端同步）：`undo` / `magnet` / `extra_slot` / `shuffle` / `booster_overclock` / `booster_build_speedup` 全部统一为 **`3`**（能量包维持 `5 / 3`；历史超额不没收，满额后广告/制造拦截、任务/赠礼溢出折算晶核）。
   - `player/state` 按北京时间自然日首次登录自动发放 `booster_overclock ×1`（`dailyLoginGift` 字段），满仓折算 `+50 晶核`；在每日「星河领航简报」弹窗中展示（新手期以轻 Toast 提示）。
