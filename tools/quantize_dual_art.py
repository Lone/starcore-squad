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


def crop_foreground_square(im_rgb: Image.Image, bg_thresh: float = 28.0, pad_ratio: float = 0.04) -> Image.Image:
    """裁掉周围纯色/微噪点背景，保留主体包围盒并补齐为居中正方形。"""
    a = np.asarray(im_rgb).astype(np.float32)
    h, w, _ = a.shape
    border = np.concatenate(
        [a[:4, :, :].reshape(-1, 3), a[-4:, :, :].reshape(-1, 3), a[:, :4, :].reshape(-1, 3), a[:, -4:, :].reshape(-1, 3)],
        axis=0,
    )
    bg_rgb = np.median(border, axis=0)
    dist = np.sqrt(np.sum((a - bg_rgb) ** 2, axis=2))
    ys, xs = np.where(dist > bg_thresh)
    if len(xs) == 0 or len(ys) == 0:
        return im_rgb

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


def quantize_grid(im_rgb: Image.Image, n: int, max_colors: int, merge_thresh: float):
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
            ys = int(r * cell + cell * 0.25)
            ye = max(ys + 1, int(r * cell + cell * 0.75))
            xs = int(c * cell + cell * 0.25)
            xe = max(xs + 1, int(c * cell + cell * 0.75))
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


def despeckle_12x12(idx_grid):
    """简单形态学去碎点：若某非主背景格的4邻域全不同于自身，则并入邻域众数。"""
    n = len(idx_grid)
    out = [row[:] for row in idx_grid]
    for r in range(n):
        for c in range(n):
            cur = idx_grid[r][c]
            nbrs = []
            for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nr, nc = r + dr, c + dc
                if 0 <= nr < n and 0 <= nc < n:
                    nbrs.append(idx_grid[nr][nc])
            if cur not in nbrs and nbrs:
                out[r][c] = Counter(nbrs).most_common(1)[0][0]
    return out


def process_image(src_path: str):
    im = crop_foreground_square(Image.open(src_path).convert("RGB"))
    cells36, pal36 = quantize_grid(im, 36, 14, 40.0)
    cells12, pal12 = quantize_grid(im, 12, 7, 65.0)

    # 统一色表：36x36 用 A..N，12x12 映射到同一 palette 中最近色（或并入）
    keys = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    palette_list = pal36[:]
    palette_hex = {keys[i]: "#%02X%02X%02X" % palette_list[i] for i in range(len(palette_list))}

    grid_large = []
    for row in cells36:
        line = ""
        for col in row:
            idx = min(range(len(palette_list)), key=lambda i: rgb_dist(col, palette_list[i]))
            line += keys[idx]
        grid_large.append(line)

    # 12x12 映射并去碎点（限制最多使用 7 个色号）
    pal12_mapped = [min(range(len(palette_list)), key=lambda i: rgb_dist(c, palette_list[i])) for c in pal12]
    idx_grid12 = []
    for row in cells12:
        r_idx = []
        for col in row:
            best_p12 = min(range(len(pal12)), key=lambda i: rgb_dist(col, pal12[i]))
            r_idx.append(pal12_mapped[best_p12])
        idx_grid12.append(r_idx)

    idx_grid12 = despeckle_12x12(idx_grid12)
    grid_small = ["".join(keys[idx] for idx in row) for row in idx_grid12]

    return {
        "palette": palette_hex,
        "grid": grid_small,
        "gridLarge": grid_large,
        "style": "illustration",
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
