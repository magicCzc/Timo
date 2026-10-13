#!/usr/bin/env python3
"""苔米角色抠图器 — 真透明 alpha，双通道键色。

用法:
    python scripts/matte_character.py IN1 [IN2 ...] --outdir assets/char --prefix timo-cut-

算法（针对「素底影棚图」，自适应背景色，比单纯绝对阈值更稳）:
  先从上/侧边干净带估计背景色 bg（含 bgL 亮度、bg_sat 饱和度），再:
  alpha = max( 相对饱和度通道, 相对暗度通道 )
    - 背景（无论中性灰还是暖牛皮灰）→ 饱和度≈bg_sat、亮度≈bgL → 两通道都低 → 透明
    - 苔藓身体是绿色（饱和度 >> bg_sat）→ 不透明
    - 眼睛近黑（暗度 >> 背景）→ 不透明（纯饱和度键会在此穿洞）
    - 水印 / 投影与背景同族（低饱和、暗度不足）→ 一并键掉

硬断言（不合格即非零退出，杜绝「白底假抠图」复发）:
  输出必须 RGBA；alpha.min() <= 8；四角 alpha <= 8。
"""
import sys, os, argparse
from PIL import Image, ImageFilter

THRESH = 18          # alpha 低于此视为全透明
FEATHER = 0.7        # 边缘羽化半径
PAD = 0.05           # 裁切留白（相对最大边）


def _lum(p):
    return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]


def estimate_bg(src):
    """从顶部带 + 左右上侧列估计背景色（避开底部投影/主体）。"""
    W, H = src.size
    px = src.load()
    samples = []
    for y in range(0, max(2, int(H * 0.10)), 3):
        for x in range(0, W, 7):
            samples.append(px[x, y])
    for x in list(range(0, max(2, int(W * 0.06)), 3)) + list(range(int(W * 0.94), W, 3)):
        for y in range(0, max(2, int(H * 0.6)), 7):
            samples.append(px[x, y])
    if not samples:
        return (200, 200, 200)
    med = lambda i: sorted(p[i] for p in samples)[len(samples) // 2]
    return (med(0), med(1), med(2))


def key_alpha(src: Image.Image) -> Image.Image:
    W, H = src.size
    px = src.load()
    bg = estimate_bg(src)
    bgL = _lum(bg)
    bg_sat = max(bg) - min(bg)
    a = Image.new('L', (W, H), 0)
    ap = a.load()
    for y in range(H):
        for x in range(W):
            r, g, b = px[x, y]
            sat = max(r, g, b) - min(r, g, b)
            L = 0.299 * r + 0.587 * g + 0.114 * b
            sat_s = _clamp((sat - bg_sat - 6) / 22.0)      # 相对背景饱和度
            dark_s = _clamp((bgL - L - 55) / 45.0)         # 相对背景暗度
            ap[x, y] = int(255 * max(sat_s, dark_s))
    a = a.filter(ImageFilter.GaussianBlur(FEATHER)).point(lambda v: 0 if v < THRESH else v)
    return a


def _clamp(v, a=0.0, b=1.0):
    return a if v < a else (b if v > b else v)


def process(path, outdir, prefix):
    src = Image.open(path).convert('RGB')
    alpha = key_alpha(src)
    W, H = src.size

    # 裁到主体 bbox + 留白（顺带裁掉任何边角水印残渣）
    bbox = alpha.point(lambda v: 255 if v > 10 else 0).getbbox()
    if bbox:
        pad = int(max(W, H) * PAD)
        x0, y0, x1, y1 = bbox
        x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
        x1, y1 = min(W, x1 + pad), min(H, y1 + pad)
        src = src.crop((x0, y0, x1, y1))
        alpha = alpha.crop((x0, y0, x1, y1))

    out = src.convert('RGBA')
    out.putalpha(alpha)

    # 断言
    w, h = out.size
    mn = alpha.getextrema()[0]
    corners = [alpha.getpixel(p) for p in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]]
    ok = out.mode == 'RGBA' and mn <= 8 and max(corners) <= 8
    name = f'{prefix}{os.path.splitext(os.path.basename(path))[0]}.png'
    dst = os.path.join(outdir, name)
    out.save(dst)
    print(f"{'PASS' if ok else 'FAIL'}  {name}  size={out.size}  alpha.min={mn}  corners={corners}  <- {os.path.basename(path)}")
    return ok


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('inputs', nargs='+')
    ap.add_argument('--outdir', default='assets/char')
    ap.add_argument('--prefix', default='timo-cut-')
    args = ap.parse_args()
    os.makedirs(args.outdir, exist_ok=True)
    allok = all(process(p, args.outdir, args.prefix) for p in args.inputs)
    sys.exit(0 if allok else 1)


if __name__ == '__main__':
    main()
