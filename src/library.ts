// 苔米 Timo · AI 短片素材库
// 每条已在 assets/videos/ 落地的图生视频，在这里登记它的编排元数据：
// 允许出现在什么时段、可能发生在哪些地点、配哪些旁白文案。
// 新增视频资产 = 在 src/live.tsx 注册文件 + 在这里加一条 ClipAsset，排片引擎自动接管。
import type { ClipKey, Mood, Period } from './model';

export interface ClipAsset {
  id: ClipKey;
  /** 镜头里发生的事，一句话。用于无障碍标签与调试，不直接展示 */
  shot: string;
  /** 这条素材合理的时段。排片只在允许时段里选它，避免“半夜喝露水”穿帮 */
  periods: Period[];
  places: string[];
  /** 基础心情，排片会在此基础上小幅抖动，让同一条素材不永远一个情绪 */
  baseMood: Mood;
  /** 允许的心情抖动。为空则恒为 baseMood */
  moods?: Mood[];
  captions: string[];
  /** 情境化 CTA 用的动宾短语：sowii 的邀请按钮会跟着当前场景变（泡澡→「来泡个泡泡浴」） */
  invite: string;
  durationSec: number;
}

export const ASSETS: ClipAsset[] = [
  {
    id: 'wake',
    shot: '清晨在窗台伸懒腰',
    periods: ['dawn'],
    places: ['窗台', '苔原小屋', '东边石墙', '屋檐边', '苔阶上', '门前石缝'],
    baseMood: 'good',
    moods: ['good', 'great'],
    captions: [
      '第一缕光落在它背上，它醒了',
      '把一夜压扁的绒毛重新抖蓬松',
      '对着朝雾伸了个长长的懒腰',
      '踩了踩窗台上的露，然后决定今天要远行',
      '打了个小小的哈欠，叶子跟着晃了三下',
    ],
    invite: '一起伸个懒腰',
    durationSec: 6,
  },
  {
    id: 'drink',
    shot: '溪边低头喝水',
    periods: ['dawn', 'day', 'dusk'],
    places: ['溪边', '苔石咖啡', '雨后水洼', '苔原水渠', '蕨叶下', '石槽边'],
    baseMood: 'great',
    moods: ['great', 'good'],
    captions: [
      '喝今天的第三口露水',
      '在溪边把鼻子也一起泡进去了',
      '发现今天的水比昨天凉一点点',
      '小口小口地喝，喝完还对着水面照了照',
      '和自己的倒影对视了很久',
    ],
    invite: '来喝口水',
    durationSec: 6,
  },
  {
    id: 'sun',
    shot: '晒太阳摊成一张饼',
    periods: ['dawn', 'day'],
    places: ['晒苔石', '南坡草地', '老树桩顶', '东边石墙', '半坡石头', '枯木顶端'],
    baseMood: 'good',
    moods: ['great', 'good', 'flat'],
    captions: [
      '晒到一半摊平成了一张苔饼',
      '翻了个面，让背也晒到太阳',
      '在暖石上睡着了，嘴角还挂着半片光',
      '把自己摊得更开了一点，像一块绿色的云',
      '阳光挪到哪里，它就跟着挪到哪里',
    ],
    invite: '一起晒会儿太阳',
    durationSec: 5,
  },
  {
    id: 'leaf',
    shot: '暮色里捡到一片大枫叶',
    periods: ['day', 'dusk'],
    places: ['橡树根广场', '南坡草地', '落叶堆', '溪边小路', '旧苔墙', '风口石缝'],
    baseMood: 'great',
    moods: ['great', 'good'],
    captions: [
      '捡到一片比自己还大的枫叶',
      '试着把落叶顶在头上当伞',
      '和风抢一片叶子，抢输了',
      '拖着叶子走了很远，最后还是放手了',
      '在落叶堆里翻出了一个去年的橡果',
    ],
    invite: '去捡一片大叶子',
    durationSec: 8,
  },
  {
    id: 'sleep',
    shot: '月下沉沉睡去',
    periods: ['night', 'dusk'],
    places: ['苔原小屋', '苔石堆', '蘑菇伞下', '树根洞口', '蕨丛深处', '屋角暗处'],
    baseMood: 'flat',
    moods: ['flat', 'good'],
    captions: [
      '把自己团成一颗真正的苔藓球',
      '数着萤火虫慢慢睡过去了',
      '梦里有很大的雨，它缩得更紧了一点',
      '夜里偷偷去看萤火虫，回来就困了',
      '呼吸慢下来，两片叶子盖在脸上',
    ],
    invite: '陪它眯一会儿',
    durationSec: 5,
  },
];

const BY_ID: Record<string, ClipAsset> = {};
ASSETS.forEach(a => { BY_ID[a.id] = a; });

export const assetOf = (id: ClipKey): ClipAsset => BY_ID[id] ?? ASSETS[0];

/** 某个时段允许播放的素材池。引擎只在池里挑，保证画面与天色一致 */
export function assetsForPeriod(p: Period): ClipAsset[] {
  const hit = ASSETS.filter(a => a.periods.includes(p));
  return hit.length ? hit : ASSETS;
}

export const ASSET_COUNT = ASSETS.length;

/** 素材库总共能组合出多少种「片段」，用于 README 与自检 */
export const VARIANT_SPACE = ASSETS.reduce(
  (n, a) => n + a.captions.length * a.places.length,
  0,
);
