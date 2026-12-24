# 产品需求文档（PRD）—— 星核奇兵

- 项目 ID：`starcore-squad`
- 状态：`approved`（已与当前仓库实现对齐）
- 目标平台：微信小游戏（AppID：`wx962575936aaeb4b1`，竖屏 `720×1280`，主包 ≤ 4MB）
- 客户端版本基线：Cocos Creator 3.8.8 + `robocore_campaign_save_v1`

---

## 1. 产品目标与核心指标

1. **首日即玩与理解率**：新玩家首次启动直达必赢教学关，通关后自动返回首页并弹出拯救母星故事，缩短理解路径。
2. **中长期闯关留存**：提供 4 大星区 × 50 关 = **200 关主线**（满星 600★）+ 50 关解锁的高难「无尽裂隙」，配合选关像素画暗剪影/点亮图鉴增强收集感。
3. **健康商业化与社交传播**：通过 4 种道具（背包补给 + 局内激励视频）、失败单槽回溯复活、双图微信分享及「晒到游戏圈」构建变现与裂变闭环。
4. **微信包体与真机稳定性**：主包严格 ≤ 4MB，全部高清场景背景与九宫格 UI 皮肤走微信分包（`lobby` / `gameplay` / `audio`），兼容 iOS / Android / 鸿蒙微信真机。

---

## 2. 功能范围与信息架构（7 大页面 + 通用弹层）

| 模块 / 页面 | 代码 Phase / Node | 优先级 | 状态 | 核心能力 |
|---|---|---|---|---|
| **新手教学关** | `playing` (`isTutorial=true`) | P0 | 已上线 | 首次启动自动进入 `8×6` 4 色必赢关 + 跳动指引 + 通关跳首页弹故事 |
| **首页** | `home` (`HomeLayer`) | P0 | 已上线 | 胶囊对齐顶栏（设置 + 星数/晶核）；3D 标题 Logo；履带主角（点击弹故事）；「开始闯关」+ 等宽「无尽裂隙」；底部 4 统一两字入口 **`星区` · `图鉴` · `补给` · `榜单`** |
| **场景选关（星区）** | `select` (`SelectLayer`) | P0 | 已上线 | 胶囊对齐顶栏（返回 + 居中「选择关卡」，不显示星数）；4 场景 Tab；可滚动 `5×10` 像素画缩略图网格（通关点亮 / 未通关暗剪影） |
| **探险图鉴** | `codex` (`CodexLayer`) | P1 | 已上线 | 3 大分区共 9 张图文卡片，介绍晶核、冰封、盲盒、连体、队列规则与策略技巧 |
| **道具补给** | `supply` (`SupplyLayer`) | P1 | 已上线 | 4 种道具图文卡片 + 持久化库存数量 + 领取 `+1`（体验版免费 / 后续接激励广告） |
| **好友榜单** | `rank` (`RankLayer`) | P1 | 已上线 | 3 维度 Tab（关卡进度 / 总星数 / 无尽波次），微信开放数据 API 上报 + 本地头像/昵称展示 |
| **局内搬运** | `playing` (`PlayLayer`) | P0 | 已上线 | 胶囊对齐顶栏（返回 + 设置 + 倍速，居中标题，**无进度条**）；标题下单行修复母星文案；平静操作隐藏静态提示；底部 4 枚纯图标矢量道具按钮 + 库存角标；`待联动` 对齐机制；单槽磁铁点选 |
| **通用弹层** | `ModalLayer` | P0 | 已上线 | 胜利弹窗（星级缩略图 + 完美/破损/残缺文案，无重玩本关）、失败弹窗（单槽回溯复活 + 分享求助 + 重开本关）、设置弹窗（BGM/SFX/震动）、故事弹窗（左对齐）、无尽未解锁提示 |

---

## 3. 已交付美术与平台资产清单

- **品牌与启动页**：
  - `assets/bundles/lobby/title_logo.png`：3D 标题与 Slogan 图片
  - `assets/bundles/lobby/mascot_robot.png`：履带前进式主角机器人
  - `build-templates/wechatgame/splash_title.png`（45.7 KB）+ `first-screen.js`：深空蓝底自定义启动页（替换默认 Cocos Logo）
- **四大场景高清背景（`assets/bundles/gameplay/`）**：
  - `bg_ore.jpg`（星际矿场）
  - `bg_cyber.jpg`（赛博都市）
  - `bg_lab.jpg`（深空实验室）
  - `bg_fortress.jpg`（星际要塞）
- **九宫格透明 UI 皮肤（`assets/bundles/lobby/ui/`，共 8 张）**：
  - `btn_primary.png` / `btn_secondary.png` / `btn_purple.png` / `btn_success.png` / `btn_disabled.png`
  - `panel_modal.png` / `pill_hud.png` / `progress_track.png`（`progress_track.png` 保留在 UI 套件中供复用，局内顶栏已移除进度条）
- **局内纯图标矢量道具（`UIIcons.ts`）**：
  - 多色矢量绘制 `undo`（回溯）、`shuffle`（洗牌）、`plus_slot`（+1槽）、`magnet`（磁铁），看图即懂，无需底部文字。
- **社交分享与插件**：
  - `build-templates/wechatgame/share/share_win.jpg`（94.3 KB）与 `share_fail.jpg`（93.5 KB），均带吸引点击的宣传文案。
  - `build-templates/wechatgame/game.json`：永久合并 `MiniGameCommon` 插件（`provider: "wxaed5ace05d92b218"`），支持结算页一键晒游戏圈。
- **音频分包（`assets/bundles/audio/`）**：
  - `bgm.mp3` + 6 个音效（`sfx_click` / `sfx_dispatch` / `sfx_pickup` / `sfx_prop` / `sfx_fail` / `sfx_victory`）。

---

## 4. 数据持久化与微信 API 契约

- 本地存档键：`robocore_campaign_save_v1`
- 核心字段：
  - `currentLevel`（1..200）、`maxClearedLevel`（0..200）、`levelStars`（1..3）
  - `endlessBestWave`、`endlessCurrentWave`
  - `totalCoresCarried`
  - `tutorialCompleted`（老存档 `maxClearedLevel > 0` 自动置 `true`）
  - `propInventory`: `{ undo, shuffle, extra_slot, magnet }`
  - `userProfile`: `{ nickName, avatarUrl }`
- 微信能力兼容策略：
  - `wx.showShareMenu`：带 `shareTimeline` 尝试 + 失败自动回退到 `{}`，兼容尚未通过微信认证的 AppID（如 `wx962575936aaeb4b1`）。
  - `晒到游戏圈`：使用静态图片拷贝（禁止离屏 Canvas 与 `openlink`），已通过鸿蒙真机实测（`errCode: 0`）。

---

## 5. 验收标准（当前均已达标）

- [x] 新玩家首次启动进入必赢教学关，通关后回首页自动弹出故事弹窗；老存档不重复触发。
- [x] 首页、选关页、局内页顶栏均与微信右上角胶囊按钮水平居中对齐，无遮挡误触。
- [x] 主线 200 关（4×50）平滑波浪递增，选关页支持上下滚动并展示暗剪影/点亮像素画缩略图。
- [x] 普通关 4 槽、困难关及无尽 5 槽、扩容上限 6 槽；连体第 2 排支持 `待联动` 原位保持对齐。
- [x] 205 关自动化基准验证：0 守恒错误、0 死锁不可解关卡。
- [x] 局内底部为纯图标道具按钮（角标显示库存），磁铁为单槽位点选模式。
- [x] 胜利弹窗展示星级缩略图与完美/破损/残缺文案，无重玩本关按钮；失败弹窗仅保留单槽回溯复活。
- [x] 微信小游戏主包 ≤ 4MB，鸿蒙真机启动页、游戏圈发帖正常运行。
- [x] 全部 7 个核心页面完成截图归档（见 `docs/screenshots/01~07*.png`）。
