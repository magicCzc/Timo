# 苔米 Timo · 微信小程序端

**产品定位：AI 生成的观察型短片。**

苔米住在一片自己的苔原里。它每天自己过出 **61 帧生活**（6:30–21:30，每 15 分钟一帧），
由排片引擎按当天的种子一帧一帧推给你。它不是宠物，不听你指挥，也不等你打开——
你只是被允许旁观的那个人。每帧只留 24 小时，看过就过去了。

- 世界观红线：[`outputs/苔米圣经-v0.2.md`](../outputs/苔米圣经-v0.2.md)（在 `main` 分支）
- 改造执行依据：`outputs/苔米v0.3-改造设计文档.md`（在 `main` 分支）
- 后端部署指南：[`BACKEND.md`](BACKEND.md)

---

## 一分钟跑起来

1. 微信开发者工具 → 导入项目 → 目录指向本仓库根 → AppID 用 `project.config.json` 里的
   `wx1977469c07e4d308`（或换成自己的）
2. `npm run cloudtest` 确认云函数逻辑自检通过
3. 打开 `pages/s01/index`（今天）—— 未配云环境时全站自动回落纯本地，不会报错

**不需要 `npm install`**：小程序端零运行时依赖，测试脚本只用 Node 内置模块。

## 质量闸门

| 命令 | 作用 | 当前结果 |
|---|---|---|
| `npm run spec` | 130 项断言，钉死排片引擎 / 数据层 / 字幕注入契约 | pass 130 / fail 0 |
| `npm run validate` | 静态校验：页面注册、wx:for 索引守卫、资源路径、包体 | errors 0 / warns 2（运营项） |
| `npm run audit` | 导出审计：找出「页面在调、utils 里不存在」的接口 | — |
| `npm run cloudtest` | 云函数集成测试（dailyFeed / content / accountDelete 等） | 47 通过 / 0 失败 |

两条 warn 都是**运营配置项**，不是代码缺陷：

- `ASSETS.fontUrl` 未配置 → 标题字回退系统字体（真 ZCOOL KuaiLe 需托管到 CDN 后填这里）
- 订阅消息模板 ID 仍是占位符 → 云端下发返回 `TMPL_NOT_CONFIGURED`（申请步骤见 `BACKEND.md` 第 3 节）

## 目录

```
app.js               入口：云初始化 → 种子落盘 → 字体/内容拉取 → 字幕预热 → 结算 → 云握手
app.json             页面注册（主包 12 屏 + specs 分包 6 屏）+ tabBar + preloadRule
app.wxss             全局样式与两套色板（深色画面层 C / 台账 PAPER）
project.config.json  项目配置（packOptions / cloudfunctionRoot / appid）
content.json         内容清单：clip 定义 + 文案变体 + 素材路径（唯一内容数据源）

utils/
  config.js          功能开关 FEATURES + 产品常量 PRODUCT + 云/资产配置
  api.js             云开发后端唯一出口（api.call → wx.cloud.callFunction，永不 reject）
  model.js           纯函数：心情 / 时段 / 时间 / 确定性随机（mulberry32）
  library.js         素材库适配层（读 content.json）
  schedule.js        排片引擎：按日期种子算出苔米的一天（61 帧 + 8 个视频窗）
  content.js         内容清单加载器（本地 seed + 云端热更 + wx.storage 缓存）
  cloudFeed.js       当日 61 条字幕的云端预热（fire-and-forget，失败静默）
  data.js            单一数据源 DB + 唯一写入门面 commit() + 云同步编排
  story.js           故事卡片状态机 + 确定性纪念品
  share.js           分享菜单开关 + saveToAlbum（保存到系统相册）
  art.js             美术映射：clip → 立绘 / 场景 / 视频
  store.js           极简订阅（数据变更广播）
  insets.js          安全区与胶囊位置计算
  log.js             调试日志（FEATURES.debugLog 关闭时静默）

pages/               主包 12 屏
  s00 开场 / s01 今天 / s02 时间轴 / s03 共创 / s04 记忆盒 / s06 我的
  s07 认领 / s08 通知 / s09 匿名串门 / s16 装扮 / s21 召唤出镜 / s22 故事
package-specs/pages/ 分包 6 屏：s10 灵动岛 / s11 待机显示 / s12 小组件
                        s13 规格说明 / s14 IP 手册 / s15 新手引导
components/          icon / top-bar / timo-character / polaroid / photo-tile
                     note-card / day-divider / paper-button / paper-row
custom-tab-bar/      悬浮玻璃 Dock
cloudfunctions/      15 个云函数（见下表）
scripts/             ingest.js（内容清单入库工具）、资产压缩与尺寸脚本
```

## 排片引擎：产品是怎么成立的

苔米的一天不是写死的数据，是每次打开**现场算出来的**：

| 性质 | 做法 | 为什么重要 |
|---|---|---|
| 同一天稳定重放 | 种子 = `日期 + 角色 id + 版本`，mulberry32 确定性随机 | 刷新一下片段换一批，"生命"立刻穿帮 |
| 换一天全换 | 日期进种子 | 明天不会再是今天这一批 |
| 到点才出现 | 只展示 `time <= now` 的帧 | 早上打开只有两条，晚上有四十多条 |
| 61 帧 / 天 | 6:30–21:30，每 15 分钟一帧（`CAPTION_EVERY`） | 对齐整刻，生活节奏是连续的 |
| 8 个视频窗 | 每 2 小时一段（`VIDEO_WIN`） | 首页每次刷新都是一段完整视频 |
| 24 小时过期 | `expiresAt = time + 24h` | 不看就没了，这是"观察"该有的张力 |
| 不连续重复镜头 | 候选格多备几个，排不出新素材就空着那一格 | 两条一样的挨着放，编排立刻露馅 |
| 相邻窗头不同 | `prevHeadClip` 保证上一段的头素材与本段不同 | 避免"同一段视频换了个标题" |
| 跨天兜底 | 同时看今天与昨天，过滤已过期 | 凌晨三点打开不至于一条都没有 |

新增视频资产：`assets/videos/` 放文件 → `content.json` 加一条 clip → 跑 `scripts/ingest.js`
→ 重部署 `cloudfunctions/content`。**加素材不用发版**。

## 云函数清单

共 15 个业务云函数（不含 `__tests__/`），都在 `cloudfunctions/`，各有独立 `package.json`，
需逐个在开发者工具里「上传并部署：云端安装依赖」。

| 云函数 | 职责 |
|---|---|
| `login` | 认领身份（返回 openid / 好友码） |
| `syncSave` / `syncLoad` | 整库快照上云 / 下拉（换机恢复） |
| `content` | 内容清单热更（加素材不发版） |
| `dailyFeed` | **当日 61 条字幕生成**（幂等 + 逐条审核 + 回落本地） |
| `coCreate` / `genPoll` | 共创任务提交 / 轮询合成结果 |
| `friendAdd` / `socialMatch` | 加好友 / 匿名串门匹配 |
| `noteReply` | 纸条回信（服务端生成，与本地文案同源） |
| `subscribeSend` | 订阅消息下发 + 云端配额记账 |
| `payCreate` / `payQuery` / `payNotify` | 微信支付下单 / 查单 / 回调 |
| `accountDelete` | 账号删除（合规 5.1.1(v)，清空该用户全部数据） |

### dailyFeed：生活流文案由 AI 接管

`utils/cloudFeed.js` 在 `app.js onLaunch` 里异步调 `dailyFeed`，把当日 61 条字幕
注入排片引擎（`schedule.installFeed`）。三条纪律：

1. **fire-and-forget**：不 await、不阻塞启动、失败静默 —— 本地排片照常
2. **幂等**：同一天同角色命中 `feeds` 缓存直接返回，重复调用不重复计费
3. **state 由本端推导**：季节 / 短途窗口 / 串门时刻 / 纪念日 / 前情尾句，全部来自本地引擎，
   **不交给模型判断**（模型只负责"怎么说"，不负责"发生了什么"）

逐条 `msgSecCheck` 审核；审核不过的条目被替换并记入 `feedAudit`。provider 抛错则回落
本地确定性文案，标记 `provider:'fallback'`。当前 `GEN_PROVIDER_TEXT` 缺省 `mock`，
混元接入位已在 `dailyFeed/index.js` 留好（`HUNYUAN_API_KEY` 未配置时**显式抛错**，不静默假装）。

## 功能开关（没接好的能力不准出现在界面上）

`utils/config.js` 的 `FEATURES`，置 false 时界面上完全不出现对应入口：

| 开关 | 现状 | 说明 |
|---|---|---|
| `cloud` | 开 | 云开发总开关；`CLOUD.env` 留空 = 用默认环境 |
| `coGen` | 开 | 共创走云端合成；provider 在云函数环境变量 `GEN_PROVIDER` |
| `coGenVideo` | 关 | 图转视频费用高，跑到稳定再开 |
| `payments` | 开 | 微信支付 cloudPay；iOS 端虚拟支付权限审批中 |
| `shareLink` | 开 | 分享菜单开关 |
| `nfcClaim` | 关 | 需实体 NFC 标签 + 硬件读取，s07 走无硬件认领流程 |
| `specDocs` / `systemSpecs` | 开 | 内部规格说明页；**发布构建必须关**（App Store 审核红线） |
| `debugLog` | 关 | 真机排查视频起播问题时临时打开，查完关掉 |

规则不是"藏起来"，是**不允许宣称不存在的功能** —— 审核会因"按钮点了没反应"直接拒。

## 上架前还差什么

| 项 | 说明 |
|---|---|
| 云环境 | `CLOUD.env` 填真实环境 ID；16 个云函数全部部署 |
| CDN 与包体 | 主包 ≤ 2MB 是微信硬上限；`videos/` + `fonts/` 需走 CDN，`ASSETS.cdnBase` 填基址 |
| 圆体字体 | 微信禁用本地 `@font-face`，必须走 `wx.loadFontFace` 网络字体（`ASSETS.fontUrl`） |
| 订阅模板 | 三个占位符换成公众平台申请到的真实模板 ID |
| 隐私政策 | `ASSETS.privacyUrl` 换成真实可访问地址（App 内 + 公众平台两处都要） |
| 账号删除 | UI 入口已在 s08 / s06（双重确认），云函数已就绪；上线前跑一遍真实删除验证 |
| 内容审核 | 匿名串门属 UGC，需举报/屏蔽机制与年龄分级 |
| 国内合规 | AI 生成内容 + 拟人化互动需走算法备案 / 生成式 AI 服务备案 |

## 已知取舍

- **无 lint、无框架**：原生小程序 + 零依赖，靠 `_validate.js` / `_audit.js` / `_spec.js` 三条
  静态闸门兜住最容易出错的两类问题。
- **手写导航**：自研栈式页面栈（`navigateTo` / `redirectTo` 混用），没有页面级状态恢复机制。
- **云函数逐个部署**：没有 `tcb` CLI 一键部署脚本（云开发 CLI 需额外安装，属运营项）。
- **字体依赖网络**：标题圆体走 CDN 网络字体，离线时回退系统字体栈。
- **`FEATURES.specDocs` 必须在上架构建里关掉**：宣称未接入的灵动岛/小组件有 2.1 风险。
