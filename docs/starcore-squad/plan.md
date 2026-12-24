# UI 实施计划

## 项目概览

- 项目 ID：`starcore-squad`
- 目标：围绕《星核奇兵》未来科技 Q 版 3D 机器人搬运菱形晶核主题，完成统一设计规范、屏幕契约、两大新场景高清背景（赛博都市 / 深空实验室）及无字透明九宫格科幻 UI 组件套件，并接入 Cocos Creator 3.8.8 微信分包（主包 ≤ 4MB）。
- 当前阶段：第 2 阶段（规范已批准，推进屏幕/组件契约与美术资产生成）。

## 阶段

1. 策划（生成第一步）：批准 `gdd.md` / `prd.md` / `interaction.md`（已完成）
2. 规范：完成并批准 `style-contract.yaml`（已完成）
3. 延展：完成屏幕地图和 `screen-contract.yaml`（进行中）
4. 页面：复用已有已运行原型页并补充场景背景（`bg_cyber`、`bg_lab`）
5. 拆解：生成 8 个无字透明九宫格科幻 UI 组件与 2 张场景背景契约
6. 雪碧图：将组件雪碧图切成语义命名透明 PNG 并打包 ZIP
7. 资产交付：确认语义命名和 9-slice，生成 Atlas 与 Cocos / Generic JSON
8. 验收：运行 `validate_project.py --strict`、Cocos 刷新及浏览器实测

## 屏幕路线

| 顺序 | 页面 ID | 页面 | 模块 | 优先级 | 依赖 | 状态 |
|---:|---|---|---|---|---|---|
| 1 | `home` | 首页 | core | must-have | - | approved |
| 2 | `level-select` | 场景选关 | core | must-have | `home` | planned |
| 3 | `gameplay` | 局内搬运 | core | must-have | `home`, `level-select` | planned |
| 4 | `modals` | 通用结算与提示弹层 | core | must-have | `home`, `gameplay` | planned |

## 页面生成批次

- 批次 1：`bg-cyber`（赛博都市背景）、`bg-lab`（深空实验室背景）
- 批次 2：`ui-kit-sheet`（8 合 1 无字透明九宫格未来科技 UI 组件雪碧图）
- 批次 3：切图打包 Atlas、导出 Cocos 清单并接入 `UIKit.ts` / `UIHelper.ts` / `GameController.ts`

## 组件拆解范围

- 首个批准页面：`home`
- 复用组件：`bg-cyber`、`bg-lab`、`btn-primary`、`btn-secondary`、`btn-purple`、`btn-success`、`btn-disabled`、`panel-modal`、`pill-hud`、`progress-track`
- 页面专属组件：局内像素画板与机器人队列由 `TransportBoard.ts` 动态矢量菱形渲染（保持高清与低包体）

## 质量门禁

- [x] `gdd.md` / `prd.md` / `interaction.md` 已批准
- [x] `spec.md` 无阻断性未决事项
- [x] 样式契约字段完整并已批准
- [x] 页面 ID 与屏幕契约一致
- [x] 源页面批准后才执行组件拆解
- [x] 资源均登记到 manifest
- [x] 校验脚本通过
