// 苔米 Timo · 排片引擎（v0.3 · 移植自 timo-mp/utils/schedule.js）
//
// 两层时间结构（2026-10-17 按 sowii 规则重定）：
//   字幕帧：15 分钟一条、对齐整刻（:00/:15/:30/:45）——S01 字幕轨道 / S02 时间轴的数据
//   视频窗：2 小时一格（6:30–8:30、8:30–10:30 … 19:30–21:30）——S01 首页翻页单位
// 即「15 分钟的是字幕，2 小时的是视频」，两者不打架；未来这些字幕数据全部由
// 生成管线（AI 文生图/视频同一 provider 通道）接管，本引擎只负责时间格子。
//
// 产品核心：苔米的一天不是写死的数据，是按「日期种子」现场算出来的。
//   同一天 → 每次打开都是同一份排片（生命连续，不是抽卡）
//   换一天 → 全新的一天（明天不会再是今天这一批）
//   到点才出现 → 早打开条数少，晚打开条数多（它真的在过日子，不是你打开才开始演）
//   24 小时过期 → 片段会走掉，不看就没了
// 全部本地计算，零网络、零后端。
import { assetOf, assetsForPeriod, VARIANT_SPACE } from './library';
import {
  dayISO, hashSeed, moodText, mulberry32, periodOfMinutes, pickFrom,
  type ClipKey, type Mood, type Period,
} from './model';

const DAY_START = 6 * 60 + 30;   // 苔米的一天 6:30 开始
const DAY_END = 21 * 60 + 30;    // 21:30 睡觉
const CAPTION_EVERY = 15;        // 字幕帧间隔（分钟），对齐整刻
const VIDEO_WIN = 120;           // 视频窗长度（分钟）= 首页 2 小时一帧
const CLIP_TTL = 24 * 60 * 60 * 1000;

// v0.2 —— 短途（away）窗口边界（圣经 §3.3）：
//   只落在白天 8:30–18:30，不跨夜、不跨 21:30 收束。回来时刻最晚 18:30。
const AWAY_FROM = 8 * 60 + 30;
const AWAY_TO = 18 * 60 + 30;
const AWAY_ODDS = 0.3;           // 扣掉「隔天」约束后，实际 ≈ 4–5 天一次

/** 生活帧的素材键。away 状态帧不是任何一段实拍视频，用 'away' 占位 */
export type FrameClip = ClipKey | 'away';
/** away 帧的边缘语义：depart=刚出门 / during=在外面 / return=刚回来（挂在普通生活帧上） */
export type AwayEdge = '' | 'depart' | 'during' | 'return';

export interface ScheduledClip {
  /** 稳定 id：`YYYY-MM-DD#序号`。收藏、去重、深链都靠它，刷新不变 */
  id: string;
  dayISO: string;
  characterId: string;
  /** 出现时刻（ms）。time > now 的片段还没发生，不出现在生活流里 */
  time: number;
  /** time + 24h。过期后从生活流消失 */
  expiresAt: number;
  clip: FrameClip;
  caption: string;
  place: string;
  mood: Mood;
  duration: number;
  slot: number;
  /* ---- 以下为 v0.2「世界里发生的事」标记（对齐小程序排片），普通生活帧不带 ---- */

  /** 短途状态帧（它不在家的那几格） */
  away?: boolean;
  awayEdge?: AwayEdge;
  /** 预告的回来时刻（仅 away 帧） */
  awayEndsAt?: number;
  /** 串门帧：画面里多一个匿名身影 */
  visit?: boolean;
  visitId?: string;
  /** 纪念日帧（100 / 365 天，圣经 §3.5） */
  milestone?: boolean;
  milestoneDays?: number;
}

/** 一天的「营业时间」：6:30–21:30（分钟计） */
export const DAY_START_MIN = DAY_START;
export const DAY_END_MIN = DAY_END;
export { CAPTION_EVERY, VIDEO_WIN, AWAY_FROM, AWAY_TO, CLIP_TTL };
export { VARIANT_SPACE };

export interface Today {
  /** 已经发生、且还没过期的生活片段，倒序（最新在前） */
  visible: ScheduledClip[];
  /** 下一段还没出现的片段。有它，就可以做倒计时与本地提醒 */
  next?: ScheduledClip;
  /** 今天还会来几条 */
  remaining: number;
  /** 今天的总条数（61 帧） */
  total: number;
  /** 下一个视频窗开始时刻（没有则 null）——「下一段 XX:XX」的锚点 */
  nextWindowAt: number | null;
  /** 今天还剩几个视频窗 */
  windowsLeft: number;
  /** 今天视频窗总数（8 个） */
  windowsTotal: number;
}

/* ---------------- v0.2 新增：季节 / 纪念日（内容契约，两端同源） ---------------- */

/** 四季：随真实日历（北半球）。季节不随机，随机只给天气 —— 否则连载的物候连续性会断 */
export function seasonOf(t: number | Date = Date.now()): Season {
  const m = (t instanceof Date ? t : new Date(t)).getMonth() + 1;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASON_TEXT: Record<Season, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };

/** 纪念日只认 100 / 365，形式是「它做了什么」，不是成就（圣经 §3.5） */
export const MILESTONES: Record<number, string> = {
  100: '它把这段时间捡回来的东西都摆了出来',
  365: '苔原上多了一小片它自己养起来的苔',
};
export function milestoneOf(bondDays: number): { days: number; caption: string } | null {
  const caption = MILESTONES[Number(bondDays) || 0];
  return caption ? { days: Number(bondDays), caption } : null;
}

/* ---------------- 确定性事件抽取（小程序端同源） ---------------- */

/** 当天 seed 是否命中（抽一次就够，不消耗后续随机数） */
function hit(iso: string, characterId: string, tag: string, odds: number): boolean {
  return mulberry32(hashSeed(iso + '|' + characterId + '|' + tag))() <= odds;
}

/**
 * 字幕/地点抽取：优先没用过的；池子用完之后必须「拉开距离」再复用。
 * 旧版兜底直接 random 全池，会出现 14:45 与 14:15 同一句的穿帮（小程序端实测）。
 * recent 是最近 N 条的滑动窗口 —— 先排除窗口内出现过的，实在没得选才退回全池。
 */
function pickSpread<T>(rnd: () => number, fresh: T[], all: readonly T[], recent: T[]): T {
  const near = fresh.filter(x => !recent.includes(x));
  const pool = near.length ? near : (fresh.length ? fresh : all.filter(x => !recent.includes(x)));
  return pool.length ? pickFrom(rnd, pool, all[0]) : all[Math.floor(rnd() * all.length)];
}

/**
 * 短途窗口：由系统（seed）决定，苔友无从干预（圣经 §0.3：用户不是剧情角色）。
 * 返回 null = 今天不出门。
 * 额外约束：昨天出过门就歇一天——连着两天往外跑，不像它（性格「恋物、慢热」）。
 */
export function awayWindowOf(iso: string, characterId: string): { startMin: number; endMin: number; minutes: number } | null {
  if (!hit(iso, characterId, 'away-v1', AWAY_ODDS)) return null;
  if (hit(shiftDay(iso, -1), characterId, 'away-v1', AWAY_ODDS)) return null;
  const rnd = mulberry32(hashSeed(iso + '|' + characterId + '|away-win'));
  const durations = [20, 30, 45, 60, 75, 90];
  const minutes = durations[Math.floor(rnd() * durations.length)];
  const maxStart = AWAY_TO - minutes;                       // 保证不晚于 18:30 回来
  const span = Math.floor((maxStart - AWAY_FROM) / CAPTION_EVERY);
  const startMin = AWAY_FROM + Math.floor(rnd() * (span + 1)) * CAPTION_EVERY;
  return { startMin, endMin: startMin + minutes, minutes };
}

/**
 * 串门（圣经 §3.4）：系统随机事件，不由苔友发起。产物是生活流里的一帧。
 * 来访者不暴露主人身份：不给名字、不给头像、不给好友关系。
 */
export function visitEventOf(iso: string, characterId: string): { atMin: number; captions: string[] } | null {
  if (!hit(iso, characterId, 'visit-v1', 0.2)) return null;
  // 当天它有短途时不串门（它不在家）；昨天刚串过也不连着串
  if (awayWindowOf(iso, characterId)) return null;
  if (hit(shiftDay(iso, -1), characterId, 'visit-v1', 0.2)) return null;
  const rnd = mulberry32(hashSeed(iso + '|' + characterId + '|visit-at'));
  // 落在下午（14:30–18:30）
  const startMin = 14 * 60 + 30;
  const span = Math.floor((18 * 60 + 30 - startMin) / CAPTION_EVERY);
  const atMin = startMin + Math.floor(rnd() * (span + 1)) * CAPTION_EVERY;
  const pool = [
    '门口那团绿又滚过来了一个',
    '两只苔米并排坐在石头上',
    '它把捡到的叶子分了一半出去',
    '两个一起滚下了小坡',
    '它们蹭了蹭，然后各走各的',
  ];
  return { atMin, captions: [pool[Math.floor(rnd() * pool.length)]] };
}

/* ---------------- v0.3（2.2）：云端当日字幕注入点（圣经 §5.3） ----------------
   planDay 优先消费云端 feed；未拉到（断网/未部署）时行为与本地排片完全一致。
   引擎仍负责时间格、away/串门/纪念帧与素材挑选 —— 云端只接管 caption/mood/place。 */

/** 云端字幕行（dailyFeed 云函数产物，与小程序端契约同源；time 仅用于校验，注入后按分钟索引） */
export interface FeedLine { time: string; place: string; mood: Mood; caption: string }

const FEEDS: Record<string, Record<number, Omit<FeedLine, 'time'>>> = {};
const MOODS_OK: Mood[] = ['great', 'good', 'flat', 'low'];

/** 注入某天的云端字幕（坏行整条拒绝：时间不在整刻网格 / mood 非法 / caption 空都不要） */
export function installCloudFeed(iso: string, lines: FeedLine[]): void {
  const map: Record<number, Omit<FeedLine, 'time'>> = {};
  (Array.isArray(lines) ? lines : []).forEach(l => {
    if (!l) return;
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(l.time || ''));
    if (!m) return;
    const minute = Number(m[1]) * 60 + Number(m[2]);
    if (minute < DAY_START || minute > DAY_END || minute % CAPTION_EVERY !== 0) return;
    if (MOODS_OK.indexOf(l.mood) < 0 || !l.caption) return;
    map[minute] = {
      caption: String(l.caption).slice(0, 30),
      mood: l.mood,
      place: String(l.place || '').slice(0, 12) || '苔原',
    };
  });
  FEEDS[iso] = map;
}

/** 该天是否已注入云端字幕 */
export function hasCloudFeed(iso: string): boolean {
  return !!FEEDS[iso];
}

/**
 * 计算某一天的排片。
 * 纯函数：同样的入参永远得到同样的结果——这是「生命感」的技术前提。
 *
 * v0.2：三类「世界里发生的事」直接排进帧流 —— 短途、串门、纪念日。
 * 它们不是通知、不是弹窗、不是设置项，就是那一天多出来的几格画面。
 * opts.bondDays 命中 100/365 时插一条纪念帧（圣经 §3.5）。
 */
export function planDay(iso: string, characterId: string, opts?: { bondDays?: number }): ScheduledClip[] {
  const rnd = mulberry32(hashSeed(iso + '|' + characterId + '|timo-v2'));

  const base = startOfDay(iso);
  const away = awayWindowOf(iso, characterId);
  const visit = visitEventOf(iso, characterId);
  const milestone = milestoneOf(opts?.bondDays);
  // 纪念日落在傍晚收拾东西那会儿（16:30），跟「把东西摆好」的语义对得上
  const MILESTONE_MIN = 16 * 60 + 30;
  let prevId = '';
  let prevHeadClip: FrameClip | '' = '';   // 上一个视频窗的窗头帧素材（相邻窗视频不同用）
  const usedCaptions = new Set<string>();
  const usedPlaces = new Set<string>();
  // 最近 N 条字幕/地点：一天 61 帧远超文案池，必须复用；但复用要拉开距离，
  // 不能让同一句在半小时内重复（14:45 / 14:15 撞句即此故）。
  const RECENT_N = 8;
  const recentCaptions: string[] = [];
  const recentPlaces: string[] = [];
  const out: ScheduledClip[] = [];

  for (let minute = DAY_START; minute <= DAY_END; minute += CAPTION_EVERY) {
    // 短途窗口内：不出生活字幕，改出 away 状态帧。
    // 这不是「空」——苔友打开时看到的是「它不在家 · 大约几点回来」，页面永远不空。
    if (away && minute >= away.startMin && minute < away.endMin) {
      const edge: AwayEdge = minute === away.startMin ? 'depart' : 'during';
      out.push({
        id: `${iso}#${out.length}`,
        dayISO: iso,
        characterId,
        time: base + minute * 60 * 1000,
        expiresAt: base + minute * 60 * 1000 + CLIP_TTL,
        clip: 'away',
        caption: edge === 'depart' ? '它把两片叶子压低，走了出去' : '它不在家',
        place: '苔原之外',
        mood: 'flat',
        duration: 0,
        slot: out.length,
        away: true,
        awayEdge: edge,
        awayEndsAt: base + away.endMin * 60 * 1000,
      });
      prevId = '';
      continue;
    }
    // 串门：这一格的画面里多一个身影。不是「通知你有人来了」，
    // 是你翻生活流时忽然看见有两只 —— 画面本身把事说了。
    if (visit && minute === visit.atMin) {
      out.push({
        id: `${iso}#${out.length}`,
        dayISO: iso,
        characterId,
        time: base + minute * 60 * 1000,
        expiresAt: base + minute * 60 * 1000 + CLIP_TTL,
        clip: 'sun',
        caption: visit.captions[0],
        place: '晒苔石',
        mood: 'great',
        duration: 0,
        slot: out.length,
        visit: true,
        visitId: 'v_' + iso,
      });
      prevId = '';
      continue;
    }
    // 纪念日：插一条特殊帧。刻意不做弹窗、不做徽章、不写「恭喜」——
    // 它就是那天多出来的一格画面，跟别的生活流混在一起，不特殊对待。
    if (milestone && minute === MILESTONE_MIN) {
      out.push({
        id: `${iso}#${out.length}`,
        dayISO: iso,
        characterId,
        time: base + minute * 60 * 1000,
        expiresAt: base + minute * 60 * 1000 + CLIP_TTL,
        clip: 'leaf',
        caption: milestone.caption,
        place: '门前石缝',
        mood: 'great',
        duration: 0,
        slot: out.length,
        milestone: true,
        milestoneDays: milestone.days,
      });
      prevId = '';
      continue;
    }
    // 短途时长不都是 15 的整数倍（20/30/45…），endMin 未必落在格子点上，
    // 所以「刚回来」要判「这一格已经越过 endMin、上一格还没到」，不能直接 ===。
    const justBack = !!(away && minute >= away.endMin && (minute - CAPTION_EVERY) < away.endMin);
    const period = periodOfMinutes(minute);
    // v0.3（2.4）：相邻视频窗的「窗头帧」不重复同一段素材 —— 相邻两窗视频要肉眼可辨。
    // 窗头 = 每个窗的最后一格（8:15 / 10:15 / … / 21:15）。夜窗素材池只有 sleep，
    // 错不开时不强求：宁可重复素材，也不能丢帧。
    const isHead = (minute - DAY_START) % VIDEO_WIN === VIDEO_WIN - CAPTION_EVERY;
    let full = assetsForPeriod(period);
    if (isHead && prevHeadClip && full.length > 1) {
      const trimmed = full.filter(a => a.id !== prevHeadClip);
      if (trimmed.length) full = trimmed;
    }
    // 避免与上一条同素材；但时段池只有 1 个素材时（如 night 只有 sleep），
    // 宁可重复素材也不能丢帧——格子缺一刻，「15 分钟 1 条」的承诺就破了
    const pool = full.filter(a => a.id !== prevId);
    const usable = pool.length ? pool : full;

    const asset = pickFrom(rnd, usable, assetOf('drink'));
    prevId = asset.id;

    // 字幕/地点优先不重复；用完后复用，但由 pickSpread 排除最近 N 条，避免邻近撞句
    const freshCaptions = asset.captions.filter(c => !usedCaptions.has(c));
    const freshPlaces = asset.places.filter(p => !usedPlaces.has(p));
    const caption = pickSpread(rnd, freshCaptions, asset.captions, recentCaptions);
    const place = pickSpread(rnd, freshPlaces, asset.places, recentPlaces);
    usedCaptions.add(caption);
    usedPlaces.add(place);
    recentCaptions.push(caption); if (recentCaptions.length > RECENT_N) recentCaptions.shift();
    recentPlaces.push(place); if (recentPlaces.length > RECENT_N) recentPlaces.shift();

    const mood = asset.moods ? pickFrom(rnd, asset.moods, asset.baseMood) : asset.baseMood;
    if (isHead) prevHeadClip = asset.id;
    // v0.3（2.2）：云端当日字幕优先 —— dailyFeed 拉到就用云端的 caption/mood/place，
    // 没拉到（断网/未部署）则完全走本地排片，行为与现在一致（圣经 §5.3）。
    // away/串门/纪念/回程帧不覆盖：那些是「世界里发生的事」，云 feed 不含。
    const cf = FEEDS[iso] && FEEDS[iso][minute];
    const useCloud = !!(cf && cf.caption && !justBack);
    const time = base + minute * 60 * 1000;
    out.push({
      id: `${iso}#${out.length}`,
      dayISO: iso,
      characterId,
      time,
      expiresAt: time + CLIP_TTL,
      clip: asset.id,
      // 刚回来这一格：内容仍是当格的生活流，但标记成 return 边，
      // 由 data 层补上「带回的东西」——纪念品名在 story 里，排片引擎不该知道。
      caption: justBack ? '它回来了' : (useCloud ? (cf as FeedLine).caption : caption),
      place: justBack ? '门前石缝' : (useCloud ? (cf as FeedLine).place : place),
      mood: justBack ? 'good' : (useCloud ? (cf as FeedLine).mood : mood),
      awayEdge: justBack ? 'return' : undefined,
      duration: asset.durationSec,
      slot: out.length,
    });
  }

  return out;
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

/* ---------------- 视频窗（2 小时一格）：S01 首页的翻页单位 ---------------- */

/** 任意时刻 → 所属视频窗 {key, start, end} */
export function videoWindowOf(t: number): { key: string; start: number; end: number } {
  const iso = dayISO(t);
  const base = startOfDay(iso);
  const minOfDay = Math.floor((t - base) / 60000);
  const idx = Math.floor((minOfDay - DAY_START) / VIDEO_WIN);
  const startMin = DAY_START + idx * VIDEO_WIN;
  return {
    key: `${iso}#${idx}`,
    start: base + startMin * 60000,
    end: base + Math.min(startMin + VIDEO_WIN, DAY_END) * 60000,
  };
}

/** 今天下一个视频窗开始时刻（没有则 null）——「下一段 XX:XX」的锚点 */
export function nextWindowAt(now: number): number | null {
  const iso = dayISO(now);
  const base = startOfDay(iso);
  const minOfDay = (now - base) / 60000;
  if (minOfDay < DAY_START) return base + DAY_START * 60000;
  const k = Math.floor((minOfDay - DAY_START) / VIDEO_WIN) + 1;
  const startMin = DAY_START + k * VIDEO_WIN;
  if (startMin >= DAY_END) return null;
  return base + startMin * 60000;
}

/** 今天视频窗总数 / 还剩几个窗（按开始时刻 > now 计） */
export function windowsToday(now: number): { total: number; left: number; next: number | null } {
  const total = Math.ceil((DAY_END - DAY_START) / VIDEO_WIN); // 8 个
  const nx = nextWindowAt(now);
  if (nx === null) return { total, left: 0, next: null };
  const base = startOfDay(dayISO(now));
  const k = Math.round(((nx - base) / 60000 - DAY_START) / VIDEO_WIN);
  return { total, left: total - k, next: nx };
}

/**
 * 「此刻的生活流」。
 * 同时看今天与昨天：24 小时没过期的昨天片段依然有效，
 * 所以早上打开不会是一条都没有——这是体验上的必要兜底。
 * opts.bondDays：纪念日要按「共同生活天数」排帧，所以取帧时带上它（圣经 §3.5）。
 */
export function todayAt(now: number, characterId: string, lookbackDays = 1, opts?: { bondDays?: number }): Today {
  const today = dayISO(now);
  const allOfToday = planDay(today, characterId, opts);
  const visible: ScheduledClip[] = [];

  for (let back = 0; back <= lookbackDays; back++) {
    const iso = shiftDay(today, -back);
    for (const c of planDay(iso, characterId, opts)) {
      if (c.time <= now && c.expiresAt > now) visible.push(c);
    }
  }

  // 只对外暴露今天视角的 next / remaining
  const next = allOfToday.find(c => c.time > now);
  const remaining = allOfToday.filter(c => c.time > now).length;
  const win = windowsToday(now);

  return {
    visible: visible.sort((a, b) => b.time - a.time),
    next,
    remaining,
    total: allOfToday.length,
    nextWindowAt: win.next,
    windowsLeft: win.left,
    windowsTotal: win.total,
  };
}

/**
 * v0.2 废弃：短途改 20–90 分钟后，生活流不再整天消失，本函数不再被调用。
 * 保留导出仅为兼容旧调用点；新代码一律走 planDay 的 away 窗口标记。
 */
export function quietened(t: Today): Today {
  return {
    visible: [], next: undefined, remaining: 0, total: 0,
    nextWindowAt: null, windowsLeft: 0, windowsTotal: 8,
  };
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
  return `${assetOf(c.clip as ClipKey).shot} · ${moodText(c.mood)}`;
}

/** 由出现的时刻反推时段，UI 用它决定压什么色调的场 */
export const periodOfClip = (c: ScheduledClip): Period =>
  periodOfMinutes(new Date(c.time).getHours() * 60 + new Date(c.time).getMinutes());
