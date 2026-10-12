// 苔米 Timo · 故事卡片（跨天钩子）
//
// sowii 留存的发动机：开启故事卡后，角色第二天换上限定新衣出发，回来带回一个神秘宝贝。
// 它解决的是陪伴类产品最难的那一件事——**给用户一个明天再打开的理由**，
// 而且这个理由不是推送话术，是世界里真的会发生的事。
//
// 全部本地：跨天状态机 + 确定性纪念品。不需要服务器，不需要定时任务的可靠性。
import { hashSeed, mulberry32, pickFrom } from './model';

export interface StoryCard {
  id: string;
  name: string;
  /** 一句话说清它要去哪 */
  subtitle: string;
  series: string;
  /** 封面用确定性生成，暂时不消耗新美术资产 */
  coverSeed: string;
  /** 出门几天 */
  days: number;
}

export const STORIES: StoryCard[] = [
  {
    id: 'st_1',
    name: '溪水源头',
    subtitle: '它想去看看这条溪到底从哪儿来',
    series: '苔原系列',
    coverSeed: 'story-stream',
    days: 1,
  },
  {
    id: 'st_2',
    name: '南坡落叶林',
    subtitle: '它说落叶底下一定藏着什么',
    series: '苔原系列',
    coverSeed: 'story-leaves',
    days: 1,
  },
  {
    id: 'st_3',
    name: '老树桩的住户',
    subtitle: '它想去拜访住在树桩里的那位邻居',
    series: '苔原系列',
    coverSeed: 'story-stump',
    days: 2,
  },
];

export const storyOf = (id: string): StoryCard => STORIES.find(s => s.id === id) ?? STORIES[0];

/** 每个故事能带回来的东西。确定性抽，不重复感来自种子 */
const SOUVENIRS: Record<string, string[]> = {
  st_1: ['一块被水磨圆的石子', '一捧清冽的泉水', '溪底捡到的螺丝壳', '一片顺流而下的苔'],
  st_2: ['一片完整的红枫叶', '落叶堆底的橡果', '一片带霜的叶子', '一截空心的小枝'],
  st_3: ['一枚树桩的年轮薄片', '邻居送的苔饼', '一小块琥珀色树脂', '写着看不懂字的树皮'],
};

/** 出发时它说的话 */
const DEPART_LINES = [
  '它把两片叶子压低，像是道别',
  '它回头看了一眼，然后走了',
  '它说很快就回来，让你别担心',
  '它背着一小片苔就出发了',
];

/** 回来时它说的话 */
const RETURN_LINES = [
  '它回来了，身上带着外面的味道',
  '它一进门就把东西举给你看',
  '它看起来累，但很得意',
  '它把带回的东西推到你面前',
];

/** 出门那天苔米的状态（给自己看的） */
export type TripState = 'out' | 'back';

/** 本地时区下 n 天后的零点。不复用 schedule 的 startOfDay，省掉一层依赖 */
function midnightPlusDays(ts: number, days: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 0, 0, 0, 0).getTime();
}

/** 归来时刻：出发后的第 days 天清晨，加一点确定性偏移，别每次都整点 */
export function returnAtOf(startedAt: number, days: number, tripId: string): number {
  const rnd = mulberry32(hashSeed(tripId + '|return'));
  return midnightPlusDays(startedAt, days) + (6 * 60 + 30 + Math.floor(rnd() * 150)) * 60 * 1000;
}

/** 出发台词与归来台词：同一趟旅程永远同句 */
export const departLine = (tripId: string): string =>
  pickFrom(mulberry32(hashSeed(tripId + '|depart')), DEPART_LINES, DEPART_LINES[0]);

export const returnLine = (tripId: string): string =>
  pickFrom(mulberry32(hashSeed(tripId + '|back')), RETURN_LINES, RETURN_LINES[0]);

/** 这一趟带回来的东西 */
export function souvenirOf(tripId: string, storyId: string): string {
  const pool = SOUVENIRS[storyId] ?? SOUVENIRS.st_1;
  return pickFrom(mulberry32(hashSeed(tripId + '|souvenir')), pool, pool[0]);
}

/** 出门倒计时：还差多久回来 */
export function countdownTo(returnAt: number, now: number = Date.now()): string {
  const mins = Math.round((returnAt - now) / 60000);
  if (mins <= 0) return '它该回来了';
  if (mins < 60) return `${mins} 分钟后`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} 小时后`;
  return `${Math.floor(h / 24)} 天后`;
}
