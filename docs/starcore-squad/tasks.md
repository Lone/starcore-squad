# 任务清单（starcore-squad）

## 第 1 阶段：品牌与设计规范
- [x] 更新游戏内标题为「星核奇兵」、Slogan 为「机甲集结，搬空星际晶核！」
- [x] 初始化 `specs/starcore-squad/` 工作区并同步 `gdd.md` / `prd.md` / `interaction.md` / `spec.md` / `research.md`
- [x] 执行 `game-ui-specification` 编写统一设计规范 `contracts/style-contract.yaml`
- [x] 用户评审批准 `style-contract.yaml` 与策划三文档（`status: approved`）

## 第 2 阶段：屏幕延展与科幻视觉资产
- [x] 更新 `contracts/screen-contract.yaml`（首页、3场景选关、局内、通用弹层）与 `contracts/component-contract.yaml`
- [x] 生成 `bg_cyber.jpg`（赛博都市，69 KB）与 `bg_lab.jpg`（深空实验室，83 KB）专属高清背景入 `gameplay` 分包（Gemini）
- [x] 生成无字透明未来科技 UI 九宫格组件雪碧图（`qwen-image-3.0-pro`）并切图打 Atlas 导出 Cocos 清单（8 个 PNG 共 139.8 KB 入 `lobby/ui` 分包）

## 第 3 阶段：接入与验收
- [x] 将九宫格 UI 组件（`UIKit.ts` / `UIHelper.ts`）与新背景接入 `GameController.ts`
- [x] 刷新 Cocos 资源、端到端实测并核对微信小游戏主包 ≤ 4MB
