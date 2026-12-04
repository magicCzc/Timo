# -*- coding: utf-8 -*-
# 生成 S00 封面预览（真实视频 + 与小程序一致的浮层版式），自包含。
import base64, os

V = r'E:/workpath/苔米设计/timo-mp/assets/videos'
OUT = r'E:/workpath/苔米设计/outputs/s00-cover-preview.html'

variants = [
    ('白天 · day',  'timo-cover-sun.mp4',   '#16201A', 'rgba(156,190,121,0.30)', 'rgba(6,12,8,0.50)'),
    ('黄昏 · dusk', 'timo-cover-leaf.mp4',  '#221A1A', 'rgba(224,139,79,0.40)',  'rgba(10,6,4,0.60)'),
    ('夜晚 · night','timo-cover-sleep.mp4', '#0E131A', 'rgba(120,150,200,0.30)', 'rgba(3,6,12,0.66)'),
]

def frame(name, fname, base, glow, vig):
    with open(os.path.join(V, fname), 'rb') as f:
        src = 'data:video/mp4;base64,' + base64.b64encode(f.read()).decode()
    return (
        '<div class="col">'
        '<div class="phone" style="background:' + base + '">'
        '<video autoplay loop muted playsinline src="' + src + '"></video>'
        '<div class="glow" style="background:' + glow + '"></div>'
        '<div class="vig" style="background:' + vig + '"></div>'
        '<div class="sb"><span class="tm">9:41</span>'
        '<span class="sys">▮▮ ⏺ ▮</span>'
        '<span class="caps">···  ◎</span></div>'
        '<div class="top">'
        '<div class="kicker">数字生命 · 观察型陪伴</div>'
        '<div class="title">苔米 Timo</div>'
        '<div class="desc">它住在自己的一片苔原里，有自己的天气、季节和邻居。你不是它的操纵者，只是被允许旁观的一个人。</div>'
        '</div>'
        '<div class="bottom">'
        '<div class="fact">欢迎来到苔米的小苔原</div>'
        '<div class="enter">进入</div>'
        '</div>'
        '</div>'
        '<div class="cap">' + name + '</div>'
        '</div>'
    )

frames = ''.join(frame(*v) for v in variants)

html = '''<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>苔米 S00 封面预览</title>
<style>
  body{margin:0;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
    background:radial-gradient(120% 120% at 50% 0%,#22301d 0%,#141d13 55%,#0d130e 100%);
    color:#eef2e6;padding:34px 20px 48px;}
  h1{font-size:20px;margin:0 0 4px;text-align:center;}
  .sub{text-align:center;color:#a9b59b;font-size:13px;margin:0 0 26px;}
  .row{display:flex;gap:26px;justify-content:center;flex-wrap:wrap;}
  .col{display:flex;flex-direction:column;align-items:center;gap:10px;}
  .cap{font-size:13px;color:#c7d2b8;letter-spacing:1px;}
  .phone{position:relative;width:300px;height:640px;border-radius:38px;overflow:hidden;
    box-shadow:0 24px 60px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.08);}
  .phone video{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;z-index:0;}
  .glow,.vig{position:absolute;left:0;top:0;right:0;bottom:0;z-index:1;pointer-events:none;}
  .sb{position:absolute;left:0;right:0;top:0;height:34px;z-index:3;
    display:flex;align-items:center;padding:0 16px;font-size:11px;color:#f2f4ec;}
  .sb .sys{margin-left:auto;margin-right:8px;opacity:.9;letter-spacing:1px;font-size:9px;}
  .caps{background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.3);
    border-radius:12px;padding:2px 9px;font-size:10px;letter-spacing:1px;}
  .top{position:absolute;left:0;right:0;top:0;padding:44px 16px 0 16px;
    padding-right:78px;z-index:3;display:flex;flex-direction:column;gap:6px;}
  .kicker{font-size:9px;font-weight:700;letter-spacing:2px;color:rgba(242,244,236,.72);}
  .title{font-size:32px;font-weight:800;color:#F2F4EC;line-height:1.1;}
  .desc{font-size:12px;color:rgba(242,244,236,.9);line-height:1.55;max-width:210px;}
  .bottom{position:absolute;left:0;right:0;bottom:0;padding:0 16px 26px 16px;z-index:3;
    display:flex;flex-direction:column;gap:12px;}
  .fact{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2);
    backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-radius:12px;
    padding:13px;text-align:center;font-size:11.5px;color:rgba(242,244,236,.95);letter-spacing:.5px;}
  .enter{height:44px;line-height:44px;text-align:center;border-radius:12px;
    background:#9CBE79;color:#1c241a;font-weight:700;font-size:14px;}
  .note{max-width:760px;margin:30px auto 0;background:rgba(156,190,121,.10);
    border:1px solid rgba(156,190,121,.3);border-radius:14px;padding:16px 20px;
    font-size:13.5px;color:#dfe7d4;line-height:1.7;}
  .note b{color:#fff;}
  .note .ba{color:#c98a5e;}
</style></head><body>
  <h1>苔米 Timo · S00 封面（微信小程序）</h1>
  <p class="sub">真实时段 live 视频（低码率循环）· 文字浮层可被覆盖（同层渲染）· 已避开状态栏与胶囊</p>
  <div class="row">''' + frames + '''</div>
  <div class="note">
    <b>本轮三处修正：</b><br>
    ① <b>遮挡</b>：正文起始下移到状态栏之下（<code>statusBarHeight + 10</code>），并在右侧留出胶囊宽度；<span class="ba">此前 kicker 被状态栏切掉</span>。<br>
    ② <b>视频</b>：封面背景由静态图改为 <b>时段 live 视频</b>（dawn→wake / day→sun / dusk→leaf / night→sleep / rain→drink），海报兜底、失败自动降级回静态图。<br>
    ③ <b>文案</b>：玻璃卡由"每天 8–12 帧…"改为 <b>「欢迎来到苔米的小苔原」</b>（可随时替换）。<br>
    <span style="color:#a9b59b">注：此页为预览 mock，字体为系统字（小程序实测一致）；真实运行请在微信开发者工具中编译。</span>
  </div>
</body></html>'''

with open(OUT, 'w', encoding='utf-8') as f:
    f.write(html)
print('WROTE', OUT, len(html), 'bytes')
