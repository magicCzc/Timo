# 苔米小程序 · sowii 对齐设计权威（实测版）

> 本文件是 `timo-mp` 对齐 sowii 视觉语言的**唯一权威**。所有颜色均来自
> `scripts/_sowii_probe.py` 对 11 张 sowii 参考图的程序化采样（Pillow MEDIANCUT +
> 边缘取色 + 12×20 版式网格），不靠肉眼猜测。
>
> ⚠️ 模型在本会话**读不了图**（附件只过文件路径，像素被过滤），所以一律用脚本"看"。

## 1. 实测色板（已写进 `app.wxss`）

| 语义 | 实测 HEX | RGB | 落到的 token |
|---|---|---|---|
| 暖奶油纸底（内容屏主底） | `#F7F3E9` | 247,243,233 | `--paper-bg` |
| 高光纸 / 卡片白 | `#FFFBF2` | 255,251,242 | `--paper-hi` / `--paper-card` |
| 纸面下沉（凹陷卡） | `#EFE6D2` | 239,230,210 | `--paper-sunken` |
| 深米色（次级面板 / 牛皮纸） | `#E5D0B3` / `#E5CFB1` | 229,208,179 | `--paper-warm` / `--paper-warm-2` |
| 暖棕点缀（角色 / 暖调） | `#986D51` / `#96785C` | 152,109,81 | `--sowii-brown` |
| 白卡边（拍立得 / 照片） | `#FFFFFF` / `#FBFAFA` | — | `polaroid` / `photo-tile` 白边 |
| 苔米品牌主色（保留） | 苔绿 `#6B7B4F` | — | `--moss` |

**关键结论**：sowii 纸底不是中性白，而是**偏暖的奶油色**；旧 `#F5EFE0` 更黄更重，已校准为 `#F7F3E9`。
sowii 信息密度极低（内容占比 9%–32%），大留白，每屏一个焦点。

## 2. 架构模式：拆壳（de-shell）

sowii 内容页**没有"标题栏 + 卡片列表"的壳**。对齐做法：

1. **去掉 `top-bar`**，改用 `<page-head>` 浮层组件
   - 软纸片圆钮回退（`page-head back`）+ 大圆体标题（46rpx）浮在纸上
   - 自带安全区 `insets()`（DevTools 里 `env(safe-area-inset-top)` 恒为 0，必须 JS 算）
   - 支持 `<slot name="right">` 接管原顶栏右上角浮钮（如 s20 相机钮跳 s21）
   - 深色屏用 `<page-head dark back />`
2. 内容 = 浮在纸上的**实体物件**：`polaroid` / `photo-tile` / `note-card` / `paper-item` / `timeline`
3. 每屏一个焦点 + 单一主 CTA；空态 = **角色在场**（`timo-character` + `aura`），非灰色图标卡
4. 页内切换 = 下划线 `tabline`（非等权药丸）；日期节点用 `timeline` 圆点

## 3. 两条线不混用

- **深色线（C）**：live 实况 / 全屏场景 / 照片查看 —— 铺满画面的场景 + 玻璃浮层
- **纸页线（PAPER）**：所有内容页（记录 / 纸条 / 装扮 / 功能面板）
- 同一屏只走一条线。

## 4. 已落地范围（2026-10-15）

- 全 23 屏（主包 17 + 分包 6）完成拆壳，`_validate.js` 0 错误 0 警告，`_pagecheck.py` 23/23 OK。
- 新建 `components/page-head/`（替代 `top-bar`）。
- `app.wxss` 纸色 + 暖棕 token 按实测校准；补 `--paper-hi`（回退钮背景曾为空）。

## 5. 仍待办（2026-10-16 更新）

- ~~真圆体：通过 `wx.loadFontFace(网络 URL)` 接线~~ —— 代码已接线（`app.js` 的 `loadDisplayFont` +
  `config.ASSETS.fontUrl`），**剩把 ttf 传到 CDN 填 URL**（本地 `@font-face` 会报
  `do-not-use-local-path`，`assets/fonts` 已进 `packOptions.ignore` 不占包体）。
- 角色写实立绘（当前为 SVG 圆球矢量）。char 4 张真抠图 PNG 已存在并按 256 色量化
  （4.34MB → 635KB，透明保留）。
- ~~包体积：单包超 2MB~~ —— 已压缩：char -85%、scene -50%（竖版海报缩至 600px），
  fonts 1.5MB 已 ignore。剩余 videos 1.1MB 需发布前走 CDN（`ASSETS.cdnBase`），
  完整步骤见 `BACKEND.md` 第 6 节；`_validate.js` 已内置发布就绪检查。
