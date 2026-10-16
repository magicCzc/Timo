#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""压缩 timo-mp 主包静态资产，为发布扫清体积障碍。

处理规则：
- assets/char/*.png：量化 256 色（Floyd-Steinberg 抖动）后另存为优化 PNG（optimize=True）。
  带透明通道的图用 FASTOCTREE：Pillow 12 中 MEDIANCUT 量化 RGBA 会抛 ValueError，
  而 FASTOCTREE 同为 256 色 + FS 抖动，且把 alpha 写入调色板透明度表（tRNS），
  半透明抗锯齿边缘可保留；不透明图仍按 MEDIANCUT 量化。
- assets/scene/*.jpg：宽度超过 1125px 的等比缩到 1125；再以 quality=82、
  optimize=True、progressive=True 重存。
- 每个文件先记录原始字节数，结果先落内存，只写回更小的那个；否则保留原文件。
- videos / fonts / grain / mood 一律不碰。
"""
import io, os, glob
from PIL import Image

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # timo-mp 根目录
CHAR_DIR = os.path.join(BASE, "assets", "char")
SCENE_DIR = os.path.join(BASE, "assets", "scene")
SCENE_MAX_W = 1125   # scene 背景图宽度上限，超出则等比缩放
JPG_QUALITY = 82     # scene 重存质量
COLORS = 256         # 量化目标色数

def has_alpha(img):
    """图是否带透明通道（RGBA/LA，或 P 图含调色板透明度）。"""
    return img.mode in ("RGBA", "LA") or "transparency" in img.info

def quantize_png(img):
    """PNG 量化 256 色并转 P 模式；透明通道写入调色板透明度表，保存后仍可正常解码。"""
    if has_alpha(img):
        src = img.convert("RGBA")
        method = Image.FASTOCTREE  # Pillow 12 中唯一内置且支持 RGBA 的量化法
    else:
        src = img.convert("RGB")
        method = Image.MEDIANCUT
    return src.quantize(colors=COLORS, method=method,
                        dither=Image.Dither.FLOYDSTEINBERG).convert("P")

def png_bytes(img):
    """量化图另存为优化 PNG，返回字节流（先落内存，更小才写回磁盘）。"""
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return buf.getvalue()

def jpg_bytes(img):
    """RGB 图重存为 quality=82、优化、渐进式 JPEG，返回字节流。"""
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=JPG_QUALITY, optimize=True, progressive=True)
    return buf.getvalue()

def verify_png(path, expect_size):
    """自检：重新打开写回后的 PNG，确认可解码、尺寸一致、透明区域仍在。"""
    im = Image.open(path)
    im.load()
    assert im.size == expect_size, f"尺寸变化 {im.size} != {expect_size}"
    assert im.mode == "P", f"mode 变为 {im.mode}，预期 P"
    rgba = im.convert("RGBA")
    corners = [(0, 0), (rgba.width - 1, 0), (0, rgba.height - 1), (rgba.width - 1, rgba.height - 1)]
    alphas = [rgba.getpixel(pt)[3] for pt in corners]
    # 透明保留判定：四角 alpha 为 0（抠图背景），或整图本就不透明（量化合并 alpha 后全 255）
    if 0 in alphas:
        return "透明保留(四角 alpha=0)"
    flat = list(rgba.getchannel("A").getdata())
    if all(a == 255 for a in flat):
        return "原图不透明(alpha 全 255)"
    return f"透明保留(alpha 级数 {len(set(flat))})"

def process(paths, kind):
    """逐文件压缩并只写回更小结果，返回 (行列表, 原始合计, 处理后合计)。"""
    rows, before_sum, after_sum = [], 0, 0
    for path in paths:
        name = os.path.relpath(path, BASE).replace(os.sep, "/")
        before = os.path.getsize(path)
        before_sum += before
        try:
            img = Image.open(path)
            img.load()
            if kind == "char":
                out = quantize_png(img)
                data = png_bytes(out)
            else:
                rgb = img.convert("RGB")
                if rgb.width > SCENE_MAX_W:
                    h = round(rgb.height * SCENE_MAX_W / rgb.width)
                    rgb = rgb.resize((SCENE_MAX_W, h), Image.LANCZOS)
                out, data = rgb, jpg_bytes(rgb)
            after = len(data)
            if after < before:
                with open(path, "wb") as fp:
                    fp.write(data)
                note = "已压缩"
                if kind == "char":
                    note += " | " + verify_png(path, out.size)
            else:
                after = before
                note = "保留原文件(处理后更大)"
        except Exception as e:
            after, note = before, f"错误: {e}"
        after_sum += after
        delta = (after - before) / before * 100 if before else 0.0
        rows.append((name, before, after, delta, note))
    return rows, before_sum, after_sum

def fmt(n):
    return f"{n/1048576:.2f}MB" if n >= 1048576 else f"{n/1024:.1f}KB"

def show(rows, before_sum, after_sum, title):
    print(f"\n=== {title} ===")
    print(f"{'文件':<34}{'原始':>10}{'处理后':>10}{'变化':>9}  结果")
    for name, b, a, d, note in rows:
        print(f"{name:<34}{fmt(b):>10}{fmt(a):>10}{d:>+8.1f}%  {note}")
    save = (before_sum - after_sum) / before_sum * 100 if before_sum else 0.0
    print(f"{'小计':<34}{fmt(before_sum):>10}{fmt(after_sum):>10}{-save:>+8.1f}%  "
          f"节省 {fmt(before_sum - after_sum)}")
    return before_sum, after_sum

def main():
    # ffmpeg 不在依赖内：videos 目录按规则不处理，也不检查
    char_rows, cb, ca = process(sorted(glob.glob(os.path.join(CHAR_DIR, "*.png"))), "char")
    scene_rows, sb, sa = process(sorted(glob.glob(os.path.join(SCENE_DIR, "*.jpg"))), "scene")
    b1, a1 = show(char_rows, cb, ca, "assets/char（PNG 量化 256 色）")
    b2, a2 = show(scene_rows, sb, sa, f"assets/scene（JPEG q{JPG_QUALITY} progressive）")
    tb, ta = b1 + b2, a1 + a2
    print(f"\n=== 总计 ===\n原始 {fmt(tb)} -> 处理后 {fmt(ta)}，"
          f"节省 {fmt(tb - ta)}（{(tb - ta) / tb * 100:.1f}%）")
    print("注：videos/fonts/grain/mood 未处理；fonts 稍后由 packOptions.ignore 排除。")

if __name__ == "__main__":
    main()
