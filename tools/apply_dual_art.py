# -*- coding: utf-8 -*-
"""将量化后的双底图 JSON（palette, grid, gridLarge, style）写回 PixelArtLibrary.ts 对应关卡。"""
import json
import re
import sys

LIB_PATH = r"d:\Lone\CrumbColony\ant-app\assets\scripts\data\PixelArtLibrary.ts"


def patch_level(src_text: str, level_num: int, art: dict) -> str:
    # 匹配对应 level 对象块（从 { "level": N 到下一个 }, 或 ]）
    pattern = re.compile(
        r'(\{\s*"level":\s*' + str(level_num) + r'\s*,.*?"grid":\s*\[[^\]]*\])(\s*(?:,\s*"gridLarge":\s*\[[^\]]*\])?(?:\s*,\s*"style":\s*"[^"]*")?\s*\})',
        re.DOTALL,
    )
    m = pattern.search(src_text)
    if not m:
        raise RuntimeError(f"Level {level_num} not found in PixelArtLibrary.ts")

    block = m.group(0)
    # 提取 sceneId 与 name
    scene_m = re.search(r'"sceneId":\s*"([^"]+)"', block)
    name_m = re.search(r'"name":\s*"([^"]+)"', block)
    scene_id = scene_m.group(1) if scene_m else "star_mine"
    name = name_m.group(1) if name_m else f"关卡{level_num}"

    new_obj = {
        "level": level_num,
        "sceneId": scene_id,
        "name": name,
        "palette": art["palette"],
        "grid": art["grid"],
        "gridLarge": art["gridLarge"],
        "style": art.get("style", "illustration"),
    }
    formatted = json.dumps(new_obj, ensure_ascii=False, indent=2)
    # 缩进 2 空格对齐 CAMPAIGN_LEVELS 数组元素
    indented = "\n".join("  " + line if idx > 0 else line for idx, line in enumerate(formatted.splitlines()))
    return src_text[: m.start()] + indented + src_text[m.end() :]


def main():
    pairs = []
    for arg in sys.argv[1:]:
        lv_str, json_path = arg.split("=", 1)
        pairs.append((int(lv_str), json_path))

    with open(LIB_PATH, "r", encoding="utf-8") as f:
        text = f.read()

    for lv, jpath in pairs:
        with open(jpath, "r", encoding="utf-8") as jf:
            art = json.load(jf)
        text = patch_level(text, lv, art)
        print(f"Patched level {lv} from {jpath} (colors={len(art['palette'])})")

    with open(LIB_PATH, "w", encoding="utf-8") as f:
        f.write(text)


if __name__ == "__main__":
    main()
