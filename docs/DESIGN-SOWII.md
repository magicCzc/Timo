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

| 用途 | sowii 实测（2026-10-14 复测）| 苔米 token | 判断 |
|---|---|---|---|
| 内容页纸底 | `#F7F3EA`（"菇的奇遇"页占 36%）| `PAPER.bg #F5EFE0` | 同族；苔米偏黄一档，手账感更强，保留 |
| 卡片 / 相纸白 | `#FBFBFA`（同页占 23%）| `PAPER.card #FFFBF2` | 苔米更暖，刻意 |
| 深墨（正文 / 标题）| `#352F2C`（主页占 17%）| `PAPER.ink #3B352B` | 一致 |
| 强调橙 / 陶土 | `#CC9053` / `#CA8248`（"菇的故事"页）| `PAPER.clay #C97B4A` | 几乎同一支橙 |
| **牛皮纸 / 故事页底** | `#B46F42` / `#A46A46`（"菇的故事"整页橙棕）| ——（苔米暂无）| **sowii 多一档牛皮纸语境**；苔米的故事页目前仍是奶油纸 |
| 苔绿（品牌主色）| ——（sowii 没有）| `PAPER.moss #6B7B4F` | **苔米专有**，身份所在 |
| 画面层底色 | `#101B2E` / `#0D121F`（"碗里泡澡" live 页）| `C.bgApp #131710`（苔绿黑）| **刻意不同**：夜里的苔原 vs 夜里的桌面 |

> 结论：色板已高度对齐，**不需要为了"像 sowii"而改主色**。要改的只有 §8 里的几件事。

### 1.1 从 6 张参考图直接读到的 sowii 语法（2026-10-14 目视 + 采样）

| 维度 | sowii 的做法 | 苔米对应 |
|---|---|---|
| 角色 | 写实毛绒**蘑菇**（红帽白点 + 奶白绒身），**两只黑豆眼 + 腮红、无嘴**，短小肢体；常置于真实暖光场景（蜡烛 / 碗 / 雪地 / 篝火）| 写实毛绒**苔藓球**，**琥珀棕大眼 + 无嘴**，头顶两叶 |
| 内容页 | 奶油纸底铺满全屏；**圆润手写体**标题；**拍立得 + 胶带 + 手写便签（"To xx：…"）+ 黄色便利贴**拼贴；左侧**竖排日期时间轴**（10月9日 / 10月7日）| `PAPER.bg` + `Polaroid/Tape/NoteCard/DayDivider` 已对齐 |
| 故事页 | 整页**牛皮纸 / 木板**质感 + 卡纸故事封面（海报式）+ 桌面文具（尺子、铅笔、橡皮）平铺 | ⬜ 苔米故事页仍是奶油纸（见 §1 表缺口） |
| 壁纸页 | 顶部角色大图 + 2×N 圆角图片网格 | ⬜ 苔米无对应页 |
| 图标 | 圆角方形奶油底 + 单色线面图标 | `Icon` + `PAPER.mossWash` 底已对齐 |
| 反馈方式 | 顶部**圆钮 + 关闭钮**成对；底部能力条（拍照 / 激活故事卡片）| 苔米 `PaperTopBar` |

> **关键一致点**：sowii 的秀秀**本身就没有嘴**——这直接证明"无嘴"是这条美术路线的通行做法，不是苔米的特例（详见 `CHARACTER-CONTRACT.md` §2.1-5）。

## 2. 角色美术（最难一致的部分）

- **风格**：照片级 3D 渲染、绒毛质感、矮胖苔藓球（**无外露四肢，球体即全身**）、**无嘴**、头顶两片嫩叶、散射光。
- **资产位置**：`assets/art/`（心情立绘 4 张 + 时空场景 5 帧 + `CHARACTER-REF.png`）、`assets/char/`（透明底抠图 4 张）。
- **锁定契约**：`assets/art/CHARACTER-CONTRACT.md` —— 正向 prompt / 负面词 / 情绪后缀 / 抠图流程全部钉死；改角色必须先改它。
- **一致性契约（硬要求）**：所有立绘必须由**同一张角色参考图 + 同一段锁定 prompt + 同一段负面词**生成。
  禁止"凭记忆"重画——角色一旦跨屏长得不一样，产品就穿帮了。
- **落地用法**：角色站到纸面上时用**抠图**（透明底 + 柔和投影），不要用带底的方照片（会像一块污渍）。
- **不做**：人脸 / 手指 / 衣服 / **嘴（无唇、无齿、无口缝）** / 台词气泡 / 字幕 / 惊悚或拟人化表情。
- **无嘴（硬规则，2026-10-13 钉死）**：任何立绘 / 抠图**都不画嘴**。情绪改由**眼睛 + 姿态 + 嫩叶 + 道具（泪滴 / 光影）**
  表达（即 Hello Kitty 的 pose / prop 路线）；四态后缀见 `assets/art/CHARACTER-CONTRACT.md` §5，
  "为什么必须无嘴"（情绪投射 / 恐怖谷 / 同类无口 IP）见该文件 §2.1。

> **✅ 已解决（2026-10-13）**：旧 `assets/char/timo-cut-*.png` 一度是"白底假抠图"
> （alpha 全 255、纯白底 `#FFFFFF`、四角灰暗角 `#DBDAD8`）——铺到奶油纸会露白方块、亮度抠图留脏灰光晕。
> 现已用 **ImageGen 素底重渲染 + `scripts/matte_character.py` 自适应键色抠图**替换为**真透明**版本，
> 断言 `alpha.min = 0`、四角 `alpha = 0`。四态同源派生自 `assets/art/CHARACTER-REF.png`，身份一致。
> 复现流程见 `CHARACTER-CONTRACT.md` §6。

### 2.2 内容页 ≠「设置 App」（2026-10-14 钉死，本次观感落差的根因）

**规则：任何内容页都必须同时满足两条，否则不合格——**

1. **有角色在场**：页面上至少出现一次苔米（`TimoSticker` / `TimoCharacter`）。
   **空态也一样**：空态是"它在这儿，只是还没发生什么"（贴纸 + 胶带便签），
   **不是**"一个居中图标 + 一片空白"。
2. **有手账材质**：纸纹底（`PaperScreen` 自带）+ 至少一件拟物（胶带 / 便签 / 拍立得 / 贴纸条）。

**禁止**：居中图标式空态、等权图标网格（如"我的苔米"旧版的 3 列方格）、纯 iOS 设置行列表主导版面。

**为什么**：首页是「在场 / live」范式（全幅场景 + 角色 + 独白），内容页若退回「设置 App」骨架
（标题栏 + 居中空态 + 图标网格），两者就是两套语言——这正是"首页很有质感、其余页像通用 App"的根因。
**颜色一致 ≠ 体验一致。**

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

**✅ 已补（2026-10-14）**：纸纹 `assets/art/paper-grain.png` + 牛皮纹 `assets/art/kraft-grain.png` 已入库，
`TEXTURE.paperGrain / canvas` 已登记，`PaperScreen` 默认平铺一层纸纹（`texture="kraft"` 可切牛皮纸）。

## 4. 版式

- 内容页：`padding: 18`，`gap: 12–14`，顶部 `PaperTopBar`，底部留 40。
- 画面层（00/01/02）：全幅视频/场景铺底 + 浮层，文字必须白，状态栏 `light`。
- 时间性内容用竖线时间轴表达（DayDivider 近似 sowii 的奇遇日志）。

## 5. 字体（圆体标题字 · 规格已锁定）

sowii 的标题（"小蘑菇秀秀""菇的故事"）是**圆润卡通 display 体**；苔米此前走系统字，
观感偏"通用 App"。对齐方案：**中文用圆体、拉丁/数字也用圆体**，与 sowii 的卡通圆体同源。

**指定字体（开源、可商用、与 sowii 同族）：**

| 用途 | 字体 | 来源 | 落库路径 |
|---|---|---|---|
| `FONT.display`（标题 / 大标题）| **ZCOOL KuaiLe（站酷快乐体）** | Google Fonts `ofl/zcoolkuaiLe/` | `assets/fonts/ZCOOLKuaiLe-Regular.ttf` |
| `FONT.hand`（纸条 / 数字 / 拉丁）| **Baloo 2** | Google Fonts `ofl/baloo2/` | `assets/fonts/Baloo2-*.ttf` |

> 选这两款的理由：ZCOOL KuaiLe 是免费可商用的圆润卡通中文字（最贴 sowii 的"菇"标题气质）；
> Baloo 2 是 Google 圆体拉丁字，数字/英文/标点自动变圆，呼应 sowii 的圆角世界。
> 两者都在 Google Fonts，EAS 构建环境有网即可一次性落库。

**EAS 构建时的一次性接线（本机沙箱无网、无法下载，故为构建步骤而非已落地）：**

1. 把上面两个 `.ttf` 放进 `timo-app/assets/fonts/`（文件名即上方落库路径）。
2. `package.json`：`dependencies` 显式加 `"expo-font"`（EAS 会自动安装；Expo SDK 57 已内置该包，通常无需单独装）。
3. `App.tsx` 启动时加载（包裹启动屏，字体未就绪不渲染正文）：
   ```ts
   import { useFonts } from 'expo-font';
   const [ok] = useFonts({
     ZCOOLKuaiLe: require('./assets/fonts/ZCOOLKuaiLe-Regular.ttf'),
     Baloo2: require('./assets/fonts/Baloo2-Regular.ttf'),
   });
   if (!ok) return <Splash />;   // 字体未加载完不进界面
   ```
4. `tokens.ts`：`FONT.display = 'ZCOOLKuaiLe'`、`FONT.hand = 'Baloo 2'`（`FONT` 槽位已留，见 §8）。

**前置约束（不变）**：在 `FONT.display` 接入前，**不要硬编码 fontFamily**——那会让 iOS/Android 渲染分裂。
接入后用 `PAPER_TYPE.display/title` 等已定义的排版 token 即可，全屏统一走圆体。

**本地预览**：`outputs/苔米-圆体字体预览.html` 用同族 Google Fonts 网络字体渲染，效果与真机一致，
可在落库前定方向。

### 5.1 Metro 静态解析现实（已踩坑）

RN/Expo 的 `require('./x.ttf')` 是**静态解析**：打包期就必须存在该文件，否则 Web/Native
Bundling 直接报 `Unable to resolve "../assets/fonts/X.ttf"`（不是运行时 try/catch 能兜住的）。
所以「字体文件就位」是**构建硬依赖**，不是软降级。

**当前落地（已提交 `32103cc` + 本次修复）：**
- 加载逻辑收口在 `src/fonts.ts` 的 `useTimoFonts()`（`App.tsx` 调用，字体未就绪显示 BootScreen）。
  内部 `FE.useFonts(...)` 出错（占位 / 损坏 / 缺字重）也**放行走系统字，不卡 BootScreen**。
- `assets/fonts/` 下现有 `ZCOOLKuaiLe-Regular.ttf` / `Baloo2-Regular.ttf` 是**占位字体**
  （复制自本机系统字体 arial / calibri），**仅为让 Metro 能解析、本地构建能跑通**。
  占位期间中文走系统 CJK 回退、英文用占位字体，标题还不是圆体。
- **拿到真字体后**：从 Google Fonts 下载 ZCOOL KuaiLe / Baloo 2 的 `.ttf`，**同名覆盖**
  这两个文件 → 热重载即变圆体，**零代码改动**。

### 5.2 仓库与字体资产（重要）

- `assets/fonts/` 已在 `.gitignore` 中整体忽略：**避免误把系统占位字体（微软版权）提交进仓库**。
- 真·圆体（OFL/SIL 开源可商用）拿到后，显式纳入供 EAS 构建使用：
  ```bash
  git add -f assets/fonts/ZCOOLKuaiLe-Regular.ttf assets/fonts/Baloo2-Regular.ttf
  ```
  （不 `-f` 会被 .gitignore 挡住；EAS 构建需要这两个文件在仓库里。）
- 本机沙箱无网、且 `npm install` 不可用，故字体文件没法在这里下载——这是用户侧一次性落库。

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

## 8. 待补清单（8 项 7 已落 1 等额度）

> 对账日：2026-10-15，HEAD = `037e9c0`，门禁全绿。详细进度见 `timo-app/PROGRESS.md`。

- ✅ **角色抠图重做（真透明 + 无嘴）** —— 四态真透明抠图已入库（忠于琥珀棕大眼、统一无嘴）。
- ✅ **角色生成契约入库** —— `assets/art/CHARACTER-CONTRACT.md` + `CHARACTER-REF.png`。
- ✅ **`TimoCharacter` 接线到抠图** —— 角色不再套圆角方照片，改为真透明贴纸「站在纸上」。
- ✅ **纸纹 / 布纹贴图** —— `paper-grain.png` / `kraft-grain.png` + `PaperScreen` 平铺（见 §2.2 / §3）。
- ✅ **圆体标题字（代码已就绪 · 提交 `32103cc` + Metro 修复 `f6f40e8`）** —— 规格锁定（§5：中文 ZCOOL KuaiLe + 拉丁 Baloo 2）+ 接线已落：
  `src/fonts.ts`（`useTimoFonts()` 封装 `expo-font`，加载失败也放行走系统字、不卡 BootScreen）、
  `App.tsx` 启动守卫（字体未就绪显示 BootScreen）、`tokens.FONT.display/hand` 点亮、`package.json` 加 `expo-font`。
  **Metro 现实修正**：`require('../assets/fonts/X.ttf')` 是**静态解析**，文件缺失会让 Web/Native Bundling 直接报错（非运行时 try/catch 能兜）。
  故 `assets/fonts/` 下已放**占位字体**（复制自本机系统字体）让构建跑通；拿到真字体后同名覆盖即变圆体，零代码改动（见 §5.1）。
  `assets/fonts/` 已在 `.gitignore` 忽略，真字体需 `git add -f` 纳入供 EAS 构建。
  **本机沙箱无网、且 `npm install` 不可用，故字体文件没法在这里下载**——这是用户侧一次性落库，不再阻塞开发。
- ✅ **live 真·竖屏沉浸（A · 提交 `05ffe8e`）** —— 5 段生活流从「横屏 contain」升级为「竖屏 cover 铺满」：
  竖屏剧照 `timo-scene-v-{wake,drink,sun,leaf,sleep}.jpg`（1024×1472，0.696）全部入库；图生视频就位 4/5（`timo-live-{wake,drink,sun,leaf}.mp4` 1200×1724）。
  **sleep 因图生视频额度耗尽（HTTP 429 · 14018）暂未生成**，`live.tsx` 优雅兜底：sleep 仅用竖屏剧照静态呈现。
  实测：VideoGen 图生视频**继承源图比例**（无比例参数），竖屏源图 → 竖屏视频，方案成立。
- ✅ **S16 皮肤页合规（提交 `d06dbb4`）** —— 顶部误用 `Polaroid` 改为 `TimoCharacter` 角色贴纸；`SvgCharacter` 删 `mouthPath`（CONTRACT §2.1 硬规则：无嘴）；
  眼睛色由 `#33402B`（深绿黑）改为 `#3A2A18 + #C5AC6C + 白高光`（琥珀棕大眼，与原色抠图同色系）；
  未解锁皮肤加 lock 图标徽章 + 降饱和 + 虚线边。
- ✅ **记忆盒/好友/故事 thumb 多样性 + Polaroid 自适应（提交 `8f8e7a9` / `6cc3b44` / `6879128` / `730e10c` / `f2f6343`）** ——
  `PhotoTile` / `Polaroid` 新增 `clip?` 与 `ratio?` prop（优先级 uri > clip > seed+mood）；
  S04 cells 走 48% 4:3（sowii 奇遇日记同款横屏相纸），S09/S22 covers 同语言；
  `tile.photo` 加 `width: '100%'` 让 Image cover 真正撑满。
  5 段 live 各自不同图，cell 与 cover 不会撞色。
- ✅ **S01 出门态保留"它过去的两天"（提交 `38ba99d`）** —— 新增 `pastFeed()`：今天+昨天已发生片段（不限 live TTL、不限 activeTrip）。
  出门时 S01 切到这个数据源，FlatList 仍渲染、独白层不动、视觉与 sowii 同款"live 大画面 + 连续时间线字幕"。
- ✅ **S01 出门态 else 分支全屏铺满（提交 `037e9c0`）** —— 由 `TimoScene`（旧横屏图 + h='100%' 解析异常）改为 `LiveClip`（竖屏 9:16 cover 真正填满）。
- ⏳ **sleep 竖屏 live 视频 + 5 皮肤真美术（待额度）** —— 用户到 [用量页](https://www.codebuddy.cn/profile/usage) 买加量包后，
  生成 sleep 竖屏视频覆盖 `timo-live-sleep.mp4` 并加入 `CLIP_VIDEO`；
  重生成 4 个未解锁皮肤（雨林/雾沼/初雪等）的真美术。代码全部就位、零改动即点亮。

---

### 附：脚本

- **色值采样**：`E:\workpath\.timo_trash\palette_probe.py`（Pillow 中位切分量化 + 区域均值）。换新参考图时重跑，把 §1 的表更新即可。
- **角色抠图**：`scripts/matte_character.py`（自适应键色：相对饱和度 + 相对暗度；带 `alpha.min ≤ 8` / 四角 `≤ 8` 硬断言）。用法：
  ```bash
  python scripts/matte_character.py <素底图...> --outdir assets/char --prefix timo-cut-
  ```
  断言失败即非零退出——这是"白底假抠图"不再复发的机械保障。

---

### 进度对账

- **总进度表**：`timo-app/PROGRESS.md`（工程结构 / 23 屏 / 角色 / CI 门禁 / 16 次提交 / 未完成项）
- **当日日志**：`.workbuddy/memory/2026-10-15.md`
- **项目长期记忆**：`.workbuddy/memory/MEMORY.md`
- **交付物索引**：`outputs/README.md`
