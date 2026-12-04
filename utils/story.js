// 苔米 Timo · 故事卡片（小程序版）
// 移植自 timo-app/src/story.ts
const { hashSeed, mulberry32, pickFrom } = require('./model');

// v0.2：出门改「短途」——20–90 分钟、不跨夜。原「1–2 天、整天消失」已作废。
// 依据《苔米圣经》§3.3：短途只吃掉当天 2–6 条字幕，其余生活流照常，苔友任何时候打开都不会看到空页。
const STORIES = [
  { id: 'st_1', name: '溪水源头', subtitle: '它想去看看这条溪到底从哪儿来', series: '苔原系列', coverSeed: 'story-stream' },
  { id: 'st_2', name: '南坡落叶林', subtitle: '落叶底下也许藏着点什么', series: '苔原系列', coverSeed: 'story-leaves' },
  { id: 'st_3', name: '老树桩的住户', subtitle: '它想去拜访住在树桩里的那位邻居', series: '苔原系列', coverSeed: 'story-stump' },
];

// 短途时长候选（分钟）。上限 90 = 圣经 §2.4「离开不超过 2 小时」的一半，留足冗余
const AWAY_DURATIONS = [20, 30, 45, 60, 75, 90];

function storyOf(id) {
  return STORIES.find((s) => s.id === id) || STORIES[0];
}

const SOUVENIRS = {
  st_1: ['一块被水磨圆的石子', '一捧清冽的泉水', '溪底捡到的螺丝壳', '一片顺流而下的苔'],
  st_2: ['一片完整的红枫叶', '落叶堆底的橡果', '一片带霜的叶子', '一截空心的小枝'],
  st_3: ['一枚树桩的年轮薄片', '邻居送的苔饼', '一小块琥珀色树脂', '写着看不懂字的树皮'],
};

// 文案必须过《苔米圣经》§4.3：禁「它说」（红线1）、禁对苔友喊话（红线2）。
// v0.2 修掉了两条违规原文案：'它说很快就回来，让你别担心'（它说 + 喊话）、
// '它一进门就把东西举给你看' / '它把带回的东西推到你面前'（对着苔友表演）。
const DEPART_LINES = [
  '它把两片叶子压低，像是道别',
  '它回头看了一眼，然后走了',
  '它背着一小片苔就出发了',
  '它顺着溪边那条小路走远了',
];

const RETURN_LINES = [
  '它回来了，身上带着外面的味道',
  '它一进门就把东西举得高高的',
  '它看起来累，但很得意',
  '它把带回的东西摆在了门口',
];

// 短途时长：由 tripId 决定，20–90 分钟
function awayMinutesOf(tripId) {
  const rnd = mulberry32(hashSeed(tripId + '|minutes'));
  return AWAY_DURATIONS[Math.floor(rnd() * AWAY_DURATIONS.length)];
}

// 回来时刻 = 出发时刻 + 短途时长（不再跨天）
function returnAtOf(startedAt, minutes, tripId) {
  const mins = minutes || awayMinutesOf(tripId);
  return startedAt + mins * 60 * 1000;
}

function departLine(tripId) {
  return pickFrom(mulberry32(hashSeed(tripId + '|depart')), DEPART_LINES, DEPART_LINES[0]);
}

function returnLine(tripId) {
  return pickFrom(mulberry32(hashSeed(tripId + '|back')), RETURN_LINES, RETURN_LINES[0]);
}

function souvenirOf(tripId, storyId) {
  const pool = SOUVENIRS[storyId] || SOUVENIRS.st_1;
  return pickFrom(mulberry32(hashSeed(tripId + '|souvenir')), pool, pool[0]);
}

function countdownTo(returnAt, now) {
  now = now || Date.now();
  const mins = Math.round((returnAt - now) / 60000);
  if (mins <= 0) return '它该回来了';
  if (mins < 60) return mins + ' 分钟后';
  const h = Math.floor(mins / 60);
  if (h < 24) return h + ' 小时后';
  return Math.floor(h / 24) + ' 天后';
}

module.exports = {
  STORIES, AWAY_DURATIONS, storyOf, awayMinutesOf, returnAtOf, departLine, returnLine, souvenirOf, countdownTo,
};
