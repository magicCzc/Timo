// 苔米 Timo · 功能开关与产品常量
//
// 规则：**没接好的能力，一律不准出现在界面上。**
// 这不是给开发者藏东西，而是 App Store 审核的红线——
// Guideline 2.1 会因为「按钮点了没反应」或「宣称了不存在的功能」直接拒。
// 把能力真正做出来之后，把对应开关打开即可，界面会自动出现入口。

export const FEATURES = {
  /** 内部文档页（设计规范 / IP 角色手册）。上架必须关 */
  specDocs: false,
  /** iOS 系统规格说明页（灵动岛 / 待机显示 / 小组件）。ActivityKit/WidgetKit 未接入 Xcode target，先关 */
  systemSpecs: false,
  /** 08「添加到手机桌面」。WidgetKit 尚未接入，置 false 时隐藏按钮 */
  homeWidget: false,
  /** 07 激活时的 NFC 读标签。Core NFC 未接入 + entitlement 未开通，置 false 时改为无硬件认领流程 */
  nfcClaim: false,
  /** 潮玩系列付费解锁。未接 StoreKit，置 false 时展示为「暂未开放」而非假购买 */
  payments: false,
  /** 分享链接（纯本机构造 URL，无后端依赖） */
  shareLink: true,
} as const;

export const PRODUCT = {
  /** 苔米每天自己过出多少段生活 */
  dailyMinClips: 8,
  dailyMaxClips: 12,
  /** 片段存活时长（小时）。过期就走掉 */
  clipTTLHours: 24,
  /** 一个账号能同时照料几只 */
  maxCharacters: 3,
  /** 通知配额：每天最多几条、几点到几点不打扰 */
  maxDailyPushes: 3,
  quietFromHour: 23,
  quietToHour: 8,
  /** 随机串门每日次数上限 */
  maxDailyVisits: 3,
} as const;

/** 屏幕 id 集中管理，避免散落的魔法字符串写错 */
export const S = {
  cover: '00',
  today: '01',
  timeline: '02',
  cocreate: '03',
  memory: '04',
  series: '05',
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
  characters: '17',
  addFriend: '18',
  randomVisit: '19',
  records: '20',
  summon: '21',
  story: '22',
} as const;
