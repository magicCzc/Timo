# 苔米 Timo · 云函数后端（timo-mp/cloudfunctions）

11 个云函数，全部自包含（微信云函数上传粒度 = 单函数目录，禁止跨目录 require）。
每个目录含 `index.js` + `package.json`（依赖 wx-server-sdk ~2.6.3）。

## 函数清单

| 函数 | 职责 | 客户端入口 |
|---|---|---|
| `login` | wx.login code2Session 换 openid，upsert 用户，分配好友码（XXXX-####） | s07 认领 / app.js 启动握手 |
| `syncSave` | 整库快照上云 + 用户态镜像（activeCharacter/subQuota 合并） | app.js 心跳（约 5 分钟） |
| `syncLoad` | 存档下拉（换机/重装恢复） | app.js 启动握手 |
| `coCreate` | 共创 fragment 服务端落库（照片 fileID 存云存储） | s03 共创 |
| `friendAdd` | 按好友码查找真实用户，双向建立好友关系 | s18 加好友 |
| `socialMatch` | 从真实用户里随机匹配一位苔友，生成来访记录 | s19 随机串门 |
| `noteReply` | 纸条回信（服务端生成，文案与客户端同源） | app.js 结算 |
| `subscribeSend` | 订阅消息下发（配额记账：授权累加、发送扣减） | app.js 事件推送 |
| `payCreate` | cloudPay 统一订单下单 | s05 购买系列 |
| `payQuery` | 主动查单确认 + 权益落地（幂等） | s05 支付成功回调后 |
| `payNotify` | 微信支付回调（HTTP 接入，主动查单，不解析签名） | 商户平台回调地址 |

额外集合：`co_fragments`（共创留痕，仅服务端审计用）。

## 部署步骤

1. 微信开发者工具打开 `timo-mp`，确认已开通云开发（控制台 → 云开发 → 开通，选按量付费）。
2. 右键每个函数目录 →「上传并部署：云端安装依赖（不上传 node_modules）」。
   - 11 个函数都要传；漏传的会在客户端表现为 `offline`（自动回落本地，不报错）。
3. 记下环境 ID（控制台 → 设置 → 环境设置 → 环境 ID，形如 `timo-prod-0a1b2c`），
   填入小程序端 `utils/config.js` 的 `CLOUD.env`；留空 = 用默认环境。

## 集合与索引建议

云开发控制台 → 数据库 → 对应集合 → 索引设置：

| 集合 | 建议索引 | 用途 |
|---|---|---|
| `users` | `friendCode` 唯一索引 | friendAdd 查好友、防撞码 |
| `friends` | `openid` + `friendOpenid` 复合索引 | 加好友去重 |
| `visits` | `hostOpenid` + `at` 复合索引 | 来访记录查询 |
| `notes` | `openid` + `state` 复合索引 | 回信记录 |
| `orders` | `outTradeNo` 唯一索引 | 支付查单/回调幂等 |
| `saves` / `co_fragments` | 无需额外索引（均以 _id 或 add 写入） | — |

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
