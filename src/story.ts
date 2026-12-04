// 苔米 Timo · 短途目的地（原「故事卡片 · 跨天钩子」）
//
// v0.2 重写（依据《苔米圣经》§3.3）：
//   旧版是"用户点故事卡 → 它第二天出发 → 一两天后回来"。三处不合规：
//   ① 用户能指挥它出门（§0.3：用户不是剧情角色）；
//   ② 一去一两天，整天的生活流是空的（违反零空态）；
//   ③ 时长 1–2 天（§2.4 已改为不超过 2 小时）。
//   新版：出门由排片引擎按 seed 随机决定，20–90 分钟、不跨夜，本模块只提供
//   目的地名录、纪念品与出发/回来的状态描述。
//
// 全部本地：确定性种子，同一天算出来永远一样。不需要服务器。
import { hashSeed, mulberry32, pickFrom } from './model';

export interface StoryCard {
  id: string;
  name: string;
  /** 一句话说清它要去哪 */
  subtitle: string;
  series: string;
  /** 封面用确定性生成，暂时不消耗新美术资产 */
  coverSeed: string;
}

export const STORIES: StoryCard[] = [
  {
    id: 'st_1',
    name: '溪水源头',
    subtitle: '它想去看看这条溪到底从哪儿来',
    series: '苔原系列',
    coverSeed: 'story-stream',
  },
  {
    id: 'st_2',
    name: '南坡落叶林',
    subtitle: '落叶底下也许藏着点什么',
    series: '苔原系列',
    coverSeed: 'story-leaves',
  },
  {
    id: 'st_3',
    name: '老树桩的住户',
    subtitle: '它想去拜访住在树桩里的那位邻居',
    series: '苔原系列',
    coverSeed: 'story-stump',
  },
];

/** 短途时长候选（分钟）。上限 90 = 圣经 §2.4「离开不超过 2 小时」的一半，留足冗余 */
export const AWAY_DURATIONS = [20, 30, 45, 60, 75, 90];

export const storyOf = (id: string): StoryCard => STORIES.find(s => s.id === id) ?? STORIES[0];

/** 每个故事能带回来的东西。确定性抽，不重复感来自种子 */
const SOUVENIRS: Record<string, string[]> = {
  st_1: ['一块被水磨圆的石子', '一捧清冽的泉水', '溪底捡到的螺丝壳', '一片顺流而下的苔'],
  st_2: ['一片完整的红枫叶', '落叶堆底的橡果', '一片带霜的叶子', '一截空心的小枝'],
  st_3: ['一枚树桩的年轮薄片', '邻居送的苔饼', '一小块琥珀色树脂', '写着看不懂字的树皮'],
};

// 文案必须过《苔米圣经》§4.3：禁「它说」（红线1）、禁对苔友喊话（红线2）。
// v0.2 修掉三条违规原文案：
//   '它说很快就回来，让你别担心'（它说 + 对苔友喊话）
//   '它一进门就把东西举给你看' / '它把带回的东西推到你面前'（对着苔友表演）
/** 出发时它的样子 */
const DEPART_LINES = [
  '它把两片叶子压低，像是道别',
  '它回头看了一眼，然后走了',
  '它背着一小片苔就出发了',
  '它顺着溪边那条小路走远了',
];

/** 回来时它的样子 */
const RETURN_LINES = [
  '它回来了，身上带着外面的味道',
  '它一进门就把东西举得高高的',
  '它看起来累，但很得意',
  '它把带回的东西摆在了门口',
];

/** 出门那阵苔米的状态（给自己看的） */
export type TripState = 'out' | 'back';

/** 短途时长：由 tripId 决定，20–90 分钟 */
export function awayMinutesOf(tripId: string): number {
  const rnd = mulberry32(hashSeed(tripId + '|minutes'));
  return AWAY_DURATIONS[Math.floor(rnd() * AWAY_DURATIONS.length)];
}

/** 归来时刻：出发时刻 + 短途时长（不再跨天） */
export function returnAtOf(startedAt: number, minutes: number, tripId: string): number {
  const mins = minutes || awayMinutesOf(tripId);
  return startedAt + mins * 60 * 1000;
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
