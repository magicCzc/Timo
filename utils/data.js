// 苔米 Timo · 数据契约与单一数据源（小程序版）
// 移植自 timo-app/src/data.ts
// v2：DB 落盘到本地存储（config.FEATURES.persist 开关）。关掉即回到 v1 内存 mock 模式。
// v4：接入云开发后端（见 utils 下的 api 模块）。commit() 只标记 dirty，真正上云由 app.js
//     心跳节流完成 —— 写操作绝不因网络请求而变慢或失败。
const store = require('./store');
const story = require('./story');
const schedule = require('./schedule');
const model = require('./model');
const config = require('./config');
const api = require('./api');

const H = 3600 * 1000;
const NOW = Date.now();

// 本地存储键。DB.schemaVersion 同时充当「结构版本」：
// 版本不一致说明 DB 形状变了（本次改动新增/删字段），直接丢弃旧数据重新种子，避免半新半旧。
// v3：series 增加 unlockBy/unlockHint（本地解锁条件），皮肤不再只依赖内购。
// v4：接入云开发（runtime 增加 serverId/syncedAt/subQuota；user.id 在登录后换为 openid）。
// v5：单角色产品——删除第二角色「团团」，maxCharacters 降为 1。
const STORAGE_KEY = 'timo.db.v5';

const DB = {
  schemaVersion: 5,
  user: {
    id: 'u_1', nickname: '小满', avatarUrl: null,
    friendCode: 'T1M0-0421', createdAt: NOW - 24 * 36 * H, maxCharacters: 1,
    activated: false,
  },
  characters: [
    { id: 'c_1', userId: 'u_1', name: '苔米', series: '苔原系列', birthday: '2026-04-21', bondDays: 36, mood: 'great', energy: 72, moisture: 58, stepCount: 420 },
  ],
  activeCharacterId: 'c_1',
  fragments: [],
  mementos: [],
  interactions: [],
  pendingNotes: [],
  trips: [],
  visits: [
    {
      id: 'v_1', characterId: 'c_1', visitorId: 'u_2', visitorName: '团团', ownerName: '小柯', at: NOW - 3 * H,
      moments: [
        { caption: '一起滚下山坡', thumbUrl: null, time: NOW - 6.8 * H },
        { caption: '分享了一块苔饼', thumbUrl: null, time: NOW - 5.5 * H },
        { caption: '在门口互相蹭了蹭', thumbUrl: null, time: NOW - 3.2 * H },
      ],
    },
    {
      id: 'v_2', characterId: 'c_1', visitorId: 'c_x', visitorName: '阿苔', ownerName: '林子', at: NOW - 28 * H,
      moments: [{ caption: '远远打了个招呼', thumbUrl: null, time: NOW - 28 * H }],
    },
  ],
  friends: [
    { id: 'fr_1', userId: 'u_1', friendUserId: 'u_2', source: 'scan', status: 'accepted', createdAt: NOW - 24 * 20 * H },
    { id: 'fr_2', userId: 'u_1', friendUserId: 'u_3', source: 'code', status: 'accepted', createdAt: NOW - 24 * 9 * H },
    { id: 'fr_3', userId: 'u_1', friendUserId: 'u_4', source: 'random', status: 'accepted', createdAt: NOW - 24 * 3 * H },
  ],
  friendProfiles: {
    u_2: { name: '团团', owner: '小柯', series: '苔原系列' },
    u_3: { name: '阿苔', owner: '林子', series: '苔原系列' },
    u_4: { name: '青苔', owner: '阿May', series: '雨林系列' },
  },
  // unlockBy：本地解锁条件（当前只支持 keeps —— 记忆盒收藏条数）。
  //   null 表示默认拥有（苔原系列的皮肤在种子里就是 unlocked，所以不必再给条件）。
  //   price 仍保留：FEATURES.payments 打开时走真实支付，两条路互不冲突。
  series: [
    { id: 's_1', name: '苔原系列', unlockScenes: ['溪边', '苔石咖啡', '橡树根广场'], skins: ['sk_1', 'sk_2'], price: 149, unlockBy: null, unlockHint: '默认拥有' },
    { id: 's_2', name: '雨林系列', unlockScenes: ['虚拟雨林', '树冠层', '雾沼'], skins: ['sk_3', 'sk_4'], price: 169, unlockBy: { keeps: 3 }, unlockHint: '在记忆盒收藏 3 条片段即可解锁' },
    { id: 's_3', name: '雪原系列', unlockScenes: ['雪原', '冰湖'], skins: ['sk_5'], price: 169, unlockBy: { keeps: 6 }, unlockHint: '在记忆盒收藏 6 条片段即可解锁' },
  ],
  skins: [
    { id: 'sk_1', seriesId: 's_1', name: '原色苔米', thumbUrl: null, unlocked: true, equipped: true },
    { id: 'sk_2', seriesId: 's_1', name: '雨后的苔米', thumbUrl: null, unlocked: true, equipped: false },
    { id: 'sk_3', seriesId: 's_2', name: '雨林探险', thumbUrl: null, unlocked: false, equipped: false },
    { id: 'sk_4', seriesId: 's_2', name: '雾沼苔', thumbUrl: null, unlocked: false, equipped: false },
    { id: 'sk_5', seriesId: 's_3', name: '初雪', thumbUrl: null, unlocked: false, equipped: false },
  ],
  runtime: {
    feedState: 'ready',
    memTab: 'kept',
    lastUpdatedAt: NOW,
    settings: { place: true, mood: true },
    // v4：云同步状态。serverId = 登录后的 openid；syncedAt = 上次成功上云的时刻；
    // pendingSync = 有尚未上云的变更（持久化：进程被杀也不丢账）；
    // subQuota = 订阅消息剩余可发次数（授权时客户端累加，云端发送时扣减）。
    serverId: '',
    syncedAt: 0,
    pendingSync: false,
    subQuota: {},
  },
};

module.exports.DB = DB;

/**
 * 功能描述：把当前 DB 快照写入本地存储（v2 持久化的唯一出口）
 *
 * 参数说明：
 * - 无（直接读模块级 DB）
 *
 * 返回说明：
 * - 无。任何失败（存储不可用 / 超限 / 无 wx 环境）都静默吞掉，
 *   因为落盘失败不该影响主流程 —— 内存态仍然可用，只是下次打开会丢。
 */
function persist() {
  if (!config.FEATURES.persist) return;              // v1 演示模式：不落盘
  if (typeof wx === 'undefined' || !wx.setStorageSync) return;  // Node/测试环境无 wx
  try {
    wx.setStorageSync(STORAGE_KEY, DB);
  } catch (e) { /* 存储满或异常：忽略，内存态继续工作 */ }
}

// 还原时必须存在的一级键。缺任何一个都说明存档不是本结构（或结构漂移），
// 与其带着残缺 DB 跑，不如丢弃重种子——成本只是一次演示数据重置。
const REQUIRED_KEYS = [
  'user', 'characters', 'activeCharacterId', 'fragments', 'mementos',
  'interactions', 'pendingNotes', 'trips', 'visits', 'friends',
  'friendProfiles', 'series', 'skins', 'runtime',
];

/**
 * 功能描述：启动时尝试用本地存储覆盖内存 DB（结构版本 + 关键键一致才认）
 *
 * 参数说明：
 * - 无
 *
 * 返回说明：
 * - boolean：true = 成功还原；false = 无可用存档，调用方应走种子数据
 *
 * 使用示例：
 * >>> const ok = restore();
 * >>> if (!ok) persist();   // 首次启动：把种子数据落盘
 *
 * 重要说明（NOTE）：
 * - DB 是 const 对象，且被各页面通过 data.DB 引用捕获，
 *   因此必须「逐 key 覆盖」而不能整体重新赋值，否则页面会拿到旧引用。
 * - 只覆盖 raw 里存在的键：日后新增的字段若存档里没有，会保留代码里的默认值。
 */
function restore() {
  if (!config.FEATURES.persist) return false;
  if (typeof wx === 'undefined' || !wx.getStorageSync) return false;
  try {
    const raw = wx.getStorageSync(STORAGE_KEY);
    // 结构版本不符 / 关键键缺失 → 视为无存档，丢弃（避免新旧字段混用）
    if (!raw || typeof raw !== 'object') return false;
    if (raw.schemaVersion !== DB.schemaVersion) return false;
    if (!REQUIRED_KEYS.every((k) => k in raw)) return false;
    Object.keys(raw).forEach((k) => { DB[k] = raw[k]; });
    return true;
  } catch (e) {
    return false;
  }
}

/* ---------------- v4：云同步编排 ---------------- */

function commit() {
  store.bump();
  // 待同步标记持久化在 DB.runtime.pendingSync（不是内存变量）：
  // 「本地已落盘、尚未上云」时进程被杀，账不能丢，否则换机后这份变更永远追不上云端。
  DB.runtime.pendingSync = true;
  if (!store.isInitialized()) return;
  persist();                                        // v1：内部由开关短路；v2：真正落盘
}

/** 本次启动是否从本地存档还原（app.js 据此决定是否需要下拉云存档） */
let lastRestored = false;
const wasRestored = () => lastRestored;

/**
 * 功能描述：把当前 DB 快照上云（有待同步变更才发）
 *
 * 参数说明：无
 *
 * 返回说明：Promise<object> 云端响应；无变更时短路为 { ok:true, skipped:true }；
 *          未配置 cloud / 调用失败 → { ok:false, offline:true }，本地功能不受影响
 *
 * NOTE：待同步标记是 DB.runtime.pendingSync（持久化），不是内存变量 ——
 * 「本地已落盘、尚未上云」时进程被杀，账不能丢，否则换机后这份变更永远追不上云端。
 */
function syncNow() {
  if (!DB.runtime.pendingSync) return Promise.resolve({ ok: true, skipped: true });
  return api.syncSave(DB).then((r) => {
    if (r && r.ok) {
      DB.runtime.pendingSync = false;
      DB.runtime.syncedAt = Date.now();
      persist();                                   // 清零也要落盘：重启后不重推旧账
    }
    return r;
  });
}

/**
 * 功能描述：把云端身份落到本地 DB（认领/登录成功后调用）
 *
 * 参数说明：- user: object 云端 login 返回的 { openid, nickname, friendCode, createdAt }
 *
 * 返回说明：boolean 是否写入了 openid
 *
 * NOTE：不在这里 commit() —— 调用方紧接着可能还要 adoptCloudSave，
 * 统一由调用方收尾一次落盘，避免中间态被持久化。
 */
function applyServerUser(user) {
  if (!user || !user.openid) return false;
  DB.user.id = user.openid;                       // 此后好友/串门/云端存档都以 openid 为主键
  if (user.nickname) DB.user.nickname = user.nickname;
  if (user.friendCode) DB.user.friendCode = user.friendCode;
  if (user.createdAt) DB.user.createdAt = user.createdAt;
  DB.runtime.serverId = user.openid;
  return true;
}

/**
 * 功能描述：采用云端存档（本地无存档但云端有时调用，如换机/重装）
 *
 * 参数说明：- db: object 云端 syncLoad 返回的存档快照
 *
 * 返回说明：boolean 是否采用成功
 *
 * NOTE：与 restore() 同一套纪律 —— 逐 key 覆盖而不是整体赋值，
 * 页面通过 data.DB 捕获的引用不能失效；版本不符不采用。
 */
function adoptCloudSave(db) {
  if (!db || typeof db !== 'object') return false;
  if (db.schemaVersion !== DB.schemaVersion) return false;
  Object.keys(db).forEach((k) => { DB[k] = db[k]; });
  return true;
}

/**
 * 功能描述：订阅消息授权成功后累加本地配额（云端 syncSave 时取 max 合并，见 api 注释）
 *
 * 参数说明：- type: string 订阅类型（place_change / mood_cross / friend_visit）
 *           - n: number 累加次数，默认 1
 *
 * 返回说明：无
 */
function addSubQuota(type, n) {
  DB.runtime.subQuota = DB.runtime.subQuota || {};
  DB.runtime.subQuota[type] = (DB.runtime.subQuota[type] || 0) + (n || 1);
  commit();
}

const moodLabel = (m) => model.MOOD_TEXT[m];
function activeCharacter() {
  return DB.characters.find((c) => c.id === DB.activeCharacterId) || DB.characters[0];
}

// 纪念日要按"共同生活天数"排帧，所以每次取帧都得带上它（圣经 §3.5）
function feedOpts() {
  return { bondDays: activeCharacter().bondDays };
}

function liveFeed(now) {
  now = now || Date.now();
  // v0.2：不再因"出门"整天空。短途只是当天 20–90 分钟的一段 away 帧（圣经 §3.3），
  // 其余 55 条以上生活流照常在，苔友任何时候打开都看得到东西。
  return schedule.todayAt(now, DB.activeCharacterId, 1, feedOpts()).visible;
}

function pastFeed(now) {
  now = now || Date.now();
  const today = model.dayISO(now);
  const out = [];
  for (let back = 0; back <= 2; back++) {
    const iso = schedule.shiftDay(today, -back);
    schedule.planDay(iso, DB.activeCharacterId, feedOpts()).forEach((c) => { if (c.time <= now) out.push(c); });
  }
  return out.sort((a, b) => b.time - a.time);
}

// 帧流 → 视频窗分组（s01 首页 swiper 的翻页单位 = 2 小时一帧）。
// 输入帧须为倒序（liveFeed/pastFeed 已是）；返回窗倒序、窗内帧正序。
function groupWindows(frames) {
  const map = {};
  const keys = [];
  frames.slice().reverse().forEach((f) => {
    const w = schedule.videoWindowOf(f.time);
    if (!map[w.key]) { map[w.key] = { key: w.key, start: w.start, frames: [] }; keys.push(w.key); }
    map[w.key].frames.push(f);
  });
  return keys.map((k) => map[k]).sort((a, b) => b.start - a.start);
}

function liveWindows(now) {
  now = now || Date.now();
  return groupWindows(liveFeed(now));
}

function pastWindows(now) { return groupWindows(pastFeed(now)); }

function todayView(now) {
  now = now || Date.now();
  return schedule.todayAt(now, DB.activeCharacterId, 1, feedOpts());
}

/* ---------------- v0.2：短途（away）—— 系统随机，不由苔友发起 ----------------
   旧模型是「用户点故事卡 → startTrip → 整天消失 → 回来结算」，三处都不合规：
   ① 用户能指挥它出门（圣经 §0.3）；② 整天消失导致空页（零空态红线）；
   ③ 时长 1–2 天（圣经 §2.4 已改 2 小时）。
   新模型：排片引擎按 seed 决定当天有没有短途窗口，这里只负责把它翻译成
   「现在是否在窗口内 / 什么时候回来 / 带了什么回来」。 */

const AWAY_STORY_POOL = story.STORIES.map((s) => s.id);

function storyIdOf(iso) {
  const rnd = model.mulberry32(model.hashSeed(iso + '|story'));
  return AWAY_STORY_POOL[Math.floor(rnd() * AWAY_STORY_POOL.length)];
}

// 此刻是否正在短途（窗口内）。返回 null = 在家。
function awayNow(now) {
  now = now || Date.now();
  const iso = model.dayISO(now);
  const w = schedule.awayWindowOf(iso, DB.activeCharacterId);
  if (!w) return null;
  const base = schedule.startOfDay(iso);
  const startAt = base + w.startMin * 60000;
  const endAt = base + w.endMin * 60000;
  if (now < startAt || now >= endAt) return null;
  const tripId = 'tp_' + iso;
  const storyId = storyIdOf(iso);
  return {
    id: tripId, storyId, dayISO: iso,
    storyName: story.storyOf(storyId).name,
    startAt, endAt, minutes: w.minutes,
    souvenir: story.souvenirOf(tripId, storyId),
  };
}

// 把历史上（含今天）由引擎算出的短途补成 trip 记录，供 s22 档案册与纪念品使用。
// 纯函数式补写：同一天算出来永远一样，重复调用不会产生第二条。
function ensureTrips(days) {
  days = days == null ? 30 : days;
  const now = Date.now();
  const todayIso = model.dayISO(now);
  const have = {};
  DB.trips.forEach((t) => { if (t.dayISO) have[t.dayISO] = true; });
  let added = 0;
  for (let back = 0; back <= days; back++) {
    const iso = schedule.shiftDay(todayIso, -back);
    if (have[iso]) continue;
    const w = schedule.awayWindowOf(iso, DB.activeCharacterId);
    if (!w) continue;
    const base = schedule.startOfDay(iso);
    const startedAt = base + w.startMin * 60000;
    if (startedAt > now) continue;                 // 还没出发
    const endAt = base + w.endMin * 60000;
    const id = 'tp_' + iso;
    const storyId = storyIdOf(iso);
    DB.trips.push({
      id, storyId, characterId: DB.activeCharacterId, dayISO: iso,
      startedAt, returnAt: endAt,
      state: now >= endAt ? 'back' : 'out',
      souvenir: story.souvenirOf(id, storyId),
      claimed: false,
    });
    added += 1;
  }
  if (added) { DB.trips.sort((a, b) => b.startedAt - a.startedAt); commit(); }
  return DB.trips;
}

// 把到点的短途标记为"已回来"。纪念品在 ensureTrips 时就已生成，
// 这里只翻状态 —— 不再写「它说…」类互动记录（v0.2：它不回应）。
function settleTrips() {
  const now = Date.now();
  const back = [];
  DB.trips.forEach((t) => {
    if (t.state === 'out' && now >= t.returnAt) { t.state = 'back'; back.push(t); }
  });
  if (back.length) commit();
  return back;
}

// 已完成的短途（档案册数据源）：只显示已经回来的
function awayTrips() {
  const now = Date.now();
  return trips().filter((t) => t.state === 'back' || now >= t.returnAt);
}

// 纪念品：短途带回来的东西
function souvenirs() {
  return awayTrips()
    .filter((t) => t.souvenir)
    .map((t) => ({ name: t.souvenir, at: t.returnAt, storyId: t.storyId }));
}

// 当天的纪念日（100 / 365）。圣经 §3.5：写"它做了什么"，不写"你坚持了多久"。
function milestoneToday(now) {
  now = now || Date.now();
  const c = activeCharacter();
  return schedule.milestoneOf(c.bondDays);
}

/* ---------------- v0.2：串门 —— 系统随机事件，来访者匿名 ----------------
   旧数据 DB.visits 带 visitorName / ownerName / visitorId，是好友体系的产物，
   随好友体系一并冻结（圣经 §8.3）。以下三个函数一律由排片引擎按日期重算，
   不读旧的 visits 表 —— 串门事件对同一天永远算出同一结果，也不需要"存"。 */

function visitOfDay(iso) {
  const ev = schedule.visitEventOf(iso, DB.activeCharacterId);
  if (!ev) return null;
  const at = schedule.startOfDay(iso) + ev.atMin * 60000;
  return {
    id: 'v_' + iso,
    dayISO: iso,
    at,
    captions: ev.captions,
    // 来访者不暴露主人身份：不给名字、不给头像、不给好友关系
    title: '有苔米来过',
  };
}

// 今天有没有串门（未到点的不计）
function visitToday(now) {
  now = now || Date.now();
  const v = visitOfDay(model.dayISO(now));
  return v && v.at <= now ? v : null;
}

// 最近一次串门（今天没有就往前找），供 s09 回放用
function latestVisit(now) {
  now = now || Date.now();
  const list = visits(60, now);
  return list.length ? list[0] : null;
}

// 历史串门列表（倒序），供记忆盒「串门」tab 用
function visits(days, now) {
  days = days == null ? 30 : days;
  now = now || Date.now();
  const todayIso = model.dayISO(now);
  const out = [];
  for (let back = 0; back <= days; back++) {
    const iso = schedule.shiftDay(todayIso, -back);
    const v = visitOfDay(iso);
    if (v && v.at <= now) out.push(v);
  }
  return out;
}

function currentMood(now) {
  now = now || Date.now();
  const c = activeCharacter();
  return schedule.derivedMood(liveFeed(now), c.mood);
}

function coFragments() {
  return DB.fragments
    .filter((f) => f.characterId === DB.activeCharacterId && f.coCreated && f.expiresAt > Date.now())
    .sort((a, b) => b.time - a.time);
}

function interactions() {
  return DB.interactions
    .filter((i) => i.characterId === DB.activeCharacterId)
    .sort((a, b) => b.at - a.at);
}

function addInteraction(input) {
  const full = Object.assign({}, input, {
    id: 'it_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    at: input.at || Date.now(),
    characterId: DB.activeCharacterId,
  });
  DB.interactions.unshift(full);
  commit();
  return full;
}

function trips() {
  return DB.trips
    .filter((t) => t.characterId === DB.activeCharacterId)
    .sort((a, b) => b.startedAt - a.startedAt);
}

// 此刻正在进行的短途（无则 null）。语义已变：不再是"用户开启的行程"，
// 而是排片引擎算出来的窗口（ensureTrips 已把它落成 trip 记录）。
const activeTrip = () => {
  const a = awayNow();
  if (!a) return null;
  return DB.trips.find((t) => t.id === a.id) || null;
};

/**
 * 功能描述：当前角色在记忆盒里的收藏条数（皮肤/系列的本地解锁进度来源）
 *
 * 参数说明：
 * - 无
 *
 * 返回说明：
 * - number：已收藏条数。示例：3
 *
 * 使用示例：
 * >>> data.keptCount();
 * 3
 *
 * NOTE：只统计当前激活角色的收藏，与记忆盒页显示的条数保持一致。
 */
function keptCount() {
  return keeps().length;
}

/**
 * 功能描述：查询某个潮玩系列的解锁状态与进度（供 s05 / s16 复用）
 *
 * 参数说明：
 * - seriesId: string 系列 id，示例：'s_2'
 *
 * 返回说明：
 * - Object|null：
 *   { owned:boolean, need:number, have:number, left:number, ok:boolean, hint:string }
 *   owned=true 表示该系列皮肤已全部解锁；ok=true 表示本地条件已达成、可解锁
 * - null：seriesId 不存在
 *
 * 使用示例：
 * >>> data.seriesReq('s_2');
 * { owned:false, need:3, have:1, left:2, ok:false, hint:'在记忆盒收藏 3 条片段即可解锁' }
 *
 * 异常情况：无（未知 id 返回 null，调用方需判空）
 */
function seriesReq(seriesId) {
  const s = DB.series.find((x) => x.id === seriesId);
  if (!s) return null;
  // 已拥有：所有皮肤都 unlocked
  const owned = s.skins.every((id) => {
    const sk = DB.skins.find((x) => x.id === id);
    return !!(sk && sk.unlocked);
  });
  const have = keptCount();
  if (owned) return { owned: true, need: 0, have, left: 0, ok: true, hint: '已拥有' };
  // unlockBy 为空且未拥有 → 无本地条件（只能走支付），need=0 且 ok=false
  const need = (s.unlockBy && s.unlockBy.keeps) || 0;
  const left = Math.max(0, need - have);
  return { owned: false, need, have, left, ok: need > 0 && have >= need, hint: s.unlockHint || '' };
}

/**
 * 功能描述：用本地进度解锁某个潮玩系列（把该系列全部皮肤置为已解锁）
 *
 * 参数说明：
 * - seriesId: string 系列 id，示例：'s_3'
 *
 * 返回说明：
 * - boolean：true 解锁成功；false 条件未达成 / 已拥有 / id 不存在
 *
 * 使用示例：
 * >>> if (data.unlockSeries('s_2')) wx.showToast({ title: '已解锁' });
 *
 * 异常情况：
 * - 条件未达成：返回 false，调用方应给出还差多少的提示（seriesReq().hint）
 */
function unlockSeries(seriesId) {
  const s = DB.series.find((x) => x.id === seriesId);
  if (!s) return false;
  const req = seriesReq(seriesId);
  if (!req.ok || req.owned) return false;
  s.skins.forEach((sid) => {
    const sk = DB.skins.find((x) => x.id === sid);
    if (sk) sk.unlocked = true;
  });
  commit();
  return true;
}

function stickNote(text) {
  // id 必须带随机后缀：只用 Date.now() 时，同一毫秒的两条纸条会碰撞，
  // 回信结算按 noteId 匹配，会把两条一起回（与 App 端同规则）。
  const n = { id: 'pn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), text, at: Date.now() };
  DB.pendingNotes.push(n);
  commit();
  return n;
}

function pendingNotes() { return DB.pendingNotes.slice(); }

/**
 * 功能描述：找出「已经有后续生活帧、可以回」的纸条（v4：回信改由服务端/调用方生成）
 *
 * 参数说明：- now: number 当前时刻，默认 Date.now()
 *
 * 返回说明：Array<{note, clip, time}> —— note 是待回纸条，clip/time 是它之后
 *          最近的一段已发生生活片段（回信的依据）。没有可回的纸条返回空数组。
 *
 * NOTE：拆成 dueNotes（纯查询）+ applyNoteReplies（纯写入）两步，
 * 是为了让「回信文案从哪来」变成可替换的：云端 noteReply 在线时用服务端生成，
 * 离线时调用方用本地同源文案，data 层不关心来源。
 */
function dueNotes(now) {
  now = now || Date.now();
  if (!DB.pendingNotes.length) return [];
  const feed = liveFeed(now);
  const out = [];
  DB.pendingNotes.forEach((n) => {
    const after = feed.filter((f) => f.time > n.at).sort((a, b) => a.time - b.time)[0];
    if (after) out.push({ note: n, clip: after.clip, time: after.time });
  });
  return out;
}

/**
 * 功能描述：把回信落库（写互动记录 + 清掉对应待回纸条）
 *
 * 参数说明：- items: Array<{noteId, replyText, clip, time}> 回信结果；
 *                  replyText 为空格的项会被跳过（云端失败时调用方应补齐本地文案再传）
 *
 * 返回说明：number 真正落库的回信条数
 */
function applyNoteReplies(items) {
  if (!items || !items.length) return 0;
  const byId = {};
  items.forEach((it) => { if (it && it.noteId && it.replyText) byId[it.noteId] = it; });
  let settled = 0;
  const rest = [];
  DB.pendingNotes.forEach((n) => {
    const it = byId[n.id];
    if (!it) { rest.push(n); return; }
    addInteraction({
      kind: 'note', mineText: n.text,
      replyText: it.replyText, replyClip: it.clip, at: it.time || Date.now(),
    });
    settled += 1;
  });
  DB.pendingNotes = rest;
  if (settled) commit();
  return settled;
}

function keeps(now) {
  now = now || Date.now();
  return DB.mementos
    .filter((m) => m.characterId === DB.activeCharacterId)
    .sort((a, b) => b.time - a.time);
}

const isKept = (sourceId) => DB.mementos.some((m) => m.sourceId === sourceId);

function toggleKeep(src) {
  const cid = DB.activeCharacterId;
  const i = DB.mementos.findIndex((m) => m.sourceId === src.id);
  if (i >= 0) {
    DB.mementos.splice(i, 1);
  } else {
    DB.mementos.push({
      id: 'mm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      characterId: cid, createdAt: Date.now(),
      sourceId: src.id,
      source: ('coCreated' in src && src.coCreated) ? 'cocreate' : 'live',
      time: src.time, caption: src.caption, place: src.place, mood: src.mood,
      clip: src.clip, thumbUrl: ('thumbUrl' in src) ? src.thumbUrl : null,
    });
  }
  commit();
}

function cellsOf(kind) {
  if (kind === 'kept') {
    return DB.mementos
      .filter((m) => m.characterId === DB.activeCharacterId)
      .map((m) => ({
        id: m.sourceId, source: m.source, caption: m.caption, place: m.place,
        time: m.time, mood: m.mood, clip: m.clip, thumbUrl: m.thumbUrl,
      }))
      .sort((a, b) => b.time - a.time);
  }
  return coFragments().map((f) => ({
    id: f.id, source: 'cocreate', caption: f.caption, place: f.place,
    time: f.time, mood: f.mood, clip: f.clip, thumbUrl: f.thumbUrl,
    videoUrl: f.videoUrl || null, making: !!f.making, jobId: f.jobId || null,
  }));
}

function removeKeep(sourceId) {
  const i = DB.mementos.findIndex((m) => m.sourceId === sourceId);
  if (i >= 0) { DB.mementos.splice(i, 1); commit(); }
}

function addMemento(m) {
  const full = Object.assign({}, m, { id: 'mm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), createdAt: Date.now() });
  DB.mementos.push(full);
  commit();
  return full;
}

function createCoFragment(caption, place, photoUri, extra) {
  const x = extra || {};
  const id = x.id || ('co_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
  const now = Date.now();
  DB.fragments.push({
    id, characterId: DB.activeCharacterId, time: now, duration: 6,
    caption, place, mood: 'great', thumbUrl: photoUri || null,
    videoUrl: x.videoUrl || null,
    jobId: x.jobId || null,
    making: !!x.making,          // 生成中：卡片先占位，轮询 done 后 patch 换真图
    expiresAt: now + 24 * H, coCreated: true,
  });
  // 同时写一笔「往来」：记录页读的是 interactions，不写这一笔的话
  // 点「去记录里看看」进去会是一片空白（共创结果只躺在记忆盒的「共创」tab 里）。
  addInteraction({
    kind: 'cocreate', mineText: caption, mineUri: photoUri || '',
    replyText: x.making ? '它正在走进这张照片…' : '苔米把它收进记忆盒了，随时可以回去看',
  });
  commit();
  return id;
}

// 共创生成任务完成后的原位更新：换真合成图/视频，摘掉「制作中」
function patchCoFragment(id, patch) {
  const f = DB.fragments.find((it) => it.id === id);
  if (!f) return null;
  Object.assign(f, patch || {});
  commit();
  return f;
}

// 云端共创成品库兜底 merge：换机 / 重装时从 co_fragments 补回本地缺失的成品，
// 绝不覆盖本地已有（saves 同步优先）。兜住「生成完成 → app 强杀未 flushSync」的丢场景。
function mergeCoFragments(list) {
  if (!list || !list.length) return 0;
  let added = 0;
  list.forEach((f) => {
    if (!f || !f.id || !f.thumbUrl || f.making) return;
    if (DB.fragments.some((x) => x.id === f.id)) return;   // 本地已有，不覆盖
    DB.fragments.push({
      id: f.id,
      characterId: f.characterId || DB.activeCharacterId,
      time: f.time || Date.now(),
      caption: f.caption || '',
      place: f.place || '你的相册',
      mood: f.mood || 'great',
      clip: f.clip || 'leaf',
      thumbUrl: f.thumbUrl,
      videoUrl: f.videoUrl || null,
      jobId: f.jobId || null,
      making: false,
      expiresAt: f.expiresAt || (Date.now() + 24 * H),
      coCreated: true,
    });
    added += 1;
  });
  if (added) commit();
  return added;
}

/**
 * 功能描述：写入一条来访记录（串门结果落地）
 *
 * 参数说明：- v: object { id, visitorId, visitorName, ownerName, at?, moments? }
 *                  visitorId 兼容 visitorOpenid（云端字段名）
 *
 * 返回说明：object 落库的 visit
 */
function addVisit(v) {
  const now = Date.now();
  const full = {
    id: v.id || ('v_' + now + '_' + Math.random().toString(36).slice(2, 6)),
    characterId: DB.activeCharacterId,
    visitorId: v.visitorId || v.visitorOpenid || '',
    visitorName: v.visitorName || '朋友',
    ownerName: v.ownerName || DB.user.nickname,
    at: v.at || now,
    moments: (v.moments && v.moments.length)
      ? v.moments
      : [
        { caption: '一起在溪边喝了口水', thumbUrl: null, time: now },
        { caption: '互相蹭了蹭', thumbUrl: null, time: now },
      ],
  };
  DB.visits.unshift(full);
  commit();
  return full;
}

/**
 * 功能描述：把云端返回的好友写入本地（按好友码添加的真实用户）
 *
 * 参数说明：- f: object { friendOpenid, name, owner, series }
 *
 * 返回说明：boolean false = 参数缺失或已是好友（不重复添加）
 */
function addCloudFriend(f) {
  if (!f || !f.friendOpenid) return false;
  if (DB.friends.some((x) => x.friendUserId === f.friendOpenid)) return false;
  DB.friends.push({
    id: 'fr_' + Date.now(), userId: DB.user.id, friendUserId: f.friendOpenid,
    source: 'code', status: 'accepted', createdAt: Date.now(),
  });
  DB.friendProfiles[f.friendOpenid] = {
    name: f.name || '苔米', owner: f.owner || '一位苔友', series: f.series || '苔原系列',
  };
  commit();
  return true;
}

// 按自然日分组（记忆盒 / 互动记录复用）
function groupByDay(items) {
  const days = [];
  items.forEach((it) => {
    const key = model.dayISO(it.time);
    const d = new Date(it.time);
    const label = (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
    const last = days[days.length - 1];
    if (last && last.key === key) last.items.push(it);
    else days.push({ key, label, items: [it] });
  });
  return days;
}

/**
 * 功能描述：启动入口。优先还原本地存档，无存档则用种子数据并立即落盘
 *
 * 参数说明：
 * - 无
 *
 * 返回说明：
 * - 无（副作用：DB 就绪 + 广播一次 bump，让页面 onShow 读到最新态）
 *
 * 使用示例：
 * >>> data.initData();   // App.onLaunch 调用
 *
 * 异常情况：
 * - 存档损坏 / 版本不符：restore() 返回 false，回落到内存种子数据，不抛错
 */
function initData() {
  const restored = restore();
  lastRestored = restored;
  store.markInitialized();      // 先标记，后续 commit 才会真的落盘
  if (!restored) persist();     // 首次启动：把种子数据写下去，下次才能还原
  ensureTrips();                // v0.2：把引擎算出的短途补成 trip（档案册/纪念品的种子）
  store.bump();
}

module.exports = Object.assign(module.exports, {
  commit, moodLabel, activeCharacter,
  liveFeed, pastFeed, liveWindows, pastWindows, todayView, currentMood,
  coFragments, interactions, addInteraction, patchCoFragment, mergeCoFragments,
  trips, activeTrip, awayNow, awayTrips, ensureTrips, settleTrips, souvenirs,
  milestoneToday, visitToday, visitOfDay, latestVisit, visits, seasonOf: schedule.seasonOf,
  keptCount, seriesReq, unlockSeries,
  stickNote, pendingNotes, dueNotes, applyNoteReplies,
  keeps, isKept, toggleKeep, cellsOf, removeKeep, addMemento,
  createCoFragment, groupByDay, initData,
  addVisit, addCloudFriend,
  applyServerUser, adoptCloudSave, syncNow, wasRestored, addSubQuota,
  CLIP_TTL: schedule.CLIP_TTL,
});
