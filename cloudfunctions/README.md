# 苔米 Timo · 云函数后端（timo-mp/cloudfunctions）

13 个云函数（含 `content`），全部自包含（微信云函数上传粒度 = 单函数目录，禁止跨目录 require）。
每个目录含 `index.js` + `package.json`（依赖 wx-server-sdk ~2.6.3）。

## 函数清单

| 函数 | 职责 | 客户端入口 |
|---|---|---|
| `login` | wx.login code2Session 换 openid，upsert 用户，分配好友码（XXXX-####） | s07 认领 / app.js 启动握手 |
| `syncSave` | 整库快照上云 + 用户态镜像（activeCharacter/subQuota 合并） | app.js 心跳（约 5 分钟） |
| `syncLoad` | 存档下拉（换机/重装恢复） | app.js 启动握手 |
| `content` | 内容清单（资产入库表）下发：返回 clips/backdrops 或版本一致的 `unchanged` | app.js 启动拉取 / 热更新（免小程序审核） |
| `coCreate` | 共创生成任务提交（v5：建 genJobs 任务 → provider 合成，返回 jobId + 预置卡片） | s03 共创 |
| `genPoll` | 共创任务轮询：探 provider 进度，done 时把临时结果下载转存云存储，返回最终卡片 | s03 轮询 |
| `friendAdd` | 按好友码查找真实用户，双向建立好友关系 | **冻结**：v0.2 砍屏 s18 后小程序端无调用入口 |
| `socialMatch` | 从真实用户里随机匹配一位苔友，生成来访记录 | **冻结**：v0.2 砍屏 s19 后小程序端无调用入口（串门现已改为系统随机事件，见圣经 §3.4） |
| `noteReply` | 纸条回信（服务端生成，文案与客户端同源） | **冻结**：v0.2 砍屏 s20 后未启用（settleNotesCloud 保留不调用） |
| `subscribeSend` | 订阅消息下发（配额记账：授权累加、发送扣减） | app.js 事件推送 |
| `payCreate` | cloudPay 统一订单下单 | **冻结**：v0.2 砍屏 s05 后小程序端无调用入口 |
| `payQuery` | 主动查单确认 + 权益落地（幂等） | **冻结**：随 s05 冻结 |
| `payNotify` | 微信支付回调（HTTP 接入，主动查单，不解析签名） | 商户平台回调地址（随 s05 冻结，函数保留） |

额外集合：`co_fragments`（共创留痕，仅服务端审计用）、`genJobs`（共创生成任务，
首写自动建集合，无需手动）。

## 共创生成管线（v5：coCreate + genPoll）

```
s03 选照片 → wx.cloud.uploadFile（客户端）→ coCreate{caption,place,fileID,wantVideo}
  → genJobs 任务（queued/running）→ provider 合成（异步）
  → 客户端 genPoll{jobId} 轮询 → done：结果临时 https 链接下载转存云存储
  → 卡片 fragment.thumbUrl=合成图 fileID、videoUrl=视频 fileID（有则记忆盒 live 播放）
```

- **provider 抽象**：`provider.js` 逐字复制在 coCreate / genPoll 两目录（上传粒度限制，
  改一处必须同步，`_spec.js` 有同源对账测试）。环境变量 `GEN_PROVIDER`：
  - `mock`（缺省）：无密钥开发/演示。任务第 2 次轮询完成，合成图=回显原图，不出视频。
  - `hunyuan`：腾讯云混元接入位。未配密钥时显式返回 PROVIDER_NOT_CONFIGURED，
    **绝不静默降级**（假装合成好是比报错更伤产品）。
  - `sensenova`：商汤 SenseNova 图生图（`/v1/images/edits`，同步接口）。已实测可用，
    角色契约（圆球/嫩叶/琥珀棕大眼/无嘴）与照片光影一致性表现好。
    配 `SENSENOVA_API_KEY` 环境变量即可；可选 `SENSENOVA_MODEL`（缺省 sensenova-u1.5-lite）、
    `SENSENOVA_WATERMARK`（缺省 false，公测期 false 免费）。参考图由 genPoll 云端
    下载（cloud.downloadFile）→ jimp 压到 ≤1024px → base64 Data-URL 传给 edits；
    故 **genPoll 需装 jimp 依赖**（package.json 已加，部署时选「云端安装依赖」）。
    同步接口无 taskId → 真正的生成在 genPoll 首次 check 时内联执行（coCreate 只建任务），
    成功后临时链接缓存在 providerState.generatedUrl，重复轮询幂等不重复计费。
  - 密钥放云函数环境变量（`SENSENOVA_API_KEY` / `TENCENT_SECRET_ID/KEY`），**严禁写进代码或客户端 config**。
- **任务治理**：30 分钟超时判失败；任务归属校验（FORBIDDEN）；合成图过 imgSecCheck。
- **导出（客户端）**：存图 `wx.saveImageToPhotosAlbum` / 存视频 `saveVideoToPhotosAlbum`；
  iOS Live Photo 无小程序 API，「live」只能导出循环短视频，不承诺 Live Photo。

## 部署步骤

1. 微信开发者工具打开 `timo-mp`，确认已开通云开发（控制台 → 云开发 → 开通，选按量付费）。
2. 右键每个函数目录 →「上传并部署：云端安装依赖（不上传 node_modules）」。
   - 11 个函数都要传；漏传的会在客户端表现为 `offline`（自动回落本地，不报错）。
3. 记下环境 ID（控制台 → 设置 → 环境设置 → 环境 ID，形如 `timo-prod-0a1b2c`），
   填入小程序端 `utils/config.js` 的 `CLOUD.env`；留空 = 用默认环境。

## 集合与索引（精简版，照此做即可）

**只需手动做两件事**（务必在函数上线产生数据之前建，唯一索引遇重复数据会创建失败）：

| 步骤 | 操作 |
|---|---|
| 1 | 数据库 → 新建集合 `users` → 索引管理 → `friendCode` **唯一索引** |
| 2 | 新建集合 `orders` → 索引管理 → `outTradeNo` **唯一索引** |

其余 5 个集合（`friends` / `visits` / `notes` / `saves` / `co_fragments`）**不用手动建**——
云函数首次写入时自动创建。依据（11 个函数真实读写全量核查）：

- `saves` / `users` / `visits` / `notes` / `co_fragments`：全部按 `_id` 直取或只 add，无查询。
- `friends`：仅加好友去重 count，单用户数据量极小，暂不需要索引。
- `visits.hostOpenid+at`、`notes.openid+state`：代码当前从不读取这两个集合，属预留，等有读需求再加索引。
- 唯一索引用途：`friendCode` 防好友码撞码（friendAdd/login）、`outTradeNo` 支付查单/回调幂等（payQuery/payNotify）。

## 微信支付接入要点（payCreate / payQuery / payNotify）

1. 商户平台（pay.weixin.qq.com）→ 产品中心 → 云开发支付 → 绑定云开发环境（需商户号与云环境同主体）。
2. `payNotify` 需 HTTP 触发：云函数详情 →  HTTP 访问服务 → 开通，得到 URL；
   把该 URL 填到商户平台 → 开发配置 → 支付回调地址（回调参数为 outTradeNo）。
3. iOS 虚拟支付：小程序虚拟商品在 iOS 端的购买能力需单独申请
   （MiniApps 合作伙伴计划，苹果抽成 15%）。审批通过前，客户端 s05 按平台隐藏购买入口，
   云函数无需改动；通过后把 `pages/s05/index.js` 里 `platform !== 'ios'` 的判断去掉即可。

## 订阅消息接入要点（subscribeSend）

1. 公众平台 → 功能 → 订阅消息 → 我的模板 → 申请（审核 1-3 个工作日）。
   三类事件各一个模板：地点变化 / 心情跨档 / 好友来访，关键词配「事件（thing）+ 时间（time）」两类。
2. 把申请到的模板 ID 替换两处（必须一致）：
   - 小程序端 `utils/config.js` 的 `PRODUCT.subscribeTmplIds`
   - 云函数 `subscribeSend/index.js` 顶部的 `TEMPLATES`
3. 占位符（`XXX_TMPL_ID`）状态下，云端返回 `TMPL_NOT_CONFIGURED`，客户端静默降级为不推送。

## 本地调试

云函数无法在本地完整跑（依赖 wx-server-sdk 与平台上下文），语法正确性由
`node _validate.js` 的「云函数语法门禁」保障；逻辑回归用 `node _spec.js`（桩件模拟 wx）。
