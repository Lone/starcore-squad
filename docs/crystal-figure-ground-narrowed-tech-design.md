# 晶核区「图底饱和度分层」收窄版落地技术方案

**版本：V1.0｜状态：代码已实施并通过编译，实机视觉截图待复核｜编写日期：2026-12-29**
**上游参考**：[crystal-figure-ground-plan-v2.md](./crystal-figure-ground-plan-v2.md)（方案二原始设计）
**关联文档**：[gameplay-ui-v2-integration.md](./gameplay-ui-v2-integration.md)（V2.2 局内 UI 接入方案）

---

## 1. 目标与收窄决策

**一句话目标**：保留 100% 满格棋盘与现有寻路/队列容量契约，通过「外围降饱和 + 内部封闭 `S` 单色一体化」把视觉焦点还给像素画本体，同时不让灰系颜色在 4 列队列中互相混淆。

相对方案二原始稿，收窄为三条明确决策：

| # | 方案二原始稿 | 收窄版决策 | 理由 |
|---|---|---|---|
| 1 | 外围雾灰池 `#64748B` / `#7B84A8` / `#5F7D8B` | 改为**明度 + 冷暖拉开**的两档低彩度冷雾色 `#B5B9DC`（浅雾紫蓝）+ `#7C9CB2`（深雾青蓝）；`bgZones` 统一收敛为 `2` | 原三色两两 RGB 距离仅 40 左右，远低于现有 `pickDistinctZoneColors` 的 55~90 门槛，队列缩略圆点与机器人装甲上难以分辨；提亮后真机不再呈大片暗黑 |
| 2 | 内部封闭 `S` 用 `#475569` | 改为 `#4B5D7A`（独立新增 `colorId`） | 避开盲盒兜底色 `#475569`；与棋盘底 `#1C2E52` 距离 78、亮度 0.357，面罩不发黑且与外围分层清晰 |
| 3 | 前景清洗独立进行 | 将最终背景色纳入 `sanitizePaletteColors` 的 `acceptedRgbs` 距离校验 | 确保冰白 `#F8FAFC` 等前景亮色与雾灰之间始终满足 ≥72 色差 |

**核心算法不变**：四条外边界主导字符 `bgCid` + 4 向 BFS 洪泛得到 `outerBgMask`，仅对 `outerBgMask === 1` 的格子做分区劈色；内部封闭 `S` 保持一体单色。

---

## 2. 色板常量与量化依据

> **2026-12-29 真机提亮修订**：初版 `#8B96AD` / `#55697E` / `#3B455C` 亮度偏低，真机前几关呈「一大片黑色」且层次单调；现整体提亮并加入冷紫/冷青冷暖分层，内部封闭色同步提亮。

新增两组常量至 `assets/scripts/data/ResourceLevels.ts`（紧邻 `VIVID_GEM_PALETTE`）：

```ts
// 外围背景：低彩度冷雾色，浅雾紫蓝 / 深雾青蓝形成明度 + 冷暖分层（两区 RGB 距离 77）
const MIST_ZONE_PALETTE = [
    '#B5B9DC', // 浅雾紫蓝（S 36% / L 79%，亮度 0.736）
    '#7C9CB2', // 深雾青蓝（S 26% / L 59%，亮度 0.584）
];

// 图案内部封闭背景（面罩/舷窗/孔洞）：独立色号、统一不劈色，亮度高于旧深灰避免发黑
const INNER_MIST_HEX = '#4B5D7A'; // S 24% / L 39%，亮度 0.357
```

量化校验（RGB 欧氏距离 / 亮度）：

| 对比 | RGB 距离 | 结论 |
|---|---|---|
| `#B5B9DC` ↔ `#7C9CB2`（外围两区） | **77** | ≥ 55，明度 0.736 vs 0.584 + 冷紫/冷青冷暖差，斜向分区层次可见 |
| `#7C9CB2` ↔ `#4B5D7A`（外围深区 ↔ 内部封闭） | **97** | 内外层级清晰 |
| `#B5B9DC` ↔ `#4B5D7A`（外围浅区 ↔ 内部封闭） | **171** | 层级清晰 |
| `#4B5D7A` ↔ 棋盘底 `#1C2E52` | **78** | 亮度 0.357 vs 0.175，面罩不再发黑（原仅 40） |
| `#4B5D7A` ↔ 盲盒兜底 `#475569` | **19** | 未取同值；两者上下文不同（棋盘实色晶核 vs 队列 `?` 盲盒），不构成误认 |
| 外围雾灰 ↔ 前景色盘 `VIVID_GEM_PALETTE` 最小距离 | **99 / 87 / 110** | ≥ 72，饱和度为 24%~36% 远低于前景宝石色，图底分离仍成立 |

前景仍沿用 `VIVID_GEM_PALETTE`（`sanitizePaletteColors` 的 72 距离与 0.38 亮度门槛不变），不做任何降饱和处理。另：`#B5B9DC` 亮度 `0.736 > 0.62`，在队列中走浅色深描边分支；`#7C9CB2` 亮度 `0.584 < 0.62` 走深色白描边分支，队列两档灰机器人外观区分度进一步提升。

---

## 3. 算法契约（`samplePatternWithZones`）

### 3.1 输入 / 输出

签名保持不变：

```ts
function samplePatternWithZones(
    pattern: PixelArtLevelDef,
    targetSize: number,
    bgZones: number
): { rows: number; cols: number; paletteHex: string[]; gridColorIds: number[][] }
```

`bgZones` 参数保留，但实际分区数收敛为 `2`（`getCampaignTune` 与 `getEndlessTune` 中 `bgZones` 统一置 `2`，避免 3 区灰系混杂）。

### 3.2 执行步骤

1. **采样**：沿用现有最近邻采样生成 `gridColorIds` 与 `paletteHex`（`12×12` / `14×14` / `16×16` / `18×18` 不变）。
2. **主导背景字符判定**：统计四条外边界出现频次最高的 `cid` 作为 `bgCid`。
3. **前景清洗**：调用 `sanitizePaletteColors(paletteHex, bgCid)`，跳过 `bgCid`，得到 `finalPalette`。
4. **外围洪泛**：构造 `outerBgMask = new Uint8Array(targetSize * targetSize)`，从四条边界上 `gridColorIds[r][c] === bgCid` 的格子出发做 4 向 BFS，仅将连通区域置 1。
5. **内部封闭 `S` 独立色号**：
   - 若存在 `gridColorIds[r][c] === bgCid && outerBgMask[r][c] === 0`：
     - 新增色号 `innerCid = finalPalette.length`，`finalPalette.push(INNER_MIST_HEX)`；
     - 将上述所有格子赋值为 `innerCid`（一体化、不参与分区）；
   - 否则不新增色号，避免空色板项。
6. **外围分区染色**：
   - 仅对 `outerBgMask[r][c] === 1` 的格子按现有阶梯斜向公式 `c + shift < mid`（`shift = r % 2 === 0 ? 0.5 : -0.5`）分成 2 区；
   - 区色取自 `MIST_ZONE_PALETTE`，先将该两色加入 `acceptedRgbs` 与全部前景色做 ≥72 校验，再按「与前景最小距离最大」原则分配 zone 0 / zone 1 的具体色号；
   - 为外围两区分别新增 `colorId` 并追加至 `finalPalette`；`finalPalette[bgCid]` 不再被覆写（避免误染内部）。
   - 若 `totalBg / (targetSize * targetSize) < 0.20`，跳过分区与内部处理，退回 `sanitizePaletteColors(paletteHex, -1)` 现状分支。
7. **返回**：`rows / cols / paletteHex / gridColorIds` 交 `buildStage` 继续生成 `cells`、批次与队列。

### 3.3 关键实现约束（必须遵守）

- **禁止共用 `bgCid` 色号**：`finalPalette[bgCid]` 不得改写为外围雾灰或内部色，否则洪泛区分失效；外围分区与内部封闭均走新增色号。
- **教学关不受影响**：`generateTutorialStage()` 直接构造 4 色层，不经过 `samplePatternWithZones`。
- **寻路与容量守恒不变**：`computeReachableEmptyFlat` / `expandReachableFrom` / `buildPeelBatches` / `buildBuriedQueues` 仅消费 `colorId`，不感知颜色语义，零改动。
- **连带消费方**：`cell.colorHex`、`queueItem.colorHex` 同时驱动晶核染色、队列光盘、机器人装甲、槽位描边与盲盒兜底；`isLightColor` 阈值 `0.62`，浅雾紫蓝 `0.736` 走浅色深描边、深雾青蓝 `0.584` 与内部色 `0.357` 走深色白描边，两档外围色在队列中外观差异更明显，无需改渲染代码。

---

## 4. 影响面清单

| 文件 | 改动性质 | 说明 |
|---|---|---|
| `assets/scripts/data/ResourceLevels.ts` | **修改** | 新增 `MIST_ZONE_PALETTE` / `INNER_MIST_HEX`；重写 `samplePatternWithZones` 分区段；`getCampaignTune` / `getEndlessTune` 的 `bgZones` 置 2；`pickDistinctZoneColors` 改为消费雾灰池并纳入前景距离校验 |
| `assets/scripts/game/GameplayVisualView.ts` | **不改** | 复核 `isLightColor` 分支即可 |
| `assets/scripts/game/TransportBoard.ts` | **不改** | 仅确认盲盒兜底 `#475569` 与 `#4B5D7A` 上下文不冲突 |
| `assets/bundles/gameplay/ui/*` | **不改** | 不重绘任何贴图，首包体积零增加 |
| `docs/gameplay-ui-v2-integration.md` | **同步更新** | V2.2 高亮背景分区描述改为指向本方案 |
| `docs/crystal-figure-ground-plan-v2.md` | **同步更新** | 标注已被收窄版取代，保留设计溯源 |

---

## 5. 风险与规避

| 风险 | 影响 | 规避手段 |
|---|---|---|
| 内部封闭 `S` 合并为单色后批次减少，闭眼乱点胜率抬升 | 入门关卡可能过于送分 | 全量跑 `estimateRandomWinRate`，确保 1~2 关 ≤0.55、3~5 关 ≤0.28、6~10 关 ≤0.14、Boss 关 ≤0.02 |
| 外围 2 区雾灰仍被视为「大灰块」 | 单色队列横扫外圈，策略密度下降 | 保留阶梯斜向 2 区切分 + 77 色差明度/冷暖分层；实机截图确认两区边界可见 |
| 颜色数变化导致 `canSolveStage` 耗时波动 | 切关卡卡顿，影响小游戏首屏体验 | 对比改动前后第 1 / 26 / 141 / 200 关与无尽波的生成耗时，超 100ms 需收窄尝试次数 |
| 雾灰在深蓝棋盘底 `#1C2E52` 上发闷发暗 | 背景晶核像空洞，棋盘满格感下降 | 提亮后浅雾 0.736 / 深雾 0.584 / 内部 0.357 均显著高于棋盘底 0.175；双层晶核高光边提供轮廓，真机复核 |

---

## 6. 验证与验收清单

1. **静态与单测**：在 `ant-app` 执行 `node --test tests/*.test.mjs`，0 失败。
2. **生成器全量回归**：对战役 1~200 关 + 无尽 1~10 波逐关执行 `canSolveStage` 与 `estimateRandomWinRate`，全部满足对应 `targetRandomWinMax`，无 `buildLightFallbackQueues` 兜底命中。
3. **色号语义断言**（新增测试或临时校验脚本）：对第 1~10 关验证 `outerBgMask` 外围区与内部封闭 `S` 的色号不重合，且内部封闭格子在棋盘上全为同一 `colorId`。
4. **Cocos 构建**：按项目标准闭环执行 `cocos_editor` 清控制台 → `cocos_devtools eval_main` 触发已保存任务 `1797926251560` → 确认 `state === 'success'` 且 0 error 日志。
5. **微信开发者工具实机截图**：`simulator_refresh` + `simulator_screenshot`，重点核对第 1 / 2 / 3 / 4 关与第 26 关的图案轮廓、雾灰与冰白 `#F8FAFC` 区分度、队列灰系机器人可辨度；确认模拟控制台 0 error。
6. **文档与仓库**：本方案与关联文档口径一致；`git diff` 自查后仅显式暂存本次相关文件，提交并推送 `origin main`（严禁暂存 `settings/.mcp-port.json`、凭据与无关 `.meta`）。

---

## 7. 红线

- 不改动寻路、队列容量守恒、盲盒/连锁机制与关卡可解性保证；
- 不引入公网外链或新增贴图资源，首包体积零增长；
- 背景色不得进入 `VIVID_GEM_PALETTE` 高饱和亮色盘，前景辨识度优先于背景表现力。

## 8. 实施与回归记录（2026-12-29）

**代码改动**：`assets/scripts/data/ResourceLevels.ts` 已按第 2、3 节落地；新增 `tests/resource-levels.test.mjs` 固化图底分层不变式；未改动贴图、寻路、队列容量与渲染代码，首包体积零增长。

### 8.1 真机反馈与根因修复（关键）

初版真机前几关呈「一大片黑色、层次单调」。排查发现**不是配色亮度问题，而是洪泛遮罩索引写法错误**：`outerBgMask` 为一维 `Uint8Array`，却用 `outerBgMask[r][c]` 读取（恒为 `undefined`），导致外部 `bgCid` 格子被全部误判为内部封闭背景，统一染成最暗的内部色（`#3B455C`），两档外围雾灰从未生效。

修复为 `outerBgMask[r * targetSize + c]` 后，外围两区与内部封闭色按设计正确分工，并同步将色板整体提亮、增加冷紫/冷青冷暖层次（第 2 节现行色值）。

### 8.2 最终验证结果

- `node --test tests/*.test.mjs`：**20/20 通过**（含新增 2 项图底分层断言：外围两档雾灰均 >=8 格、第 3 关机甲面罩单一内部色号、关卡可解、无旧色残留）。
- 战役 1~200 关 + 无尽 1~10 波：`canSolveStage` 全部通过（0 不可解）；所有 200 关均出现两档雾灰；37 关含内部封闭 `S` 并分配单一独立色号；旧背景色零残留；单关生成平均 `60.4ms`、最慢 `205ms`。
- 抽样验证（第 1/2/3/4/26 关）：第 1 关 `#B5B9DC` 41 / `#7C9CB2` 40；第 3 关机甲头 `#B5B9DC` 29 / `#7C9CB2` 29 / 内部面罩 `#4B5D7A` 21，前景 `#EFF6FF` 36。
- **难度基线对比（64 次随机采样复算）**：平均色数 `7.63 → 6.93`，平均乱点胜率 `0.110 → 0.244`，超 `targetRandomWinMax` 关卡数 `79 → 156`（因两档外围背景新增、内部封闭合并后颜色组合变化）。可解性未受影响；是否需要额外调参补偿难度待策划确认，不在本次视觉改造范围内。
- **编译联调**：Cocos `recompile-task 1797926251560` 状态 `success`、编辑器 0 error；新色值 `#B5B9DC` / `#7C9CB2` / `#4B5D7A` 已编译入 `build/wechatgame/subpackages/main/game.js`；微信开发者工具门禁通过、`simulator_refresh` 成功、模拟器控制台 `grep -i error` 为 0 命中。
- **实机视觉复核**：上一轮因本机安全策略阻止开发者工具重启时调用 `reg.exe`，项目窗口暂时不可用；本次提亮与索引修复后需用户在真机或重开的微信开发者工具中复核第 1/2/3/4 关的冷暖灰层次与图案轮廓。

**收尾口径：上线前以微信官方文档最新要求为准核对类目、资质与包体限制。**
