// 苔米 Timo · 回应引擎
//
// sowii 的"对话感"不来自聊天框，而来自**角色对你的世界做反应**：
// 你给一张照片，它回一段话。这段话要像是"它看了之后说的"，而不是模板填充。
//
// 所以回应的构成是：场景词 + 时段 + 它当下的心情 + 一点随机缀句，
// 全部由输入 id 做种子确定性生成——同一张照片永远同一句，换一张就换一句。
// 不需要联网、不需要大模型；等将来接了生成模型，把这个函数替换掉即可，调用方不变。
import { assetOf } from './library';
import { hashSeed, mulberry32, pickFrom, type Mood, type Period, type ClipKey } from './model';

/** 看到你的照片之后的第一反应，按时段分（天色决定语气） */
const OPENER: Record<Period, string[]> = {
  dawn: [
    '天刚亮你就把它叫醒了',
    '它揉了揉眼睛，凑过来看',
    '清晨的光落在照片上，它看得认真',
    '它把这张贴在了窗边',
  ],
  day: [
    '它凑近看了看，说这里的颜色很好看',
    '它盯着看了好一会儿',
    '它说这一幕让它想起苔原的某处',
    '它把这张收进了今天的散步里',
  ],
  dusk: [
    '天要暗了，它把这张收进了它的下午',
    '它看着看着就慢下来了',
    '暮色里它看得格外久',
    '它说这个时刻值得留着',
  ],
  night: [
    '夜里看这张，它打了个哈欠',
    '它把这张压在了枕头下面',
    '夜深了，它还是看完了',
    '它说晚安，明天再来看',
  ],
};

/** 心情缀句：让回应带出它当下的状态，而不是永远一个腔调 */
const TAIL: Record<Mood, string[]> = {
  great: ['，然后蹦了两下', '，尾巴一样的叶子晃个不停', '，高兴得在原地转了一圈'],
  good: ['，慢悠悠地点了点头', '，看起来心情不错', '，安安静静地看完了'],
  flat: ['，有点发呆', '，看得慢吞吞的', '，半天没说话'],
  low: ['，缩了缩身子', '，看得有点闷', '，安安静静的'],
};

/** 被邀请出镜时的自言自语（按当前这一帧的场景） */
const STAGE: Record<ClipKey, string[]> = {
  wake: ['它从窗台上探出头来', '它伸了个懒腰，站到你旁边'],
  drink: ['它捧着露水站过来了', '它擦了擦嘴，凑到你边上'],
  sun: ['它把自己摊开，晒在你的画面里', '它找了个暖和地方坐下'],
  leaf: ['它拖着一片大叶子来了', '它举着叶子当伞，站到你旁边'],
  sleep: ['它团成一颗苔藓球，窝在你的画面里', '它打了个哈欠，靠着你坐下'],
};

/**
 * 给一段用户内容的回应。
 * @param seedKey 用来定种子的键（照片 id / 纸条 id），同一个键永远同一句
 */
export function replyFor(
  seedKey: string,
  ctx: { period: Period; mood: Mood; place?: string; kind?: 'photo' | 'note' | 'visit' },
): string {
  const rnd = mulberry32(hashSeed(seedKey + '|reply'));
  const opener = pickFrom(rnd, OPENER[ctx.period], OPENER.day[0]);
  const tail = pickFrom(rnd, TAIL[ctx.mood], TAIL.good[0]);
  const place = ctx.place ? `「${ctx.place}」` : '';
  if (ctx.kind === 'note') {
    return `${opener}。你写的它都看懂了${tail}。`;
  }
  if (ctx.kind === 'visit') {
    return `${opener}${place ? '，一起来到' + place : ''}${tail}。`;
  }
  return `${opener}${place ? '，一起去了' + place : ''}${tail}。`;
}

/** 出镜那一刻的旁白：按它当前正在做的事说 */
export function stageLine(seedKey: string, clip: ClipKey): string {
  const rnd = mulberry32(hashSeed(seedKey + '|stage'));
  return pickFrom(rnd, STAGE[clip], assetOf(clip).shot);
}

/**
 * 首页的情境化 CTA。sowii 的按钮会跟着当前场景变：
 * 画面里它在泡澡，按钮就是「邀请它来泡个泡泡浴」。
 */
export function inviteCta(characterName: string, clip: ClipKey): string {
  return `邀请${characterName}${assetOf(clip).invite}`;
}
