// 苔米 Timo · 排片引擎（小程序版）
// 移植自 timo-app/src/schedule.ts
//
// 两层时间结构（2026-10-17 按 sowii 规则重定）：
//   字幕帧：15 分钟一条、对齐整刻（:00/:15/:30/:45）——s01 字幕轨道 / s02 时间轴的数据
//   视频窗：2 小时一格（6:30–8:30、8:30–10:30 … 19:30–21:30）——s01 首页 swiper 翻页单位
// 即「15 分钟的是字幕，2 小时的是视频」，两者不打架；未来这些字幕数据全部由
// 生成管线（AI 文生图/视频同一 provider 通道）接管，本引擎只负责时间格子。
const lib = require('./library');
const { hashSeed, mulberry32, pickFrom, dayISO } = require('./model');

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

// 当天 seed 是否命中（抽一次就够，不消耗后续随机数）
function hit(iso, characterId, tag, odds) {
  return mulberry32(hashSeed(iso + '|' + characterId + '|' + tag))() <= odds;
}

// 字幕/地点抽取：优先没用过的；池子用完之后必须"拉开距离"再复用。
// 旧版兜底直接 random 全池，会出现 14:45 与 14:15 同一句的穿帮（2026-10-19 截图实测）。
// recent 是最近 N 条的滑动窗口 —— 先排除窗口内出现过的，实在没得选才退回全池。
function pickSpread(rnd, fresh, all, recent) {
  const near = fresh.filter((x) => recent.indexOf(x) < 0);
  const pool = near.length ? near
    : (fresh.length ? fresh : all.filter((x) => recent.indexOf(x) < 0));
  return pool.length ? pickFrom(rnd, pool, all[0]) : all[Math.floor(rnd() * all.length)];
}

// 短途窗口：由系统（seed）决定，苔友无从干预（圣经 §0.3：用户不是剧情角色）。
// 返回 {startMin, endMin, minutes} 或 null（今天不出门）。
// 额外约束：昨天出过门就歇一天——连着两天往外跑，不像它（性格「恋物、慢热」）。
function awayWindowOf(iso, characterId) {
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

// 四季：随真实日历（北半球）。圣经 §1.1 —— 季节不随机，随机只给天气，
// 否则连载的 prevDayTail / 物候连续性会被打断。
function seasonOf(t) {
  const m = (t == null ? new Date() : new Date(t)).getMonth() + 1;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

const SEASON_TEXT = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };

// 纪念日（圣经 §3.5）：只认 100 / 365，形式是「它做了什么」，不是成就。
const MILESTONES = {
  100: '它把这段时间捡回来的东西都摆了出来',
  365: '苔原上多了一小片它自己养起来的苔',
};
function milestoneOf(bondDays) {
  const n = Number(bondDays) || 0;
  if (!MILESTONES[n]) return null;
  return { days: n, caption: MILESTONES[n] };
}

// 串门（圣经 §3.4）：系统随机事件，不由苔友发起。产物是生活流里的 1–2 条 + 一张回放卡。
// 来访者不暴露主人身份：不给名字、不给头像、不给好友关系。
const VISIT_ODDS = 0.2;          // ≈ 平均 4–7 天一次
const VISIT_CAPTIONS = [
  '门口那团绿又滚过来了一个',
  '两只苔米并排坐在石头上',
  '它把捡到的叶子分了一半出去',
  '两个一起滚下了小坡',
  '它们蹭了蹭，然后各走各的',
];
function visitEventOf(iso, characterId) {
  if (!hit(iso, characterId, 'visit-v1', VISIT_ODDS)) return null;
  // 当天它有短途时不串门（它不在家）；昨天刚串过也不连着串
  if (awayWindowOf(iso, characterId)) return null;
  if (hit(shiftDay(iso, -1), characterId, 'visit-v1', VISIT_ODDS)) return null;
  const rnd = mulberry32(hashSeed(iso + '|' + characterId + '|visit-at'));
  // 落在下午（14:30–18:30）
  const startMin = 14 * 60 + 30;
  const span = Math.floor((18 * 60 + 30 - startMin) / CAPTION_EVERY);
  const atMin = startMin + Math.floor(rnd() * (span + 1)) * CAPTION_EVERY;
  const pool = VISIT_CAPTIONS;
  return {
    atMin,
    captions: [pool[Math.floor(rnd() * pool.length)]],
  };
}

// v0.2：planDay 现在会把三类"世界里发生的事"直接排进帧流 —— 短途、串门、纪念日。
// 它们不是通知、不是弹窗、不是设置项，就是那一天多出来的几格画面。
// opts.bondDays 命中 100/365 时插一条纪念帧（圣经 §3.5）。
function planDay(iso, characterId, opts) {
  const rnd = mulberry32(hashSeed(iso + '|' + characterId + '|timo-v2'));

  const base = startOfDay(iso);
  const away = awayWindowOf(iso, characterId);
  const visit = visitEventOf(iso, characterId);
  const milestone = milestoneOf(opts && opts.bondDays);
  // 纪念日落在傍晚收拾东西那会儿（16:30），跟"把东西摆好"的语义对得上
  const MILESTONE_MIN = 16 * 60 + 30;
  let prevId = '';
  let prevHeadClip = '';   // 上一个视频窗的窗头帧素材（相邻窗视频不同的约束用）
  const usedCaptions = {};
  const usedPlaces = {};
  // 最近 N 条字幕/地点：一天 61 帧远超文案池，必须复用；但复用要拉开距离，
  // 不能让同一句在半小时内重复（截图中 14:45 / 14:15 撞句即此故）。
  const RECENT_N = 8;
  const recentCaptions = [];
  const recentPlaces = [];
  const out = [];

  for (let minute = DAY_START; minute <= DAY_END; minute += CAPTION_EVERY) {
    // 短途窗口内：不出生活字幕，改出 away 状态帧。
    // 这不是"空"——苔友打开时看到的是"它不在家 · 大约几点回来"，页面永远不空。
    if (away && minute >= away.startMin && minute < away.endMin) {
      const edge = minute === away.startMin ? 'depart' : 'during';
      out.push({
        id: iso + '#' + out.length,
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
    // 串门：这一格的画面里多一个身影。不是"通知你有人来了"，
    // 是你翻生活流时忽然看见有两只 —— 画面本身把事说了。
    if (visit && minute === visit.atMin) {
      out.push({
        id: iso + '#' + out.length,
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
    // 纪念日：插一条特殊帧。刻意不做弹窗、不做徽章、不写"恭喜" ——
    // 它就是那天多出来的一格画面，跟别的生活流混在一起，不特殊对待。
    if (milestone && minute === MILESTONE_MIN) {
      out.push({
        id: iso + '#' + out.length,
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
    // 所以"刚回来"要判"这一格已经越过 endMin、上一格还没到"，不能直接 ===。
    const justBack = !!(away && minute >= away.endMin && (minute - CAPTION_EVERY) < away.endMin);
    const period = periodOfMinutes(minute);
    // v0.3（2.4）：相邻视频窗的「窗头帧」不重复同一段素材 —— 相邻两窗视频要肉眼可辨。
    // 窗头 = 每个窗的最后一格（8:15 / 10:15 / … / 21:15）。夜窗素材池只有 sleep，
    // 错不开时不强求：宁可重复素材，也不能丢帧。
    const isHead = (minute - DAY_START) % VIDEO_WIN === VIDEO_WIN - CAPTION_EVERY;
    let full = lib.assetsForPeriod(period);
    if (isHead && prevHeadClip && full.length > 1) {
      const trimmed = full.filter((a) => a.id !== prevHeadClip);
      if (trimmed.length) full = trimmed;
    }
    // 避免与上一条同素材；但时段池只有 1 个素材时（如 night 只有 sleep），
    // 宁可重复素材也不能丢帧——格子缺一刻，"15 分钟 1 条"的承诺就破了
    const pool = full.filter((a) => a.id !== prevId);
    const usable = pool.length ? pool : full;
    if (!usable.length) continue;

    const asset = pickFrom(rnd, usable, lib.assetOf('drink'));
    prevId = asset.id;

    // 字幕/地点优先不重复；用完后复用，但由 pickSpread 排除最近 N 条，避免邻近撞句
    const freshCaptions = asset.captions.filter((c) => !usedCaptions[c]);
    const freshPlaces = asset.places.filter((p) => !usedPlaces[p]);
    const caption = pickSpread(rnd, freshCaptions, asset.captions, recentCaptions);
    const place = pickSpread(rnd, freshPlaces, asset.places, recentPlaces);
    usedCaptions[caption] = true;
    usedPlaces[place] = true;
    recentCaptions.push(caption); if (recentCaptions.length > RECENT_N) recentCaptions.shift();
    recentPlaces.push(place); if (recentPlaces.length > RECENT_N) recentPlaces.shift();

    const mood = asset.moods ? pickFrom(rnd, asset.moods, asset.baseMood) : asset.baseMood;
    if (isHead) prevHeadClip = asset.id;
    // v0.3（2.2）：云端当日字幕优先 —— dailyFeed 拉到就用云端的 caption/mood/place，
    // 没拉到（断网/未部署）则完全走本地排片，行为与现在一致（圣经 §5.3）。
    // away/串门/纪念/回程帧不覆盖：那些是"世界里发生的事"，云 feed 不含。
    const cf = FEEDS[iso] && FEEDS[iso][minute];
    const useCloud = !!(cf && cf.caption && !justBack);
    const time = base + minute * 60 * 1000;
    out.push({
      id: iso + '#' + out.length,
      dayISO: iso,
      characterId,
      time,
      expiresAt: time + CLIP_TTL,
      clip: asset.id,
      // 刚回来这一格：内容仍是当格的生活流，但标记成 return 边，
      // 由 data.js 补上「带回的东西」——纪念品名在 story 里，排片引擎不该知道。
      caption: justBack ? '它回来了' : (useCloud ? cf.caption : caption),
      place: justBack ? '门前石缝' : (useCloud ? cf.place : place),
      mood: justBack ? 'good' : (useCloud ? cf.mood : mood),
      awayEdge: justBack ? 'return' : '',
      duration: asset.durationSec,
      slot: out.length,
    });
  }

  return out;
}

function startOfDay(iso) {
  const parts = iso.split('-').map(Number);
  return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 0, 0, 0, 0).getTime();
}

function shiftDay(iso, n) {
  return dayISO(startOfDay(iso) + n * 24 * 60 * 60 * 1000);
}

function periodOfMinutes(min) {
  if (min < 6 * 60) return 'night';
  if (min < 11 * 60) return 'dawn';
  if (min < 17 * 60) return 'day';
  if (min < 21 * 60) return 'dusk';
  return 'night';
}

// ---- 视频窗（2 小时一格）：s01 首页 swiper 的翻页单位 ----

// 任意时刻 → 所属视频窗 {key, start, end}
function videoWindowOf(t) {
  const iso = dayISO(t);
  const base = startOfDay(iso);
  const minOfDay = Math.floor((t - base) / 60000);
  const idx = Math.floor((minOfDay - DAY_START) / VIDEO_WIN);
  const startMin = DAY_START + idx * VIDEO_WIN;
  return {
    key: iso + '#' + idx,
    start: base + startMin * 60000,
    end: base + Math.min(startMin + VIDEO_WIN, DAY_END) * 60000,
  };
}

// 今天下一个视频窗开始时刻（没有则 null）——「下一段 XX:XX」的锚点
function nextWindowAt(now) {
  const iso = dayISO(now);
  const base = startOfDay(iso);
  const minOfDay = (now - base) / 60000;
  if (minOfDay < DAY_START) return base + DAY_START * 60000;
  const k = Math.floor((minOfDay - DAY_START) / VIDEO_WIN) + 1;
  const startMin = DAY_START + k * VIDEO_WIN;
  if (startMin >= DAY_END) return null;
  return base + startMin * 60000;
}

// 今天视频窗总数 / 还剩几个窗（按开始时刻 > now 计）
function windowsToday(now) {
  const total = Math.ceil((DAY_END - DAY_START) / VIDEO_WIN); // 8 个
  const nx = nextWindowAt(now);
  if (nx === null) return { total, left: 0, next: null };
  const base = startOfDay(dayISO(now));
  const k = Math.round(((nx - base) / 60000 - DAY_START) / VIDEO_WIN);
  return { total, left: total - k, next: nx };
}

// opts: { bondDays } —— 纪念日需要它，其余时候可不传
function todayAt(now, characterId, lookbackDays, opts) {
  now = now || Date.now();
  lookbackDays = lookbackDays == null ? 1 : lookbackDays;
  const today = dayISO(now);
  const allOfToday = planDay(today, characterId, opts);
  const visible = [];
  for (let back = 0; back <= lookbackDays; back++) {
    const iso = shiftDay(today, -back);
    planDay(iso, characterId, opts).forEach((c) => {
      if (c.time <= now && c.expiresAt > now) visible.push(c);
    });
  }
  const next = allOfToday.find((c) => c.time > now);
  const remaining = allOfToday.filter((c) => c.time > now).length;
  const win = windowsToday(now);
  return {
    visible: visible.sort((a, b) => b.time - a.time),
    next,
    remaining,
    total: allOfToday.length,
    // 窗级信息（首页/通知页「2 小时一帧」的话术用）
    nextWindowAt: win.next,
    windowsLeft: win.left,
    windowsTotal: win.total,
  };
}

// v0.2 废弃：短途改 20–90 分钟后，生活流不再整天消失，本函数不再被调用。
// 保留导出仅为兼容旧调用点；新代码一律走 planDay 的 away 窗口标记。
function quietened(t) {
  return { visible: [], next: undefined, remaining: 0, total: 0, nextWindowAt: null, windowsLeft: 0, windowsTotal: 8 };
}

function derivedMood(clips, fallback) {
  if (!clips || !clips.length) return fallback;
  const recent = clips.slice(0, 3);
  const tally = {};
  recent.forEach((c) => { tally[c.mood] = (tally[c.mood] || 0) + 1; });
  let best = fallback, bestN = 0;
  Object.keys(tally).forEach((k) => {
    if (tally[k] > bestN) { bestN = tally[k]; best = k; }
  });
  return best;
}

function nextHint(c) {
  return lib.assetOf(c.clip).shot + ' · ' + c.mood;
}

function periodOfClip(c) {
  const d = new Date(c.time);
  return periodOfMinutes(d.getHours() * 60 + d.getMinutes());
}

// v0.3（2.2）—— 云端当日字幕（dailyFeed 云函数产物）注入点（圣经 §5.3）：
// planDay 优先消费云端 feed；未拉到（断网/未部署）时行为与本地排片完全一致。
// 引擎仍负责时间格、away/串门/纪念帧与素材挑选 —— 云端只接管 caption/mood/place。
const FEEDS = {};   // iso -> { [minute]: {caption, mood, place} }
const MOODS_OK = ['great', 'good', 'flat', 'low'];

function installFeed(iso, lines) {
  const map = {};
  (Array.isArray(lines) ? lines : []).forEach((l) => {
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

function hasFeed(iso) { return !!FEEDS[iso]; }

module.exports = {
  CLIP_TTL,
  CAPTION_EVERY, VIDEO_WIN, DAY_START, DAY_END, AWAY_FROM, AWAY_TO,
  MILESTONES, SEASON_TEXT,
  planDay, startOfDay, shiftDay, todayAt, quietened, derivedMood,
  nextHint, periodOfClip, videoWindowOf, nextWindowAt, windowsToday,
  awayWindowOf, seasonOf, milestoneOf, visitEventOf,
  installFeed, hasFeed,
};
