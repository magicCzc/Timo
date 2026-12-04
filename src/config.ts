// 苔米 Timo · 功能开关与产品常量
//
// 规则：**没接好的能力，一律不准出现在界面上。**
// 这不是给开发者藏东西，而是 App Store 审核的红线——
// Guideline 2.1 会因为「按钮点了没反应」或「宣称了不存在的功能」直接拒。
// 把能力真正做出来之后，把对应开关打开即可，界面会自动出现入口。
//
// v4：接入云开发后端（src/api.ts）。cloud=false 时全站回落本地单机。

export const FEATURES = {
  /** 内部文档页（设计规范 / IP 角色手册 / 系统能力说明）。上架必须关 */
  specDocs: true,
  /** iOS 系统规格说明页（灵动岛 / 待机显示 / 小组件）。ActivityKit/WidgetKit 未接入 Xcode target，入口收在「内部」区 */
  systemSpecs: true,
  /** 12 桌面小组件说明页入口。WidgetKit 未接入，页面本身只做规格说明 */
  homeWidget: true,
  /** 07 激活时的 NFC 读标签。Core NFC 未接入 + entitlement 未开通，置 false 时改为无硬件认领流程 */
  nfcClaim: false,
  /**
   * 潮玩系列付费解锁。云支付链路（payCreate/payQuery）已接；
   * iOS 端需 StoreKit 原生内购（expo-in-app-purchases + EAS 原生构建），
   * 当前为 false —— 未接通前 S05 展示「内购暂未开放」而不是假购买。
   * 小程序端（timo-mp）已先行开通：cloudPay + Android 微信支付。
   */
  payments: false,
  /** 分享链接（纯本机构造 URL，无后端依赖） */
  shareLink: true,
  /** 云开发后端总开关。false = 纯本地单机（演示/断网），api.ts 全链路自动降级 */
  cloud: true,
} as const;

/** 云开发配置：App 端走 HTTP 访问服务（接入步骤见 timo-mp/BACKEND.md 第 4 节）。
 *  httpBase 形如 'https://xxx-xxx.ap-shanghai.app.tcloudbase.com/v1/functions/'
 *  留空 = 纯本地单机模式（api.ts 所有调用返回 offline）。 */
export const CLOUD = {
  httpBase: '',
} as const;

/** 资产基址：App 端资源随包发布，不接 CDN；占位供文档对齐 */
export const ASSETS = {
  cdnBase: '',
  fontUrl: '',
} as const;

export const PRODUCT = {
  /** 苔米每天自己过出多少段生活（v0.2：6:30–21:30 每 15 分钟一条 = 61 帧） */
  dailyMinClips: 61,
  dailyMaxClips: 61,
  /** 片段存活时长（小时）。过期就走掉 */
  clipTTLHours: 24,
  /** 一个账号能同时照料几只（v0.2：单角色产品） */
  maxCharacters: 1,
  /** 通知配额：每天最多几条、几点到几点不打扰 */
  maxDailyPushes: 3,
  quietFromHour: 23,
  quietToHour: 8,
} as const;

/** 屏幕 id 集中管理，避免散落的魔法字符串写错。
 *  v0.2 砍屏：05 潮玩 / 17 数字生命 / 18 添加好友 / 19 随机串门 / 20 记录 已下线（§8.3 冻结社交与多角色）。 */
export const S = {
  cover: '00',
  today: '01',
  timeline: '02',
  cocreate: '03',
  memory: '04',
  mine: '06',
  claim: '07',
  notifications: '08',
  visit: '09',
  liveActivity: '10',
  standby: '11',
  widget: '12',
  spec: '13',
  ipManual: '14',
  onboarding: '15',
  dress: '16',
  summon: '21',
  story: '22',
} as const;

/** v0.3（3.3）合规三件套 · 配置位：隐私政策 / 支持页。
 *  上架前把占位 URL 换成真实可访问地址（App Store Connect 元数据里也要填同一地址）。 */
export const COMPLIANCE = {
  privacyPolicyUrl: 'https://timo.app/privacy',
  termsUrl: 'https://timo.app/terms',
  supportUrl: 'https://timo.app/support',
} as const;
