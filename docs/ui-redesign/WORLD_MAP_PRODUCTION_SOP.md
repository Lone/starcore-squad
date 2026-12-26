# 《星核奇兵》开放式场景选关地图生产流程（SOP V1.0）

> 本文档基于 **「星际矿场（`star_mine`）」50 关开放式地图** 实际落地流程沉淀而成。  
> 后续新增「星环天区（`cyber_city`）」「深空实验室（`deep_lab`）」「星际要塞（`star_fortress`）」及任意新星域时，按本流程执行即可实现 **零逻辑改动、纯素材 + 纯配置快速接入**。

---

## 1. 复用架构与模块分工

目前开放式地图已完成全配置化封装，新场景**无需修改** `WorldMapView.ts`、`GameController.ts`、`BundleLoader.ts` 或 `UIHelper.ts`：

| 模块 | 文件路径 | 职责 | 新场景是否改动 |
|---|---|---|---|
| **通用渲染与交互引擎** | `assets/scripts/ui/WorldMapView.ts` | 四向拖动、惯性滑行、边界限位、防误触点击直进、2×2 底图异步加载、虚线发光路径、三态节点、贴地阴影与区域环境光反射、攻坚关双环反向旋转特效、聚焦定位动画 | ❌ 不改 |
| **场景数据配置中心** | `assets/scripts/data/WorldMapConfig.ts` | 注册场景尺寸、分包名、节点尺寸/Boss 倍数、区域铭牌、50 关归一化坐标、跨区桥梁拐点 | ✅ **唯一必改代码文件** |
| **全局统一顶栏组件** | `assets/scripts/ui/UIHelper.ts` (`createGlobalPageHeader`) | 发光圆形返回键 + 斜切蓝金底板 + 系统字体加粗斜体标题（仅换文字） | ❌ 不改 |
| **全局区域名称铭牌** | `assets/scripts/ui/UIHelper.ts` (`createRegionNameplate`) | 九宫格自适应宽度的半透明科幻铭牌，任意场景自定义文字摆放 | ❌ 不改 |
| **共享铭牌皮肤** | `assets/bundles/lobby/ui/region_nameplate.png` | 由 `UIKit` 统一注册与九宫格加载（`[36, 36, 14, 14]`） | ❌ 不改 |
| **通用分包加载器** | `assets/scripts/core/BundleLoader.ts` | 支持按需加载任意分包名（如 `map_mine`、`map_cyber`） | ❌ 不改 |
| **关卡像素画库** | `assets/scripts/data/PixelArtLibrary.ts` | 已内置全部 200 关 `12×12` 像素画与关卡名，运行时自动绘制全彩/剪影 | ❌ 不改 |

> **过渡期回退机制**：`GameController.rebuildLevelSelectUI()` 会调用 `getWorldMapConfig(sceneId)`。未注册配置的新星域仍自动使用原有 5×10 选关网格，互不影响。

---

## 2. 输入素材清单与美术硬规范

制作一个新场景前，先确认以下输入素材齐全：

| 素材 | 建议规格 | 硬性要求 |
|---|---|---|
| **纯净场景底图** | `2048×2048` JPG/PNG（1:1） | **严禁**包含关卡框、关号、星级、文字、顶栏/底栏、按钮；跨区域间留有自然道路/桥梁/能量通道 |
| **未开启态节点框**（骨架基准） | `1024×1024`+ RGBA PNG | 必须具备统一三段结构：**顶部六边形空编号槽 + 中央方形暗底视窗 + 底部 3 个空星槽**；无锁图标、无文字、无填满金星 |
| **进行中态 / 已通关态参考图** | 可选风格参考 | 若三张图结构不一致（如星际矿场初稿），**不要硬拼**，按第 3.2 节以「未开启」为骨架统一重绘 |
| **区域规划表** | 5 个区域 | 每个区域的中文名、关段（如 1–10）、贴地环境光色 `ambientHex`、铭牌预期位置 |

> **注意检查文件名**：收到美术交付图时先用预览确认哪张是纯净底图、哪张是整合效果图（星际矿场曾出现 `场景底图.jpeg` 与 `整合示例.jpeg` 命名互换）。

---

## 3. 标准 6 步生产流水线

### Step 1：底图网格标定与 50 关坐标规划

1. 将纯净 `2048×2048` 底图缩小至 `1024×1024`，叠加 **`0.05` 细网格 + `0.10` 黄色主网格及坐标数字**，输出 `bg_grid.png`。
2. 人工标注两类关键坐标：
   - **禁区（不可压节点）**：主基地圆顶、巨型晶体、钻塔/能源核心/瀑布主体、深坑与悬崖虚空；
   - **跨区桥梁/通道拐点**：记录如 `10-11`、`20-21`、`30-31`、`40-41` 桥面中心点，写入 `routeWaypoints`。
3. 规划 50 个关卡归一化坐标 `(x, y)`（**左上角为 `(0,0)`，右下角为 `(1,1)`**）及 5 个区域铭牌坐标 `labelPos`：
   - **硬性间距门禁**：`2048×2048` 上任意两关中心距离 **`≥ 140 px`**（归一化距离 `≥ 0.068`），避免 `106px` 普通节点与 `131px`（`1.24×`）攻坚节点重叠（星际矿场实测最小间距为 **`153.6 px`**）。
   - **节点语义约定**：
     - 不在地图底部加信息栏，**点击已解锁关直接进游戏**；
     - 未解锁关**不加锁图标**，以可读的暗灰蓝像素画剪影区分；
     - 攻坚关（每 10 关一关，即尾数 0）**不加「攻坚」文字角标**，通过放大至 `1.24×` + 双层反向旋转能量环与呼吸光晕凸显。

### Step 2：统一三态节点框制作与抠图对齐（推荐方案 A）

当三态参考框结构不统一时，以「未开启.png」为精确几何骨架，调用 `wan2.7-image` 参考编辑生成另外两态，再本地脚本抠图对齐：

1. 将参考图铺到纯白底并缩放到 `1024×1024`（`ref_locked_white.png` / `ref_active_white.png` / `ref_cleared_white.png`）。
2. 使用 `bl.cmd image edit --model wan2.7-image --size "1024*1024" --n 1 --watermark false` 分别生成：
   - `node_active_raw.png`：强调严格保留图 1 外轮廓、顶部空六边形槽、中央方形视窗与底部 3 个**空星槽**，材质配色参考图 2（银蓝装甲 + 青蓝电弧 + 暖琥珀微灯）；
   - `node_cleared_raw.png`：同样严格保留图 1 骨架，材质配色参考图 2（珍珠白 + 暖金边框 + 浅蓝 LED），**特别强调底部 3 个星槽必须为空凹槽、不得画死金星**。
3. **本地后处理脚本规范**：
   - **抠白底必须用「边缘连通泛洪（Edge Flood Fill）」**：绝不能全局删白色，否则会误删 `已通关` 帧上的珍珠白装甲；
   - `进行中` 帧外圈带青色发光时，将外围半透明青白像素做**去白底反预乘（decontaminate）**保留柔光；
   - 以核心不透明区域（`alpha > 120`）为基准等比归一化到 **`256×256` RGBA**（留边 `pad = 18px`，保证外发光不被裁切、三态槽位像素级重合）；
   - 使用 **`FASTOCTREE` 256 色无抖动量化后再 `.convert('RGBA')` 导出为标准 32-bit TrueColor RGBA PNG（Color Type 6，无 `PLTE`/`tRNS` 块）**（`optimize=True, compress_level=9`，并将全透明像素 RGB 归零）。**严禁直接保存 `mode='P'` 8-bit 索引色 PNG**：微信小游戏真机底层解码器对 `PLTE+tRNS` 兼容性差，会导致图片在真机上不显示（网页/模拟器正常）。
   - **注意**：生成结果必须用看图工具目视检查四角透明度、无白边毛刺、珍珠白装甲不透明、3 个星槽为空。

> 若后续星域完全沿用「星际矿场」同款三态科技框，甚至可以直接复用现有框或仅做色相微调，进一步省去生图成本。

### Step 3：编码前可视化预览门禁（必做）

在改动任何 `ant-app/` 文件前，用 Python 合成 3 张预览图人工过目：

1. **`nodes_qa.png`**：
   - 第 1 行：3 张 `256×256` 空框叠棋盘格，验收透明通道与槽位对齐；
   - 第 2 行：实景地形上叠加真实 `PixelArtLibrary.ts` 图案、贴地软阴影与环境光反射，验收可读性；
   - 第 3 行：区域铭牌自定义文字 + 右下角定位按钮样式。
2. **`map_layout_preview.png`（`1400×1400`）**：全图 50 关落点 + 虚线发光路径（模拟进度如 Lv.18：已通金、前沿青、未解暗灰蓝）+ 5 个区域铭牌，重点检查有没有压建筑、飘悬崖或跨河没走桥。
3. **`phone_viewport_preview.png`（`720×1480`）**：模拟真机竖屏视野，验证左上角全局顶栏「星域名称」、节点屏显清晰度、右下角定位按钮安全区。

发现任何节点偏离道路或过于拥挤，优先改坐标 JSON 重出预览，**确认无误后再进 Step 4**。

### Step 4：导出独立微信分包 `assets/bundles/map_<id>/`

1. 新建目录 `ant-app/assets/bundles/map_<id>/`（例如 `map_cyber`、`map_lab`、`map_fortress`）。
2. 将 `2048×2048` 纯净底图切分为 **2×2 张 `1024×1024` JPG**（`quality=74, optimize=True, progressive=False`）：
   - `bg_0_0.jpg`（左上）、`bg_1_0.jpg`（右上）、`bg_0_1.jpg`（左下）、`bg_1_1.jpg`（右下）。
   - *为何切 2×2*：单张 `2048` 在低端安卓/鸿蒙 WebGL1 下更占显存，2×2 兼容性最好，且 `WorldMapView` 已内置 `+1px` 防接缝渲染。
3. 放入压缩后的 `node_locked.png`、`node_active.png`、`node_cleared.png`。
4. 新建目录元数据 `ant-app/assets/bundles/map_<id>.meta`（**仅创建目录 `.meta`，切勿手写 `.jpg`/`.png`/`.ts` 的 `.meta`**，交由 Cocos Creator 自动导入生成）：
   ```json
   {
     "ver": "1.2.0",
     "importer": "directory",
     "imported": true,
     "uuid": "<随机生成新的 UUID v4>",
     "files": [],
     "subMetas": {},
     "userData": {
       "isBundle": true,
       "bundleName": "map_<id>",
       "priority": 1,
       "compressionType": {
         "miniGame": "subpackage",
         "wechatgame": "subpackage"
       }
     }
   }
   ```
5. **包体红线**：单个地图分包总大小建议 **`≤ 900 KB`**（星际矿场实测 **`743.2 KB`**）。

### Step 5：在 `WorldMapConfig.ts` 中注册新场景

打开 [WorldMapConfig.ts](file:///d:/Lone/CrumbColony/ant-app/assets/scripts/data/WorldMapConfig.ts)，参照 `STAR_MINE_WORLD_MAP` 新增配置并加入 `WORLD_MAP_CONFIGS`：

```ts
export const CYBER_CITY_WORLD_MAP: WorldMapSceneConfig = {
    sceneId: 'cyber_city',
    title: '星环天区',
    bundleName: 'map_cyber',
    worldWidth: 2048,
    worldHeight: 2048,
    tileCols: 2,
    tileRows: 2,
    tilePrefix: 'bg',
    nodeSize: 106,
    bossScale: 1.24,
    nodeSkins: {
        locked: 'node_locked',
        active: 'node_active',
        cleared: 'node_cleared',
    },
    regions: [
        { id: 1, name: '区域一', startLevel: 51, endLevel: 60, labelPos: { x: 0.3, y: 0.7 }, ambientHex: '#818CF8' },
        // ...共 5 个区域
    ],
    levels: [
        { level: 51, regionId: 1, x: 0.15, y: 0.90 },
        // ...51–100 共 50 关，60/70/80/90/100 设置 isBoss: true
    ],
    routeWaypoints: {
        '60-61': [{ x: 0.55, y: 0.80 }],
        // ...跨区桥梁拐点
    },
};

export const WORLD_MAP_CONFIGS: Partial<Record<SceneId, WorldMapSceneConfig>> = {
    star_mine: STAR_MINE_WORLD_MAP,
    cyber_city: CYBER_CITY_WORLD_MAP,
};
```

> **注意**：`levels[].level` 必须填写**全局真实关号**（如星际矿场 `1–50`，星环天区 `51–100`，深空实验室 `101–150`，星际要塞 `151–200`），这样会自动匹配存档星级、解锁判定与 `PixelArtLibrary.ts` 图案。

### Step 6：导入、校验、预览与微信构建验收

1. **TypeScript 静态校验**（零新增报错即可）：
   ```powershell
   node "C:\ProgramData\cocos\editors\Creator\3.8.8\resources\app.asar.unpacked\node_modules\typescript\bin\tsc" -p ant-app/tsconfig.json --noEmit --skipLibCheck
   ```
2. **切回 Cocos Creator 3.8.8**：触发新分包资源导入（自动生成图片 `.meta`）与脚本编译。
3. **网页预览自检（`http://localhost:7456`）**：
   - 顶栏是否为全局统一返回+标题组件，返回键是否正确回到「星域探索」；
   - 四向拖动顺滑、惯性自然、边界无黑边；
   - 拖动后松手不误触进关；点击已解锁关直接进游戏，点击未解锁关弹出 Toast；
   - 像素画在已通关（全彩+动态星数）、进行中（青蓝剪影）、未解锁（暗灰蓝剪影、无锁）下清晰可读；
   - 攻坚关是否无文字角标且双环反向旋转正常；
   - 右下角定位按钮可平滑飞回当前焦点关；
   - 区域铭牌文字清晰、位置不挡节点与主建筑。
4. **微信小游戏构建验收**：
   - 重新构建 `wechatgame` 后，检查 `build/wechatgame/game.json` 中 `subpackages` 是否已包含 `map_<id>`，且主包体积保持在 **`~2.0 MB`**（远低于 4,096 KB 上限）；
   - 如微信开发者工具报旧路径 `ENOENT`，执行 **清缓存 → 清除全部缓存** 并重启开发者工具。
5. **提交推送**：仅暂存本次新增素材、分包目录 `.meta` 与配置文件，**严禁**提交 `settings/.mcp-port.json` 或临时产物。

---

## 4. 实战避坑指南（来自星际矿场踩坑记录）

| 坑点 | 原因 | 正确做法 |
|---|---|---|
| **微信真机报 `readFile:fail no such file or directory`（`subpackages/*/import/*.json`）** | ① 微信开发者工具默认「上传时过滤无依赖文件」可能误剔除动态分包 JSON；② 未开启 `md5Cache` 时，`config.json` 文件名固定但合并包 hash 每次构建都会变化，真机/体验版缓存混配旧 `config.json` 与新 `import/` | 在 `build-templates/wechatgame/project.config.json` 中固定设置 `ignoreDevUnusedFiles: false`、`ignoreUploadUnusedFiles: false`；在微信构建配置开启 `md5Cache: true`（`excludes` 排除 `splash_title.png` 与 `share/**`）；上传前先删 `build/wechatgame` 全量重构建并重启微信开发者工具清缓存 |
| **微信真机图片不显示（网页/模拟器正常）** | 8-bit 索引色 PNG（`mode='P'` / Color Type 3 / `PLTE+tRNS`）在微信真机底层解码异常 | 所有 PNG 必须导出为标准 32-bit TrueColor RGBA（Color Type 6，无 `PLTE`/`tRNS`）；如需瘦身，量化后先 `.convert('RGBA')` 并归零透明像素 RGB 再保存 |
| **微信主包暴涨超 4 MB** | Cocos Creator 3.8.8 以 `settings/v2/packages/builder.json` 的 `bundleConfig` 为准，仅写旧版 `.meta` 字段会回退进主包 | 已在 `builder.json` 全局配置 `wechatgame.compressionType = "subpackage"`；新分包建好后务必检查构建产物 `game.json` |
| **真机上下出现半透明暗色蒙层（网页正常）** | 微信 WebGL1 下 `Mask.Type.GRAPHICS_RECT` 模板裁剪可能导致明暗分界异常 | `WorldMapView` 全屏视口**不挂 Mask**；`StarMapScrollView` 也仅在 5+ 星域需滚动时才挂 `Mask` |
| **2×2 地图切片间有细缝** | WebGL 纹理采样浮点舍入 | `WorldMapView` 已按 `tileW + 1, tileH + 1` 且 `trim = false` 渲染消除接缝 |
| **白色/珍珠白装甲被抠穿** | 抠图用全局近白阈值误伤内部高光 | 统一使用**边缘连通泛洪** + 外缘去白边反预乘，务必过棋盘格 QA 图 |
| **中文出现豆腐块缺失** | `Oxanium` / `Rajdhani` 为纯 ASCII 数字子集 TTF | 仅对纯数字编号（`01–50`）调用 `UIKit.bindFont(..., 'oxanium_bold')`，中文标题/区域铭牌一律用系统字体 |
| **手写图片/脚本 `.meta` 导致 UUID 冲突** | 伪造元数据缺少正确 subMeta 结构 | 仅允许按模板创建分包目录 `.meta`，所有 `.png/.jpg/.ts` 的 `.meta` 必须由 Cocos Creator 自动生成 |
| **误提交编辑器临时文件** | `settings/.mcp-port.json` 含本机 MCP PID/时间戳 | 提交前检查 `git status`，始终排除 `settings/.mcp-port.json` |

---

## 5. 星际矿场（`star_mine`）黄金基准参数速查表

后续场景无特殊需求时直接沿用以下参数：

| 参数 / 资源 | 基准值 | 实测大小 / 说明 |
|---|---|---|
| 世界地图尺寸 | `2048 × 2048` | 2×2 `1024×1024` JPG（`q=74`） |
| `bg_0_0` ~ `bg_1_1` | 4 张切片 | `177.5 / 157.6 / 201.9 / 161.6 KB`（共 `698.6 KB`） |
| `node_locked / active / cleared` | `256×256` 量化透明 PNG | `9.5 / 18.6 / 16.5 KB`（共 `44.6 KB`） |
| 分包 `map_mine` 总体积 | — | **`743.2 KB`** |
| 共享 `region_nameplate.png` | `240×56` RGBA（9-slice `[36,36,14,14]`） | `6.5 KB`（位于 `lobby/ui/`） |
| 普通节点 / 攻坚节点尺寸 | `106 px` / `131 px`（`1.24×`） | 最小中心距 `≥ 140 px`（实测 `153.6 px`） |
| 像素画视窗 / 关号 / 星槽相对偏移 | 尺寸 `0.39×` / `y = +0.345×` / `y = -0.352×` | 与 `node_*.png` 三态槽位对齐 |
| 虚线路径配色 | 已通 `#FDD448` / 前沿 `#7DE0FF` / 未解 `#8096B6` | 前沿带动态能量光珠 |
