# 大幅面（36×36）生图与量化规范

本规范用于《星河奇兵》独立大幅面画廊（`LargeArtLibrary.ts`，目标 50 张，服务 20 个攻坚关与无尽三档）的母版生成与量化入库。

---

## 1. 构图硬规则

1. **100% 满格分层场景（Full-bleed）**：
   - 严禁纯黑/纯色留白底边，画面必须铺满正方形画幅。
   - 采用**三段式分层背景**：顶部亮色天空 + 2~3 朵大块白云/星云；中部纯色远山/星环/要塞剪影；底部亮色地面 + 2~3 个大块晶簇/能量花点缀。
2. **居中放大主体**：
   - 核心主题物/机甲/建筑居中，占画幅 **55%~60%**，轮廓清晰、部件粗壮（最小部件宽度 ≥ 画幅 `1/24`）。
3. **粗黑描边 + 零渐变**：
   - 所有外部轮廓与大结构分割线使用均匀粗黑描边（`#111827`）。
   - 严格纯色平涂：**禁止渐变、柔光阴影、像素抖动（dithering）、细碎铆钉与杂点**。
4. **暗色分色原则**：
   - 内部屏幕、面罩、玻璃舱等大块暗色区域**禁止使用纯黑**，统一使用深海蓝（`#1D4ED8`），避免量化时与 `#111827` 外框描边混成同一队列色号。

---

## 2. 固定高对比色盘（10~11 色）

| 色号 | 名称 | 用途 |
|---|---|---|
| `#111827` | 极夜黑 | **仅用于外框与结构粗描边** |
| `#F8FAFC` | 纯白 | 云朵、白色装甲、高光块 |
| `#38BDF8` | 天空青 | 天空主色、发光晶核/能量核心 |
| `#1D4ED8` | 深海蓝 | 远山剪影、星环地平线、**面罩/屏幕** |
| `#22C55E` | 翠绿 | 地面/星域生态草地主色 |
| `#15803D` | 深林绿 | 地面投影带/次级植被 |
| `#FACC15` | 亮金黄 | 太阳能翼、金甲、能量晶簇 |
| `#F97316` | 活力橙 | 机甲装甲、工业部件 |
| `#EF4444` | 珊瑚红 | 能量花、警示信标、红晶 |
| `#64748B` | 冷板岩灰 | 机械关节、底座 |
| `#A855F7` | 霓虹紫（可选） | 深空实验室/星云主题点缀 |

---

## 3. 标准 Prompt 模板（`qwen-image-3.0-pro`）

```text
Flat 2D vector-clean chibi game illustration filling 100 percent of the square canvas:
a large cute <主体描述>, centered and filling 55-60 percent of the frame,
thick bold uniform black outlines (#111827) around every part,
strictly flat solid color fills, ZERO gradients, ZERO soft shadows, ZERO dithering, ZERO tiny textures or rivets,
screens/visors use cobalt blue (#1D4ED8) instead of black,
simple 3-band layered background with solid sky cyan (#38BDF8) top and 2 chunky white clouds (#F8FAFC),
solid cobalt mountain/horizon silhouette (#1D4ED8) in middle,
solid emerald green ground (#22C55E) with 2 chunky accent crystals/flowers at bottom,
use ONLY this strict high-contrast palette: #111827, #F8FAFC, #38BDF8, #1D4ED8, #22C55E, #15803D, #FACC15, #F97316, #EF4444, #64748B
```

---

## 4. 量化与验收标准（`tools/quantize_dual_art.py`）

- **参数**：`crop=False`（满幅直接量化）、`preserve_outline=True`（暗像素 `lum < 55` 占比 `>= 0.26` 锁定 `#111827`）、36×36 `despeckle_grid` 去孤立碎点。
- **验收门禁**：
  1. 调色板色数 `<= 14`；
  2. 主导单色占比 `bg_pct <= 35%`；
  3. `36×36` 预览图外框描边闭合、无大块糊连、无 1 格孤立杂点。
