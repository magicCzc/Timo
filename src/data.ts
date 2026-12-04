// 苔米 Timo · 数据契约与单一数据源
//
// 模型（v2，对应「AI 观察型短片」定位）：
//   · 生活片段不再写死在代码里，由 src/schedule.ts 按日期种子现场计算；
//     同一天同一份，换一天全换，到点才出现，24 小时后离开。
//   · DB.fragments 只存用户自己造的东西（共创），不存生活流。
//   · DB.mementos 是「留下来的瞬间」——存的是快照而非引用，
//     所以片段过期之后，记忆依然在。这是产品上必须正确的行为。
//
// 单一数据源纪律：所有写操作必须走 commit()，
// commit 内部 = bump（通知所有屏重渲染）+ persist（落设备）+ 标记待上云。
// 任何地方都不要再手写 force/setState 刷新。
import { loadState, persist as persistStorage, clearState } from './storage';
import { storyOf, souvenirOf } from './story';
import { bump } from './store';
import { warmCloudFeed } from './cloudFeed';
import {
  CLIP_TTL, derivedMood, planDay, shiftDay, startOfDay, todayAt,
  awayWindowOf, milestoneOf, seasonOf, videoWindowOf, visitEventOf, SEASON_TEXT,
  type FrameClip, type ScheduledClip, type Today,
} from './schedule';
import {
  band, clockTime, dayISO, relTime, mulberry32, hashSeed,
  type ClipKey, type Mood, type Period, MOOD_TEXT,
} from './model';
import * as api from './api';

export type { ClipKey, Mood, Period, ScheduledClip, Today, FrameClip };
export { CLIP_TTL, band, clockTime, dayISO, relTime, seasonOf, SEASON_TEXT };
export { planDay, todayAt, startOfDay, derivedMood };

/* ---------------- 类型 ---------------- */

export interface User {
  id: string; nickname: string; avatarUrl: string | null;
  friendCode: string; createdAt: number; maxCharacters: number;
  activated: boolean;
}

export interface Character {
  id: string; userId: string; name: string; series: string;
  birthday: string; bondDays: number;
  /** 基线心情。实际展示用派生心情（见 derivedMood），这个只作兜底 */
  mood: Mood; energy: number; moisture: number; stepCount: number;
}

/** 用户制造的内容（共创）。生活片段不走这里 */
export interface Fragment {
  id: string; characterId: string; time: number; duration: number;
  caption: string; place: string; mood: Mood;
  thumbUrl: string | null; videoUrl: string | null; expiresAt: number;
  coCreated: boolean; clip?: ClipKey;
}

/** 记忆：所有来源（生活片段 / 共创 / 串门）统一存快照 */
export interface Memento {
  id: string; characterId: string; createdAt: number;
  /** 来源片段 id。生活片段形如 2026-10-12#3 */
  sourceId: string; source: 'live' | 'cocreate' | 'visit';
  time: number; caption: string; place: string; mood: Mood;
  clip?: FrameClip; thumbUrl?: string | null;
}

/** 一次互动 = 你做了什么 + 苔米怎么回应。sowii 的「全部记录」就是这个成对结构 */
export interface Interaction {
  id: string;
  characterId: string;
  at: number;
  kind: 'photo' | 'note' | 'visit';
  mineText: string;
  mineUri?: string | null;
  replyText: string;
  replyClip?: FrameClip;
  /** 相机召唤的出镜构图：角色在照片里的相对位置与大小。展示时实时叠加，不做像素合成 */
  stage?: { x: number; y: number; scale: number };
}

/** 贴给苔米的纸条。它在"下一段生活"发生时才回——不是话术，是排片引擎里真实的时间点 */
export interface PendingNote {
  id: string;
  text: string;
  at: number;
}

/** 一趟短途：由排片引擎按 seed 决定（20–90 分钟，圣经 §3.3），不是用户开启的行程 */
export interface StoryTrip {
  id: string;
  storyId: string;
  characterId: string;
  /** 哪一天出的门（引擎按日补档的幂等键） */
  dayISO?: string;
  startedAt: number;
  returnAt: number;
  state: 'out' | 'back';
  /** 回来的纪念品，领取前为 null */
  souvenir: string | null;
  claimed: boolean;
}

export interface Moment { caption: string; thumbUrl: string | null; time: number; }
export interface Visit {
  id: string; characterId: string; visitorId: string;
  visitorName: string; ownerName: string; at: number; moments: Moment[];
}
export interface Friend {
  id: string; userId: string; friendUserId: string;
  source: 'scan' | 'code' | 'random'; status: string; createdAt: number;
}
export interface Series {
  id: string;
  name: string;
  unlockScenes: string[];
  skins: string[];
  /** 价格（分）。FEATURES.payments 打开时走真实支付 */
  price: number;
  /** v4（与小程序端对齐）：本地解锁条件。null = 默认拥有 / 只能支付 */
  unlockBy: { keeps: number } | null;
  /** v4：本地解锁条件的中文提示（「在记忆盒收藏 3 条片段即可解锁」） */
  unlockHint: string;
}
export interface Skin { id: string; seriesId: string; name: string; thumbUrl: string | null; unlocked: boolean; equipped: boolean; }

/* ---------------- 持久化结构 ---------------- */

/** 存储格式版本。模型一旦变了就 +1，见 initData 的迁移分支。
 *  v4：接入云开发（对齐小程序端 v4）：series 增加本地解锁条件、
 *  runtime 增加 serverId/syncedAt/subQuota，user.id 登录后换 openid。
 *  v5（对齐小程序端 v5）：单角色产品——删除第二角色「团团」，maxCharacters 降为 1。 */
export const SCHEMA_VERSION = 5;

export interface Runtime {
  feedState: 'ready' | 'loading' | 'offline' | 'error';
  memTab: 'kept' | 'cocreate' | 'visit';
  lastUpdatedAt: number;
  settings: { place: boolean; mood: boolean; visit: boolean; idle: boolean };
  /** 已经通知过的片段 id（幂等，避免同一段反复提醒），只留最近 30 条 */
  notifiedClipIds?: string[];
  /** 当日即时通知配额：跨天重置 */
  pushSentOn?: string;
  pushCountToday?: number;
  /** 随机串门当日配额：跨天重置（与通知配额同理，换天必须归零） */
  visitSentOn?: string;
  visitCountToday?: number;
  /** v4：云同步状态。serverId = 登录后的 openid；syncedAt = 上次成功上云时刻；
   *  pendingSync = 有尚未上云的变更（持久化：进程被杀也不丢账） */
  serverId?: string;
  syncedAt?: number;
  pendingSync?: boolean;
  /** v4：订阅消息剩余可发次数（App 端为本地通知记账，字段形状与云端一致） */
  subQuota?: Record<string, number>;
}

export interface DBShape {
  schemaVersion: number;
  user: User;
  characters: Character[];
  activeCharacterId: string;
  fragments: Fragment[];
  mementos: Memento[];
  interactions: Interaction[];
  pendingNotes: PendingNote[];
  trips: StoryTrip[];
  visits: Visit[];
  friends: Friend[];
  friendProfiles: Record<string, { name: string; owner: string; series: string }>;
  series: Series[];
  skins: Skin[];
  runtime: Runtime;
}

const NOW = Date.now();
const H = 3600 * 1000;

export const DB: DBShape = {
  schemaVersion: SCHEMA_VERSION,
  user: {
    id: 'u_1', nickname: '小满', avatarUrl: null,
    friendCode: 'T1M0-0421', createdAt: NOW - 24 * 36 * H, maxCharacters: 1,
    activated: false,
  },
  // v5：单角色产品——DB 只有苔米一只（圣经 §8.3 冻结多角色）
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
      id: 'v_1', characterId: 'c_1', visitorId: 'c_2', visitorName: '团团', ownerName: '小满', at: NOW - 3 * H,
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
    settings: { place: true, mood: true, visit: true, idle: false },
    serverId: '',
    syncedAt: 0,
    pendingSync: false,
    subQuota: {},
  },
};

/* ---------------- 写入门面 ---------------- */

let initialized = false;
let lastRestored = false;

/** 所有变更的唯一出口：先广播给 UI，再落盘，并标记待上云。
 *  pendingSync 持久化在 DB.runtime 里（不只在内存）——否则「本地已落盘、
 *  尚未上云」时进程被杀，这份变更将永远追不上云端，换机即丢。 */
export function commit(): void {
  bump();
  DB.runtime.pendingSync = true;
  if (!initialized) return; // 加载完成前不要拿默认种子覆盖已存数据
  persistStorage(() => DB);
}

/* ---------------- v4：云同步编排（与 timo-mp/utils/data.js 同构） ---------------- */

/** 本次启动是否从本地存档还原 */
export const wasRestored = () => lastRestored;

/** 把云端身份落到本地 DB（登录成功后调用；不 commit，由调用方收尾） */
export function applyServerUser(user: { openid: string; nickname?: string; friendCode?: string; createdAt?: number }): boolean {
  if (!user || !user.openid) return false;
  DB.user.id = user.openid; // 此后好友/串门/云端存档都以 openid 为主键
  if (user.nickname) DB.user.nickname = user.nickname;
  if (user.friendCode) DB.user.friendCode = user.friendCode;
  if (user.createdAt) DB.user.createdAt = user.createdAt;
  DB.runtime.serverId = user.openid;
  return true;
}

/** 采用云端存档（本地无存档但云端有时调用，如换机/重装）。版本不符不采用 */
export function adoptCloudSave(db: Partial<DBShape> | null): boolean {
  if (!db || typeof db !== 'object') return false;
  if (db.schemaVersion !== SCHEMA_VERSION) return false;
  (Object.keys(db) as (keyof DBShape)[]).forEach(k => {
    (DB as unknown as Record<string, unknown>)[k] = (db as unknown as Record<string, unknown>)[k];
  });
  return true;
}

/** 把当前 DB 快照上云（有待同步变更才发）。未配置/失败 → offline，本地功能不受影响 */
export async function syncNow(): Promise<{ ok: boolean; offline?: boolean; skipped?: boolean }> {
  if (!DB.runtime.pendingSync) return { ok: true, skipped: true };
  const r = await api.syncSave(DB, SCHEMA_VERSION);
  if (r && r.ok) {
    DB.runtime.pendingSync = false;
    DB.runtime.syncedAt = Date.now();
    persistStorage(() => DB); // 清零也要落盘：重启后不会把旧账重推一遍
  }
  return r;
}

/** 订阅配额累加（App 端本地通知同样按次记账，字段与云端一致） */
export function addSubQuota(type: string, n = 1): void {
  DB.runtime.subQuota = DB.runtime.subQuota || {};
  DB.runtime.subQuota[type] = (DB.runtime.subQuota[type] || 0) + n;
  commit();
}

/* ---------------- 派生读取 ---------------- */

export const moodLabel = (m: Mood) => MOOD_TEXT[m];
export const activeCharacter = (): Character =>
  DB.characters.find(c => c.id === DB.activeCharacterId) || DB.characters[0];

// 纪念日要按「共同生活天数」排帧，所以每次取帧都得带上它（圣经 §3.5）
function feedOpts(): { bondDays: number } {
  return { bondDays: activeCharacter().bondDays };
}

/** 此刻的生活流：已经发生、还没过期，最新的在前。
 *  v0.2：不再因「出门」整天空。短途只是当天 20–90 分钟的一段 away 帧（圣经 §3.3），
 *  其余 55 条以上生活流照常在，苔友任何时候打开都看得到东西。 */
export function liveFeed(now: number = Date.now()): ScheduledClip[] {
  return todayAt(now, DB.activeCharacterId, 1, feedOpts()).visible;
}

/** S01 出门态兜底：让 S01 依然能渲染「它过去的两天」，但这是"只读历史"。
 *  与 liveFeed 的差别：pastFeed 永远给历史（含还没过期的未来帧裁剪掉）；liveFeed 有 TTL 裁剪。 */
export function pastFeed(now: number = Date.now()): ScheduledClip[] {
  const today = dayISO(now);
  const out: ScheduledClip[] = [];
  for (let back = 0; back <= 2; back++) {
    const iso = shiftDay(today, -back);
    for (const c of planDay(iso, DB.activeCharacterId, feedOpts())) {
      if (c.time <= now) out.push(c);
    }
  }
  return out.sort((a, b) => b.time - a.time);
}

// 帧流 → 视频窗分组（S01 首页翻页单位 = 2 小时一帧）。
// 输入帧须为倒序（liveFeed/pastFeed 已是）；返回窗倒序、窗内帧正序。
function groupWindows(frames: ScheduledClip[]): { key: string; start: number; frames: ScheduledClip[] }[] {
  const map: Record<string, { key: string; start: number; frames: ScheduledClip[] }> = {};
  const keys: string[] = [];
  frames.slice().reverse().forEach(f => {
    const w = videoWindowOf(f.time);
    if (!map[w.key]) { map[w.key] = { key: w.key, start: w.start, frames: [] }; keys.push(w.key); }
    map[w.key].frames.push(f);
  });
  return keys.map(k => map[k]).sort((a, b) => b.start - a.start);
}

/** 生活流按视频窗分组（首页 swiper 数据源） */
export function liveWindows(now: number = Date.now()) {
  return groupWindows(liveFeed(now));
}

/** 历史帧按视频窗分组 */
export function pastWindows(now: number = Date.now()) {
  return groupWindows(pastFeed(now));
}

/** 今天的全景（含还没出现的下一段）与视频窗信息 */
export function todayView(now: number = Date.now()): Today {
  return todayAt(now, DB.activeCharacterId, 1, feedOpts());
}

/** 苔米现在的心情：由今天已发生的片段推导 */
export function currentMood(now: number = Date.now()): Mood {
  const c = activeCharacter();
  return derivedMood(liveFeed(now), c.mood);
}

/** 用户共创的片段，最新的在前 */
export function coFragments(): Fragment[] {
  return DB.fragments
    .filter(f => f.characterId === DB.activeCharacterId && f.coCreated && f.expiresAt > Date.now())
    .sort((a, b) => b.time - a.time);
}

/* ---------------- 互动记录 ---------------- */

export function interactions(): Interaction[] {
  return DB.interactions
    .filter(i => i.characterId === DB.activeCharacterId)
    .sort((a, b) => b.at - a.at);
}

/** 记一次互动：你的动作 + 它的回应，成对落库 */
export function addInteraction(input: Omit<Interaction, 'id' | 'at' | 'characterId'> & { at?: number }): Interaction {
  const full: Interaction = {
    ...input,
    id: 'it_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    at: input.at ?? Date.now(),
    characterId: DB.activeCharacterId,
  };
  DB.interactions.unshift(full);
  commit();
  return full;
}

/* ---------------- v0.2：短途（away）—— 系统随机，不由苔友发起 ----------------
   旧模型是「用户点故事卡 → startTrip → 整天消失 → 回来结算」，三处都不合规：
   ① 用户能指挥它出门（圣经 §0.3）；② 整天消失导致空页（零空态红线）；
   ③ 时长 1–2 天（圣经 §2.4 已改 2 小时）。
   新模型：排片引擎按 seed 决定当天有没有短途窗口，这里只负责把它翻译成
   「现在是否在窗口内 / 什么时候回来 / 带了什么回来」。 */

export function trips(): StoryTrip[] {
  return DB.trips
    .filter(t => t.characterId === DB.activeCharacterId)
    .sort((a, b) => b.startedAt - a.startedAt);
}

// 短途目的地：由当天 seed 决定（同一天永远同一个地方）
const AWAY_STORY_POOL = ['st_1', 'st_2', 'st_3'];
function storyIdOf(iso: string): string {
  const rnd = mulberry32(hashSeed(iso + '|story'));
  return AWAY_STORY_POOL[Math.floor(rnd() * AWAY_STORY_POOL.length)];
}

/** 此刻是否正在短途（窗口内）。返回 null = 在家。 */
export function awayNow(now: number = Date.now()): {
  id: string; storyId: string; dayISO: string; storyName: string;
  startAt: number; endAt: number; minutes: number; souvenir: string;
} | null {
  const iso = dayISO(now);
  const w = awayWindowOf(iso, DB.activeCharacterId);
  if (!w) return null;
  const base = startOfDay(iso);
  const startAt = base + w.startMin * 60000;
  const endAt = base + w.endMin * 60000;
  if (now < startAt || now >= endAt) return null;
  const tripId = 'tp_' + iso;
  const storyId = storyIdOf(iso);
  return {
    id: tripId, storyId, dayISO: iso,
    storyName: storyOf(storyId).name,
    startAt, endAt, minutes: w.minutes,
    souvenir: souvenirOf(tripId, storyId),
  };
}

/** 把历史上（含今天）由引擎算出的短途补成 trip 记录，供 S22 档案册与纪念品使用。
 *  纯函数式补写：同一天算出来永远一样，重复调用不会产生第二条。 */
export function ensureTrips(days = 30): StoryTrip[] {
  const now = Date.now();
  const todayIso = dayISO(now);
  const have: Record<string, boolean> = {};
  DB.trips.forEach(t => { if (t.dayISO) have[t.dayISO] = true; });
  let added = 0;
  for (let back = 0; back <= days; back++) {
    const iso = shiftDay(todayIso, -back);
    if (have[iso]) continue;
    const w = awayWindowOf(iso, DB.activeCharacterId);
    if (!w) continue;
    const base = startOfDay(iso);
    const startedAt = base + w.startMin * 60000;
    if (startedAt > now) continue;                 // 还没出发
    const endAt = base + w.endMin * 60000;
    const id = 'tp_' + iso;
    const storyId = storyIdOf(iso);
    DB.trips.push({
      id, storyId, characterId: DB.activeCharacterId, dayISO: iso,
      startedAt, returnAt: endAt,
      state: now >= endAt ? 'back' : 'out',
      souvenir: souvenirOf(id, storyId),
      claimed: false,
    });
    added += 1;
  }
  if (added) { DB.trips.sort((a, b) => b.startedAt - a.startedAt); commit(); }
  return DB.trips;
}

/** 把到点的短途标记为「已回来」。纪念品在 ensureTrips 时就已生成，
 *  这里只翻状态 —— 不再写「它说…」类互动记录（v0.2：它不回应）。 */
export function settleTrips(): StoryTrip[] {
  const now = Date.now();
  const back: StoryTrip[] = [];
  DB.trips.forEach(t => {
    if (t.state === 'out' && now >= t.returnAt) { t.state = 'back'; back.push(t); }
  });
  if (back.length) commit();
  return back;
}

/** 此刻正在进行的短途（无则 null）。语义已变：不再是「用户开启的行程」，
 *  而是排片引擎算出来的窗口（ensureTrips 已把它落成 trip 记录）。 */
export function activeTrip(): StoryTrip | null {
  const a = awayNow();
  if (!a) return null;
  return DB.trips.find(t => t.id === a.id) || null;
}

/** 已完成的短途（档案册数据源）：只显示已经回来的 */
export function awayTrips(): StoryTrip[] {
  const now = Date.now();
  return trips().filter(t => t.state === 'back' || now >= t.returnAt);
}

/** 纪念品：短途带回来的东西（回来即带回，无需领取） */
export function souvenirs(): { name: string; at: number; storyId: string }[] {
  return awayTrips()
    .filter(t => !!t.souvenir)
    .map(t => ({ name: t.souvenir as string, at: t.returnAt, storyId: t.storyId }));
}

/** 当天的纪念日（100 / 365）。圣经 §3.5：写「它做了什么」，不写「你坚持了多久」。 */
export function milestoneToday(now: number = Date.now()): { days: number; caption: string } | null {
  return milestoneOf(activeCharacter().bondDays);
}

/* ---------------- v0.2：串门 —— 系统随机事件，来访者匿名 ----------------
   旧数据 DB.visits 带 visitorName / ownerName / visitorId，是好友体系的产物，
   随好友体系一并冻结（圣经 §8.3）。以下函数一律由排片引擎按日期重算，
   不读旧的 visits 表 —— 串门事件对同一天永远算出同一结果，也不需要"存"。 */

/** 某天的串门事件（匿名：不给名字、不给头像、不给好友关系） */
export function visitOfDay(iso: string): { id: string; dayISO: string; at: number; captions: string[]; title: string } | null {
  const ev = visitEventOf(iso, DB.activeCharacterId);
  if (!ev) return null;
  const at = startOfDay(iso) + ev.atMin * 60000;
  return {
    id: 'v_' + iso,
    dayISO: iso,
    at,
    captions: ev.captions,
    // 来访者不暴露主人身份：不给名字、不给头像、不给好友关系
    title: '有苔米来过',
  };
}

/** 今天有没有串门（未到点的不计） */
export function visitToday(now: number = Date.now()): { id: string; dayISO: string; at: number; captions: string[]; title: string } | null {
  const v = visitOfDay(dayISO(now));
  return v && v.at <= now ? v : null;
}

/** 最近一次串门（今天没有就往前找），供 S09 回放用 */
export function latestVisit(now: number = Date.now()) {
  const list = visits(60, now);
  return list.length ? list[0] : null;
}

/** 历史串门列表（倒序），供记忆盒「串门」tab 与 S06 册子用 */
export function visits(days = 30, now: number = Date.now()) {
  const todayIso = dayISO(now);
  const out: NonNullable<ReturnType<typeof visitOfDay>>[] = [];
  for (let back = 0; back <= days; back++) {
    const iso = shiftDay(todayIso, -back);
    const v = visitOfDay(iso);
    if (v && v.at <= now) out.push(v);
  }
  return out;
}

/* ---------------- 账号删除（合规三件套 · iOS 5.1.1(v)） ---------------- */

/**
 * 功能描述：删除本地全部苔米数据（云端账号删除由调用方先走 api.accountDelete）
 *
 * 使用示例：
 * >>> const r = await api.accountDelete();
 * >>> resetLocal();       // 本地也清掉
 * >>> nav.go(S.cover);
 *
 * 异常情况：
 * - 云端 offline：调用方自行决定是否继续删本地（本函数只管本地）
 */
export function resetLocal(): void {
  clearState().catch(() => {});
  bump();
}

/* ---------------- 纸条 ---------------- */

export function stickNote(text: string): PendingNote {
  // id 必须带随机后缀：只用 Date.now() 时，同一毫秒的两条纸条会碰撞，
  // 回信结算按 noteId 匹配，会把两条一起回（selftest 钉死过这个坑）。
  const n: PendingNote = { id: 'pn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), text, at: Date.now() };
  DB.pendingNotes.push(n);
  commit();
  return n;
}

export const pendingNotes = (): PendingNote[] => DB.pendingNotes.slice();

/** 找出「已经有后续生活帧、可以回」的纸条（回信来源可替换：云端优先，本地回退） */
export function dueNotes(now: number = Date.now()): { note: PendingNote; clip: FrameClip; time: number }[] {
  if (!DB.pendingNotes.length) return [];
  const feed = liveFeed(now);
  const out: { note: PendingNote; clip: FrameClip; time: number }[] = [];
  for (const n of DB.pendingNotes) {
    const after = feed.filter(f => f.time > n.at).sort((a, b) => a.time - b.time)[0];
    if (after) out.push({ note: n, clip: after.clip, time: after.time });
  }
  return out;
}

/** 把回信落库（写互动记录 + 清掉对应待回纸条）。空文案的项跳过 */
export function applyNoteReplies(items: { noteId: string; replyText: string; clip?: FrameClip; time?: number }[]): number {
  if (!items || !items.length) return 0;
  const byId: Record<string, { noteId: string; replyText: string; clip?: FrameClip; time?: number }> = {};
  items.forEach(it => { if (it && it.noteId && it.replyText) byId[it.noteId] = it; });
  let settled = 0;
  const rest: PendingNote[] = [];
  for (const n of DB.pendingNotes) {
    const it = byId[n.id];
    if (!it) { rest.push(n); continue; }
    addInteraction({
      kind: 'note',
      mineText: n.text,
      replyText: it.replyText,
      replyClip: it.clip,
      at: it.time ?? Date.now(),
    });
    settled += 1;
  }
  DB.pendingNotes = rest;
  if (settled) commit();
  return settled;
}

/** 记忆盒里的东西。快照存储，不受 24h 过期影响 */
export function keeps(now: number = Date.now()): Memento[] {
  return DB.mementos
    .filter(m => m.characterId === DB.activeCharacterId)
    .sort((a, b) => b.time - a.time);
}

export const isKept = (sourceId: string) => DB.mementos.some(m => m.sourceId === sourceId);

/** 留下 / 取消留下。把片段内容快照下来，过期也不会丢 */
export function toggleKeep(src: ScheduledClip | Fragment): void {
  const cid = DB.activeCharacterId;
  const i = DB.mementos.findIndex(m => m.sourceId === src.id);
  if (i >= 0) {
    DB.mementos.splice(i, 1);
  } else {
    DB.mementos.push({
      id: 'mm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      characterId: cid,
      createdAt: Date.now(),
      sourceId: src.id,
      source: 'coCreated' in src && src.coCreated ? 'cocreate' : 'live',
      time: src.time,
      caption: src.caption,
      place: src.place,
      mood: src.mood,
      clip: src.clip,
      thumbUrl: 'thumbUrl' in src ? src.thumbUrl : null,
    } as Memento);
  }
  commit();
}

/** 记忆盒的统一展示结构：把三种来源压成一种格子，UI 不必分支 */
export interface MemoCell {
  id: string;
  source: 'live' | 'cocreate' | 'visit';
  caption: string;
  place: string;
  time: number;
  mood: Mood;
  clip?: FrameClip;
  thumbUrl?: string | null;
}

export function cellsOf(kind: 'kept' | 'cocreate'): MemoCell[] {
  if (kind === 'kept') {
    return DB.mementos
      .filter(m => m.characterId === DB.activeCharacterId)
      .map(m => ({
        id: m.sourceId, source: m.source, caption: m.caption, place: m.place,
        time: m.time, mood: m.mood, clip: m.clip, thumbUrl: m.thumbUrl,
      }))
      .sort((a, b) => b.time - a.time);
  }
  return coFragments().map(f => ({
    id: f.id, source: 'cocreate' as const, caption: f.caption, place: f.place,
    time: f.time, mood: f.mood, clip: f.clip, thumbUrl: f.thumbUrl,
  }));
}

/** 从记忆里移除。生活片段即便早已过期，记忆也还在——删是由用户决定的 */
export function removeKeep(sourceId: string): void {
  const i = DB.mementos.findIndex(m => m.sourceId === sourceId);
  if (i >= 0) {
    DB.mementos.splice(i, 1);
    commit();
  }
}

export function addMemento(m: Omit<Memento, 'id' | 'createdAt'>): Memento {
  const full: Memento = { ...m, id: 'mm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), createdAt: Date.now() };
  DB.mementos.push(full);
  commit();
  return full;
}

/* ---------------- v4：社交记录写入（云端结果落地，兼容 MP 端字段名） ---------------- */

/** 写入一条来访记录（串门结果落地）。visitorId 兼容 visitorOpenid */
export function addVisit(v: {
  id?: string; visitorId?: string; visitorOpenid?: string;
  visitorName: string; ownerName: string; at?: number;
  moments?: Moment[];
}): Visit {
  const now = Date.now();
  const full: Visit = {
    id: v.id || ('v_' + now + '_' + Math.random().toString(36).slice(2, 6)),
    characterId: DB.activeCharacterId,
    visitorId: v.visitorId || v.visitorOpenid || '',
    visitorName: v.visitorName || '朋友',
    ownerName: v.ownerName || DB.user.nickname,
    at: v.at || now,
    moments: v.moments && v.moments.length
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

/** 把云端返回的好友写入本地（按好友码添加的真实用户）。重复添加返回 false */
export function addCloudFriend(f: { friendOpenid: string; name?: string; owner?: string; series?: string }): boolean {
  if (!f || !f.friendOpenid) return false;
  if (DB.friends.some(x => x.friendUserId === f.friendOpenid)) return false;
  DB.friends.push({
    id: 'fr_' + Date.now(),
    userId: DB.user.id,
    friendUserId: f.friendOpenid,
    source: 'code',
    status: 'accepted',
    createdAt: Date.now(),
  });
  DB.friendProfiles[f.friendOpenid] = {
    name: f.name || '苔米',
    owner: f.owner || '一位苔友',
    series: f.series || '苔原系列',
  };
  commit();
  return true;
}

/** 本地解锁进度查询（s05 / S05 复用；与小程序端 seriesReq 同语义） */
export function seriesReq(seriesId: string): { owned: boolean; need: number; have: number; left: number; ok: boolean; hint: string } | null {
  const s = DB.series.find(x => x.id === seriesId);
  if (!s) return null;
  const owned = s.skins.every(id => !!DB.skins.find(x => x.id === id)?.unlocked);
  const have = keeps().length;
  if (owned) return { owned: true, need: 0, have, left: 0, ok: true, hint: '已拥有' };
  const need = (s.unlockBy && s.unlockBy.keeps) || 0;
  const left = Math.max(0, need - have);
  return { owned: false, need, have, left, ok: need > 0 && have >= need, hint: s.unlockHint || '' };
}

/** 用本地收藏进度解锁系列 */
export function unlockSeries(seriesId: string): boolean {
  const s = DB.series.find(x => x.id === seriesId);
  if (!s) return false;
  const req = seriesReq(seriesId);
  if (!req || !req.ok || req.owned) return false;
  s.skins.forEach(sid => {
    const sk = DB.skins.find(x => x.id === sid);
    if (sk) sk.unlocked = true;
  });
  commit();
  return true;
}

export function createCoFragment(caption: string, place: string, photoUri?: string | null): string {
  const id = 'co_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const now = Date.now();
  DB.fragments.push({
    id, characterId: DB.activeCharacterId, time: now, duration: 6,
    caption, place, mood: 'great', thumbUrl: photoUri ?? null, videoUrl: null,
    expiresAt: now + 24 * H, coCreated: true,
  });
  commit();
  return id;
}

/* ---------------- 启动 / 持久化 ---------------- */

/**
 * 应用启动调用。
 * v2 的数据模型换了（favorites → mementos），旧数据无法有意义地迁移，
 * 因此 schema 不一致时从默认种子重新开始。
 * 真上线后这里要改成逐版本迁移函数，而不是丢弃。
 *
 * v4：返回值表示「是否从本地存档还原」—— App.tsx 据此决定
 * 是否需要向云端下拉存档（换机/重装场景）。
 */
export async function initData(): Promise<boolean> {
  const saved = await loadState<Partial<DBShape>>();
  if (saved && saved.schemaVersion === SCHEMA_VERSION) {
    (Object.keys(saved) as (keyof DBShape)[]).forEach(k => {
      (DB as unknown as Record<string, unknown>)[k] =
        (saved as unknown as Record<string, unknown>)[k];
    });
    DB.runtime.feedState = 'ready'; // 瞬时 UI 态不恢复
    lastRestored = true;
  }
  initialized = true;
  ensureTrips(); // v0.2：把引擎算出的短途补成 trip（档案册/纪念品的种子）
  bump();
  // v0.3（2.2）：当日 61 条字幕预热（dailyFeed 云函数）。拉到就注入排片引擎，
  // 没拉到本地排片照常 —— fire-and-forget，绝不阻塞启动，失败静默。
  warmCloudFeed(DB.activeCharacterId, activeCharacter().bondDays).catch(() => false);
  return lastRestored;
}

/** 单元测试用：不触碰 AsyncStorage，直接视为已初始化 */
export function __markInitialized(): void {
  initialized = true;
}
