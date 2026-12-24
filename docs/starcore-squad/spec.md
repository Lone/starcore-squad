# UI 设计规范（Spec）—— 星核奇兵

- 项目 ID：`starcore-squad`
- 主题：**未来科技 Q 版 3D 机甲 × 发光菱形晶核**
- 品牌 Slogan：**收集星核，修复母星，拯救世界**
- 状态：`approved`（已与当前仓库实现及 `contracts/style-contract.yaml` 同步）

---

## 1. 基础画布与安全区

- 设计分辨率：`720 × 1280`（竖屏 9:16）
- 适配策略：背景图等比 `cover` 铺满全屏（兼容 20:9 等超长屏，无上下黑边）。
- 顶栏安全区：运行时动态读取 `wx.getMenuButtonBoundingClientRect()`，让返回 / 设置 / 倍速 / 数据胶囊与微信右上角胶囊水平居中对齐；逻辑兜底 `top >= 64px`。
- 底部安全区：`bottom >= 32px`（叠加设备 Home Indicator）。

---

## 2. 色彩系统与四大场景映射

### 2.1 通用色彩 Token
| Token | 色值 | 用途 |
|---|---|---|
| `action-primary` | `#FF8A1E` | 核心主按钮（开始闯关、下一关、复活等） |
| `action-primary-highlight` | `#FFD08A` | 主按钮顶部高光 |
| `action-secondary` | `#38BDF8` | 次按钮科技青描边 / 矿场主色 |
| `action-endless` | `#C084FC` | 无尽裂隙紫晶主色 |
| `action-undo` | `#34D399` | 翠绿成功 / 回溯 / 深空实验室主色 |
| `action-danger` | `#F87171` | 警告、卡关、失败提示 |
| `surface-canvas` | `#0B1228` | 全局深空底色（含启动页底色） |
| `surface-panel` | `#0D1736` | 弹窗与顶栏半透明毛玻璃底板 |
| `surface-card` | `#182852` | 次级按钮与图鉴/补给/榜单卡片底 |
| `surface-slot` | `#141F42` | 停机槽凹槽底 |
| `text-primary` | `#F8FAFC` | 主标题、核心数字 |
| `text-secondary` | `#B6C4E8` | 副文案、修复母星激励文案 |
| `obstacle-ice` | `#E0F2FE` | 冰封晶核亮白描边 |
| `obstacle-mystery` | `#D4AF37` / `#18181B` | 黑金拉丝金属 `?` 盲盒质感 |
| `obstacle-link` | `#FACC15` | 连体双机金色能量链 |

### 2.2 四大场景专属色板
| 场景 | 关卡 | 主色 Token | 背景色 | 运行时背景图 |
|---|---|---|---|---|
| 星际矿场 | 1~50 | `scene-star-mine: #38BDF8` | `#0F1836` | `bg_ore.jpg` |
| 赛博都市 | 51~100 | `scene-cyber-city: #C084FC` | `#191038` | `bg_cyber.jpg` |
| 深空实验室 | 101~150 | `scene-deep-lab: #34D399` | `#0A1E2E` | `bg_lab.jpg` |
| 星际要塞 | 151~200 | `scene-star-fortress: #FB7185` | `#260F1E` | `bg_fortress.jpg` |

---

## 3. 排版与字号层级

- 语言：简体中文（无衬线系统黑体，数字等宽加粗）
- 标题（品牌/大弹窗）：图片化 `title_logo.png` 或 `32~36px` 加粗
- 栏目标题（页面居中标题）：`30~32px` 加粗
- 修复母星单行激励文案：`18~20px`，单行省略控制
- 按钮文字：`24~28px` 加粗（图标与文字尺寸比例协调）
- 纯图标按钮（顶部工具、局内道具栏）：最小热区 `48×48px`，局内道具按钮高 `78px`

---

## 4. 组件与资产清单（实际落地）

### 4.1 位图资产（全部位于分包或模板目录，不占用主包图片配额）
| 资产路径 | 说明 |
|---|---|
| `assets/bundles/lobby/title_logo.png` | 首页 3D 标题与 Slogan 图片 |
| `assets/bundles/lobby/mascot_robot.png` | 履带式主角机器人（点击打开故事弹窗） |
| `assets/bundles/lobby/ui/btn_primary.png` | 能量橙九宫格主按钮 |
| `assets/bundles/lobby/ui/btn_secondary.png` | 科技青九宫格次按钮 |
| `assets/bundles/lobby/ui/btn_purple.png` | 紫晶无尽九宫格按钮 |
| `assets/bundles/lobby/ui/btn_success.png` | 翠绿九宫格按钮 |
| `assets/bundles/lobby/ui/btn_disabled.png` | 灰蓝禁用九宫格按钮 |
| `assets/bundles/lobby/ui/panel_modal.png` | 深海蓝毛玻璃通用弹窗九宫格底板 |
| `assets/bundles/lobby/ui/pill_hud.png` | 顶栏数据胶囊九宫格底板 |
| `assets/bundles/lobby/ui/progress_track.png` | 通用进度条凹槽（预留复用，局内顶栏已无进度条） |
| `assets/bundles/gameplay/bg_ore.jpg` | 星际矿场背景 |
| `assets/bundles/gameplay/bg_cyber.jpg` | 赛博都市背景 |
| `assets/bundles/gameplay/bg_lab.jpg` | 深空实验室背景 |
| `assets/bundles/gameplay/bg_fortress.jpg` | 星际要塞背景 |
| `assets/bundles/gameplay/item_ore.png` | 菱形晶核参考/图标资产 |
| `build-templates/wechatgame/splash_title.png` | 启动加载页标题图（45.7 KB） |
| `build-templates/wechatgame/share/share_win.jpg` | 胜利分享宣传卡片（94.3 KB） |
| `build-templates/wechatgame/share/share_fail.jpg` | 失败求助分享卡片（93.5 KB） |

### 4.2 程序化矢量绘制（`UIIcons.ts` / `TransportBoard.ts`）
- **道具图标**：4 枚高辨识度多色矢量道具图标（`undo` 回溯、`shuffle` 洗牌、`plus_slot` +1槽、`magnet` 磁铁），局内底部栏**纯图标无底字**，右上角叠库存数量角标。
- **像素画与机器人**：棋盘菱形晶核（含切面高光与冰封白框）、履带搬运机器人、黑金 `?` 盲盒、金色 `#FACC15` 连体链、选关缩略图与胜利弹窗缩略图全部由 `Graphics` 矢量绘制，高分屏绝对锐利且零额外包体。

---

## 5. 关键页面布局约束

- **首页**：顶栏仅保留左设置 + 右双数据胶囊（纯图标+数字）；主角尺寸适中、不完全遮挡光环底盘；「开始闯关」与「无尽裂隙」同宽 `468px` 上下堆叠；底部单行 4 个两字按钮贴安全区。
- **选关页**：顶栏无星数统计；4 场景 Tab；`5 列 × 10 行` 可滚动缩略图网格，列表上下不堆冗余文字。
- **局内页**：顶栏无进度条；棋盘铺满左右有效宽度且两侧不留多余空格；队列第 3 排下方紧凑显示低对比 `+N`；底部 4 枚纯图标道具按钮清爽整齐。
- **图鉴/补给/榜单页**：统一采用胶囊对齐顶栏 + `panel_modal` / `surface-card` 圆角玻璃卡片列表 + 底部安全区留白。
- **故事弹窗**：正文严格左对齐。

---

## 6. 一致性红线

1. **无字底图原则**：所有 AI 生成的 9-slice 按钮、胶囊、弹窗底板严禁烘焙中文文字，全部由 Cocos `Label` 运行时叠加。
2. **主包体积红线**：微信主包必须 ≤ 4MB，新增位图一律放入 `assets/bundles/` 分包。
3. **不混挂组件**：`UIKit.ts` 通过 `__SkinSprite` / `__SkinFallback` 子节点挂接九宫格贴图，严禁在同一节点混挂 `Sprite` 与 `Graphics`。
4. **视觉降噪**：不绘制机器人寻路细线；局内平静操作时隐藏静态提示文字。
