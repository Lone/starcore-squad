# 《星河奇兵》局内 UI V2 正式拆图与工程接入方案

**版本：V2.0｜状态：已接入 `ant-app` 源码与 `gameplay` 分包**

---

## 1. 接入目标与确认项

基于正式视觉稿及三批拆图产物，在不篡改核心搬运/寻路/连锁/盲盒玩法的前提下完成局内视觉升级：

1. **全关卡统一背景**：所有关卡共用 `assets/bundles/gameplay/bg_gameplay_day.jpg`（`720×1280`，`121 KB`），不再随星域切换（旧 `bg_ore / bg_cyber / bg_lab / bg_fortress` 暂留供非局内页使用）。
2. **顶部导航区不动**：保留现有 `PlayBackBtn`、`PlaySettingsBtn`、`PlayTitle`、`PlaySub` 及其位置与交互。
3. **棋盘与回收舰合图**：使用 `board_ship_composite.png`（`700×620`），内部保留严格 `1:1` 正方形空白深蓝区域（`x=50, y=26, 515×515`，零烘焙网格线），网格线由 `TransportBoard.drawBoardOverlay()` 按关卡 `rows × cols` 动态绘制。
4. **双层可染色 2D 精灵**：
   - 晶核：`crystal_tile_base.png`（按 `cell.colorHex` 染色）+ `crystal_tile_specular.png`（纯白高光不染色）；
   - 机器人：`robot_body_base.png`（白机身/黑面罩/蓝眼/灰履带，**永不染色**）+ `robot_armor_mask.png`（局部肩/胸/头顶装甲白模遮罩，按 `colorHex` 染色），兼容全部 200 关动态色板。
5. **棋盘上方横排 5 个道具按钮**：`回溯 (undo)`、`洗牌 (shuffle)`、`扩槽 (extra_slot)`、`磁铁 (magnet)`、`加速 (speed 1×/2×/3×)`，横排居中于棋盘上方（单键约 `129×66`，间距 `10`），左图标右中文标题、右上角橙色角标，教学关同位置替换为 `TutorialTipLabel`。
6. **停机槽位无标题、满屏宽、动态调格宽、移除黄色连线**：去掉“六个槽位”标题，6 格等分铺满 `panelW = min(fullWidth - 32, 760)`；**移除槽位间黄色连线**（保留队列连锁徽章及底层联合派遣/共同离场逻辑）。
7. **底部队列无标题、无列标题**：去掉“待派遣机器人队列”和“队列 1~4”，每列展示队首机器人（或金色 `blind_box_cube.png`）+ 染色数字角标 + 右上金色连锁标 + 底部横排最多 3 个圆点（盲盒 `?` 圆点严格隐藏颜色与数量），`+N` 剩余深度角标置于列卡左上角避免遮挡第 3 个圆点。
8. **边框满屏宽缩放与回收舰交付消失**：按 `board_ship_composite.png` 金属外框实测尺寸（`x=17..596, w=580, centerX=306.5`；`y=4..617, h=614`）居中缩放至占满屏幕宽度（右侧回收舰超出屏幕暂不裁切）；搬运机器人取到晶核后沿原路退回底部灰槽 `troughY`（`srcY=576`），右行驶入回收舰发光舱门 `shipDoorWorld`（`srcX=588, srcY=531`）后消失并扣减槽位剩余数。

---

## 2. 节点分层（严格隔离 `Sprite` 与 `Graphics`）

遵循 `UIKit.ts` 约定，绝不在同一 Cocos 3.8 `Node` 上混挂 `Sprite` 与 `Graphics`：

1. `PlayBgImage`（`Sprite`，统一 `bg_gameplay_day.jpg`）
2. `PlayThemeBg`（`Graphics`，仅顶部导航区极轻暗渐变，保证晴空背景通透）
3. `PlayBackBtn / PlaySettingsBtn / PlayTitle / PlaySub`（保留现有节点）
4. `BoardShipComposite`（`Sprite`，`board_ship_composite.png`）
5. `BoardGridOverlayGfx`（`Graphics`，动态 `rows×cols` 细网格线）
6. `CrystalPoolLayer`（对象池：双层晶核精灵节点）
7. `RunnerPoolLayer`（对象池：双层小车机器人精灵 + 携带晶核）
8. `BoardFxOverlayGfx`（`Graphics`，冰封 `hp>=2` 霜层 + 磁铁吸附光束）
9. `SlotsPanelV2`（9-slice `panel_glass_blue` + 6 个动态槽位子节点）
10. `QueuePanelV2`（9-slice `panel_glass_blue` + 4 个队列列卡子节点）
11. 上方横排 5 个道具按钮：`UndoBtn / Prop_shuffle / Prop_extra_slot / Prop_magnet / SpeedPropBtn`
12. `TransportBoardGfx / DockAndQueueGfx`（异步加载完成前的矢量兜底层，贴图就绪后自动清空隐藏）

---

## 3. 素材清单（`assets/bundles/gameplay/`，共 25 个运行时文件）

| 路径 | 尺寸 | 9-slice (`L, R, T, B`) | 染色 | 用途 |
|---|---:|---|---|---|
| `bg_gameplay_day.jpg` | `720×1280` | — | 否 | 全关卡统一纯净底图 |
| `ui/board_ship_composite.png` | `700×620` | — | 否 | 棋盘金属框（`515×515` 无内线）+ 底槽 + 右下回收舰 |
| `ui/crystal_tile_base.png` | `128×128` | — | 是 | 2D 菱形晶核灰白明暗底图 |
| `ui/crystal_tile_specular.png` | `128×128` | — | 否 | 晶核纯白高光叠加层 |
| `ui/robot_body_base.png` | `256×256` | — | 否 | 白色机身/面罩/蓝眼/灰履带 |
| `ui/robot_armor_mask.png` | `256×256` | — | 是 | 局部肩/胸/头顶装甲遮罩 |
| `ui/blind_box_cube.png` | `256×256` | — | 否 | 金黄发光 `?` 盲盒方块 |
| `ui/panel_glass_blue.png` | `160×160` | `32, 32, 32, 32` | 否 | 槽位与队列共用外框 |
| `ui/slot_cell_bg.png` | `128×128` | `24, 24, 24, 24` | 否 | 单个停机槽位凹槽底框 |
| `ui/slot_glow_ring.png` | `160×64` | — | 是 | 槽位底部全息椭圆发光环 |
| `ui/icon_slot_lock.png` | `96×96` | — | 否 | 锁定槽位银灰挂锁 |
| `ui/queue_card_normal.png` | `128×128` | `24, 24, 24, 24` | 否 | 队列常规列卡 |
| `ui/queue_card_active.png` | `128×128` | `24, 24, 24, 24` | 否 | 队列金色高亮列卡 |
| `ui/icon_chain_badge.png` | `64×64` | — | 否 | 队列右上角金色连锁徽章 |
| `ui/badge_count_circle.png` | `64×64` | — | 是 | 搬运数量圆底球体填充 |
| `ui/badge_count_rim.png` | `64×64` | — | 否 | 数量圆底白边与外阴影 |
| `ui/queue_dot_color.png` | `48×48` | — | 是 | 横排预览光泽圆点 |
| `ui/queue_dot_mystery.png` | `48×48` | — | 否 | 横排盲盒 `?` 圆点（无数字） |
| `ui/prop_btn_bg.png` | `128×128` | `24, 24, 24, 24` | 否 | 右侧道具磨砂蓝按钮底 |
| `ui/prop_badge_orange.png` | `48×48` | — | 否 | 右侧道具橙色角标底 |
| `ui/icon_prop_undo.png` | `96×96` | — | 否 | 回溯时钟图标 |
| `ui/icon_prop_shuffle.png` | `96×96` | — | 否 | 洗牌 3D 白骰子图标 |
| `ui/icon_prop_expand.png` | `96×96` | — | 否 | 扩槽翠绿 `+` 方块图标 |
| `ui/icon_prop_magnet.png` | `96×96` | — | 否 | 磁铁红银马蹄图标 |
| `ui/icon_prop_speed.png` | `96×96` | — | 否 | 加速金色双箭头 `>>` 图标 |

---

## 4. 关键脚本改动

- **新增** `assets/scripts/game/GameplayVisualView.ts`：负责局内贴图加载与 9-slice `inset` 初始化、`computeLayout()` 多屏比计算（棋盘外框满宽居中、横排 5 道具、`troughY` 与 `shipDoorWorld` 换算）、对象池（晶核 / 搬运机器人）、6 槽位 / 4 队列同步及横向道具按钮构建。
- **修改** `assets/scripts/game/TransportBoard.ts`：
  - 新增 `setCustomLayout(slotXs, queueXs, deliveryTarget, troughY)`，支持 `getSlotWorldPos` / `getQueueItemWorldPos` 读取真实动态屏宽坐标；
  - `loadStage` 调整 `outerPad = 2`、上限 `cellSize = 84`，让 `8×8` 等关卡撑满全屏宽正方内框；
  - `buildPassablePath` 支持回程经 `customTroughY` 底部灰槽驶向 `deliveryTarget`（回收舰发光舱门）后消失并扣减 `docked.remaining`；
  - 新增 `drawBoardOverlay(gridGfx, fxGfx)` 仅绘制动态网格细线、冰封霜层与磁铁光束；
  - 移除兜底 `drawDockAndQueues` 中的槽位内黄色连线。
- **修改** `assets/scripts/game/GameController.ts`：
  - 统一加载与应用 `bg_gameplay_day`；
  - 顶部导航区保持原样；
  - 接入 `GameplayVisualView`、向 `TransportBoard.setCustomLayout` 传入 `shipDoorWorld` 与 `troughY`，并将 5 道具改为棋盘上方横排（教学提示条同位对齐）；
  - 贴图就绪后自动清空旧矢量层防止重影，教学指针自动贴合新队列卡片顶部。

---

## 5. 自适应布局公式（`720×1280` 基准 / 全面屏自适应）

- `panelW = Math.min(fullWidth - 32, 760)`
- `queueH = fullHeight >= 1380 ? 216 : 204`（居中底偏 `max(safeBottom, 24) + queueH / 2`）
- `slotsH = fullHeight >= 1380 ? 124 : 114`（位于队列上方 `12px`）
- `slotW = floor((panelW - 32 - 5×8) / 6)`，`slotH = slotsH - 28`
- `queueCardW = floor((panelW - 32 - 3×10) / 4)`，`queueCardH = queueH - 24`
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
  - 6 槽位无标题铺满屏宽、无黄色连线，锁定槽点击扩槽正常；
  - 4 列队列无面板/列标题，盲盒 `?` 圆点无数字，`+N` 位于左上角不遮挡第 3 个圆点，点击派发与教学引导指针位置准确。
