# 苔米 Timo · 后端部署与发布指南（BACKEND.md）

本文是 timo-mp（微信小程序）与 timo-app（Expo/RN）**共用后端**的唯一部署真相源。
代码已完成（`cloudfunctions/` 11 个云函数 + 两端接入层），按本文执行即可从「本地单机」
切换到「联网产品」。每一步都标注了**不做会怎样**，方便按需裁剪。

---

## 0. 架构一页图

```
timo-mp（小程序）                 timo-app（Expo）
  │ wx.cloud.callFunction            │ fetch(HTTPS)
  ▼                                 ▼
┌─────────────────────────────────────────────┐
│ 微信云开发（CloudBase）                       │
│  云函数 ×11：login / syncSave / syncLoad /    │
│  coCreate / friendAdd / socialMatch /         │
│  noteReply / subscribeSend /                  │
│  payCreate / payQuery / payNotify(HTTP)       │
│  云数据库 ×6：users / saves / friends /       │
│  visits / notes / orders (+co_fragments)      │
│  云存储：photos/（共创照片）                   │
└─────────────────────────────────────────────┘
```

两端共用同一批云函数、同一套 `{ ok, ... }` / `{ ok:false, code }` 契约。
**离线回退是设计前提**：任何云调用失败，两端都自动回落本地单机，功能不断链
（`utils/api.js` 的 `offline` 回退 / `src/api.ts` 的 `cloudReady()` 门禁）。

## 1. 开通云开发并部署函数（必须）

1. 微信开发者工具打开 `timo-mp` → 工具栏「云开发」→ 开通（选按量计费，个人主体即可）。
2. 逐个右键 `cloudfunctions/<name>` →「上传并部署：云端安装依赖」。
   11 个全部要传；漏传的函数在客户端表现为 offline（自动回落，不报错）。
3. 控制台 → 设置 → 环境设置，复制**环境 ID**（形如 `timo-prod-0a1b2c`）。
4. 填入小程序端 `timo-mp/utils/config.js` 的 `CLOUD.env`。
   - 留空 = 用默认环境（单环境小程序可不管）。
5. 验证：真机预览打开小程序 → 「我的」页无异常；杀进程重进，收藏/纸条还在（已上云）。

**不做会怎样**：`api.ready()` 恒 false，全站本地单机（等于改造前的状态，不会坏）。

## 2. 数据库集合与索引（必须）

云开发控制台 → 数据库，确认以下集合已被函数自动创建，并按建议加索引：

| 集合 | 建议索引 | 说明 |
|---|---|---|
| `users` | `friendCode` 唯一索引 | 好友码查找/防撞码 |
| `friends` | `openid` + `friendOpenid` 复合 | 加好友去重 |
| `visits` | `hostOpenid` + `at` 复合 | 来访记录 |
| `notes` | `openid` + `state` 复合 | 回信记录 |
| `orders` | `outTradeNo` 唯一索引 | 支付查单/回调幂等 |
| `saves` | 无需（_id = openid） | 整库快照 |
| `co_fragments` | 无需 | 共创留痕（审计用） |

权限设置：以上集合全部保持**「仅创建者可读写」**（默认）——所有访问都经云函数，
集合不直接对客户端开放。

## 3. 订阅消息（推荐，否则推送静默失败）

1. 公众平台 → 功能 → 订阅消息 → 我的模板 → 申请（审核约 1-3 个工作日）。
   三类事件各一个模板，关键词按「事件（thing）+ 时间（time）」配置：
   - `place_change`：苔米出门/回家了
   - `mood_cross`：苔米回了你的纸条
   - `friend_visit`：有好友来串门
2. 把模板 ID **同时**替换两处（必须一致，否则云端识别为未配置）：
   - `timo-mp/utils/config.js` → `PRODUCT.subscribeTmplIds`
   - `timo-mp/cloudfunctions/subscribeSend/index.js` → 顶部 `TEMPLATES`
3. 规则提醒：一次性订阅 = 用户授权 1 次可下发 1 条（陪伴类目拿不到长期订阅）。
   配额账：客户端授权时累加 `runtime.subQuota` → syncSave 同步 → 云端发送成功扣减。

**不做会怎样**：`subscribeSend` 返回 `TMPL_NOT_CONFIGURED`，事件不推送（应用内一切正常）。

## 4. App 端（timo-app）接入云后端

小程序走 `wx.cloud`；App 走云开发的 **HTTP 访问服务**：

1. 云开发控制台 → 对应函数 → HTTP 访问服务 → 开通，得到形如
   `https://<env>-<hash>.ap-shanghai.app.tcloudbase.com/v1/functions/` 的基址。
2. 填入 `timo-app/src/config.ts` 的 `CLOUD.httpBase`（末尾带 `/`）。
3. 鉴权：HTTP 调用需带 `x-cloudcloud-...` 系签名头。当前 `src/api.ts` 用最简形态
   （匿名调用 + openid 由云端从请求上下文解析）；**生产上线前需补签名**
   （云开发 HTTP 访问的官方 SDK 或服务端代理），或在 VPC 内网调用。
   在补签名之前，可先把 `FEATURES.cloud` 置 false —— App 端纯本地功能不受任何影响。
4. App 端待办（不影响小程序端）：
   - 共创照片直传云存储（需 COS SDK/临时密钥，见第 6 节）；
   - 支付唤起渠道（StoreKit，EAS 原生构建后接 `FEATURES.payments`）。

## 5. 微信支付（小程序端，可选）

1. 商户平台（pay.weixin.qq.com）→ 产品中心 → 云开发支付 → 绑定本云环境（需同主体）。
2. 开通 `payNotify` 的 HTTP 访问服务，把回调 URL 填到商户平台 → 开发配置 → 支付回调。
3. iOS 虚拟支付：小程序虚拟商品在 iOS 端的购买需单独申请
   （苹果 MiniApps 合作伙伴计划，抽成 15%）。**审批通过前**，`pages/s05/index.js`
   已按 `platform !== 'ios'` 隐藏购买入口（合规要求，不是缺陷）；通过后删掉该判断即可。
4. 定价表在 `cloudfunctions/payCreate/index.js` 顶部 `PRICES`（服务端定价，防篡改）。
   改价格只改这一处 + `utils/data.js` 种子里的 `series.price`（展示用）。

**不做会怎样**：s05 的购买按钮在 Android 端点击提示「支付发起失败」；本地收藏解锁路径不受影响。

## 6. CDN 与包体（发布前必须，主包 ≤ 2MB 是微信硬上限）

当前主包含量（2026-10-16 压缩后）：char 635KB + scene 961KB + videos 1.1MB + grain 64KB
≈ **2.75MB**，超限。发布前二选一：

**方案 A（推荐，CDN）**
1. 把 `assets/videos/`（1.1MB）上传到任意公开可读 CDN/COS，目录结构保持不变。
2. `utils/config.js` → `ASSETS.cdnBase = 'https://your.cdn/'`（末尾带 `/`）。
   此后 char/scene/videos 全部走远端（`utils/art.js` 的 `remoteOrLocal` 已接线）。
3. `project.config.json` → `packOptions.ignore` 增加
   `{"type":"folder","value":"assets/videos"}`。
4. 字体：把 `assets/fonts/ZCOOLKuaiLe-Regular.ttf`（已 ignore，不占包体）传到 CDN，
   URL 填 `ASSETS.fontUrl` —— `app.js` 启动时 `wx.loadFontFace` 加载真圆体；
   留空则回退系统字体（不报错）。

**方案 B（无 CDN，极限压包）**
- videos 无 ffmpeg 环境时无法在本仓重编码；可外挂压缩后替换原文件（目标 ≤ 400KB 总量），
  仍不满足 2MB 时回到方案 A。

`node _validate.js` 的「发布就绪」检查会在 cdnBase/fontUrl/模板 ID 未配置时给出对应告警，
发布前跑到「warns: 0」再上传。

## 7. 隐私与合规要点

- 收集的信息仅：微信 openid（登录）、昵称（认领）、好友码（社交）。
  **不收集**定位/通讯录/相册（相册仅在使用共创时由用户主动选取，不留存路径以外的信息）。
- 共创照片存云存储 `photos/`，建议在《隐私政策》中说明用途与删除方式；
  用户删除小程序即可清除本地数据，云端存档可在「重置苔米」类需求中调 `users/saves` 删除。
- 虚拟商品售卖遵守微信运营规范；iOS 端虚拟支付以审批状态为准（见第 5 节）。
- UGC（纸条/好友码）目前无举报机制，规模化前需补（1.2.1）。

## 8. 分享页托管（可选，影响 App 端分享链接）

App 端「分享」生成的是 `https://timo.app/share.html#<base64 状态>` 形式的链接
（`timo-app/src/share.ts`，纯本机构造，无后端）。静态页在
`timo-app/share/share.html`，需托管到该域名（或改 `SHARE_BASE` 指向你的托管地址）。
未托管时用户点开分享链接会 404 —— 小程序端分享（onShareAppMessage）不受影响。

## 9. 日常运维速查

| 场景 | 操作 |
|---|---|
| 改云函数 | 改完右键上传并部署；客户端无感（契约不变） |
| 改契约 | 两端同改：`utils/api.js` + `src/api.ts` + 云函数 + 本文件 |
| 看用户存档 | 控制台 → 数据库 → saves（_id = openid） |
| 排查共创丢图 | `co_fragments` 集合按 openid/时间检索 |
| 支付对账 | `orders` 集合，status=pending 超过 2h 的需关注（用户取消支付未关单） |
| 订阅配额异常 | `users.subQuota` 与客户端 `runtime.subQuota` 取大合并，一般为客户端授权未同步 |

## 10. 成本量级（按量付费）

- 云函数：本产品调用频率低（分钟级心跳 + 用户操作），个人/小规模月成本通常在个位数元。
- 数据库：saves 每用户 1 文档（整库快照，约几 KB～几十 KB），读写量随 commit 节流后很低。
- 云存储：仅共创照片，按实际使用计费。
- 监控：控制台 → 监控告警，建议对「云函数错误率」配一条。
