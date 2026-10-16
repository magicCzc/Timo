// 苔米 Timo · 功能开关与产品常量（小程序版）
// 移植自 timo-app/src/config.ts（v4：新增云开发后端与资产 CDN 配置）
const FEATURES = {
  // 内部文档页（设计规范 / IP 手册 / 系统能力说明）。发布构建必须置 false ——
  // App Store 审核红线：宣称未接入的能力（灵动岛/小组件）会有 2.1 风险。
  specDocs: true,
  systemSpecs: true,
  homeWidget: true,
  // NFC 认领：需实体标签 + NFC 硬件读取，未接。false 时 s07 走无硬件认领流程。
  nfcClaim: false,
  // 潮玩系列真实支付。Android 走微信支付云开发 cloudPay；
  // iOS 端虚拟支付权限（MiniApps 合作伙伴计划）审批中，s05 按平台隐藏购买入口。
  payments: true,
  shareLink: true,
  // v2：数据落盘。true = 认养的苔米、收藏、纪念品下次打开还在；
  // false = 退回 v1 演示模式（杀掉重进即还原初始种子），方便反复演示。
  persist: true,
  // v4：云开发后端总开关。false = 全站回落纯本地单机（演示/断网），
  // 所有云调用自动降级，不影响任何本地功能。
  cloud: true,
};

// v4：云开发配置。env 留空 = 用小程序绑定的默认环境。
const CLOUD = {
  env: '',           // 例：'timo-prod-0a1b2c'（云开发控制台 → 环境设置 → 环境 ID）
};

// v4：资产基址。cdnBase 留空 = 走本地 assets/（开发/预览）；
// 发布前填入 CDN 基址（末尾带 /），char/scene/videos 全部走远端，
// 并按 BACKEND.md 的发布清单把 videos/fonts 加入 packOptions.ignore。
// fontUrl：ZCOOL KuaiLe 网络字体（微信禁用本地 @font-face，必须走网络字体）。
const ASSETS = {
  cdnBase: '',
  fontUrl: '',
};

const PRODUCT = {
  dailyMinClips: 8,
  dailyMaxClips: 12,
  clipTTLHours: 24,
  maxCharacters: 3,
  maxDailyPushes: 3,
  quietFromHour: 23,
  quietToHour: 8,
  maxDailyVisits: 3,
  // 微信订阅消息模板 ID：在公众平台「功能 → 订阅消息 → 我的模板」申请后替换。
  // 一次性订阅：用户每授权 1 次 = 可下发 1 条（陪伴类目拿不到长期订阅）。
  // 剩余可发次数由云端 users.subQuota 记账，客户端仅在授权成功时累加。
  subscribeTmplIds: [
    'PLACE_CHANGE_TMPL_ID',     // 出门 / 回家
    'MOOD_CROSS_TMPL_ID',       // 心情跨档
    'FRIEND_VISIT_TMPL_ID',     // 好友来访
  ],
};

const S = {
  cover: '00', today: '01', timeline: '02', cocreate: '03', memory: '04',
  series: '05', mine: '06', claim: '07', notifications: '08', visit: '09',
  liveActivity: '10', standby: '11', widget: '12', spec: '13',
  ipManual: '14', onboarding: '15', dress: '16', characters: '17',
  addFriend: '18', randomVisit: '19', records: '20', summon: '21', story: '22',
};

module.exports = { FEATURES, PRODUCT, S, CLOUD, ASSETS };
