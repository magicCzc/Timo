# 苔米 Timo · iOS App（Expo / React Native）

**产品定位：AI 生成的观察型短片。**

苔米住在一片自己的苔原里。它每天自己过出 **61 帧生活**（6:30–21:30，每 15 分钟一帧），
由排片引擎按当天的种子一帧一帧推给你。它不是你的宠物，不听你指挥，也不等你打开——
你只是被允许旁观的那个人。每帧只留 24 小时，看过就过去了，留不下就真的没了。

v4 起接入**云开发后端**（与微信小程序版 timo-mp 同一批云函数）：登录身份、存档云同步、
共创落库、真实好友、匿名串门、纸条回信、订阅消息、支付下单。未配置时全链路自动回落
本地单机（`src/api.ts` 的 `CLOUD.httpBase` 留空即纯本地）。接入步骤见
[timo-mp/BACKEND.md](../timo-mp/BACKEND.md) 第 4 节（App 端 HTTP 访问）。

v0.3 完成：排片引擎 TS 移植（61 帧/天 + 8 个视频窗）、砍屏 5 屏、S02 竖向时间轴、
S09 匿名串门、S22 档案册化、S06 收权到 3 项、dailyFeed AI 字幕接线、保存到相册、
Widget config plugin 骨架、合规三件套。

- 世界观红线：[`outputs/苔米圣经-v0.2.md`](../outputs/苔米圣经-v0.2.md)（在 `main` 分支）
- 改造执行依据：`outputs/苔米v0.3-改造设计文档.md`（在 `main` 分支）

---

## 一分钟跑起来

```bash
npm install
npm run check      # 类型检查 + 115 项自检 + 设计护栏，一条命令
npm run web        # 浏览器预览（Windows 上最快的验证方式）
npm run ios        # 需要 macOS + Xcode
```

## 质量闸门

| 命令 | 作用 | 当前结果 |
|---|---|---|
| `npm run typecheck` | `tsc --noEmit`，全量类型检查 | 0 error |
| `npm run selftest` | 115 项断言，钉死排片引擎与工具函数契约 | 115 通过 / 0 失败 |
| `npm run design-guard` | 设计一致性护栏：裸色值 / emoji / 图标字体 / 命令式状态栏 / legacy 容器 | 0 违规 |
| `npm run check` | 上面三条串起来 | 全绿 |

自检不依赖 jest：用工程自带的 tsc 把纯逻辑模块（`model` / `library` / `schedule`）
编译到 `.selftest-build/` 再用 Node 直接跑。零额外依赖，Windows 上也能跑。
被测的是真正决定产品成立的那部分逻辑——同一天能否稳定重放、是否真的到点才出现、
24 小时过期是否准确、会不会连着放两段一样的视频、相邻视频窗的头素材是否重复。

设计护栏把"与 sowii 美工一致"从散文变成 CI 会拦的规则，判定依据见
[`docs/DESIGN-SOWII.md`](docs/DESIGN-SOWII.md)。

CI 在 `.github/workflows/ci.yml`，push 时跑同样三条。

## 目录

```
App.tsx               入口：错误边界 + 安全区 + 栈式导航 + Android 返回键 + 云端握手
src/model.ts          领域模型与纯函数（心情/时段/时间/确定性随机）  ← 依赖链最底层
src/library.ts        AI 短片素材库：每条视频的时段、地点、文案变体
src/schedule.ts       排片引擎：按日期种子算出苔米的一天（61 帧 + 8 个视频窗）
src/data.ts           单一数据源 DB + 唯一的写入门面 commit() + 云同步编排
src/api.ts            云开发后端客户端（HTTP 访问，与 timo-mp/utils/api.js 同构）
src/cloudFeed.ts      当日 61 条字幕的云端预热（fire-and-forget，失败静默）
src/store.ts          极简订阅（useSyncExternalStore），数据变更自动广播
src/config.ts         功能开关 FEATURES 与产品常量 PRODUCT（含 CLOUD/ASSETS/COMPLIANCE）
src/observability.tsx 错误边界 + 崩溃采集 + 可插拔上报位（ErrorLogPanel 挂 S13）
src/ui.tsx            SVG 图标集 + shared 组件（presence-first 原语）
src/nav.tsx           悬浮玻璃 Dock + 场景顶栏
src/art.tsx           AI 写实美术资产（心情立绘 4 张 + 时空场景 5 帧）
src/live.tsx          视频播放（expo-video，含 sleep 段注册）
src/share.ts          分享链接构造 + saveToAlbum（保存到系统相册）
src/storage.ts        AsyncStorage 封装（local-first，云端镜像见 api.ts）
src/notifications.ts  本地通知（按排片定点提醒；配额账落盘）
src/tokens.ts         PAPER 台账色板 / C 深色画面层色板（两套，别混用）
src/ledger.tsx        台账组件库：拍立得、胶带、苔笺、日期分隔、对话体记录行
src/respond.ts        回应引擎：它看到你的照片后说什么（确定性，非 LLM；云端 noteReply 同源）
src/screens-a.tsx     屏 00–09
src/screens-b.tsx     屏 10–19
src/screens-c.tsx     屏 20–22（台账风格）：全部记录 / 召唤出镜 / 故事
src/story.ts          故事卡片：旅程跨天状态机 + 确定性纪念品
scripts/selftest.mjs  零依赖自检（排片引擎契约）
scripts/design-guard.mjs 设计一致性护栏（CI 拦截裸色值 / emoji / 混用）
scripts/matte_character.py 角色抠图器（自适应键色 + 真透明硬断言）
plugins/timo-widget.js Widget/Live Activity 的 Expo config plugin（骨架接线）
native/*.swift        WidgetKit / Live Activity 的 Swift 骨架（待接 Xcode Extension target）
assets/art/CHARACTER-CONTRACT.md 苔米角色锁定契约（参考图 / 正向 prompt / 负面词）
docs/DESIGN-SOWII.md  与 sowii 的美术一致性规约（含实测色值对账）
```

依赖方向是单向的：`model ← library ← schedule ← data ← UI`。任何反向 import 都会在 review 里被拦下。

## 排片引擎：产品是怎么成立的

苔米的一天不是写死的数据，是每次打开现场算出来的：

| 性质 | 做法 | 为什么重要 |
|---|---|---|
| 同一天稳定重放 | 种子 = `日期 + 角色 id + 版本`，mulberry32 确定性随机 | 刷新一下片段换一批，"生命"立刻穿帮 |
| 换一天全换 | 日期进种子 | 明天不会再是今天这一批 |
| 到点才出现 | 只展示 `time <= now` 的帧 | 早上打开只有两条，晚上有四十多条——它真的在过日子，不是你打开才开始演 |
| 61 帧 / 天 | 6:30–21:30，每 15 分钟一帧（`CAPTION_EVERY`） | 对齐整刻，生活节奏是连续的 |
| 8 个视频窗 | 每 2 小时一段（`VIDEO_WIN`） | 首页每次刷新都是一段完整视频 |
| 24 小时过期 | `expiresAt = time + 24h` | 不看就没了，这是"观察"该有的张力 |
| 画面与天色一致 | 每条素材声明允许时段，排片只在允许时段里挑它 | 不会出现"半夜喝露水" |
| 不连续重复镜头 | 候选格多备 3 个，排不出新素材就空着那一格 | 两条一样的挨着放，编排立刻露馅 |
| 相邻窗头不同 | `prevHeadClip` 保证上一段的头素材与本段不同 | 避免"同一段视频换了个标题" |
| 跨天兜底 | 同时看今天与昨天，过滤已过期 | 凌晨三点打开不至于一条都没有 |

新增视频资产：`assets/videos/` 放文件 → `src/live.tsx` 注册 → `src/library.ts` 加一条 `ClipAsset`
（时段、地点、文案变体）。排片引擎自动接管，其它代码不用动。

## 每日字幕：AI 接管"怎么说"，引擎负责"发生了什么"

`src/cloudFeed.ts` 在 `data.initData()` 里异步调 `dailyFeed` 云函数（同小程序端那一个），
把当日 61 条字幕注入排片引擎（`schedule.installCloudFeed`）。三条纪律：

1. **fire-and-forget**：不 await、不阻塞启动、失败静默 —— 本地排片照常
2. **幂等**：同一天同角色命中云端缓存直接返回，重复调用不重复计费
3. **state 由本端推导**：季节 / 短途窗口 / 串门时刻 / 纪念日 / 前情尾句，全部来自本地引擎，
   **不交给模型判断**（模型只负责"怎么说"，不负责"发生了什么"）

云端逐条 `msgSecCheck` 审核；provider 抛错则回落本地确定性文案，标记 `provider:'fallback'`。
客户端契约不变：`{time, place, mood, caption}`，UI 零改动。

## 设计语言：两套色板，各有地盘

| 色板 | 用在哪 | 长什么样 |
|---|---|---|
| `C`（深色） | **只用于铺满视频的画面层**：首页 live 实况、全屏场景浮层 | 夜里的苔原，文字必须白 |
| `PAPER`（台账） | **所有内容页**：记录、纸条、装扮、功能面板 | 奶油纸底 + 深墨字 + 拟物（拍立得 / 胶带 / 苔笺） |

两套**不要混在同一屏**：深色底配深墨字会不可读。

迁移已完成：**只有 00 / 01 / 02 三屏是画面层（深色）**，03–21 全部是台账页（浅色）。
铺满视频的屏要自己调 `StatusBar.setStyle('light')`，内容页默认是深墨色状态栏。
底部悬浮 Dock 也要跟着换：`FloatingDock` 的 `tone` 由 `App.tsx` 的 `DARK_SCREENS` 决定——
玻璃 dock 浮在奶油纸上会变成一条黑杠。

拟物组件在 `src/ledger.tsx`：`Polaroid`（压花相纸）、`Tape`（胶带）、`NoteCard`（苔笺纸条）、
`DayDivider`（日期分隔）、`ReplyRow` / `MineRow`（对话体记录）、`PaperButton`、`Stamp`（纪念品徽章）。

## 互动链路：它对你世界的反应

sowii 式的核心动词不是打字，是**用镜头把角色请进你的世界**：

1. 首页每帧视频上有一个**情境化 CTA**——画面里它在喝水，按钮就是「邀请苔米来喝口水」
2. 点进去是相机取景器，苔米已经在画面里，**可以拖动位置、缩放大小**
3. 按下快门 → 存成出镜照 + 苔米回一句话（`respond.ts` 按时段 / 场景 / 心情确定性生成）
4. 这一对（你做了什么 + 它怎么回应）写进**互动记录**，按日期分组展示
5. **纸条**：写的话先挂着，等排片引擎里**下一段生活真正发生**时才回——"它有空就回你"不是话术

## 故事卡片：明天再打开的理由

开启一张故事卡 → 苔米**出门**，首页会如实说"它出门了 · X 后回来" →
归来时刻（次日清晨，确定性计算）到点后它**带一件纪念品回来** → 在「故事」页收下，进纪念品收藏。

这是陪伴类产品最难的那件事：**给用户一个明天再打开的理由**，
而这个理由不是推送话术，是世界里真的会发生一件事。全部本地，跨天状态机 + 确定性纪念品。

- 故事与纪念品定义：`src/story.ts`（纯逻辑，已被自检覆盖）
- 旅程状态：`DB.trips`，结算函数 `settleTrips()` 在启动时调用
- 同一趟旅程的出发台词、归来台词、纪念品**永远一致**（按 trip id 做种子）

出镜**不做像素合成**：只记录构图参数（位置 + 缩放），展示时实时叠加渲染。
好处是零额外依赖、照片保持原图；代价是分享到外部时还需要真合成（后续再补）。

## 状态管理纪律

DB 是模块级可变对象。所有写操作**必须**走 `commit()`：

```ts
DB.user.nickname = '小满';
commit();   // = bump（广播给所有订阅屏） + persist（落设备）
```

任何地方都不要再手写 `force(x => x + 1)`。之前就是这么漏过一次——
潮玩解锁用组件内 `useState` 存了第二份账本，离开页面再回来就退回未解锁。
现在唯一数据源只有 DB，重渲染由 `store.ts` 统一广播，屏组件不需要记得刷新自己。

## 功能开关（没接好的能力不准出现在界面上）

`src/config.ts` 的 `FEATURES`，置 false 时界面上完全不出现对应入口：

| 开关 | 现状 | 打开的前提 |
|---|---|---|
| `specDocs` | 开（内部构建） | 内部文档页（设计规范 / IP 手册 / 系统能力说明），**上架必须关** |
| `systemSpecs` | 开（入口收在「内部」区） | S10–S12 是规格说明页；ActivityKit / WidgetKit 接入 Xcode target 后才成为功能入口 |
| `homeWidget` | 开（入口收在「内部」区） | 需要 `expo-apple-targets` 生成 Xcode target |
| `nfcClaim` | 关 | 需要 Core NFC + Apple 单独开通 entitlement |
| `payments` | 关 | 需要 StoreKit（小程序端 timo-mp 已先行开通 cloudPay；App 端待 EAS 原生构建） |
| `shareLink` | 开 | 分享链接（纯本机构造 URL，无后端依赖） |
| `cloud` | 开 | `CLOUD.httpBase` 配了才真正联网；留空 = 纯本地单机 |

规则不是"藏起来"，是**不允许宣称不存在的功能**——苹果 Guideline 2.1 会因为
"按钮点了没反应"或"截图里有但包里没有"直接拒。

## 已经做实的（不是原型残留）

- **本地持久化**：AsyncStorage，刷新/重开不丢；`SCHEMA_VERSION`（当前 5）变更时按版本处理
- **云端同步（v4）**：登录身份（openid）、整库快照上云/下拉（换机恢复）、
  共创/好友/串门/纸条回信全链路，未配置时自动回落本地 —— 见 `src/api.ts` 与 `bootstrapCloud()`
- **真实设备能力**：相册共创（expo-image-picker）、系统剪贴板（expo-clipboard）、本地通知（expo-notifications）、保存到相册（expo-media-library），非设备环境自动降级
- **合规三件套（v0.3）**：隐私政策入口（`COMPLIANCE.privacyPolicyUrl`）、账号删除入口（S06 双重确认 → `api.accountDelete()`）、相册写入权限声明（`NSPhotoLibraryAddUsageDescription`）
- **错误边界 + 崩溃采集**：`src/observability.tsx`，错误进本地环形缓冲（最近 50 条），
  `ErrorLogPanel` 已挂到 S13 内部页；`setReporter()` 是接 Sentry 的唯一入口
- **Android 返回键**：自研导航已接管 `BackHandler`，子页返回、主页交给系统
- **安全区**：已迁移到 `react-native-safe-area-context`（RN 0.86 的 `SafeAreaView` 已 @deprecated，且它在 Android 上不生效）
- **iOS scene 生命周期**：`app.json` 已开 `expo-build-properties` + `ios.enableSceneSupport`。
  这是硬门槛——Apple TN3187 规定用 iOS 27 SDK 构建但未采用 UIScene 生命周期的 App **无法启动**，
  而 App Store Connect 自 2027-04 起强制 Xcode 27
- **隐私清单**：`app.json` 的 `ios.privacyManifests` 已声明 UserDefaults / FileTimestamp / DiskSpace。
  不声明会在上传后收 ITMS-91053；苹果不可靠解析静态 CocoaPods 里 SDK 自带的清单，必须在 app 级重复声明
- **权限瘦身**：删掉了没有对应实现的 NFC / FaceID / 定位 / 远程推送声明；Android 侧用 `blockedPermissions` 显式排除

## 上架前还差什么

| 项 | 说明 |
|---|---|
| EAS 配置 | `app.json` 的 `extra.eas.projectId` 已是真实 ID（`eas init` 已跑）；`eas.json` 的 `appleTeamId` 换真实 Team ID |
| 内购 | 潮玩解锁要真卖就必须走 StoreKit（Guideline 3.1.1）。云下单链路（payCreate/payQuery）已就绪，届时接 StoreKit 并打开 `FEATURES.payments` |
| 隐私政策 URL | `config.ts` 的 `COMPLIANCE.privacyPolicyUrl` 是占位地址，需换成真实可访问地址，且 App Store Connect 元数据里填同一地址 |
| 账号删除 | 云登录已接入（openid）；应用内删除入口已在 S06（双重确认「再点一次，确认删除」→ `api.accountDelete()`），上线前跑一遍真实删除验证 |
| 内容审核 | 好友串门与分享链接属 UGC 范畴，需要举报/屏蔽机制与年龄分级（1.2.1） |
| 国内合规 | 若目标市场含中国大陆：AI 生成内容 + 拟人化互动需走算法备案 / 生成式 AI 服务备案，以及专项安全评估 |
| 视频体积 | `assets/videos/` 共约 35MB（5 条），码率偏高。降码率或转 H.265 可压到 5–8MB |
| 圆体字体 | `assets/fonts/` 里的 ZCOOL KuaiLe 已用 `git add -f` 纳入仓库（EAS 构建能拿到），但**发布前需确认拿到的是真字体**而非占位副本 |
| Widget Extension | `plugins/timo-widget.js` 只把 Swift 骨架复制进主 target；完整的 WidgetKit Extension target（独立 bundle + entitlements）需本机 `npx expo prebuild` 后用 Xcode 添加，见下文「已知取舍」 |
| 云存储上传 | App 端共创照片尚未直传云存储（需 COS SDK/临时密钥，见 BACKEND.md 待办），当前以本地 URI 记录 |

## 已知取舍

- **导航是自研栈式实现**，不是 Expo Router。原因：Windows 开发机上要零原生依赖跑通，
  且只需要 18 屏的固定栈（v0.3 砍掉 5 屏）。代价是没有 iOS 原生手势返回。
  要换的话是 `@react-navigation/native-stack`。
- **没有引入 expo-updates**。视频资产打包在二进制里，OTA 推不动新资产，
  价值有限却多一条启动链路风险。等资产改成 CDN 按需下发时再一起做。
- **没有引入 Sentry**。先做了"错误不丢 + 界面不白屏"这件最小的事，
  `setReporter()` 是把现成 SDK 接进来的唯一改动点。
- **没有 lint**。类型检查 + 自检已经覆盖本项目最容易出错的两类问题；
  补 eslint 会多一条依赖安装链路，收益主要在代码风格。
- **`native/*.swift`**（灵动岛与小组件）已通过 `plugins/timo-widget.js` 把骨架接进
  主 target，但**完整的 WidgetKit Extension target 尚未建立**——它需要改 `.pbxproj`
  工程图，EAS 无法在无 Xcode 的环境外验证。骨架、接线位与验收口径见
  `plugins/timo-widget.js` 头注释。属待办而非已完成。
- **本地优先，云端镜像**。`commit()` 把 `runtime.pendingSync` 置位并落盘，真正上云由
  启动握手 / 切后台 / S07 认领 / S21 出镜保存等关键点节流触发（`syncNow()`）。
  待同步标记**持久化在 DB 里**而非内存——「本地已落盘、尚未上云」时进程被杀，账不丢。
  网络永远不是本地功能的前置条件。
- **App 端与小程序端代码分叉**（同一产品双交付）：数据模型已对齐到 schemaVersion 5
  （series.unlockBy/unlockHint、runtime.serverId/syncedAt/pendingSync/subQuota），
  但资产与构建体系各自演进；改功能要记得做两遍。
- **分享链接指向未部署域名**：`share/share.html` 需托管到 `SHARE_BASE`
  （见 timo-mp/BACKEND.md 第 8 节）；未托管前 App 端分享链接打不开，小程序端分享不受影响。

## 出 iOS 安装包

```bash
npm install -g eas-cli
eas login
eas init                                   # 拿到 projectId 填进 app.json
eas build --platform ios --profile preview  # 内部测试包
eas build --platform ios --profile production
```

预览包需要提前登记 UDID（`eas device:create`）。Windows 上不能本地编 iOS，走 EAS Build 云端出包即可。
