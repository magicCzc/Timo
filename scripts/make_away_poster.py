"""
生成"在路上"竖屏海报：基于 timo-scene-v-sun.jpg（正午窗台陶杯 = 出门前最后一帧），
叠文字"它出门去了 · 这两天还在的"作半透明字幕。
输出 timo-app/assets/art/timo-scene-v-away.jpg（竖屏 1024x1472，ratio 0.696）。

不带 PIL 字符绘制回退——若字体不可用就跳过文字。
"""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
src = ROOT / 'assets' / 'art' / 'timo-scene-v-sun.jpg'
dst = ROOT / 'assets' / 'art' / 'timo-scene-v-away.jpg'

im = Image.open(src).convert('RGB')
W, H = im.size

# 顶部暗化叠层 + 文字"它出门去了"
draw = ImageDraw.Draw(im)
overlay_h = int(H * 0.18)
draw.rectangle([(0, 0), (W, overlay_h)], fill=(20, 25, 17))

# 文字（中英两行）
font = None
for fp in [
    r'C:\Windows\Fonts\msyh.ttc',  # 微软雅黑
    r'C:\Windows\Fonts\msyh.ttf',
    r'C:\Windows\Fonts\simhei.ttf',
    r'C:\Windows\Fonts\arial.ttf',
    '/System/Library/Fonts/PingFang.ttc',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
]:
    if Path(fp).exists():
        try:
            font = ImageFont.truetype(fp, size=int(W * 0.075))
            break
        except Exception:
            pass

if font:
    title = '它出门去了'
    sub = '这两天还在的 · 回来时多一张图'
    # 居中
    bbox1 = draw.textbbox((0, 0), title, font=font)
    tw1 = bbox1[2] - bbox1[0]
    draw.text(((W - tw1) // 2, int(H * 0.04)), title, fill=(242, 244, 236), font=font)
    sub_font = ImageFont.truetype(font.path, size=int(W * 0.032)) if font.path else font
    bbox2 = draw.textbbox((0, 0), sub, font=sub_font)
    tw2 = bbox2[2] - bbox2[0]
    draw.text(((W - tw2) // 2, int(H * 0.115)), sub, fill=(200, 210, 190), font=sub_font)

# 底部叠层（让它有"在路上"暗化氛围）
draw.rectangle([(0, int(H * 0.78)), (W, H)], fill=(20, 25, 17, 180))

im.save(dst, 'JPEG', quality=88, optimize=True)
print(f'wrote {dst}  size={im.size}  ratio={im.size[0]/im.size[1]:.3f}')
