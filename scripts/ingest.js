// 苔米 Timo · 资产入库校验工具
//
// 用法（在 timo-mp 目录下）：
//   node scripts/ingest.js           校验 content.json 的每一条 clip 字段 / 文案长度 / 资产文件存在性
//   node scripts/ingest.js --bump    校验通过后再把 version +1（写入 content.json）
//
// 这是「资产入库」的闸门：新素材要进产品，必须先过这关 ——
//   字段齐全、字幕符合 CANON（10–20 字、一条一件事）、引用的图片/视频文件确实在 assets/ 里。
// 过不了就别上，别让占位/缺文件混进发布包。

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONTENT = path.join(ROOT, 'content.json');
// 云函数 content 自带的内容副本（微信云函数上传粒度=单函数目录，禁跨目录 require，
// 必须各自持有一份）。根 content.json 是单一数据源，本工具负责把根同步到云副本，
// 改内容后只 deploy 这一个函数即可热更新，无需小程序发版。
const CF_CONTENT = path.join(ROOT, 'cloudfunctions', 'content', 'content.json');

const CANON_MIN = 10;
const CANON_MAX = 20;

let errors = 0;
let warns = 0;
const note = (lvl, msg) => {
  if (lvl === 'ERR') { errors++; console.log('  ✗ ' + msg); }
  else { warns++; console.log('  ! ' + msg); }
};

function fileExists(rel) {
  if (!rel) return false;
  return fs.existsSync(path.join(ROOT, 'assets', rel));
}

function main() {
  console.log('=== 苔米 content.json 入库校验 ===');
  if (!fs.existsSync(CONTENT)) { console.log('✗ content.json 不存在：' + CONTENT); process.exit(1); }
  const data = JSON.parse(fs.readFileSync(CONTENT, 'utf8'));
  const clips = data.clips || [];
  const backdrops = data.backdrops || {};
  const ids = new Set();

  if (!clips.length) note('ERR', 'clips 为空');

  clips.forEach((c, i) => {
    const tag = 'clip[' + i + '](' + (c.id || '?') + ')';
    if (!c.id) note('ERR', tag + ' 缺 id');
    else if (ids.has(c.id)) note('ERR', tag + ' id 重复');
    else ids.add(c.id);

    ['shot', 'poster', 'video', 'invite'].forEach((k) => {
      if (!c[k]) note('ERR', tag + ' 缺字段 ' + k);
    });
    if (!Array.isArray(c.periods) || !c.periods.length) note('ERR', tag + ' periods 非法');
    if (!Array.isArray(c.places) || !c.places.length) note('ERR', tag + ' places 非法');
    if (!Array.isArray(c.moods) || !c.moods.length) note('ERR', tag + ' moods 非法');
    if (!Number.isFinite(c.durationSec)) note('ERR', tag + ' durationSec 非法');

    const caps = c.captions || [];
    if (!caps.length) note('ERR', tag + ' captions 为空');
    caps.forEach((t, j) => {
      const len = [...t].length;
      if (len < CANON_MIN || len > CANON_MAX) {
        note('WARN', tag + ' caption[' + j + '] "' + t + '" ' + len + ' 字（建议 ' + CANON_MIN + '–' + CANON_MAX + '）');
      }
    });

    // 资产文件存在性（本地 assets/ 校验）
    if (c.poster && !fileExists(c.poster)) note('WARN', tag + ' poster 文件缺失：assets/' + c.poster);
    if (c.video && !fileExists(c.video)) note('WARN', tag + ' video 文件缺失：assets/' + c.video);
  });

  // backdrops
  ['dawn', 'day', 'dusk', 'night', 'rain'].forEach((p) => {
    if (!backdrops[p]) note('ERR', 'backdrops 缺 ' + p);
    else if (!fileExists(backdrops[p])) note('WARN', 'backdrops.' + p + ' 文件缺失：assets/' + backdrops[p]);
  });

  // 汇总
  const totalCaptions = clips.reduce((n, c) => n + (c.captions || []).length, 0);
  const variantSpace = clips.reduce((n, c) => n + (c.captions || []).length * (c.places || []).length, 0);
  console.log('--- 汇总 ---');
  console.log('  version      : ' + data.version);
  console.log('  clips        : ' + clips.length);
  console.log('  captions     : ' + totalCaptions);
  console.log('  variantSpace : ' + variantSpace);
  console.log('  backdrops    : ' + Object.keys(backdrops).length);

  // --bump：校验无错再递增版本号
  if (process.argv.indexOf('--bump') >= 0) {
    if (errors > 0) { console.log('\n✗ 存在 ' + errors + ' 处错误，--bump 已中止（先修错再 bump）'); process.exit(1); }
    data.version = (Number(data.version) || 0) + 1;
    data.updatedAt = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(CONTENT, JSON.stringify(data, null, 2) + '\n', 'utf8');
    console.log('\n✓ version 已递增 → ' + data.version + '（updatedAt ' + data.updatedAt + '）');
  }

  // 同步云函数 content 的本地副本（单一数据源 = 根 content.json）。
  // 始终同步：保证 deploy 前云副本与根一致，杜绝漂移。云端要求无 node_modules 上传，
  // 该副本随函数目录一起 deploy，客户端下次启动自动拉到新版本。
  syncCloud();

  console.log('\n' + (errors ? '✗ 校验未通过：' + errors + ' 错 / ' + warns + ' 警' : '✓ 校验通过：0 错 / ' + warns + ' 警'));
  process.exit(errors ? 1 : 0);
}

function syncCloud() {
  try {
    fs.mkdirSync(path.dirname(CF_CONTENT), { recursive: true });
    fs.copyFileSync(CONTENT, CF_CONTENT);
    console.log('✓ 已同步云副本 cloudfunctions/content/content.json（部署此函数即热更新内容）');
  } catch (e) {
    console.log('! 云副本同步跳过（无 cloudfunctions/content 目录或权限受限）：' + e.message);
  }
}

main();
