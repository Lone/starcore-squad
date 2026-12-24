# 无字未来科技 UI 九宫格组件雪碧图（ui-kit-sheet）

## 来源与用途
- 包含 8 个可复用、严格无文字的未来科技 Q 版 3D UI 组件，用于切图打包为 Atlas 并作为九宫格 `SpriteFrame` 接入 `lobby` 分包。

## 尺寸和状态
- 排列：2 列 × 4 行，元素间保留宽裕的纯品红 `#FF00FF` 空隙，阴影不跨格。
- 透明背景：生图使用纯色品红 `#FF00FF` 背景以便抠图去边为透明 RGBA PNG。
- 状态：`default`

## 必须继承的契约字段
- `visual.materials`: beveled jelly-resin glossy buttons, frosted midnight-indigo glass panels
- `visual.lighting.direction`: `top-left`
- `colors.primary`: `#FF8A1E`
- `colors.secondary`: `#38BDF8`
- `colors.accent`: `#C084FC`
- `colors.reward`: `#34D399`
- `colors.disabled`: `#475569`

## 图像生成提示词
Clean game UI component sprite sheet on a flat uniform solid pure magenta (#FF00FF) background, arranged in a neat 2 columns by 4 rows grid with very wide empty pure magenta gaps between every item. Top-left soft studio lighting, sleek 3D Pixar-stylized futuristic cute sci-fi UI style. Exactly 8 isolated, completely BLANK and TEXT-FREE rounded UI shapes (no icons, no text, no letters, no numbers, no gridlines, no outer drop shadows crossing into the magenta):
Row 1 Left: glossy beveled energy-orange (#FF8A1E) rounded rectangle CTA button with crisp warm-gold (#FFD08A) top rim highlight.
Row 1 Right: frosted dark-navy (#18305E) rounded rectangle button with glowing cyan (#38BDF8) chamfered rim.
Row 2 Left: glossy cosmic-violet (#3B1F6E) rounded rectangle button with luminous purple (#C084FC) rim highlight.
Row 2 Right: glossy emerald-green (#14532D to #34D399) rounded rectangle button with crisp mint top specular rim.
Row 3 Left: muted desaturated slate-navy (#1E2540) rounded rectangle disabled button with thin gray-blue (#475569) rim.
Row 3 Right: large rounded chamfered midnight-indigo (#0D1736) frosted glass modal panel frame with glowing cyan (#38BDF8) border and inner subtle rim.
Row 4 Left: sleek translucent dark-navy (#0D1736) rounded capsule HUD pill container with thin glowing cyan-slate bevel rim.
Row 4 Right: recessed dark-indigo (#141F42) horizontal capsule progress bar empty track slot with crisp subtle outer bevel.

## 反向限制
- 严格禁止出现任何文字、字母、数字、图标、星星、锁、箭头、编号、分割线、水印或渐变背景。
- 禁止元素互相接触或阴影溢出到相邻组件。

## 验收记录
- 待生成、抠图去品红边、语义命名切图并人工检查 9-slice 拉伸中心。
