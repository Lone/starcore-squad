# 开发者快速上手与接手指南（starcore-squad）

本文档面向接手《星核奇兵》（Cocos Creator 3.8.8 + 微信小游戏）的研发与策划同学，提供代码结构、调试参数、构建模板与平台避坑说明。

---

## 1. 核心代码目录（`ant-app/assets/scripts/`）

| 文件 | 职责说明 |
|---|---|
| `game/GameController.ts` | 全局主控制器：管理 6 大 Phase（`home`/`select`/`playing`/`codex`/`supply`/`rank`）、教学关流程、顶栏胶囊对齐、全部弹窗、道具使用与微信分享/游戏圈调用 |
| `game/TransportBoard.ts` | 局内核心渲染与模拟：菱形晶核棋盘、底部入口四向连通判定、履带机器人正交 BFS 寻路（不画轨迹线）、槽位调度、`待联动` 对齐（`collapseAlignedQueues()`）、单槽磁铁模式、选关与胜利缩略图绘制 |
| `data/GameTypes.ts` | 四大场景常量（`SCENES`）、`TOTAL_CAMPAIGN_LEVELS = 200`、`ENDLESS_UNLOCK_LEVEL = 50`、`MAX_DOCK_SLOTS = 6` 及 `getPartRepairLore()` 一句话修复母星文案 |
| `data/PixelArtLibrary.ts` | 200 关原创像素画母版数据（色板 + 网格编码） |
| `data/ResourceLevels.ts` | 关卡生成器：200 关平滑波浪递增（`getCampaignTune`）、无尽动态波次（`getEndlessTune`）、反序埋藏 + `canSolveStage` 求解器、`generateTutorialStage()` 必赢教学关 |
| `core/GameState.ts` | 全局状态与本地存档（`SAVE_KEY = 'robocore_campaign_save_v1'`），含 `propInventory`、`tutorialCompleted`、`userProfile` 与预览 URL 参数覆盖 |
| `core/AdService.ts` | 激励视频封装（体验版默认免费回调并提示） |
| `core/AudioManager.ts` | `bgm.mp3` 与 6 个音效管理（受设置弹窗 BGM/SFX 开关控制） |
| `core/BundleLoader.ts` | 微信分包（`lobby` / `gameplay` / `audio`）异步加载封装 |
| `core/GameEvents.ts` | 轻量事件分发 |
| `platform/WechatAdapter.ts` | 微信 API 适配：安全区与胶囊坐标、震动、双图分享（含未认证降级）、`MiniGameCommon` 晒到游戏圈、用户信息与 `wx.setUserCloudStorage` |
| `ui/Theme.ts` | 设计 Token 色板常量 |
| `ui/UIKit.ts` | 九宫格皮肤挂接（使用 `__SkinSprite` / `__SkinFallback` 子节点，避免 `Sprite` 与 `Graphics` 混挂） |
| `ui/UIHelper.ts` | 通用节点、标签、按钮构建工具 |
| `ui/UIIcons.ts` | 程序化多色矢量图标（4 枚纯图标道具、顶栏/底部入口图标、星标、锁、晶核等） |

---

## 2. 分包资源与构建模板

- **分包资源（`ant-app/assets/bundles/`，不计入主包 4MB 限制）**：
  - `lobby/`：`title_logo.png`、`mascot_robot.png`、`ui/*.png`（8 张九宫格贴图）
  - `gameplay/`：`bg_ore.jpg`、`bg_cyber.jpg`、`bg_lab.jpg`、`bg_fortress.jpg`、`item_ore.png`
  - `audio/`：`bgm.mp3`、`sfx_*.mp3`
- **微信构建模板（`ant-app/build-templates/wechatgame/`）**：
  - `first-screen.js` + `splash_title.png`（45.7 KB）：自定义深空蓝底启动加载页，覆盖 Cocos 默认 Logo
  - `game.json`：构建时永久合并官方 `MiniGameCommon` 插件（`provider: "wxaed5ace05d92b218"`）
  - `share/share_win.jpg`（94.3 KB）& `share/share_fail.jpg`（93.5 KB）：带宣传文案的双场景分享图

---

## 3. 浏览器预览调试参数

仅在 `PREVIEW` 环境下生效（实现在 `GameState.ts`）：
- `?tutorial=1` — 强制重置 `tutorialCompleted = false`，直接进入首次新手教学关
- `?level=<1..200>` — 跳转/解锁指定主线关卡（例如 `?level=51` 直接看赛博都市）
- `?scene=<1..4>` — 跳转对应星区（1=矿场, 2=赛博, 3=实验室, 4=要塞）

---

## 4. 微信小游戏与鸿蒙真机避坑记录

1. **AppID 与分享权限**：当前 AppID 为 `wx962575936aaeb4b1`。若未完成微信认证，调用 `wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })` 会报 `no permission`；`WechatAdapter.ts` 已自动捕获并回退到 `{}`，保证主动/被动转发好友正常。
2. **晒到游戏圈（鸿蒙微信）**：
   - 链路② `openlink` 在鸿蒙微信返回 `-3 / -10000400`，**不要启用**。
   - 离屏 Canvas 合成图在部分鸿蒙真机易异常，当前采用 **静态 `share_*.jpg` 直接拷贝** 传给 `MiniGameCommon` 插件，真机已验证 `errCode: 0`。
3. **启动加载页被覆盖问题**：自定义加载图必须独立命名为 `splash_title.png` 并配合 `build-templates/wechatgame/first-screen.js`；若仅替换 `logo.png`，Cocos 每次重建可能会覆盖回默认 Logo。
4. **主包 4MB 上限**：新加高清图片一律放入 `assets/bundles/` 分包；`share_*.jpg` 与 `splash_title.png` 需保持压缩（当前合计约 233 KB）。
5. **编辑器操作安全**：禁止直接手改 `.scene` / `.prefab` / `.anim` / `.meta` 文件；所有文档与截图存放在 `ant-app/docs/`（在 `assets/` 之外，不增加包体）。

---

## 5. UI 组件切图与 Atlas 复现（可选）

若未来需要重新生成 8 件九宫格 UI 皮肤并重新打包（在父工作区存在 `tools/game-ui-design-workflow` 与 `specs/starcore-squad` 时执行）：

```powershell
python "d:\Lone\CrumbColony\tools\game-ui-design-workflow\scripts\split_sprite_sheet.py" "d:\Lone\CrumbColony\specs\starcore-squad\assets\sprites\ui-components\source-sheet.png" --output-dir "d:\Lone\CrumbColony\specs\starcore-squad\assets\sprites\ui-components\items" --zip "d:\Lone\CrumbColony\specs\starcore-squad\packages\ui-components-png.zip" --mode alpha --prefix ui-components --min-area 500 --mapping "d:\Lone\CrumbColony\specs\starcore-squad\mappings\ui-components.yaml" --force
python "d:\Lone\CrumbColony\tools\game-ui-design-workflow\scripts\build_sprite_atlas.py" "d:\Lone\CrumbColony\specs\starcore-squad" --force
python "d:\Lone\CrumbColony\tools\game-ui-design-workflow\scripts\export_engine_manifest.py" "d:\Lone\CrumbColony\specs\starcore-squad" --force
python "d:\Lone\CrumbColony\tools\game-ui-design-workflow\scripts\validate_project.py" "d:\Lone\CrumbColony\specs\starcore-squad" --strict
```
