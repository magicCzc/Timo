// 苔米 Timo · 领域模型（纯类型与纯函数，不依赖任何原生模块 / RN 组件）
// 放在依赖链最底层：model ← library ← schedule ← data ← UI。单向，无环。

export type Mood = 'great' | 'good' | 'flat' | 'low';

/** 生活剧场视频素材槽位，对应 assets/videos/ 里的 AI 图生视频片段 */
export type ClipKey = 'wake' | 'drink' | 'sun' | 'leaf' | 'sleep';

/** 时段。与 tokens.ts 的 ATMOS 键一致 */
export type Period = 'dawn' | 'day' | 'dusk' | 'night';

export const MOODS: Mood[] = ['great', 'good', 'flat', 'low'];

export const MOOD_TEXT: Record<Mood, string> = {
  great: '心情很好',
  good: '心情不错',
  flat: '有点发呆',
  low: '心情不太好',
};

/** 一眼看得懂的心情动词，用于首页轻声语 */
export const MOOD_ACT: Record<Mood, string> = {
  great: '活蹦乱跳',
  good: '晒太阳发呆',
  flat: '在打盹',
  low: '缩成一团',
};

/** 整只苔米今天的状态独白 */
export const MOOD_WHISPER: Record<Mood, string> = {
  great: '苔米今天精神饱满，在苔原里东逛西逛',
  good: '苔米心情不错，慢悠悠地晒着太阳',
  flat: '苔米有点提不起劲，缩成一团',
  low: '苔米今天不太舒服，想躲起来',
};

export const moodText = (m: Mood) => MOOD_TEXT[m];
export const moodAct = (m: Mood) => MOOD_ACT[m];
export const moodWhisper = (m: Mood) => MOOD_WHISPER[m];

/** 数值 → 三档。用于能量/水分等不需要精确数字的地方 */
export const band = (v: number) =>
  v > 66 ? { k: 'high' as const, label: '充足' } : v >= 34 ? { k: 'mid' as const, label: '中等' } : { k: 'low' as const, label: '偏弱' };

/* ---------------- 时间工具 ---------------- */

export function relTime(ts: number, now: number = Date.now()): string {
  const d = Math.floor((now - ts) / 60000);
  if (d < 1) return '刚刚';
  if (d < 60) return d + ' 分钟前';
  const h = Math.floor(d / 60);
  if (h < 24) return h + ' 小时前';
  return Math.floor(h / 24) + ' 天前';
}

export function clockTime(ts: number): string {
  const t = new Date(ts);
  return String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
}

/** 本地时区的 YYYY-MM-DD。排片以“自然日”为单位，必须按本地时区算 */
export function dayISO(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * 一天中的分钟数 → 所属时段。
 * dusk 一路延到 21:00：素材库里只有「入睡」属于夜晚，
 * 边界太早会让傍晚之后连着好几格都只能排到同一条视频。
 */
export function periodOfMinutes(min: number): Period {
  if (min < 6 * 60) return 'night';
  if (min < 11 * 60) return 'dawn';
  if (min < 17 * 60) return 'day';
  if (min < 21 * 60) return 'dusk';
  return 'night';
}

export const periodOf = (ts: number = Date.now()): Period =>
  periodOfMinutes(new Date(ts).getHours() * 60 + new Date(ts).getMinutes());

export const PERIOD_LABEL: Record<Period, string> = {
  dawn: '清晨', day: '白天', dusk: '傍晚', night: '夜里',
};

/** 把 0–24h 的分钟数格式化成“还有 1 小时 20 分” */
export function countdown(mins: number): string {
  if (mins <= 0) return '就快了';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `${m} 分钟后`;
  if (m === 0) return `${h} 小时后`;
  return `${h} 小时 ${m} 分钟后`;
}

/* ---------------- 确定性随机 ----------------
   苔米的“生活”不能每次打开都变，必须同一天算出同一份排片，
   否则刷新一下片段就换了一批，生命感立刻消失。 */

/** xmur3 字符串散列 */
export function hashSeed(str: string): number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** mulberry32：快、稳、分布够好，够做内容编排 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickFrom<T>(rnd: () => number, arr: readonly T[], fallback: T): T {
  if (!arr.length) return fallback;
  return arr[Math.floor(rnd() * arr.length)] ?? arr[0] ?? fallback;
}
