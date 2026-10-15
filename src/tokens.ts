// 苔米 Timo · 设计令牌（TS）
//
// 两套色板并存，各有明确地盘：
//   · C（v2 深色）—— 只用于"铺满视频的画面层"：首页 live 实况、全屏场景浮层。
//     那里底色是夜里的苔原，文字必须是白的，跟 sowii 的 live 首页一致。
//   · PAPER（v3 台账）—— 所有"内容页"：记录、纸条、装扮、功能面板。
//     奶油纸底 + 深墨字 + 拟物（拍立得/胶带/苔笺），对标 sowii 的手账相册。
//
// 迁移期：新写的屏一律用 PAPER；老屏逐步从 C 换过来。
// 两套不要混用在同一屏上，否则会出现深色底配深墨字的不可读组合。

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
  black: '#000000', // 相机取景器等需要纯黑的画面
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

/* ================= 台账色板 v3（对标 sowii 的手账相册） =================
   底色是"摊开的苔原手账本"：奶油纸、胶带、压花相纸。
   主色仍是苔绿（品牌身份），只把 sowii 的陶橙降为点缀色——这是"苔原的台账"。 */
export const PAPER = {
  // 纸
  bg: '#F5EFE0',        // 纸底
  card: '#FFFBF2',      // 拍立得 / 卡片白
  sunken: '#EDE3CE',    // 凹陷面：分隔、输入框底
  edge: '#E2D6BC',      // 纸张边缘 / 裁切线

  // 墨
  ink: '#3B352B',
  ink2: '#6E6656',
  ink3: '#9C9383',

  // 苔绿：主色
  moss: '#6B7B4F',
  mossDeep: '#4C5A38',
  mossSoft: '#DEE3C7',
  mossWash: 'rgba(107,123,79,0.12)',

  // 陶橙：点缀（角标、强调、CTA），不抢主色
  clay: '#C97B4A',
  claySoft: '#F3DCC6',
  clayWash: 'rgba(201,123,74,0.12)',

  // 拟物
  tape: 'rgba(226,209,175,0.88)',   // 胶带
  note: '#F9F1DC',                  // 苔笺纸底（比卡纸更暖一档，对标 sowii 的便利贴）
  btnInk: '#FFFDF7',                // 实心苔绿按钮上的字
  inkDeep: '#26231C',               // 最深墨：相机快门等需要压重的地方
  hairline: 'rgba(59,53,43,0.12)',
  dashline: 'rgba(59,53,43,0.22)',  // 虚线裁切线
  onPaper: '#3B352B',
  white: '#FFFFFF',

  // 桌面文具（故事页平铺道具：尺子 / 铅笔）。纯装饰、不参与交互
  ruler: '#E9DCBB',
  rulerTick: 'rgba(59,53,43,0.32)',
  pencil: '#F0C85A',
  pencilWood: '#D9B98A',
};

/* 材质（对标 sowii 内容页的纸纹 / 布纹底）
   现在只有色值：苔米内容页是纯奶油纸。要真正"像手账"，下一步补一张无缝纸纹贴图，
   用 <PaperTexture> 铺在 PaperScreen 底下（opacity 很低，只提供颗粒，不改变色相）。 */
export const TEXTURE = {
  /** 奶油纸纹。真正的 require 在 `ledger.tsx` 的 GRAIN 里（RN 的 <Image> 不能吃路径字符串） */
  paperGrain: 'assets/art/paper-grain.png',
  /** 牛皮纸纹（故事卡 / 手账封面那种） */
  canvas: 'assets/art/kraft-grain.png',
  /** 贴图自身已带极低 alpha（纤维 8–30/255），代码按 1.0 平铺即可，不必再叠一层透明度 */
  maxOpacity: 1,
};

/* 台账的阴影要极轻：纸的层次靠色差与边缘，不靠投影 */
export const PAPER_SHADOW = {
  flat: {
    shadowColor: '#6E6656',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  lift: {
    shadowColor: '#6E6656',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 2,
  },
};

/* 台账排版：比深色剧场更"手写"、更轻 */
export const PAPER_TYPE = {
  display: { fontSize: 25, fontWeight: '800' as const, lineHeight: 33, letterSpacing: 0.4, color: PAPER.ink },
  title: { fontSize: 20, fontWeight: '700' as const, lineHeight: 27, color: PAPER.ink },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 22, color: PAPER.ink },
  hand: { fontSize: 14, fontWeight: '400' as const, lineHeight: 22, color: PAPER.ink2 },
  caption: { fontSize: 12.5, fontWeight: '400' as const, lineHeight: 18, color: PAPER.ink2 },
  micro: { fontSize: 11, fontWeight: '400' as const, lineHeight: 16, color: PAPER.ink3 },
  stamp: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 1.2, color: PAPER.mossDeep },
};

/* 字体（圆体标题字 · 规格见 docs/DESIGN-SOWII.md §5）
   中文 ZCOOL KuaiLe（站酷快乐体）+ 拉丁 Baloo 2，与 sowii 圆润卡通标题同族。
   加载接线在 src/fonts.ts（惰性 require，文件未落库时优雅回退系统字，不阻塞启动）。
   族名非空即生效：fontFamily 指向未加载的字体时 RN 会自动回退系统字，落库加载后即点亮。 */
export const FONT = {
  display: 'ZCOOLKuaiLe', // 圆体标题字（站酷快乐体）
  hand: 'Baloo 2',        // 纸条 / 数字 / 拉丁圆体
};
// 圆体接入：display/title 走圆体；FONT 为空时取 undefined（系统字）。
// 用 any 强转：PAPER_TYPE 是静态样式对象，这里仅给 RN 文本样式补 fontFamily 字段。
if (FONT.display) {
  (PAPER_TYPE.display as any).fontFamily = FONT.display;
  (PAPER_TYPE.title as any).fontFamily = FONT.display;
}

export const PAPER_R = {
  card: 14,
  photo: 8,
  pill: 999,
  tape: 3,
};
