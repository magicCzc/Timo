// 苔米 Timo · 设计令牌（TS）
// v2 沉浸式深色主题：对齐 AI 原生产品的"生活剧场"观感
// 内容为主角——界面退后，让视频与剧照铺满视野

export const C = {
  // 底色：暖绿黑，像夜里的苔原
  bgApp: '#131710',
  surfaceCard: '#1D2317',
  surfaceHi: '#252D1D', // 浮起一层：输入框、内嵌块

  brand: '#9CBE79', // 深底下提亮的主绿
  brandDeep: '#5C7B4A',
  brandBtn: '#5C7B4A', // 主按钮实心
  accentOrange: '#E08B4F',
  accentYellow: '#F6C96A',

  textPrimary: '#F2F4EC',
  textSecondary: '#A3AD98',
  textTertiary: '#6E7A65',

  hairline: 'rgba(242,244,236,0.09)',
  tileWarm: '#2A3124',
  tileGreen: '#242B1D',

  dark1: '#101408',
  dark2: '#131710',
  dark3: '#1D2317',
  onDark: '#F2F4EC',

  danger: '#C4664A',
  white: '#F6F8F0', // on-brand 前景白
};

export const R = {
  card: 22,
  cardLg: 30,
  thumb: 16,
  badge: 15,
  pill: 9999,
  capsule: 36,
};

export const SP = {
  xs: 4, s: 8, m: 10, l: 12, xl: 14, xxl: 16, xxxl: 18,
  sec: 24, block: 32, huge: 48,
  padX: 20,
};

// 深色主题：阴影更沉、更近，营造"悬浮在夜色里"
export const SHADOW = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 3,
  },
  float: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 28,
    elevation: 8,
  },
};

export const TYPE = {
  heading: { fontSize: 26, fontWeight: '700' as const, lineHeight: 33 },
  title: { fontSize: 18, fontWeight: '700' as const, lineHeight: 24 },
  titleSm: { fontSize: 17, fontWeight: '700' as const, lineHeight: 22 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 23 },
  bodyBold: { fontSize: 15, fontWeight: '600' as const, lineHeight: 22 },
  caption: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  micro: { fontSize: 11, fontWeight: '400' as const, lineHeight: 15 },
  label: { fontSize: 10, fontWeight: '600' as const, letterSpacing: 0.5 },
};

export const LAYOUT = {
  statusBar: 62,
  tabHost: 95,
  pillHeight: 62,
  pillRadius: 36,
  screenW: 390,
  screenH: 844,
};

/* ================= 在场式（presence-first）令牌 ================= */
// 玻璃质感：浮在场景上的控件不用实心卡片，用半透明玻璃，让背景透出来
export const GLASS = {
  surface: 'rgba(26,32,22,0.5)',
  surfaceStrong: 'rgba(20,25,17,0.74)',
  border: 'rgba(242,244,236,0.16)',
};
export const GLOW = '#9CBE79';
// 呼吸 / 漂移的节奏（毫秒）——让"活着"的感觉来自缓慢运动，而非静止布局
export const MOTION = { breathe: 4200, drift: 12000 };
// 时段氛围底色：不依赖渐变库，用色块 + 光晕 + 暗角模拟纵深（晨/昼/暮/夜）
export const ATMOS = {
  dawn:  { base: '#1B2417', glow: 'rgba(214,170,110,0.34)', vignette: 'rgba(8,12,6,0.52)' },
  day:   { base: '#16201A', glow: 'rgba(156,190,121,0.30)', vignette: 'rgba(6,12,8,0.50)' },
  dusk:  { base: '#221A1A', glow: 'rgba(224,139,79,0.40)', vignette: 'rgba(10,6,4,0.60)' },
  night: { base: '#0E131A', glow: 'rgba(120,150,200,0.30)', vignette: 'rgba(3,6,12,0.66)' },
} as const;
export type Period = keyof typeof ATMOS;
