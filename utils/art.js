// 苔米 Timo · 美术资产映射（小程序版）
// 把角色/场景资产路径与时段氛围集中管理，页面只调语义接口。
const { hashSeed, periodOf, MOOD_TEXT } = require('./model');
// 资产路径统一走 content.js：读取 content.json（入库表）+ config.ASSETS.cdnBase。
const content = require('./content');

// 时段氛围底色（与 timo-app/src/tokens.ts 的 ATMOS 一致）
const ATMOS = {
  dawn:  { base: '#1B2417', glow: 'rgba(214,170,110,0.34)', vignette: 'rgba(8,12,6,0.52)' },
  day:   { base: '#16201A', glow: 'rgba(156,190,121,0.30)', vignette: 'rgba(6,12,8,0.50)' },
  dusk:  { base: '#221A1A', glow: 'rgba(224,139,79,0.40)', vignette: 'rgba(10,6,4,0.60)' },
  night: { base: '#0E131A', glow: 'rgba(120,150,200,0.30)', vignette: 'rgba(3,6,12,0.66)' },
  rain:  { base: '#16201A', glow: 'rgba(156,190,121,0.30)', vignette: 'rgba(6,12,8,0.50)' },
};

/* v0.2：四季是整屏氛围，不是一个「秋」标签（圣经 §1.1 / §1.4）。
   季节改的是光晕的色相：春偏嫩绿、夏偏浓绿、秋偏琥珀、冬偏冷蓝。
   底色与暗角只做极轻的位移 —— 换季应该是"忽然觉得光线不一样了"，不是换皮肤。
   只吃 rgba 的 alpha，保持各时段原有的浓淡关系。 */
const SEASON_GLOW = {
  spring: '198,216,132',
  summer: '150,204,104',
  autumn: '228,170,88',
  winter: '168,196,224',
};
const SEASON_BASE_SHIFT = { spring: 6, summer: 0, autumn: -4, winter: -8 };

function shiftHex(hex, delta) {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v) => Math.max(0, Math.min(255, v));
  const r = cl(((n >> 16) & 255) + delta);
  const g = cl(((n >> 8) & 255) + delta);
  const b = cl((n & 255) + delta);
  return '#' + [r, g, b].map((v) => ('0' + v.toString(16)).slice(-2)).join('');
}

function atmosFor(period, season) {
  const a = ATMOS[period] || ATMOS.day;
  if (!season || !SEASON_GLOW[season]) return a;
  const alpha = (a.glow.match(/,\s*([\d.]+)\)$/) || [])[1] || '0.3';
  return {
    base: shiftHex(a.base, SEASON_BASE_SHIFT[season] || 0),
    glow: 'rgba(' + SEASON_GLOW[season] + ',' + alpha + ')',
    vignette: a.vignette,
  };
}

// 皮肤 tint（带皮肤的角色走矢量回退，原色走真抠图）
const SKIN_TINT = {
  '原色苔米': '#86B25C', '雨后的苔米': '#6FA0D8', '雨林探险': '#3F9D7A',
  '雾沼苔': '#9BB59A', '初雪': '#DCE6EA',
};
const DEFAULT_TINT = '#86B25C';

/**
 * 资产路径统一走 content.js（读取 content.json 入库表 + config.ASSETS.cdnBase）。
 * content.json 是资产入库表：加一段画面 = 加一条数据 + 传文件，不再改代码。
 * 不再在此处硬编码任何场景图/视频路径（旧 REMOTE_ASSET_BASE 已废弃，CDN 基址统一到 config.ASSETS.cdnBase）。
 */

function characterFor(mood) { return content.assetUrl('char/timo-cut-' + (mood || 'good') + '.png'); }
// 心情氛围图：历史上有 4 张本地 jpg（assets/mood/），现统一收归到「时段氛围底色」接口，
// 不再额外依赖位图 —— 这样既消除死资产，也把包大小让给真正在用的角色与场景图。
// 保留函数名（向下兼容老调用方），内部直接复用 backdropOf(period) 的语义。
function moodImageFor(mood) { return content.backdropOf(mood); }
function sceneVFor(clip) { return content.posterOf(clip); }
// 与 sceneV 同 clip 的 live 视频（content.json 里 5 条竖屏低码率循环）——生活流靠它「活着」
function sceneVideoFor(clip) { return content.videoOf(clip); }
function sceneBgFor(period) { return content.backdropOf(period); }
function skinTint(name) { return (name && SKIN_TINT[name]) || DEFAULT_TINT; }

// 记忆盒/封面确定性落帧：晨/昼/暮/夜/雨
const ORDER = ['dawn', 'day', 'dusk', 'night', 'rain'];
const MOOD_BIAS = { great: 0, good: 1, flat: 3, low: 4 };
function variantFor(seed, mood) {
  mood = mood || 'good';
  return ORDER[(hashSeed(seed) + (MOOD_BIAS[mood] || 0)) % 5];
}

// 5 段 live → 竖版海报（已在 assets/scene 落地）
const CLIP_ORDER = ['wake', 'drink', 'sun', 'leaf', 'sleep'];
function clipCoverFor(id) { return CLIP_ORDER[hashSeed(id) % CLIP_ORDER.length]; }

module.exports = {
  ATMOS, atmosFor, characterFor, moodImageFor, sceneVFor, sceneVideoFor, sceneBgFor,
  skinTint, variantFor, clipCoverFor, periodOf, MOOD_TEXT,
};
