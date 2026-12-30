# 大幅面像素画关卡支持技术方案（已评审通过 V1.2）

**版本：V1.2｜状态：二次评审通过（2026-12-30），D1~D8 全部落定，待按 P0→P6 实施｜编写日期：2026-12-30**
**需求来源**：用户提供参考像素画（32 列 × 36 行、14 色、含黑描边的卡通风格），询问现有算法能否支持该幅面与画风。
**关联文档**：[crystal-figure-ground-narrowed-tech-design.md](./crystal-figure-ground-narrowed-tech-design.md)（现行图底分层算法）、[endless-rift-tech-design.md](./endless-rift-tech-design.md)（无尽裂隙节点规格）、[gameplay-ui-v2-integration.md](./gameplay-ui-v2-integration.md)（局内 UI）

> **V1.1 修订说明（按首轮评审反馈）**：
> 1. **D1 改判**：大幅面卡通关卡**不进战役**，改为**无尽裂隙专属内容**（新增第 4 档「名画裂隙」），战役 200 关与现有三档裂隙零改动。
> 2. **D2/D3 已确认**：首批 **10 张 32×36 原创**高清源图（AI 辅助 + 人工修色），参考图仅作风格参考、不入库。
> 3. 因接入点改为无尽，**云端契约扩展从「非目标」升级为必做项**（§3.4/§4），并补充双端兼容与部署门禁。

---

## 1. 背景与目标

### 1.1 参考图实测（格缝检测量测，非目测）

| 指标 | 参考图 | 本项目现状 |
|---|---|---|
| 幅面 | **32 × 36 = 1152 格（长方形）** | 战役 12→14→16→18 正方形；无尽 16/18 |
| 色数 | **14 色**（含 `#1F1F1F` 黑描边） | 实测各关 6~7 色（含 2 雾灰 + 1 内背景） |
| 单格物理尺寸 | 折算 720 设计宽约 **19 px/格** | 18×18 时 35 px/格 |
| 画风 | 卡通描边风：黑描边 + 橙/棕/肤邻近色层次 | 高对比宝石科幻风 |

### 1.2 模拟器实测结论（2026-12-30，单机通道探针）

1. **幅面本身没有硬上限**：直接调生成器塞 24/28/32/36 全部成功；`TransportBoard.loadStage` 的 `sizeW/sizeH` 已分开计算，天然支持长方形。32×32 单格恰为 19 px，与参考图一致；渲染 sync 41 ms 不掉帧。
2. **生成耗时是最大工程风险**：32×32 三次采样 124 / 746 / 1485 ms，36×36 最高 **2243 ms**（18×18 仅 43 ms）。根因是 `canSolveStage` 求解器 + 最多 30 轮 attempt 的状态空间随格数爆炸。
3. **配色算法是画不出参考图效果的核心原因**：`sanitizePaletteColors` 要求亮度 ≥ 0.38 且两两 RGB 距离 ≥ 72。参考图 14 色跑该算法：黑描边（亮度 0.122）被强制换成翡翠绿，另有 5 对撞色（橙毛/红花 66.1、棕毛/红花 64.1、柠黄/浅肤 71.0、浅肤/粉肤 40.0、灰/粉肤 57.3），最终 4 色被替换，面目全非。
4. **源图规格不足**：`PixelArtLibrary` 200 关全部 12×12、4~8 色。最近邻放大到 32×36 只会得到大色块，必须新增高分辨率源图。
5. **对象池预热不足**：`prewarmPoolsStep(324, 36)` 只预热 324 个晶核；1152 格需约 3456 节点（每格 3 节点），首帧会现建。

### 1.3 目标

- 支持**长方形大幅面**（rows ≠ cols）与**卡通描边风色盘**，能 1:1 还原参考图级别的像素画。
- 以**无尽裂隙第 4 档「名画裂隙」**承载该内容：独立图案池、独立规格与奖励，不占用战役进度。
- 进局体验不退化：大幅面生成不得阻塞进局主线程（见 §6 验收）。
- **零回归**：战役 200 关、现有 normal/hard/nightmare 三档裂隙、队列契约、寻路/容量守恒全部不变。

### 1.4 非目标（本期不做）

- 不重画战役 200 关源图，战役不接入 illustration 风格。
- 不改队列 4 列布局、槽位上限（`MAX_DOCK_SLOTS = 6`）。
- 不做存量迁移（游戏未发布）；旧存档中的无尽组状态按 §3.4 兼容规则自然过渡。

---

## 2. 现状约束盘点（代码级）

| 约束点 | 位置 | 现状 | 是否需改 |
|---|---|---|---|
| 正方形采样 | `ResourceLevels.ts` `samplePatternWithZones`（L347-449） | `rows = cols = targetSize`；`computeOuterBgMask(grid, size, bgCid)` 按正方形索引 | **需改** |
| 色盘清洗 | `ResourceLevels.ts` `sanitizePaletteColors`（L232-288） | 亮度 ≥0.38、RGB 距离 ≥72、候选仅 `VIVID_GEM_PALETTE` 11 色 | **需改（分流）** |
| 雾灰背景 | `MIST_ZONE_PALETTE` / `INNER_MIST_HEX` / `pickDistinctZoneColors` | 为宝石风设计；卡通风背景即画面本体 | **需改（按风格跳过）** |
| 无尽图案池 | 云端 `engine.js` `rollEndlessNodeStage`（L104-110）、单机 `LocalGameEngine.ts` 同构 | `patternLevel` 从 `CAMPAIGN_LEVELS`（200 关 12×12）随机 | **需改（新档用独立图案池）** |
| 无尽规格契约 | 云端 `config.js` `ENDLESS_TIER_CONFIGS`（L110-155）+ `engine.js` variants 加权抽取（L133-155）；单机 `LocalGameEngine.ts`（L59-128）镜像 | 仅 `gridSize` 单字段正方形；tier 仅 normal/hard/nightmare | **需扩展（新档 + rows/cols）** |
| 节点状态类型 | `GameState.ts` `ServerEndlessNodeStage`（L176-191） | `gridSize: number` | **需加可选 `gridRows/gridCols/pool`** |
| 客户端生成 | `ResourceLevels.ts` `generateEndlessNodeStage`（L1297-1324） | `getCampaignLevel(clampedLv)` 取图、`safeGridSize` 正方形、`bgZones: 3` | **需改（按 pool 路由 + 长方形）** |
| 求解器 | `canSolveStage`（L968-1048） | 已按 rows/cols 参数化；visited key 硬编码 `qHeads[0..3]`（4 列队列契约内无碍）；`maxExpanded` 固定 450 | 需调参 + 分帧 |
| 生成重试 | `buildStage`（L1153-1190） | 18 + 12 = 30 轮 attempt，每轮全量求解 | **需分帧/降档** |
| 棋盘排版 | `TransportBoard.loadStage`（L139-147） | `sizeW/sizeH` 分开、`cellSize = min(sizeW, sizeH, 84)` | 零改动（验证即可） |
| 晶核渲染 | `GameplayVisualView`（L1209-1210） | `gemSize = max(12, cellSize*0.94)`；`isLightColor` 阈值 0.62 自动切描边 | 零改动（黑描边走深色白描边，需截图确认） |
| 对象池预热 | `GameController.update`（L8319） | `prewarmPoolsStep(324, 36)` 硬编码 | **需动态化** |
| 关卡预热 | `scheduleStagePrewarm`（L1969-1981） | `setTimeout 60ms` 后**同步**生成整关；无尽详情弹窗打开即预热（L2382） | **需分帧** |
| 详情弹窗文案 | `GameController.showEndlessNodeDetailModal`（L2402） | `${stage.gridSize}×${stage.gridSize}` | 需改 `${rows}×${cols}` |
| 缩略图 | `createVictoryThumbnail`（L2392/L2551 消费） | 按 pattern.grid 绘制，需确认非正方形适配 | 验证 + 必要时小改 |
| 战役路径 | `getCampaignTune` / `generateCampaignStage` / `getCampaignLevelSpec` | 完全由客户端决定，与云端无关 | **零改动** |

---

## 3. 总体设计

### 3.0 双风格管线 + 无尽第 4 档

```
PixelArtLibrary                    ILLUSTRATION_LEVELS（新增，10 张 32×36 原创）
  CAMPAIGN_LEVELS（200 关，不动）        │
        │                               │
        └── gem 管线（现行，零改动）      └── illustration 管线（新增）
                                          ├─ 原生分辨率直采（rows≠cols）
无尽裂隙                                   ├─ 保真色盘（允许暗色、距离阈值 40）
  normal / hard / nightmare（不动）        ├─ 跳过雾灰分区
  gallery「名画裂隙」（新增第 4 档）────────┘
    云端/单机 roll 时从 ILLUSTRATION 池取图
    契约携带 gridRows/gridCols/pool 字段
```

### 3.1 数据模型扩展

**`PixelArtLibrary.ts`**：

```ts
export interface PixelArtLevelDef {
    level: number;
    sceneId: SceneId;
    name: string;
    palette: Record<string, string>;
    grid: string[];
    /** 缺省 'gem'；'illustration' = 高清卡通描边风，原生分辨率直采 */
    style?: 'gem' | 'illustration';
}

/** 名画裂隙专属图案池：10 张 32×36 原创，独立编号 1..10，不与战役 200 关混用 */
export const ILLUSTRATION_LEVELS: PixelArtLevelDef[] = [ /* style: 'illustration' */ ];
export function getIllustrationLevel(index: number): PixelArtLevelDef;
```

- 高清源图 `grid` 直接按 32 列 × 36 行绘制，`palette` 保留原画全部色号（含黑描边）。
- `CAMPAIGN_LEVELS` 与 `getCampaignLevel` 一行不改。
- 体积：单张 32×36 源图约 1.4 KB 文本，10 张 < 15 KB，对首包无压力（现库 109 KB）。

**`GameState.ts` `ServerEndlessNodeStage`**（向后兼容扩展）：

```ts
export interface ServerEndlessNodeStage {
    // ...现有字段全部保留...
    tier: 'normal' | 'hard' | 'nightmare' | 'gallery';
    gridSize: number;          // 保留：旧消费方兜底；gallery 档 = max(rows, cols)
    gridRows?: number;         // 新增可选：长方形行数
    gridCols?: number;         // 新增可选：长方形列数
    pool?: 'campaign' | 'illustration';  // 新增可选：图案池路由，缺省 campaign
}
```

### 3.2 采样解耦（`samplePatternWithZones`）

签名扩展（gem 旧调用等价兼容）：

```ts
function samplePatternWithZones(
    pattern: PixelArtLevelDef,
    targetRows: number,
    targetCols: number,
    bgZones: number,
    style: 'gem' | 'illustration'
): { rows; cols; paletteHex; gridColorIds }
```

- **gem 分支**：`targetRows = targetCols = tune.gridSize`，逻辑逐行不变（`computeOuterBgMask` 改按 rows/cols 索引的等价重构，单测锁定 200 关逐格输出一致）。
- **illustration 分支**：
  1. `targetRows/targetCols` 取源图原生行列（36/32），**不做最近邻放大**；若服务端指定更小目标幅面（降级），按行列独立最近邻缩小。
  2. 色盘走 §3.3 保真清洗。
  3. **跳过**主导背景判定、洪泛分区、内部封闭色注入——卡通画背景（如浅蓝底）就是画面本体，保留原色号；`bgZones` 对该分支无效（现行无尽 `bgZones: 3` 不再生效于 gallery）。
  4. 返回 `rows ≠ cols` 的 `gridColorIds`。

### 3.3 色盘保真清洗（新增 `sanitizeIllustrationPalette`）

| 规则 | 宝石风（现行） | 卡通风（新增） |
|---|---|---|
| 亮度下限 | ≥ 0.38 | **无下限**（保留 `#1F1F1F` 黑描边） |
| 两两 RGB 距离 | ≥ 72 | **≥ 40**（参考图最小撞色对浅肤/粉肤 40.0，恰好全保留） |
| 替换候选池 | `VIVID_GEM_PALETTE` 11 色 | **不替换**；距离 < 40 的色对按面积保留大者、小者并入大者色号 |
| 背景雾灰 | 2 档 + 内背景 | 不注入 |

- 参考图 14 色在该规则下**全部原样保留**（已逐对脚本验证）。
- 并入策略保证色数只减不增，队列圆点/装甲不会出现两个几乎同色的色号。
- 渲染侧零改动：`isLightColor`（0.62）对黑描边自动走「深色底 + 白描边」。**需实机截图确认黑描边晶核在深蓝棋盘底上的可读性**（验收项，不达标走 D5）。

### 3.4 无尽裂隙第 4 档「名画裂隙」（gallery）

**玩法定位**：与 normal/hard/nightmare 并列的第 4 档，主打「大幅面名片欣赏 + 高搬运量耐力局」，独立图案池与奖励。

**规格（双端同值，写入 `config.js` 与 `LocalGameEngine.ts` 镜像）**：

```js
gallery: {
  tier: 'gallery',
  label: '名画裂隙',
  gridSize: 36,                 // 兜底正方形边长（旧客户端消费）
  gridRows: 36, gridCols: 32,   // 新字段：长方形
  pool: 'illustration',
  initialSlots: 5,
  variants: [
    { gridRows: 36, gridCols: 32, initialSlots: 5, weight: 70 },
    { gridRows: 36, gridCols: 32, initialSlots: 4, weight: 30 },
  ],
  mysteryRatio: 0.25, iceRatio: 0.15, linkedPairs: 2,
  rewardCores: 200,             // 高于深渊 180，对应 ~1400 搬运量
  normalPool: 'rare', normalChance: 0.45, specialChance: 0.5,
}
```

**roll 逻辑（`engine.js` / `LocalGameEngine.ts` 同构修改）**：
- `tier === 'gallery'` 时 `patternLevel` 从 `ILLUSTRATION_LEVELS.length`（10）随机而非 200；`usedPatterns` 去重逻辑复用。
- variants 抽取后节点携带 `gridRows/gridCols/pool`；`gridSize` 仍写 `max(rows, cols)` 保证旧字段语义。
- 其余三档 roll 逻辑一行不改。

**入口与解锁（待 D6 确认）**：建议深渊裂隙累计通关 ≥ 3 组后解锁 gallery 档入口；无尽页 4 档 tab 并列，gallery 用独立金色标识。

**双端兼容矩阵**：

| 场景 | 行为 |
|---|---|
| 新客户端 + 新云端 | 完整长方形 + illustration 渲染 |
| 新客户端 + 旧云端（部署窗口期） | 收不到 gallery 档与 rows/cols 字段 → 按 `gridSize` 正方形 + campaign 池渲染，功能降级不报错 |
| 旧客户端 + 新云端 | `tier: 'gallery'` 未知 → 客户端需有兜底：**按 `gridSize` 正方形 + `getCampaignLevel(patternLevel)` 渲染**（patternLevel ≤ 10 恰好落在战役前 10 关，画面为 12×12 放大，可玩不崩溃）；`gridRows/gridCols/pool` 未知字段忽略 |
| 单机通道 | `LocalGameEngine` 镜像同值，离线直接体验 gallery |

> 旧客户端兜底依赖「patternLevel ≤ 10 映射战役前 10 关仍可玩」这一事实，需在单测中锁定；若评审认为不可接受，备选是云端按客户端版本门控下发 gallery（需版本号字段，成本更高，见 D7）。

**部署门禁**：云端 `xhqb-api` 当前有一笔 `--remote-npm-install` 部署待用户在开发者工具确认（修复 wx-server-sdk 缺失）。**gallery 契约改动必须在该部署确认生效之后叠加提交**，避免两笔部署互相覆盖；部署仍由用户手动确认，严禁自动轮询。

### 3.5 生成性能：分帧生成 + 预算降档

1. **分帧生成器**：`buildStage` 拆出可暂停 attempt 循环，新增迭代器接口；`update` 非对局分支每帧只跑 **1 个 attempt**，单帧预算 ≤ 8 ms（`Date.now()` 卡预算）。`prewarmEndlessNodeStage` 改挂帧队列；进局时缓存未就绪则显示既有加载态并继续分帧，**不阻塞渲染**。
2. **求解器预算降档**：仅 illustration 大幅面——`canSolveStage` `maxExpanded` 450 → **260**、attempt 上限 30 → **12 + 8**；仍不可解走既有 `buildLightFallbackQueues` 兜底（容量守恒不破坏）。gem 各档参数零改动。
3. **LRU 缓存**：沿用 `stageTemplateCache`（12 条），`buildEndlessNodeCacheKey` 追加 `pool:rows×cols` 防串缓存。

### 3.6 对象池动态预热

- `GameController.update` L8319 `prewarmPoolsStep(324, 36)` 改为按「预热目标关规格」动态取 `target = max(324, rows * cols)`；`batchSize` 维持 36（1152 格约 32 帧 ≈ 0.5 s，非对局期间无感）。
- 无尽详情弹窗打开即触发（现有 L2382 预热点），gallery 节点弹窗打开时预热目标更新为 1152。
- 进局瞬间池不足由 `sync` 内 `ensureCrystalPool(board.cells.length)` 现建兜底；内存评估 3456 节点可接受，真机告警则降 batchSize 不降总量。

---

## 4. 改动范围清单

### 4.1 代码（评审通过后实施）

| 文件 | 改动 | 风险 |
|---|---|---|
| `assets/scripts/data/PixelArtLibrary.ts` | `style?` 字段；新增 `ILLUSTRATION_LEVELS`（10 张）+ `getIllustrationLevel` | 低 |
| `assets/scripts/data/ResourceLevels.ts` | 采样解耦 + `computeOuterBgMask` 重构；`sanitizeIllustrationPalette`；`EndlessNodeStageConfig` 扩 `gridRows/gridCols/pool`；`generateEndlessNodeStage` 按 pool 路由；`buildStage` 拆迭代器 + illustration 降档；缓存 key 扩展 | **高（核心生成算法）** |
| `assets/scripts/core/GameState.ts` | `ServerEndlessNodeStage` 加可选字段 + tier 联合类型扩 'gallery' | 低 |
| `assets/scripts/net/LocalGameEngine.ts` | `ENDLESS_TIER_CONFIGS` 加 gallery 镜像；roll 逻辑按 pool 取图；节点携带新字段 | 中 |
| `assets/scripts/game/GameController.ts` | 分帧预热队列；预热目标动态化；无尽详情文案 rows×cols；gallery 档入口/解锁/tab；旧云端兜底渲染 | 中 |
| `assets/scripts/ui/EndlessMapView.ts` | gallery 档 tab 与节点卡片标识（样式沿用现有档卡） | 低 |
| `build-templates/wechatgame/cloudfunctions/xhqb-api/config.js` | `ENDLESS_TIER_CONFIGS.gallery` | 中 |
| `build-templates/wechatgame/cloudfunctions/xhqb-api/engine.js` | roll 按 pool 取图 + variants 携带 rows/cols | 中 |
| `tests/*.test.mjs` | 新增用例（§6.1） | 低 |

**零改动**：战役全链路（`getCampaignTune`/`generateCampaignStage`/选关弹窗）、`TransportBoard.ts`、队列/寻路/容量守恒、`isLightColor` 渲染、normal/hard/nightmare 三档 roll。

### 4.2 明确不做

- 不动首页/战役 UI 样式；无尽页仅新增第 4 档 tab，现有三档卡片样式不变。
- 不改 `MAX_DOCK_SLOTS`、4 列队列、新手教学关。
- 不提交 `temp/*` 探针脚本、`settings/.mcp-port.json`、无关 `.meta` 抖动。

### 4.3 与挂起任务的关系

仓库当前未提交改动属「星域全通解锁 + 通关引导」任务。**本方案实施前先完成该任务的文档同步与提交推送（任务 #10）**，再开本方案提交，避免 diff 混杂。云端 gallery 契约改动叠加在待确认的 wx-server-sdk 修复部署之后（§3.4 部署门禁）。

### 4.4 美术源图（D2/D3 已确认）

- **10 张 32×36 原创**卡通描边风源图，AI 辅助生成 + 人工修色；参考图仅作风格参考，**不入库**。
- 题材建议覆盖：动物 mascot ×4、机甲/载具 ×3、星域景观 ×3（与 10 大星域世界观弱关联，命名独立）。
- 入库形态：`grid: string[]` + `palette` 文本（与现库同构）；`tools/` 下离线量化脚本从 PNG 导出（工具链，不进运行时）。
- 每张入库前过 §3.3 保真清洗校验：色数 ≤ 14、最小色距 ≥ 40、含黑描边。

---

## 5. 风险与对策

| # | 风险 | 等级 | 对策 |
|---|---|---|---|
| 1 | 大幅面生成卡进局（实测最高 2.2 s） | 高 | §3.5 分帧 + 降档 + 缓存；验收卡进局耗时 |
| 2 | 求解器降档后乱点胜率校验变松 | 中 | 仅 illustration 降档；gem 全档参数零改动；单测锁定 gem 胜率上限不变 |
| 3 | `computeOuterBgMask` 重构引入 gem 回归 | 中 | 重构前后 200 关逐格 diff 断言 |
| 4 | 黑描边晶核与深蓝棋盘底对比不足 | 中 | 实机截图验收；不达标走 D5 换浅色底（仅 illustration） |
| 5 | 14 色下队列圆点/装甲辨识度下降 | 中 | 距离 ≥40 + 小色并入；实机截图核验；不达标收紧到 48 |
| 6 | 3456 节点内存/首帧尖峰 | 中 | 详情弹窗即预热；真机 profiling；兜底降 batchSize |
| 7 | 双端部署窗口期版本错配 | 中 | §3.4 兼容矩阵 + 旧客户端兜底单测；部署门禁串行 |
| 8 | gallery 奖励/难度与三档失衡（1400 搬运量 vs 深渊 ~400） | 中 | rewardCores 200 + 5 槽起步；首版按耐力局定位，实测单局时长后调 D8 |
| 9 | 与挂起任务 diff 混杂 | 低 | 先结任务 #10（§4.3） |

---

## 6. 验证与验收清单

### 6.1 单元测试（`node --test tests/*.test.mjs` + 云函数 `engine.test.js`）

1. **gem 零回归**：战役 200 关抽样（1/20/45/46/100/200）幅面、色数、雾灰分区、可解性与重构前一致；`computeOuterBgMask` 逐格 diff = 0；normal/hard/nightmare roll 输出分布不变。
2. **长方形采样**：32×36 illustration 源图 → `rows=36, cols=32`，色号与 palette 一一对应，`#1F1F1F` 保留。
3. **保真清洗**：参考图 14 色 → 全保留；构造距离 30 撞色对 → 小色并入，色数 -1。
4. **gallery 契约**：云端/单机 roll 同 seed 输出一致（双端同构断言）；节点携带 `gridRows=36/gridCols=32/pool='illustration'`；`patternLevel ∈ [1,10]`。
5. **旧客户端兜底**：剥离 rows/cols/pool 字段后 `generateEndlessNodeStage` 按 `gridSize` 正方形 + campaign 池生成且可解。
6. **可解性与守恒**：gallery `canSolveStage(..., 260) === true`；`sum(queue.capacity) === totalWork`。
7. **分帧确定性**：迭代器逐 attempt 推进、中途可取消；完成后与同步 `buildStage` 同 seed 输出一致。

### 6.2 实机验收（微信开发者工具模拟器 + 真机预览）

| 项 | 阈值 |
|---|---|
| 进局点击 → 棋盘可交互 | ≤ 300 ms（缓存命中）；未命中走加载态，分帧期间 UI 不掉帧 |
| 32×36 渲染 sync | ≤ 60 ms |
| 非对局预热单帧 | ≤ 8 ms |
| 黑描边/14 色可读性 | 截图核验晶核、队列圆点、装甲三处无混淆 |
| 战役 + 三档裂隙抽样 | 视觉与改动前一致（截图对比） |
| 单机通道 gallery | 离线可完整体验（roll → 详情 → 进局 → 结算） |
| 运行期报错 | 编辑器 + 模拟器 error 均 0 条 |

### 6.3 标准闭环

单测（含云函数）→ Cocos 构建（任务 `1797926251560`）→ 模拟器联调取证 → 云函数部署（**用户在开发者工具确认，严禁自动轮询**，且在前一笔 wx-server-sdk 修复部署生效之后）→ 文档同步（本文档 + `endless-rift-tech-design.md` 增补 gallery 章节 + `v2-cloudbase-tech-design.md` 契约表）→ 显式暂存提交推送。

---

## 7. 实施顺序（评审通过后）

1. **P0 前置**：完成「星域全通解锁」任务 #10（文档同步 + 提交推送）；确认 wx-server-sdk 修复部署已生效。
2. **P1 算法解耦**：采样/洪泛重构 + gem 零回归单测（不改任何现有表现）。
3. **P2 卡通色盘 + 图案池**：`sanitizeIllustrationPalette` + `ILLUSTRATION_LEVELS` 骨架；1 张原创测试源图打通 32×36 全链路（单机通道先行）。
4. **P3 性能**：分帧生成器 + 动态预热 + 进局加载态；实机卡耗时。
5. **P4 契约与入口**：双端 gallery 档 + 兼容兜底 + 无尽页第 4 档 tab；云函数部署（用户确认）。
6. **P5 内容**：10 张原创源图全部入库调优；gallery 奖励/难度实测调参。
7. **P6 收尾**：全量单测 + 实机验收 + 文档同步 + 提交推送。

---

## 8. 评审决策记录（全部落定）

### 首轮评审（2026-12-30）

| # | 决策 | 结论 |
|---|---|---|
| D1 | 大幅面关卡放置 | **仅无尽裂隙接入**（第 4 档 gallery），战役零改动 |
| D2 | 首批源图数量 | **10 张 32×36** |
| D3 | 源图来源 | **原创**（AI 辅助 + 人工修色），参考图不入库 |

### 二次评审（2026-12-30，方案通过）

| # | 决策 | 结论 |
|---|---|---|
| D4 | 求解器降档幅度 | **maxExpanded 260 + 分帧**双保险；实测不卡可回调 450 |
| D5 | 卡通分支棋盘底色 | **先保持深蓝底**，实机截图不达标再换浅色（仅 illustration 分支） |
| D6 | gallery 解锁条件 | **深渊裂隙累计通关 ≥3 组** |
| D7 | 旧客户端兼容策略 | **patternLevel≤10 兜底映射战役前 10 关**，不加版本字段 |
| D8 | gallery 奖励与定位 | **rewardCores 200 + 5 槽起步**（4 槽 variant 30%），实测单局时长后再调 |

**评审结论：通过。** 按 §7 P0→P6 顺序实施；P0 前置（任务 #10 收尾 + wx-server-sdk 修复部署确认）完成前不动本方案业务代码。

---

*本文档已评审通过，实施过程中如架构/契约/核心逻辑变更须同步更新本文档（AGENTS.md §3）。*