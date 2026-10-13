// 苔米 Timo · 排片引擎
// 产品核心：苔米的一天不是写死的数据，是按「日期种子」现场算出来的。
//   同一天 → 每次打开都是同一份排片（生命连续，不是抽卡）
//   换一天 → 全新的一天（明天不会再是今天这一批）
//   到点才出现 → 早打开只有两条，晚打开有九条（它真的在过日子，不是你打开才开始演）
//   24 小时过期 → 片段会走掉，不看就没了
// 全部本地计算，零网络、零后端。
import { assetOf, assetsForPeriod, VARIANT_SPACE } from './library';
import {
  dayISO, hashSeed, moodText, mulberry32, periodOfMinutes, pickFrom,
  type ClipKey, type Mood, type Period,
} from './model';

export interface ScheduledClip {
  /** 稳定 id：`YYYY-MM-DD#序号`。收藏、去重、深链都靠它，刷新不变 */
  id: string;
  dayISO: string;
  characterId: string;
  /** 出现时刻（ms）。time > now 的片段还没发生，不出现在生活流里 */
  time: number;
  /** time + 24h。过期后从生活流消失 */
  expiresAt: number;
  clip: ClipKey;
  caption: string;
  place: string;
  mood: Mood;
  duration: number;
  slot: number;
}

/** 一天的“营业时间”：6:30–21:30（分钟计） */
const DAY_START = 6 * 60 + 30;
const DAY_END = 21 * 60 + 30;
/** 两条之间至少隔这么久，避免排得太密显得廉价 */
const MIN_GAP = 40;
/** 每天几条 */
const MIN_SLOTS = 8;
const MAX_SLOTS = 12;
/**
 * 多准备几格候选。某些时段可用素材只有一条（比如夜里只有「入睡」），
 * 前一条刚用过就排不进去，这一格只能空着——多备几格好把数补足。
 */
const EXTRA_CANDIDATES = 3;

export const CLIP_TTL = 24 * 60 * 60 * 1000;
export { VARIANT_SPACE };

/**
 * 计算某一天的排片。
 * 纯函数：同样的入参永远得到同样的结果——这是「生命感」的技术前提。
 */
export function planDay(iso: string, characterId: string, opts?: { minSlots?: number; maxSlots?: number }): ScheduledClip[] {
  const minSlots = opts?.minSlots ?? MIN_SLOTS;
  const maxSlots = opts?.maxSlots ?? MAX_SLOTS;
  const rnd = mulberry32(hashSeed(`${iso}|${characterId}|timo-v1`));

  const span = DAY_END - DAY_START;
  const maxByGap = Math.max(1, Math.floor(span / MIN_GAP));
  const hi = Math.min(maxSlots, maxByGap);
  const lo = Math.min(minSlots, hi);
  const count = lo + Math.floor(rnd() * (hi - lo + 1));

  // 把一天切成若干段，每段里取一个点。段内随机范围压到 [0, seg-MIN_GAP]，
  // 这样任意相邻两点的最小间隔恒等于 MIN_GAP——不用事后修补。
  const total = count + EXTRA_CANDIDATES;
  const seg = span / total;
  const candidates: number[] = [];
  for (let i = 0; i < total; i++) {
    const room = Math.max(0, seg - MIN_GAP);
    const local = Math.floor(rnd() * (room + 1));
    candidates.push(Math.min(DAY_END - 1, DAY_START + Math.floor(i * seg) + local));
  }

  const base = startOfDay(iso);
  let prevId = '';
  const usedCaptions = new Set<string>();
  const usedPlaces = new Set<string>();
  const out: ScheduledClip[] = [];

  for (const minute of candidates) {
    if (out.length >= count) break;
    const period = periodOfMinutes(minute);
    // 过滤掉上一条用过的素材：宁可这一格空着，也不放两条一样的镜头
    const pool = assetsForPeriod(period).filter(a => a.id !== prevId);
    if (!pool.length) continue;

    const asset = pickFrom(rnd, pool, assetOf('drink'));
    prevId = asset.id;

    // 同一天里文案和地点尽量不重复：素材就这几条，
    // 一天之内撞两次同样的旁白，"它在过自己的一天"这件事立刻露馅
    const freshCaptions = asset.captions.filter(c => !usedCaptions.has(c));
    const freshPlaces = asset.places.filter(p => !usedPlaces.has(p));
    const caption = pickFrom(rnd, freshCaptions, asset.captions[0] ?? asset.shot);
    const place = pickFrom(rnd, freshPlaces, asset.places[0] ?? '苔原');
    usedCaptions.add(caption);
    usedPlaces.add(place);

    const mood = asset.moods ? pickFrom(rnd, asset.moods, asset.baseMood) : asset.baseMood;
    const time = base + minute * 60 * 1000;
    out.push({
      id: `${iso}#${out.length}`,
      dayISO: iso,
      characterId,
      time,
      expiresAt: time + CLIP_TTL,
      clip: asset.id,
      caption,
      place,
      mood,
      duration: asset.durationSec,
      slot: out.length,
    });
  }

  return out.sort((a, b) => a.time - b.time);
}

/** 本地时区某天 00:00 的时间戳 */
export function startOfDay(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0).getTime();
}

/** 往前推 n 天的 YYYY-MM-DD */
export function shiftDay(iso: string, n: number): string {
  return dayISO(startOfDay(iso) + n * 24 * 60 * 60 * 1000);
}

export interface Today {
  /** 已经发生、且还没过期的生活片段，倒序（最新在前） */
  visible: ScheduledClip[];
  /** 下一段还没出现的片段。有它，就可以做倒计时与本地提醒 */
  next?: ScheduledClip;
  /** 今天还会来几条 */
  remaining: number;
  /** 今天的总条数 */
  total: number;
}

/**
 * 「此刻的生活流」。
 * 同时看今天与昨天：24 小时没过期的昨天片段依然有效，
 * 所以早上打开不会是一条都没有——这是体验上的必要兜底。
 */
export function todayAt(now: number, characterId: string, lookbackDays = 1): Today {
  const today = dayISO(now);
  const allOfToday = planDay(today, characterId);
  const visible: ScheduledClip[] = [];

  for (let back = 0; back <= lookbackDays; back++) {
    const iso = shiftDay(today, -back);
    for (const c of planDay(iso, characterId)) {
      if (c.time <= now && c.expiresAt > now) visible.push(c);
    }
  }

  // 只对外暴露今天视角的 next / remaining
  const next = allOfToday.find(c => c.time > now);
  const remaining = allOfToday.filter(c => c.time > now).length;

  return {
    visible: visible.sort((a, b) => b.time - a.time),
    next,
    remaining,
    total: allOfToday.length,
  };
}

/**
 * 出门期间的世界：生活流安静下来。
 * 苔米去经历自己的故事了——没有新片段、没有「下一段」、不发提醒。
 * 这是产品承诺（S22「它不在的这段时间，生活流会安静下来」）在数据层的唯一实现点：
 * UI 各屏只负责把「不在家」说出来，说不说谎由这里决定。
 */
export function quietened(t: Today): Today {
  return { ...t, visible: [], next: undefined, remaining: 0, total: 0 };
}

/** 苔米现在的心情：取最近三条里出现最多的那个，没有则用切片基因 */
export function derivedMood(clips: ScheduledClip[], fallback: Mood): Mood {
  if (!clips.length) return fallback;
  const recent = clips.slice(0, 3);
  const tally: Partial<Record<Mood, number>> = {};
  recent.forEach(c => { tally[c.mood] = (tally[c.mood] ?? 0) + 1; });
  let best: Mood = fallback;
  let bestN = 0;
  (Object.keys(tally) as Mood[]).forEach(k => {
    const n = tally[k] ?? 0;
    if (n > bestN) { bestN = n; best = k; }
  });
  return best;
}

/** 给通知用的文案：下一段苔米要干什么（不剧透具体 caption） */
export function nextHint(c: ScheduledClip): string {
  return `${assetOf(c.clip).shot} · ${moodText(c.mood)}`;
}

/** 由出现的时刻反推时段，UI 用它决定压什么色调的场 */
export const periodOfClip = (c: ScheduledClip): Period => periodOfMinutes(new Date(c.time).getHours() * 60 + new Date(c.time).getMinutes());
