# -*- coding: utf-8 -*-
"""双底图量化管线：
从高清母版图生成：
1) gridLarge (36x36, <=14色, illustration 管线：保留原色与描边)
2) grid (12x12, <=7色, gem 管线：保主体轮廓、去孤立碎点)
"""
import json
import os
import sys
from collections import Counter

import numpy as np
from PIL import Image


def rgb_dist(a, b):
    return float(np.sqrt(sum((int(a[i]) - int(b[i])) ** 2 for i in range(3))))


def crop_foreground_square(im_rgb: Image.Image, bg_thresh: float = 30.0, pad_ratio: float = 0.02) -> Image.Image:
    """裁掉周围背景与外围零星噪点/小光点，仅保留主体最大连通块包围盒并补齐为居中正方形。"""
    from collections import deque

    a = np.asarray(im_rgb).astype(np.float32)
    h, w, _ = a.shape
    border = np.concatenate(
        [a[:6, :, :].reshape(-1, 3), a[-6:, :, :].reshape(-1, 3), a[:, :6, :].reshape(-1, 3), a[:, -6:, :].reshape(-1, 3)],
        axis=0,
    )
    bg_rgb = np.median(border, axis=0)
    dist = np.sqrt(np.sum((a - bg_rgb) ** 2, axis=2))
    mask = dist > bg_thresh
    # 屏蔽最外圈 6px AI 边缘渐暗/噪点
    mask[:6, :] = False
    mask[-6:, :] = False
    mask[:, :6] = False
    mask[:, -6:] = False

    if not np.any(mask):
        return im_rgb

    # 降采样到 128x128 做快速连通域过滤，剔除面积 < 主体 5% 的外围散落光点
    small_h, small_w = 128, 128
    sy = np.linspace(0, h - 1, small_h).astype(int)
    sx = np.linspace(0, w - 1, small_w).astype(int)
    sm = mask[np.ix_(sy, sx)]
    visited = np.zeros_like(sm, dtype=bool)
    comps = []
    for r in range(small_h):
        for c in range(small_w):
            if sm[r, c] and not visited[r, c]:
                q = deque([(r, c)])
                visited[r, c] = True
                pts = []
                while q:
                    cr, cc = q.popleft()
                    pts.append((cr, cc))
                    for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        nr, nc = cr + dr, cc + dc
                        if 0 <= nr < small_h and 0 <= nc < small_w and sm[nr, nc] and not visited[nr, nc]:
                            visited[nr, nc] = True
                            q.append((nr, nc))
                comps.append(pts)

    if comps:
        comps.sort(key=len, reverse=True)
        min_keep = max(4, int(len(comps[0]) * 0.08))
        kept = [pt for comp in comps if len(comp) >= min_keep for pt in comp]
        rs = [p[0] for p in kept]
        cs = [p[1] for p in kept]
        y0 = max(0, int(min(rs) * h / small_h) - int(h * 0.015))
        y1 = min(h, int((max(rs) + 1) * h / small_h) + int(h * 0.015))
        x0 = max(0, int(min(cs) * w / small_w) - int(w * 0.015))
        x1 = min(w, int((max(cs) + 1) * w / small_w) + int(w * 0.015))
    else:
        ys, xs = np.where(mask)
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1

    fg_w = x1 - x0
    fg_h = y1 - y0
    side = max(fg_w, fg_h)
    pad = max(1, int(round(side * pad_ratio)))
    canvas_side = side + pad * 2

    bg_tuple = tuple(int(round(v)) for v in bg_rgb)
    canvas = Image.new("RGB", (canvas_side, canvas_side), bg_tuple)
    fg_crop = im_rgb.crop((x0, y0, x1, y1))
    paste_x = (canvas_side - fg_w) // 2
    paste_y = (canvas_side - fg_h) // 2
    canvas.paste(fg_crop, (paste_x, paste_y))
    return canvas


def quantize_grid(im_rgb: Image.Image, n: int, max_colors: int, merge_thresh: float, preserve_outline: bool = False):
    w, h = im_rgb.size
    side = min(w, h)
    x0, y0 = (w - side) // 2, (h - side) // 2
    cropped = im_rgb.crop((x0, y0, x0 + side, y0 + side))
    a = np.asarray(cropped).astype(int)
    cell = side / n

    cells = []
    for r in range(n):
        row = []
        for c in range(n):
            if preserve_outline:
                fy0, fy1 = int(r * cell), max(int(r * cell) + 1, int((r + 1) * cell))
                fx0, fx1 = int(c * cell), max(int(c * cell) + 1, int((c + 1) * cell))
                full_patch = a[fy0:fy1, fx0:fx1].reshape(-1, 3)
                lum = 0.299 * full_patch[:, 0] + 0.587 * full_patch[:, 1] + 0.114 * full_patch[:, 2]
                if float(np.mean(lum < 55)) >= 0.26:
                    row.append((17, 24, 39))
                    continue

            ys = int(r * cell + cell * 0.22)
            ye = max(ys + 1, int(r * cell + cell * 0.78))
            xs = int(c * cell + cell * 0.22)
            xe = max(xs + 1, int(c * cell + cell * 0.78))
            patch = a[ys:ye, xs:xe].reshape(-1, 3)
            row.append(tuple(int(v) for v in np.median(patch, axis=0)))
        cells.append(row)

    flat = [c for row in cells for c in row]
    cnt = Counter(flat)
    reps = []
    for col, num in cnt.most_common():
        hit = None
        for rep in reps:
            if rgb_dist(col, rep[0]) < merge_thresh:
                hit = rep
                break
        if hit:
            hit[1] += num
        else:
            reps.append([col, num])

    while len(reps) > max_colors:
        reps.sort(key=lambda r: -r[1])
        victim = reps[-1]
        best = min(reps[:-1], key=lambda r: rgb_dist(victim[0], r[0]))
        best[1] += victim[1]
        reps.pop()

    reps.sort(key=lambda r: -r[1])
    palette = [r[0] for r in reps]
    return cells, palette


def despeckle_grid(idx_grid, protected_indices=None):
    """4邻域去孤立碎点：非描边单像素若4邻域全不同于自身，并入邻域众数。"""
    n = len(idx_grid)
    protected = protected_indices or set()
    out = [row[:] for row in idx_grid]
    for r in range(n):
        for c in range(n):
            cur = idx_grid[r][c]
            if cur in protected:
                continue
            nbrs = []
            for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nr, nc = r + dr, c + dc
                if 0 <= nr < n and 0 <= nc < n:
                    nbrs.append(idx_grid[nr][nc])
            if cur not in nbrs and nbrs:
                out[r][c] = Counter(nbrs).most_common(1)[0][0]
    return out


def process_image(src_path: str, crop: bool = False):
    raw = Image.open(src_path).convert("RGB")
    im = crop_foreground_square(raw) if crop else raw
    cells36, pal36 = quantize_grid(im, 36, 14, 40.0, preserve_outline=True)
    cells12, pal12 = quantize_grid(im, 12, 7, 65.0)

    # 统一色表：36x36 用 A..N，12x12 映射到同一 palette 中最近色（或并入）
    keys = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    palette_list = pal36[:]

    idx_grid36 = [
        [min(range(len(palette_list)), key=lambda i: rgb_dist(col, palette_list[i])) for col in row]
        for row in cells36
    ]
    outline_idx = {
        i
        for i, rgb in enumerate(palette_list)
        if (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) < 45
        or (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) >= 175
    }
    idx_grid36 = despeckle_grid(idx_grid36, protected_indices=outline_idx)

    # 剔除因去噪后不再使用的色号，保持调色板紧凑
    used_ids = sorted({idx for row in idx_grid36 for idx in row})
    remap = {old_i: new_i for new_i, old_i in enumerate(used_ids)}
    palette_list = [palette_list[old_i] for old_i in used_ids]
    palette_hex = {keys[i]: "#%02X%02X%02X" % palette_list[i] for i in range(len(palette_list))}
    grid_large = ["".join(keys[remap[idx]] for idx in row) for row in idx_grid36]

    # 12x12 映射并去碎点（限制最多使用 7 个色号）
    pal12_mapped = [min(range(len(palette_list)), key=lambda i: rgb_dist(c, palette_list[i])) for c in pal12]
    idx_grid12 = []
    for row in cells12:
        r_idx = []
        for col in row:
            best_p12 = min(range(len(pal12)), key=lambda i: rgb_dist(col, pal12[i]))
            r_idx.append(pal12_mapped[best_p12])
        idx_grid12.append(r_idx)

    idx_grid12 = despeckle_grid(idx_grid12)
    grid_small = ["".join(keys[idx] for idx in row) for row in idx_grid12]

    flat36 = "".join(grid_large)
    bg_ch, bg_cnt = Counter(flat36).most_common(1)[0]
    bg_pct = round(100.0 * bg_cnt / len(flat36), 1)
    if bg_pct > 35.0:
        print(f"[WARN] {os.path.basename(src_path)} bg_pct={bg_pct}% (>35%), consider tighter composition", file=sys.stderr)
    else:
        print(f"[OK] {os.path.basename(src_path)} bg_pct={bg_pct}%", file=sys.stderr)

    return {
        "palette": palette_hex,
        "grid": grid_small,
        "gridLarge": grid_large,
        "style": "illustration",
        "bgPct": bg_pct,
    }


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python quantize_dual_art.py <image_path> [out_json]")
        sys.exit(1)
    res = process_image(sys.argv[1])
    if len(sys.argv) >= 3:
        with open(sys.argv[2], "w", encoding="utf-8") as f:
            json.dump(res, f, ensure_ascii=False, indent=2)
    else:
        print(json.dumps(res, ensure_ascii=False, indent=2))
