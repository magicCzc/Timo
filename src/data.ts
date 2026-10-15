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
// commit 内部 = bump（通知所有屏重渲染）+ persist（落设备）。
// 任何地方都不要再手写 force/setState 刷新。
import { loadState, persist as persistStorage } from './storage';
import { storyOf, returnAtOf, departLine, returnLine, souvenirOf } from './story';
import { bump } from './store';
import {
  CLIP_TTL, derivedMood, planDay, quietened, shiftDay, startOfDay, todayAt, type ScheduledClip, type Today,
} from './schedule';
import {
  band, clockTime, dayISO, relTime, type ClipKey, type Mood, type Period, MOOD_TEXT,
} from './model';

export type { ClipKey, Mood, Period, ScheduledClip, Today };
export { CLIP_TTL, band, clockTime, dayISO, relTime };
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
  clip?: ClipKey; thumbUrl?: string | null;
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
  replyClip?: ClipKey;
  /** 相机召唤的出镜构图：角色在照片里的相对位置与大小。展示时实时叠加，不做像素合成 */
  stage?: { x: number; y: number; scale: number };
}

/** 贴给苔米的纸条。它在"下一段生活"发生时才回——不是话术，是排片引擎里真实的时间点 */
export interface PendingNote {
  id: string;
  text: string;
  at: number;
}

/** 一趟旅程：开启故事卡 → 出门 → 第二天回来 → 带纪念品 */
export interface StoryTrip {
  id: string;
  storyId: string;
  characterId: string;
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
export interface Series { id: string; name: string; unlockScenes: string[]; skins: string[]; price: number; }
export interface Skin { id: string; seriesId: string; name: string; thumbUrl: string | null; unlocked: boolean; equipped: boolean; }

/* ---------------- 持久化结构 ---------------- */

/** 存储格式版本。模型一旦变了就 +1，见 initData 的迁移分支 */
export const SCHEMA_VERSION = 2;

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
    friendCode: 'T1M0-0421', createdAt: NOW - 24 * 36 * H, maxCharacters: 3,
    activated: false,
  },
  characters: [
    { id: 'c_1', userId: 'u_1', name: '苔米', series: '苔原系列', birthday: '2026-04-21', bondDays: 36, mood: 'great', energy: 72, moisture: 58, stepCount: 420 },
    { id: 'c_2', userId: 'u_1', name: '团团', series: '苔原系列', birthday: '2026-06-02', bondDays: 12, mood: 'good', energy: 48, moisture: 81, stepCount: 233 },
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
    { id: 's_1', name: '苔原系列', unlockScenes: ['溪边', '苔石咖啡', '橡树根广场'], skins: ['sk_1', 'sk_2'], price: 149 },
    { id: 's_2', name: '雨林系列', unlockScenes: ['虚拟雨林', '树冠层', '雾沼'], skins: ['sk_3', 'sk_4'], price: 169 },
    { id: 's_3', name: '雪原系列', unlockScenes: ['雪原', '冰湖'], skins: ['sk_5'], price: 169 },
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
  },
};

/* ---------------- 写入门面 ---------------- */

let initialized = false;

/** 所有变更的唯一出口：先广播给 UI，再落盘 */
export function commit(): void {
  bump();
  if (!initialized) return; // 加载完成前不要拿默认种子覆盖已存数据
  persistStorage(() => DB);
}

/* ---------------- 派生读取 ---------------- */

export const moodLabel = (m: Mood) => MOOD_TEXT[m];
export const activeCharacter = (): Character =>
  DB.characters.find(c => c.id === DB.activeCharacterId) || DB.characters[0];

/** 此刻的生活流：已经发生、还没过期，最新的在前。
 *  出门期间返回空——它不在家，生活流就安静下来（S22 的承诺在此兑现） */
export function liveFeed(now: number = Date.now()): ScheduledClip[] {
  if (activeTrip()) return [];
  return todayAt(now, DB.activeCharacterId).visible;
}

/** 过去的回忆：今天 + 昨天已发生的全部片段（不限 live TTL、忽略 activeTrip）。
 *  用于：① 出门时把"它的过去几天"作为回忆滚动条展示，不让生活流归零；
 *  ② 留痕页/记忆盒拉远景。
 *  与 liveFeed 的差别：liveFeed 出门静默 + TTL 裁剪，pastFeed 永远给历史。 */
export function pastFeed(now: number = Date.now()): ScheduledClip[] {
  const today = dayISO(now);
  const out: ScheduledClip[] = [];
  for (let back = 0; back <= 2; back++) {
    const iso = shiftDay(today, -back);
    for (const c of planDay(iso, DB.activeCharacterId)) {
      if (c.time <= now) out.push(c);
    }
  }
  return out.sort((a, b) => b.time - a.time);
}

/** 今天的全景（含还没出现的下一段）。出门期间同样安静：没有下一段，也就不该有提醒 */
export function todayView(now: number = Date.now()): Today {
  const t = todayAt(now, DB.activeCharacterId);
  return activeTrip() ? quietened(t) : t;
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

/* ---------------- 故事旅程 ---------------- */

export function trips(): StoryTrip[] {
  return DB.trips
    .filter(t => t.characterId === DB.activeCharacterId)
    .sort((a, b) => b.startedAt - a.startedAt);
}

export const activeTrip = (): StoryTrip | undefined =>
  trips().find(t => t.state === 'out');

export function startTrip(storyId: string): StoryTrip {
  const id = 'tp_' + Date.now();
  const days = storyOf(storyId).days;
  const trip: StoryTrip = {
    id,
    storyId,
    characterId: DB.activeCharacterId,
    startedAt: Date.now(),
    returnAt: returnAtOf(Date.now(), days, id),
    state: 'out',
    souvenir: null,
    claimed: false,
  };
  DB.trips.unshift(trip);
  // 出发也算一次往来：它说要走，然后走了
  addInteraction({ kind: 'note', mineText: '开启了故事：' + storyOf(storyId).name, replyText: departLine(id) });
  return trip;
}

/**
 * 结算旅程：到点了就回来，并带回一件纪念品。
 * 这是"明天再打开"的真正兑现——不是推送提醒，是世界里真的发生了一件事。
 */
export function settleTrips(): StoryTrip[] {
  const now = Date.now();
  const back: StoryTrip[] = [];
  DB.trips.forEach(t => {
    if (t.state === 'out' && now >= t.returnAt) {
      t.state = 'back';
      t.souvenir = souvenirOf(t.id, t.storyId);
      addInteraction({
        kind: 'note',
        mineText: '等它回来',
        replyText: returnLine(t.id) + '，带回「' + t.souvenir + '」',
        at: t.returnAt,
      });
      back.push(t);
    }
  });
  if (back.length) commit();
  return back;
}

/** 领取纪念品：写进收藏，旅程归档 */
export function claimSouvenir(tripId: string): string | null {
  const t = DB.trips.find(x => x.id === tripId);
  if (!t || t.claimed || !t.souvenir) return null;
  t.claimed = true;
  commit();
  return t.souvenir;
}

/** 已经攒到的纪念品（按领取倒序） */
export function souvenirs(): { name: string; at: number; storyId: string }[] {
  return DB.trips
    .filter(t => t.claimed && t.souvenir)
    .sort((a, b) => b.returnAt - a.returnAt)
    .map(t => ({ name: t.souvenir as string, at: t.returnAt, storyId: t.storyId }));
}

/* ---------------- 纸条 ---------------- */

export function stickNote(text: string): PendingNote {
  const n: PendingNote = { id: 'pn_' + Date.now(), text, at: Date.now() };
  DB.pendingNotes.push(n);
  commit();
  return n;
}

export const pendingNotes = (): PendingNote[] => DB.pendingNotes.slice();

/**
 * 结算纸条：苔米"有空"的时候才回——也就是它产生了新的那一刻。
 * 找每条纸条之后最近的一条已发生生活片段，用那一帧的场景写出回应。
 * 没有新片段就继续等，不假装在打字。
 */
export function settleNotes(reply: (seedKey: string, clip: ClipKey, at: number) => string): number {
  if (!DB.pendingNotes.length) return 0;
  const now = Date.now();
  const feed = liveFeed(now);
  let settled = 0;
  const rest: PendingNote[] = [];
  for (const n of DB.pendingNotes) {
    const after = feed.filter(f => f.time > n.at).sort((a, b) => a.time - b.time)[0];
    if (!after) { rest.push(n); continue; }
    addInteraction({
      kind: 'note',
      mineText: n.text,
      replyText: reply(n.id, after.clip, after.time),
      replyClip: after.clip,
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
  clip?: ClipKey;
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
  const full: Memento = { ...m, id: 'mm_' + Date.now(), createdAt: Date.now() };
  DB.mementos.push(full);
  commit();
  return full;
}

export function createCoFragment(caption: string, place: string, photoUri?: string | null): string {
  const id = 'co_' + Date.now();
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
 */
export async function initData(): Promise<void> {
  const saved = await loadState<Partial<DBShape>>();
  if (saved && saved.schemaVersion === SCHEMA_VERSION) {
    (Object.keys(saved) as (keyof DBShape)[]).forEach(k => {
      (DB as unknown as Record<string, unknown>)[k] =
        (saved as unknown as Record<string, unknown>)[k];
    });
    DB.runtime.feedState = 'ready'; // 瞬时 UI 态不恢复
  }
  initialized = true;
  bump();
}

/** 单元测试用：不触碰 AsyncStorage，直接视为已初始化 */
export function __markInitialized(): void {
  initialized = true;
}
