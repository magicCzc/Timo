# 苔米 × sowii 美术一致性规约

> 这份文件回答一个问题：**怎么保障苔米的前端页面设计与 sowii 的美工一致？**
> 答案不是"照着截图描"，而是把 sowii 的美术语法拆成可复用的 token + 组件 + 一条 CI 护栏，
> 让"不一致"在提交前就被拦下。判定依据写在这里，执行靠 `npm run design-guard`。

## 0. 一句话原则

**一致的是「美术语法」，不是「色相」。**

sowii 是"蘑菇的手账"，苔米是"苔原的台账"——同一套材质、版式、角色语言，
换一套品牌色（sowii 以陶橙为主，苔米以苔绿为主、陶橙只作点缀）。
逐像素抄颜色会丢掉苔米的品牌身份；抄结构 + 材质 + 角色语言才是对的。

## 1. 色板对账（从 6 张 sowii 参考图**实测采样**，不是目测）

采样方法：Pillow 对每张图做中位切分量化 + 区域均值。脚本记录在案（见文末）。

| 用途 | sowii 实测 | 苔米 token | 判断 |
|---|---|---|---|
| 内容页纸底 | `#F7F3EA`（第 5 张占比 31.7%）| `PAPER.bg #F5EFE0` | 同族；苔米偏黄一档，手账感更强，保留 |
| 卡片 / 相纸白 | `#FBFAFA` | `PAPER.card #FFFBF2` | 苔米更暖，刻意 |
| 强调橙 | `#C3804B` / `#CC8447` | `PAPER.clay #C97B4A` | 几乎同一支橙 |
| 深墨 | `#352F2C` | `PAPER.ink #3B352B` | 一致 |
| 苔绿（品牌主色）| ——（sowii 没有）| `PAPER.moss #6B7B4F` | **苔米专有**，身份所在 |
| 画面层底色 | `#0E131F`（藏青）| `C.bgApp #131710`（苔绿黑）| **刻意不同**：夜里的苔原 vs 夜里的桌面 |

> 结论：色板已高度对齐，**不需要为了"像 sowii"而改主色**。要改的只有 §8 里的三件事。

## 2. 角色美术（最难一致的部分）

- **风格**：照片级 3D 渲染、绒毛质感、矮胖苔藓球（**无外露四肢，球体即全身**）、头顶两片嫩叶、散射光。
- **资产位置**：`assets/art/`（心情立绘 4 张 + 时空场景 5 帧 + `CHARACTER-REF.png`）、`assets/char/`（透明底抠图 4 张）。
- **锁定契约**：`assets/art/CHARACTER-CONTRACT.md` —— 正向 prompt / 负面词 / 情绪后缀 / 抠图流程全部钉死；改角色必须先改它。
- **一致性契约（硬要求）**：所有立绘必须由**同一张角色参考图 + 同一段锁定 prompt + 同一段负面词**生成。
  禁止"凭记忆"重画——角色一旦跨屏长得不一样，产品就穿帮了。
- **落地用法**：角色站到纸面上时用**抠图**（透明底 + 柔和投影），不要用带底的方照片（会像一块污渍）。
- **不做**：人脸 / 手指 / 衣服（皮肤除外）/ 台词气泡 / 字幕 / 惊悚或拟人化表情。

> **✅ 已解决（2026-10-13）**：旧 `assets/char/timo-cut-*.png` 一度是"白底假抠图"
> （alpha 全 255、纯白底 `#FFFFFF`、四角灰暗角 `#DBDAD8`）——铺到奶油纸会露白方块、亮度抠图留脏灰光晕。
> 现已用 **ImageGen 素底重渲染 + `scripts/matte_character.py` 自适应键色抠图**替换为**真透明**版本，
> 断言 `alpha.min = 0`、四角 `alpha = 0`。四态同源派生自 `assets/art/CHARACTER-REF.png`，身份一致。
> 复现流程见 `CHARACTER-CONTRACT.md` §6。

## 3. 材质与拟物（"手账感"的来源）

组件全部在 `src/ledger.tsx`，内容页只能用这些，不许自己糊一个"看起来像卡片"的东西：

| 组件 | 对应 sowii 的什么 |
|---|---|
| `Polaroid` + `Tape` | 压花相纸 + 胶带粘在纸上 |
| `NoteCard` | 便利贴 / 苔笺（比卡纸更暖一档的 `PAPER.note`）|
| `DayDivider` | 奇遇日志的日期节点 |
| `ReplyRow` / `MineRow` | "你做了什么 → 它怎么回应"的成对结构 |
| `Stamp` | 纪念品徽章墙 |
| `PhotoTile` | 相纸网格 |

**已知缺口**：sowii 内容页有**纸纹 / 布纹底**，苔米目前是纯色底。
`TEXTURE.paperGrain` / `TEXTURE.canvas` 槽位已预留，补一张无缝贴图后铺在 `PaperScreen` 底下即可。

## 4. 版式

- 内容页：`padding: 18`，`gap: 12–14`，顶部 `PaperTopBar`，底部留 40。
- 画面层（00/01/02）：全幅视频/场景铺底 + 浮层，文字必须白，状态栏 `light`。
- 时间性内容用竖线时间轴表达（DayDivider 近似 sowii 的奇遇日志）。

## 5. 字体

sowii 的标题（"小蘑菇秀秀""菇的故事"）是**圆润手写 / display 体**；苔米目前用系统字。
`FONT.display` / `FONT.hand` 槽位已留，接入字体资源后在 `app.json` 引一次即可。
**在此之前不要硬编码 fontFamily**——那会让 iOS/Android 渲染分裂。

## 6. 图标

只用 `src/ui.tsx` 的 SVG 矢量节点。**禁 emoji、禁图标字体**（Ionicons/FontAwesome/…）。
sowii 的圆角方形奶油底图标 = 我们的 `Icon` + `PAPER.mossWash` 底，形状语言已一致。

## 7. 护栏：怎么"保障"（本文的落地执行）

```bash
npm run design-guard   # 单独跑
npm run check          # typecheck + selftest + design-guard，一条命令
```

规则（`scripts/design-guard.mjs`）：

| 规则 | 内容 | 为什么 |
|---|---|---|
| **R1** | 内容层不许出现裸 hex（`'#FFF'` / `'#F9F1DC'`…），必须走 token | 色板的唯一来源只能是 `tokens.ts`；散落色值 = 迟早跑偏 |
| **R2** | 不许 emoji / 图标字体 | 图标必须矢量，才能跨分辨率与主题一致 |
| **R3** | 禁 `StatusBar.setStyle()` 命令式调用 | 由 `App.tsx` 声明式驱动，否则切屏会留下看不见的白字 |
| **R4** | 内容屏不许 import `Card/Stat/Meter/ListRow` | 那是 legacy 容器范式，会破坏"手账"结构 |

例外：`tokens.ts`（色板唯一定义处）、`art.tsx`（SVG 美术资产层，本就该有颜色）。
个别行确实需要裸色时，行尾加 `// design-guard:allow` 显式放行——**放行得越多，说明 token 越该补**。

已接入 CI（`.github/workflows/ci.yml` 的 Design guard 步骤）：push / PR 时自动拦。

## 8. 待补清单（2 / 4 已完成）

- ✅ **角色抠图重做（真透明）** —— 四态真透明抠图已入库（见 §2）。**下一步**：把 `TimoCharacter` 从「圆角方照片」切到抠图，才能在界面上真正"站在纸面"。
- ⬜ **纸纹 / 布纹贴图** → 落到 `TEXTURE.paperGrain` / `TEXTURE.canvas`，`PaperScreen` 铺一层低透明度底纹。**目前最大的质感差距**。
- ⬜ **圆体标题字** → 落到 `FONT.display`，先只用在 `PAPER_TYPE.display` 的标题上。
- ✅ **角色生成契约入库** —— `assets/art/CHARACTER-CONTRACT.md` + `assets/art/CHARACTER-REF.png` 已入库；换人接手也不会画出第二只苔米。

---

### 附：脚本

- **色值采样**：`E:\workpath\.timo_trash\palette_probe.py`（Pillow 中位切分量化 + 区域均值）。换新参考图时重跑，把 §1 的表更新即可。
- **角色抠图**：`scripts/matte_character.py`（自适应键色：相对饱和度 + 相对暗度；带 `alpha.min ≤ 8` / 四角 `≤ 8` 硬断言）。用法：
  ```bash
  python scripts/matte_character.py <素底图...> --outdir assets/char --prefix timo-cut-
  ```
  断言失败即非零退出——这是"白底假抠图"不再复发的机械保障。
