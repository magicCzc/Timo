# 苔米 Timo · 项目进度总表

> **对账日**：2026-10-15
> **当前主线**：iOS App（EAS Build），23 屏 S00–S22 全实装。
> **配套文档**：`docs/DESIGN-SOWII.md`（设计规约）｜本文件（进度对账）。
> **门禁基线**：typecheck 0 / selftest 71·71 / design-guard 0，工作树干净，HEAD = `037e9c0`。

---

## 0. 一句话

苔米 = "在场"哲学的 AI 数字生命 App。sowii 的美术语法（圆毛球·无嘴·琥珀棕眼·手账相纸）已全栈落地；圆体标题字代码就绪（差字体 .ttf 落库）；生活流 5 段竖屏沉浸就位 4/5（sleep 等图生视频额度）；皮肤页、记忆盒、好友、故事封面全部走 clip 体系，每段不同图；出门态保留"它过去的两天"不空白；CI 护栏把"未来不会回退"钉死。

---

## 1. 工程结构（实测）

```
timo-app/                                  ← iOS App 主交付
├── App.tsx                                入口 + Root + 字体守卫 + StatusBar 声明式驱动
├── app.json / package.json / tsconfig.json
├── src/
│   ├── App 入口相关
│   │   ├── App.tsx                        (root)
│   │   ├── fonts.ts                       圆体加载（惰性 require + 占位字体优雅回退）
│   │   ├── nav.tsx                        自研栈式导航 + Pill Tab Bar
│   │   └── tokens.ts                      设计令牌（C / PAPER / ATMOS / FONT）
│   ├── 数据层
│   │   ├── data.ts                        单一数据源 + commit() + pastFeed
│   │   ├── schedule.ts                    排片（planDay/todayAt/quietened）
│   │   ├── story.ts                       故事卡 + 出发/归来台词
│   │   ├── store.ts / storage.ts          全局事件 + 持久化
│   │   └── model.ts                       hashSeed/mulberry32/periodOf
│   ├── 渲染
│   │   ├── art.tsx                        TimoCharacter/MomentArt/TimoScene（SVG 矢量 + 抠图）
│   │   ├── ui.tsx                         全套原语（Glass/Breathe/Tape/Icon...）
│   │   ├── live.tsx                       LiveClip（CLIP_POSTER + 视频映射）
│   │   ├── ledger.tsx                     Polaroid/PhotoTile/NoteCard/PaperScreen（手账组件库）
│   │   └── screens-{a,b,c}.tsx            23 屏：S00–S22
│   ├── 业务
│   │   ├── respond.ts                     召唤出镜 / 邀请 CTA
│   │   ├── notifications.ts               本地通知
│   │   ├── share.ts                       分享
│   │   └── observability.tsx              健康度埋点
│   └── config.ts / library.ts
├── assets/
│   ├── art/
│   │   ├── CHARACTER-CONTRACT.md          ⭐ 角色契约（视觉规格·prompt·抠图流程）
│   │   ├── CHARACTER-REF.png              角色身份锚（正面 neutral 透明底）
│   │   ├── paper-grain.png / kraft-grain.png  纸面/牛皮纸纹理
│   │   ├── timo-mood-{flat,good,great,low}.jpg   心情立绘 4 张
│   │   ├── timo-scene-{dawn,day,dusk,night,rain}.jpg   旧横屏场景（仅 S00/S02 启动屏用）
│   │   └── timo-scene-v-{wake,drink,sun,leaf,sleep}.jpg   ⭐ 5 段竖屏 9:16（1024×1472）
│   ├── char/
│   │   └── timo-cut-{flat,good,great,low}.png    ⭐ 真透明抠图（4 态·无嘴·忠于本体）
│   ├── fonts/
│   │   ├── ZCOOLKuaiLe-Regular.ttf        ⏳ 占位字体（arial 复制本）
│   │   └── Baloo2-Regular.ttf             ⏳ 占位字体（calibri 复制本）
│   └── videos/
│       └── timo-live-{wake,drink,sun,leaf}.mp4   ⭐ 4 段竖屏 live（1200×1724 / 0.696）
│       └── timo-live-sleep.mp4                ⏳ 旧横屏（待 sleep 竖屏视频生成后覆盖）
├── docs/
│   ├── DESIGN-SOWII.md                    ⭐ 设计规约（220 行：色板/角色/材质/版式/字体/护栏）
│   └── PROGRESS.md                        ⭐ 本文件
└── scripts/
    ├── selftest.mjs                       71 条断言（排片/quietened/14 天健康度）
    ├── design-guard.mjs                   R1–R4 护栏（裸 hex/emoji/StatusBar/legacy 容器）
    └── matte_character.py                 自适应键色抠图（带硬断言）

# 工程外资产
generated-images/      (23 张，临时缓存，AI 生图原图)
generated-videos/      (9 条，临时缓存，AI 图生视频原片)
outputs/               (9 份交付物：HTML 预览 + PDF + 评审报告)
app/                   (早期 web 原型 v0.1，已被 timo-app 取代)
.workbuddy/memory/     (按日工作日志 + 项目长期记忆 MEMORY.md)
```

> 标 ⭐ = 已交付并入代码；⏳ = 占位 / 等用户侧动作。

---

## 2. 23 屏一览（S00–S22）

| 屏 | 模块 | 状态 | 关键能力 |
|---|---|---|---|
| S00 启动屏 | `screens-a` | ✅ | TimoScene 全屏铺底 + 浮层文案 + "进入" |
| S01 首页 live | `screens-a` | ✅ | FlatList 翻页 + LiveClip 全屏 cover + 独白层 + 双层浮层（顶/底） |
| S02 苔米的一天 | `screens-a` | ✅ | TimoScene 铺底 + PaperScreen 纸面 + 地点药丸筛选 |
| S03 共创 | `screens-a` | ✅ | 选图 → 共创 → 最近共创横滑（PhotoTile 4:3） |
| S04 记忆盒 | `screens-a` | ✅ | 三 tab（留下/共创/好友来访）+ 拼贴墙（cell 48% 4:3 clip 体系） |
| S05 潮玩系列 | `screens-b` | ✅ | 系列 → 解锁皮肤 |
| S06 一天心情 | `screens-b` | ✅ | 4 态 + SVG 角色 |
| S07 认领你的苔米 | `screens-b` | ✅ | 纸页 onboarding：起名 + NFC 守卫 + 激活（→ s01） |
| S08 通知 | `screens-b` | ✅ | 通知中心 |
| S09 好友来访 | `screens-a` | ✅ | 顶部 Polaroid 4:3 + moments 横滑（按 visit.id 哈希到 5 段） |
| S10 | `screens-b` | ✅ | — |
| S11 | `screens-b` | ✅ | — |
| S12 | `screens-b` | ✅ | — |
| S13 | `screens-b` | ✅ | — |
| S14 | `screens-b` | ✅ | — |
| S15 | `screens-b` | ✅ | — |
| S16 装扮与皮肤 | `screens-b` | ✅ | 顶部 TimoCharacter + 5 皮肤网格（未解锁加 lock+虚线+降饱和） |
| S17 我的数字生命 | `screens-b` | ✅ | — |
| S18 | `screens-b` | ✅ | — |
| S19 | `screens-b` | ✅ | — |
| S20 互动记录 | `screens-c` | ✅ | 按日排布的"你/它"对答 |
| S21 召唤出镜 | `screens-c` | ✅ | 相机取景 + 实时叠加渲染（无像素合成） |
| S22 故事 | `screens-c` | ✅ | 3 故事卡 + 出门态 + 归来/纪念品 |

---

## 3. 角色资产（CHARACTER-CONTRACT）

| 资产 | 文件 | 状态 |
|---|---|---|
| 角色契约 | `timo-app/assets/art/CHARACTER-CONTRACT.md` | ✅ 锁定（视觉规格 + prompt + 负面词 + 4 态后缀 + 抠图流程） |
| 身份锚 | `timo-app/assets/art/CHARACTER-REF.png` | ✅ 正面 neutral 透明底 |
| 心情立绘 | `timo-mood-{flat,good,great,low}.jpg` | ✅ 4 张，竖屏 9:16（1024×1472） |
| 真透明抠图 | `timo-cut-{flat,good,great,low}.png` | ✅ 4 态真透明 RGBA（α.min ≤ 8 / 四角 ≤ 8 硬断言） |
| 矢量回退 | `src/art.tsx:144 SvgCharacter` | ✅ 用于带 tint 的皮肤（无嘴·琥珀棕眼） |

**实测角色色**（2026-10-14 复测）：
- 球体苔绿：暗部 `#121206`–`#2B2D20` / 中间调 `#363016` / 受光暖卡其绿 `#948367`
- 眼睛：圆润大眼·虹膜暖棕琥珀（最暖 `#C5AC6C`）+ 大颗白高光
- 嫩芽：`#B0BA95 → #BBC5AA`

**硬规则**（违反即回归）：无嘴·无四肢·单一圆球·两叶嫩芽·圆毛球。

---

## 4. 设计规约（DESIGN-SOWII.md §索引）

| § | 主题 | 当前状态 |
|---|---|---|
| §0 | 一句话原则 | ✅ 不动 |
| §1 | 色板对账（采样自 6 张 sowii 参考图） | ✅ 锁定 |
| §2 | 角色美术（无嘴/无四肢/琥珀棕眼） | ✅ 锁定（contract 强化） |
| §3 | 材质与拟物（手账感来源） | ✅ 纸纹 + 牛皮纹 + Tape 已落库 |
| §4 | 版式（满版/倾斜/叠压/溢出） | ✅ 落地（S02/S04/S22 多处） |
| §5 | 字体（圆体标题字） | 🔒 规格锁定 + 代码就绪，差 .ttf 落库 |
| §6 | 图标（SVG 矢量） | ✅ 锁定（design-guard R2 拦 emoji/图标字体） |
| §7 | 护栏（R1–R4） | ✅ 入 CI 拦 |
| §8 | 待补清单 | 8 项已落 7 项，1 项等额度（sleep live 视频） |

---

## 5. CI 门禁（实测当前状态）

```
✓ typecheck       tsc --noEmit (继承 expo/tsconfig.base, strict:false)    0 错误
✓ selftest        node scripts/selftest.mjs                                 71 / 71 通过
✓ design-guard    node scripts/design-guard.mjs (R1–R4)                    0 违规
✓ working tree    git status                                                干净
```

设计护栏规则：
- **R1** 不许裸 hex（必须走 tokens 令牌）
- **R2** 不许 emoji / 图标字体（图标必须矢量）
- **R3** 不许命令式 `StatusBar.setStyle()`（expo-status-bar 声明式只在 Root）
- **R4** 内容屏不许 legacy 容器（Card / Stat / ListRow / 等权 PillTabBar）

---

## 6. 当前主线的"未完成项"（诚实标注）

| # | 项目 | 阻塞原因 | 解锁动作 |
|---|---|---|---|
| 1 | 圆体标题字真机生效 | .ttf 是 OFL/版权资产，不自动提交（被 gitignore） | 用户 EAS 落库 `assets/fonts/*.ttf`（`git add -f`），零代码改动即变圆体。小程序端已改为 CDN 网络字体（`ASSETS.fontUrl` + `wx.loadFontFace`） |
| 2 | sleep 竖屏 live 视频 | 图生视频额度耗尽（HTTP 429·14018） | 用户买加量包生成竖屏视频覆盖 `timo-live-sleep.mp4`，并在 `src/live.tsx` CLIP_VIDEO 注册 |
| 3 | 5 个未解锁皮肤真美术（雨林/雾沼/初雪） | 同上（额度） | 同上加量包，重生成 3 张图 |
| 4 | iOS 包本地编译 | Windows 无 Xcode，必须 EAS Build | 配置 EAS Build（云端 macOS runner） |
| 5 | App 端云 HTTP 签名鉴权 | 云开发 HTTP 访问需签名头，未补 | 见 timo-app/BACKEND.md 第 3 节；补签前 `FEATURES.cloud=false` 最安全 |
| 6 | App 端共创照片直传云存储 | 需 COS SDK/临时密钥 | 见 timo-app/BACKEND.md 待办 2 |
| 7 | App 端支付唤起（StoreKit） | 需 EAS 原生构建 | 接 `expo-in-app-purchases` 后置 `FEATURES.payments=true` |

## 6b. v4 云后端接入（2026-10-16）

- 新增 `src/api.ts`（云函数 HTTP 客户端，与 `timo-mp/utils/api.js` 同构）；
  `src/data.ts` 升 `SCHEMA_VERSION=4`（series.unlockBy/unlockHint、runtime 云同步字段），
  新增 `applyServerUser / adoptCloudSave / syncNow / dueNotes / applyNoteReplies /
  addVisit / addCloudFriend / addSubQuota`；`App.tsx` 启动握手 + 切后台上云。
- 假功能真实化：S03 共创走 `coCreate`（离线回落本地）；S18 好友码走 `friendAdd`
  （查无此人明确失败，不落假数据）；S19 串门走 `socialMatch`（真实用户匹配）；
  纸条回信改「云端 noteReply 优先、本地 respond 兜底」双路径。
- 修复：通知配额/幂等账不落盘的 bug（`notifications.ts` 补 `commit()`）；
  `ErrorLogPanel` 挂到 S13 内部页（README 承诺兑现）。
- S10–S12 入口收进 S06「内部」区（`systemSpecs`/`homeWidget` 控制），
  规格说明页可达但不宣称未接能力。
- 小程序端同步：schema v4、`utils/api.js`、11 个云函数、支付（Android 微信支付 +
  iOS 平台门禁）、订阅消息配额记账、资产压缩（char 4.34→0.64MB、scene 1.93→0.96MB）、
  `wx.loadFontFace` 网络字体接线、发布就绪检查入 `_validate.js`。

---

## 7. 16 次提交线（自 2026-10-13 起）

```
037e9c0  fix(home)            S01 出门态 else 改 LiveClip 竖屏
f2f6343  fix(ledger)          tile.photo 加 width:100%
730e10c  fix(ledger)          cells/covers 比例回 4:3 横屏（sowii 奇遇日记同款）
6879128  fix(ledger)          S04 cell 改窄 + PhotoTile ratio 9:16  ← 后被 730e10c 改回
6cc3b44  fix(ledger+story)    Polaroid 自适应比例 + S04/S09/S22 走 clip 体系
8f8e7a9  fix(ledger)          S04/S03 thumb 多样性 + 9 个内容页下滑留白
38ba99d  feat(home)           出门态也走 S01 独白流（切数据源）
d239d15  revert(home)         回退 S01 回忆滚动条（用户反馈太丑）
f7c184f  fix(home)            S01 出门态不再空荡（加 pastFeed，后被 d239d15 回退加 38ba99d 重做）
d06dbb4  fix(skin)            S16 皮肤页 + SVG 角色对齐 CONTRACT（无嘴·琥珀棕眼）
f6f40e8  fix(fonts)           修 Metro 静态解析报 Unable to resolve .ttf
05ffe8e  feat(live)           生活流真·竖屏沉浸（A）
32103cc  feat(fonts)          App.tsx 圆体标题字接线（惰性加载 + 优雅回退）
887ad42  docs                 锁定圆体标题字规格 + 圆体预览
e0c8922  refactor             清除违反在场哲学的死代码 + 弱化 PaperTopBar
```

---

## 8. 配套工作日志（.workbuddy/memory/）

| 文件 | 主题 | 关键 |
|---|---|---|
| MEMORY.md | 项目长期记忆（≤3,000 字符/会话） | 工程结构 / 环境限制 / 约定 / 字体坑 / 角色契约 / 视频比例 / 5 commits 累计 |
| 2026-10-10.md | 启动 | — |
| 2026-10-12.md | 屏 00–19 全部按钮接逻辑 | — |
| 2026-10-13.md | 全屏修复 + 内容页手账化 | 出门静默 / 状态栏 Root 驱动 / 舞台拖拽 base+setValue |
| 2026-10-14.md | 角色 v2 重做 | 无嘴/忠于本体 |
| 2026-10-15.md | 圆体接线 + A 竖屏沉浸 + Metro 修复 + 皮肤整改 + thumb 多样性 + Polaroid 自适应 + 出门态 + S04/S09/S22 clip 体系 | 本日 |

---

## 9. 交付物索引（outputs/）

详见 `outputs/README.md`（同时新建）。
