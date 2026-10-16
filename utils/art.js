// 苔米 Timo · 美术资产映射（小程序版）
// 把角色/场景资产路径与时段氛围集中管理，页面只调语义接口。
const { hashSeed, periodOf, MOOD_TEXT } = require('./model');

// 时段氛围底色（与 timo-app/src/tokens.ts 的 ATMOS 一致）
const ATMOS = {
  dawn:  { base: '#1B2417', glow: 'rgba(214,170,110,0.34)', vignette: 'rgba(8,12,6,0.52)' },
  day:   { base: '#16201A', glow: 'rgba(156,190,121,0.30)', vignette: 'rgba(6,12,8,0.50)' },
  dusk:  { base: '#221A1A', glow: 'rgba(224,139,79,0.40)', vignette: 'rgba(10,6,4,0.60)' },
  night: { base: '#0E131A', glow: 'rgba(120,150,200,0.30)', vignette: 'rgba(3,6,12,0.66)' },
  rain:  { base: '#16201A', glow: 'rgba(156,190,121,0.30)', vignette: 'rgba(6,12,8,0.50)' },
};

// 皮肤 tint（带皮肤的角色走矢量回退，原色走真抠图）
const SKIN_TINT = {
  '原色苔米': '#86B25C', '雨后的苔米': '#6FA0D8', '雨林探险': '#3F9D7A',
  '雾沼苔': '#9BB59A', '初雪': '#DCE6EA',
};
const DEFAULT_TINT = '#86B25C';

/**
 * 功能描述：可选的远端资源基址
 *
 * 背景：单包 ≤ 2 MB（发布）/ 4 MB（预览）是微信硬上限，
 * 原色角色 PNG（4 张 × 1 MB+）+ 5 段 live mp4（合计 1.2 MB）
 * 单独就突破预览线。把这部分放到对象存储/COS/GitHub raw 上，
 * 在此处填入基址即可全部走远端；留空则仍走本地 assets/。
 *
 * 替换方法：
 * 1) 把 assets/char/* 与 assets/videos/* 上传到任意公开可读存储
 *    （建议放 CDN，带 hash 缓存；目录结构沿用 assets/char/ 与 assets/videos/）
 * 2) 把下方 REMOTE_ASSET_BASE 改成 'https://your.cdn/' 之类
 * 3) 重启即可，所有角色 / 视频 / 场景图都走远端
 *
 * 当前默认：留空 → 全部走本地
 */
const REMOTE_ASSET_BASE = '';   // ← 改成你的 CDN 基址，末尾带 /

function remoteOrLocal(subPath) {
  // 形如 '/assets/char/timo-cut-low.png'  →  REMOTE_ASSET_BASE + 'assets/char/timo-cut-low.png'
  if (!REMOTE_ASSET_BASE) return subPath;
  return REMOTE_ASSET_BASE + subPath.replace(/^\//, '');
}

function atmosFor(period) { return ATMOS[period] || ATMOS.day; }
function characterFor(mood) { return remoteOrLocal('/assets/char/timo-cut-' + (mood || 'good') + '.png'); }
// 心情氛围图：历史上有 4 张本地 jpg（assets/mood/），现统一收归到「时段氛围底色」接口，
// 不再额外依赖位图 —— 这样既消除死资产，也把包大小让给真正在用的 4 张角色 PNG 与 5 段视频。
// 保留函数名（向下兼容老调用方），内部直接复用 sceneBgFor(mood) 的语义。
function moodImageFor(mood) { return sceneBgFor(mood); }
function sceneVFor(clip) { return remoteOrLocal('/assets/scene/timo-scene-v-' + (clip || 'drink') + '.jpg'); }
// 与 sceneV 同 clip 的 live 视频（assets/videos 里 5 条竖屏低码率循环）——生活流靠它「活着」
function sceneVideoFor(clip) { return remoteOrLocal('/assets/videos/timo-cover-' + (clip || 'drink') + '.mp4'); }
function sceneBgFor(period) { return remoteOrLocal('/assets/scene/timo-scene-' + (period || 'day') + '.jpg'); }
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
  REMOTE_ASSET_BASE,    // 暴露给调试页和「我的」页说明当前走本地还是远端
};
