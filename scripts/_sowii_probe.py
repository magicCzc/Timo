#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""探测 sowii 参考图：主色板 + 背景纸色 + 版式网格，量化 sowii 视觉语言。"""
import os, json, glob
from collections import Counter
from PIL import Image
from PIL import ImageColor

SRC = r"E:/wechat/historychat/xwechat_files/wxid_r9ixp6w2c8522_45cd/temp/RWTemp/2026-10/bb11def99bdc37d06c6b49c52ea42c63"
OUT = os.path.join(os.path.dirname(__file__), "sowii_probe.json")

def hexc(rgb):
    return "#%02X%02X%02X" % (rgb[0], rgb[1], rgb[2])

def median_palette(img, n=8):
    """MEDIANCUT 主色板（过滤接近白/黑/透明）。"""
    small = img.convert("RGB").resize((120, 200))
    pal = small.quantize(colors=n, method=Image.MEDIANCUT)
    counts = pal.getcolors()
    # 原始 RGB
    rgb_pal = pal.convert("RGB")
    px = list(rgb_pal.getdata())
    c = Counter(px)
    total = len(px)
    out = []
    for color, cnt in c.most_common(12):
        r, g, b = color
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        out.append({"hex": hexc(color), "pct": round(cnt / total * 100, 1),
                    "rgb": list(color), "lum": round(lum, 1)})
    return out

def bg_color(img):
    """背景纸色：取四边采样带的中位色。"""
    w, h = img.size
    bands = []
    s = img.convert("RGB")
    step = max(1, w // 40)
    # 上边、下边、左边、右边各采样一条
    for y in range(0, int(h * 0.06), step):
        bands += [s.getpixel((x, y)) for x in range(0, w, step)]
    for y in range(int(h * 0.94), h, step):
        bands += [s.getpixel((x, y)) for x in range(0, w, step)]
    for x in range(0, int(w * 0.06), step):
        bands += [s.getpixel((x, y)) for y in range(0, h, step)]
    for x in range(int(w * 0.94), w, step):
        bands += [s.getpixel((x, y)) for y in range(0, h, step)]
    # 中位色
    rs = sorted(p[0] for p in bands); gs = sorted(p[1] for p in bands); bs = sorted(p[2] for p in bands)
    n = len(rs)
    return (rs[n // 2], gs[n // 2], bs[n // 2])

def layout_grid(img, cols=12, rows=20):
    """版式网格：每格平均色 + 是否接近背景（纸）/是否明显照片（高饱和或暗）。"""
    w, h = img.size
    s = img.convert("RGB")
    bg = bg_color(img)
    grid = []
    cellh = h // rows; cellw = w // cols
    paper_cells = 0; object_cells = 0
    for r in range(rows):
        row = []
        for c in range(cols):
            box = (c * cellw, r * cellh, (c + 1) * cellw, (r + 1) * cellh)
            crop = s.crop(box).resize((8, 8))
            px = list(crop.getdata())
            avg = tuple(sum(ch) // len(px) for ch in zip(*px))
            # 距背景欧氏距离
            d = ((avg[0] - bg[0]) ** 2 + (avg[1] - bg[1]) ** 2 + (avg[2] - bg[2]) ** 2) ** 0.5
            # 饱和度
            mx = max(avg); mn = min(avg); sat = mx - mn
            # 判定：离背景远且（偏暗或高饱和）=> 物体/照片
            is_obj = (d > 55) or (sat > 60 and d > 35)
            if is_obj:
                object_cells += 1
            else:
                paper_cells += 1
            row.append(1 if is_obj else 0)
        grid.append(row)
    obj_ratio = round(object_cells / (paper_cells + object_cells) * 100, 1)
    return grid, obj_ratio

def classify(img):
    w, h = img.size
    pal = median_palette(img)
    bg = bg_color(img)
    grid, obj_ratio = layout_grid(img)
    # 顶栏判定：第 0~2 行（顶部约 15%）物体占比
    top_obj = sum(sum(r) for r in grid[:3]) / (cols * 3) * 100
    # 底部栏判定
    bot_obj = sum(sum(r) for r in grid[-3:]) / (cols * 3) * 100
    return {
        "size": [w, h],
        "bg_hex": hexc(bg),
        "bg_rgb": list(bg),
        "palette": pal,
        "obj_ratio_pct": obj_ratio,
        "top15_obj_pct": round(top_obj, 1),
        "bot15_obj_pct": round(bot_obj, 1),
        "grid": grid,
    }

cols = 12  # 与 layout_grid 一致
results = {}
files = sorted(glob.glob(os.path.join(SRC, "*.jpg")))
for f in files:
    name = os.path.basename(f)
    try:
        im = Image.open(f)
        results[name] = classify(im)
        print(f"OK {name} {results[name]['size']} bg={results[name]['bg_hex']} obj={results[name]['obj_ratio_pct']}% top={results[name]['top15_obj_pct']}% bot={results[name]['bot15_obj_pct']}%")
    except Exception as e:
        print("ERR", name, e)

with open(OUT, "w", encoding="utf-8") as fp:
    json.dump(results, fp, ensure_ascii=False, indent=2)
print("WROTE", OUT)
