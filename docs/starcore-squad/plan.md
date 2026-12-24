# UI 与工程实施总览 —— 星核奇兵

## 项目概览

- 项目 ID：`starcore-squad`
- 游戏名称：《星核奇兵》（StarCore Squad）
- Slogan：收集星核，修复母星，拯救世界
- 目标：围绕未来科技 Q 版 3D 履带机甲搬运菱形晶核主题，交付四大星区共 **200 关**像素画闯关、高难「无尽裂隙」、首次教学关、探险图鉴、道具补给、好友榜单、统一九宫格科幻 UI 套件与微信生态完整闭环（主包 ≤ 4MB）。
- 当前状态：**全部核心阶段已完成并同步 GitHub 仓库（`main` 分支）**。

## 已完成阶段

1. **策划与规范（已完成）**：对齐 `gdd.md` / `prd.md` / `interaction.md` / `spec.md` 与 `style-contract.yaml`。
2. **屏幕契约扩展（已完成）**：覆盖 `home`、`level-select`、`codex`、`supply`、`rank`、`gameplay`、`tutorial`、`modals` 全部页面与状态。
3. **美术与 UI 套件交付（已完成）**：
   - 4 大场景高清背景：`bg_ore.jpg` / `bg_cyber.jpg` / `bg_lab.jpg` / `bg_fortress.jpg`
   - 品牌视觉：`title_logo.png`、`mascot_robot.png`（履带式）、`splash_title.png`
   - 8 件无字透明九宫格 UI 组件（已切图、打 Atlas、入 `lobby/ui/` 分包）
   - 4 枚高辨识度多色矢量道具图标（`UIIcons.ts`）
   - 2 张带文案微信分享图：`share_win.jpg` / `share_fail.jpg`
4. **核心玩法与策略升级（已完成）**：
   - 底部入口 + 四向连通剥离、`16×16 → 22×22`（无尽 `24×24`）平滑波浪递增
   - 普通关 4 槽 / 困难关及无尽 5 槽 / 扩容上限 6 槽
   - 连体双机 `待联动` 原位保持对齐、黑金 `?` 盲盒、单槽磁铁点选
   - 205 关求解器基准验证通过（0 守恒错误、0 不可解关卡）
5. **新手引导与社交闭环（已完成）**：
   - `8×6` 必赢「彩虹星核」教学关 + 自动弹出拯救母星故事
   - 微信开放数据 API 好友榜单、双图分享（含未认证账号降级）、`MiniGameCommon` 晒到游戏圈（鸿蒙真机实测 `errCode: 0`）
6. **截图归档与文档同步（已完成）**：
   - 归档 7 张干净主页面截图至 `docs/screenshots/`，全量更新产品与设计文档。

## 屏幕路线

| 顺序 | 页面 ID | 页面 | 模块 | 优先级 | 依赖 | 状态 |
|---:|---|---|---|---|---|---|
| 1 | `home` | 首页 | core | must-have | - | approved |
| 2 | `tutorial` | 新手教学关 | onboarding | must-have | - | approved |
| 3 | `level-select` | 场景选关（星区） | core | must-have | `home` | approved |
| 4 | `gameplay` | 局内搬运 | core | must-have | `home`, `level-select` | approved |
| 5 | `codex` | 探险图鉴 | meta | should-have | `home` | approved |
| 6 | `supply` | 道具补给 | meta | should-have | `home` | approved |
| 7 | `rank` | 好友榜单 | social | should-have | `home` | approved |
| 8 | `modals` | 通用结算与功能弹层 | core | must-have | `home`, `gameplay` | approved |

## 质量门禁

- [x] `gdd.md` / `prd.md` / `interaction.md` / `spec.md` 与实际代码 100% 一致
- [x] `style-contract.yaml` 与 `screen-contract.yaml` 覆盖全部 4 场景与 8 屏契约
- [x] 全部 UI 位图均放置于微信分包或构建模板，主包 ≤ 4MB
- [x] 205 关求解器与守恒基准通过
- [x] 鸿蒙真机启动页与晒游戏圈实测通过
- [x] 7 张主要界面截图归档完毕
