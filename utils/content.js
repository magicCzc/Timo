// 苔米 Timo · 内容清单加载器（小程序端）
//
// 读取 content.json（本地种子），运行时经云函数「content」拉取最新清单并缓存到 wx.storage。
// 这是排片引擎（schedule.js）与美术映射（art.js）的【唯一内容数据源】，
// 原先散落在 library.js / art.js 里的硬编码 clip 文案、地点、场景图路径，全部迁移到这里。
//
// 资产入库闭环：
//   - 加一段新画面 = 在 content.json 加一条 clip + 传素材文件到 assets/（不改代码、不发版）
//   - 想「热更新」不用小程序审核 = 改 content.json → scripts/ingest.js（校验+同步云副本+bump）
//     → 重新部署 cloudfunctions/content（云端即时生效，客户端下次启动自动拉取）
//
// 安全约定：模块加载期绝不碰 wx（_spec.js 在 node 下跑、wx 是桩件）；
//          云端拉取只在 load()（运行时由 app.js 调用）里发生，失败/离线静默回落本地 seed。
const { ASSETS, FEATURES } = require('./config');

// 本地种子（跟随代码仓库，保证断网/预览也能跑）
let SEED = { version: 0, updatedAt: '', note: '', clips: [], backdrops: {} };
try {
  SEED = require('../content.json');
} catch (e) {
  SEED = { version: 0, updatedAt: '', note: '', clips: [], backdrops: {} };
}

// 当前生效数据集（默认本地 seed；load() 拉到云端后整体替换）
let DATA = SEED;

// 索引（install 时重建）
let BY_ID = {};
let clips = [];
let backdrops = {};
let VARIANT_SPACE = 0;

function cdnBase() {
  return (ASSETS && ASSETS.cdnBase) || '';
}

// 资产相对路径（content.json 里如 "scene/timo-scene-v-wake.jpg"）→ 完整路径。
// 本地：/assets/<rel>；配 CDN（config.ASSETS.cdnBase, 末尾带 /）：<cdnBase>/assets/<rel>。
function assetUrl(rel) {
  if (!rel) return '';
  const local = '/assets/' + rel;
  const base = cdnBase();
  return base ? base.replace(/\/$/, '') + local : local;
}

// 用一份数据重建全部索引（云端拉到新数据或本地 seed 都用它）
function install(data) {
  DATA = data || SEED;
  BY_ID = {};
  clips = DATA.clips || [];
  backdrops = DATA.backdrops || {};
  clips.forEach((c) => { BY_ID[c.id] = c; });
  VARIANT_SPACE = clips.reduce(
    (n, c) => n + (c.captions || []).length * (c.places || []).length, 0
  );
}
install(SEED);

// ---- 内容查询（排片引擎用） ----
function clipOf(id) { return BY_ID[id] || clips[0] || {}; }
function clipsForPeriod(p) {
  const hit = clips.filter((c) => (c.periods || []).indexOf(p) >= 0);
  return hit.length ? hit : clips;
}

// ---- 资产解析（美术映射用） ----
function posterOf(clip) { return assetUrl(clipOf(clip).poster || ''); }
function videoOf(clip) { return assetUrl(clipOf(clip).video || ''); }
function backdropOf(period) { return assetUrl(backdrops[period] || backdrops.day || ''); }

// ---- 云端拉取（运行时；模块加载期不调用） ----
// 流程：先用上次缓存热身（离线也能用最近一次拉到的内容）→ 调云函数（带本地版本号）→
//       有新版本则重装 + 写回 wx.storage；unchanged / 失败 / 未配云 全部静默回落本地。
function load() {
  // v0.3 修复：必须先过 api.ready()（内部 wx.cloud.init）—— 否则报
  // "Cloud API isn't enabled, please call wx.cloud.init first"。
  // 未配云 / init 失败 → 静默回落本地 seed（与全项目"断网照常"纪律一致）。
  const api = require('./api');
  if (!api.ready() || typeof wx === 'undefined' || !wx.cloud || !wx.cloud.callFunction) {
    return Promise.resolve(false);
  }
  try {
    const cached = wx.getStorageSync('timo_content');
    if (cached && cached.version && cached.clips && cached.backdrops) install(cached);
  } catch (e) { /* 缓存读不到就用 seed */ }
  return wx.cloud.callFunction({ name: 'content', data: { version: SEED.version } })
    .then((res) => {
      const r = res && res.result;
      if (!r || !r.ok) return false;
      if (r.unchanged) return false;
      if (r.clips && r.backdrops) {
        install({
          version: r.version, updatedAt: r.updatedAt, note: r.note,
          clips: r.clips, backdrops: r.backdrops,
        });
        try { wx.setStorageSync('timo_content', DATA); } catch (e) {}
        return true;
      }
      return false;
    })
    .catch(() => false);
}

module.exports = {
  // 静态快照（供检视 / 向后兼容；实时数据以函数为准）
  version: SEED.version,
  updatedAt: SEED.updatedAt,
  note: SEED.note,
  clips,
  backdrops,
  VARIANT_SPACE,
  // 查询 / 解析（实时，随 load() 更新）
  clipOf,
  clipsForPeriod,
  posterOf,
  videoOf,
  backdropOf,
  assetUrl,
  load,
  install,
  // —— 向后兼容排片引擎（schedule.js 经 library.js 引用）的命名 ——
  ASSETS: clips,
  assetOf: clipOf,
  assetsForPeriod: clipsForPeriod,
};
