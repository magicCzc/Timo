// 苔米 Timo · 领域模型（小程序版，纯函数，无原生依赖）
// 移植自 timo-app/src/model.ts

function pad2(n) { return String(n).padStart(2, '0'); }

function relTime(ts, now) {
  now = now || Date.now();
  const d = Math.floor((now - ts) / 60000);
  if (d < 1) return '刚刚';
  if (d < 60) return d + ' 分钟前';
  const h = Math.floor(d / 60);
  if (h < 24) return h + ' 小时前';
  return Math.floor(h / 24) + ' 天前';
}

function clockTime(ts) {
  const t = new Date(ts);
  return pad2(t.getHours()) + ':' + pad2(t.getMinutes());
}

function dayISO(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function periodOfMinutes(min) {
  if (min < 6 * 60) return 'night';
  if (min < 11 * 60) return 'dawn';
  if (min < 17 * 60) return 'day';
  if (min < 21 * 60) return 'dusk';
  return 'night';
}

function periodOf(ts) {
  ts = ts || Date.now();
  const d = new Date(ts);
  return periodOfMinutes(d.getHours() * 60 + d.getMinutes());
}

const PERIOD_LABEL = { dawn: '清晨', day: '白天', dusk: '傍晚', night: '夜里' };

function countdown(mins) {
  if (mins <= 0) return '就快了';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return m + ' 分钟后';
  if (m === 0) return h + ' 小时后';
  return h + ' 小时 ' + m + ' 分钟后';
}

// xmur3
function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFrom(rnd, arr, fallback) {
  if (!arr || !arr.length) return fallback;
  return arr[Math.floor(rnd() * arr.length)] || arr[0] || fallback;
}

const MOOD_TEXT = {
  great: '心情很好', good: '心情不错', flat: '有点发呆', low: '心情不太好',
};
const MOOD_ACT = {
  great: '活蹦乱跳', good: '晒太阳发呆', flat: '在打盹', low: '缩成一团',
};
const MOOD_WHISPER = {
  great: '苔米今天精神饱满，在苔原里东逛西逛',
  good: '苔米心情不错，慢悠悠地晒着太阳',
  flat: '苔米有点提不起劲，缩成一团',
  low: '苔米今天不太舒服，想躲起来',
};

const band = (v) =>
  v > 66 ? { k: 'high', label: '充足' } : v >= 34 ? { k: 'mid', label: '中等' } : { k: 'low', label: '偏弱' };

module.exports = {
  MOOD_TEXT, MOOD_ACT, MOOD_WHISPER, PERIOD_LABEL,
  relTime, clockTime, dayISO, periodOfMinutes, periodOf, countdown,
  hashSeed, mulberry32, pickFrom, band,
  moodText: (m) => MOOD_TEXT[m],
  moodAct: (m) => MOOD_ACT[m],
  moodWhisper: (m) => MOOD_WHISPER[m],
};
