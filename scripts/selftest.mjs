/**
 * 苔米 Timo · 零依赖自检
 *
 * 为什么不用 jest：本项目跑在 Windows 开发机上，每多一个测试依赖就多一条安装链路。
 * 而真正值得用自动化测试钉死的，是「排片引擎」这类纯逻辑——它决定了产品是否成立
 * （同一天能否稳定重放、是否真的到点才出现、过期是否符合 24 小时约定）。
 *
 * 做法：用工程自带的 tsc 把三个不依赖 React Native 的纯逻辑文件编译出来，
 * 再用 Node 直接跑断言。`npm run selftest` 一条命令，装依赖之外零额外要求。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const OUT = path.join(root, '.selftest-build');

const require = createRequire(import.meta.url);

let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`  \x1b[32mPASS\x1b[0m ${name}`);
  } else {
    fail += 1;
    failures.push(`${name}${detail ? ' — ' + detail : ''}`);
    console.log(`  \x1b[31mFAIL\x1b[0m ${name}${detail ? ' — ' + detail : ''}`);
  }
}

function group(title) {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

/* ---------- 1. 把纯逻辑编译成 CommonJS ---------- */
group('编译被测模块');
const tscBin = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
if (!existsSync(tscBin)) {
  console.error('找不到 TypeScript，请先 npm install');
  process.exit(1);
}
// 注意：不做目录清理。这台机器上 rmSync 会被安全删除守卫拦下（历史上踩过），
// 而 tsc 本来就是覆盖写，残留文件不影响只 require 三个模块。
execFileSync(process.execPath, [
  tscBin,
  'src/model.ts', 'src/library.ts', 'src/schedule.ts', 'src/respond.ts', 'src/story.ts', 'src/data.ts',
  '--outDir', '.selftest-build',
  '--module', 'commonjs',
  '--target', 'es2020',
  '--moduleResolution', 'node',
  '--skipLibCheck',
  '--esModuleInterop',
], { cwd: root, stdio: 'pipe' });
console.log('  compiled → .selftest-build/');

const model = require(path.join(OUT, 'model.js'));
const library = require(path.join(OUT, 'library.js'));
const S = require(path.join(OUT, 'schedule.js'));

const { dayISO, relTime, clockTime, countdown, periodOfMinutes, MOOD_TEXT } = model;
const { ASSETS, VARIANT_SPACE, assetsForPeriod } = library;
const { planDay, todayAt, startOfDay, shiftDay, derivedMood, CLIP_TTL } = S;
const { replyFor, inviteCta, stageLine } = require(path.join(OUT, 'respond.js'));
const ST = require(path.join(OUT, 'story.js'));

/* ---------- 2. 排片的基本契约 ---------- */
const ISO = '2026-10-12';
const CID = 'c_1';

group('排片确定性');
const planA = planDay(ISO, CID);
const planB = planDay(ISO, CID);
check('同一天同一角色，两次算出完全相同的排片', JSON.stringify(planA) === JSON.stringify(planB));
check('dayISO 稳定', dayISO(startOfDay(ISO)) === ISO, dayISO(startOfDay(ISO)));
const planOther = planDay('2026-10-13', CID);
check('换一天换一份排片', JSON.stringify(planA) !== JSON.stringify(planOther));
const planOtherChar = planDay(ISO, 'c_2');
check('换一只数字生命换一份排片', JSON.stringify(planA) !== JSON.stringify(planOtherChar));

group('排片结构（v0.2 新模型：15 分钟 1 条，6:30–21:30 共 61 帧）');
check('每天 61 帧（6:30–21:30 每 15 分钟一条）', planA.length === 61, `实际 ${planA.length}`);
check('每条都有稳定 id（日期#序号）', planA.every(c => c.id === `${ISO}#${c.slot}`));
check('时间对齐 15 分钟整刻（:00/:15/:30/:45）', planA.every(c => new Date(c.time).getMinutes() % 15 === 0));
check('时间在营业区间内且不越界', planA.every(c => {
  const t = new Date(c.time);
  const min = t.getHours() * 60 + t.getMinutes();
  return min >= 6 * 60 + 30 && min <= 21 * 60 + 30;
}));
check('严格按时间递增', planA.every((c, i) => i === 0 || planA[i - 1].time < c.time));
check('每条存活满 24 小时', planA.every(c => c.expiresAt - c.time === CLIP_TTL));
check('相邻两条间隔恰为 15 分钟', planA.every((c, i) => i === 0 || (c.time - planA[i - 1].time) === 15 * 60000));
// 61 帧远超文案池，复用是必然的；契约是「相邻生活帧不撞句」（mp 实测 14:45/14:15 邻近撞句穿帮）
{
  const life = planA.filter(c => !c.away);
  const adjacentDup = life.some((c, i) => i > 0 && life[i - 1].caption === c.caption);
  check('相邻生活帧字幕不撞句', !adjacentDup);
  // night 段素材池只有 sleep，「宁可重复素材也不能丢帧」——不做三连同素材断言
}

group('画面与天色一致（防穿帮；away 状态帧除外）');
check('每个生活帧都落在素材允许的时段内', planA.filter(c => !c.away).every(c => {
  const t = new Date(c.time);
  const p = periodOfMinutes(t.getHours() * 60 + t.getMinutes());
  return assetsForPeriod(p).some(a => a.id === c.clip);
}));
check('每个时段都有可用素材', ['dawn', 'day', 'dusk', 'night'].every(p => assetsForPeriod(p).length > 0));
check('away 帧只可能是 depart/during/return 三种边', planA.filter(c => c.away).every(c =>
  c.awayEdge === 'depart' || c.awayEdge === 'during'));
check('return 边挂在普通生活帧上（away=false + awayEdge=return）', planA.every(c =>
  c.awayEdge !== 'return' || !c.away));

group('素材库');
check('素材不少于 5 条', ASSETS.length >= 5, `实际 ${ASSETS.length}`);
check('每种心情都有文案', ASSETS.every(a => a.captions.length >= 4 && a.places.length >= 2));
check('文案组合空间足够大（>=100）', VARIANT_SPACE >= 100, `实际 ${VARIANT_SPACE}`);

/* ---------- 3. 时间推进：这是产品成立的关键 ---------- */
group('随时间自然增长（它不等你打开）');
const at = (isoStr, hh, mm) => new Date(`${isoStr}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`).getTime();
const morning = todayAt(at(ISO, 8, 0), CID);
const noon = todayAt(at(ISO, 13, 0), CID);
const evening = todayAt(at(ISO, 22, 0), CID);
const midnight = todayAt(at(ISO, 23, 59), CID);

check('早上看到的比中午少', morning.visible.length <= noon.visible.length, `${morning.visible.length} vs ${noon.visible.length}`);
check('中午看到的比晚上少', noon.visible.length <= evening.visible.length, `${noon.visible.length} vs ${evening.visible.length}`);
check('早上还有「下一段」', !!morning.next);
check('剩余数量随时间递减', morning.remaining >= evening.remaining, `${morning.remaining} → ${evening.remaining}`);
check('深夜没有「下一段」了', midnight.next === undefined);
check('今天的总数等于排片数', evening.total === planDay(ISO, CID).length);
check('剩余 + 已出现在今天的数量守恒', morning.remaining + countToday(morning.visible, ISO) === morning.total);

function countToday(list, iso) {
  return list.filter(c => c.dayISO === iso).length;
}

group('跨天窗口（凌晨不该是一条都没有）');
const d3am = todayAt(at(ISO, 3, 0), CID);
check('凌晨 3 点仍能看到昨夜的片段', d3am.visible.length > 0, `实际 ${d3am.visible.length}`);
check('凌晨看到的都是昨天/今天已发生的片段', d3am.visible.every(c => c.time <= at(ISO, 3, 0)));
check('已过期的片段不会出现在流里', d3am.visible.every(c => c.expiresAt > at(ISO, 3, 0)));

group('过期');
const fresh = planDay(ISO, CID)[0];
check('片段在出现 24 小时后过期', todayAt(fresh.expiresAt + 1, CID).visible.every(c => c.id !== fresh.id));

group('出门期间（生活流安静下来）');
const home = todayAt(at(ISO, 13, 0), CID);
const away = S.quietened(home);
check('quietened 清空可见片段', away.visible.length === 0);
check('quietened 没有「下一段」', away.next === undefined);
check('quietened 剩余为 0', away.remaining === 0 && away.total === 0);
check('quietened 不改原对象（世界照旧，只是不展示）', home.visible.length > 0 && home.next !== undefined);
check('quietened 可复现', JSON.stringify(away) === JSON.stringify(S.quietened(home)));

group('回应引擎（它对你世界的反应）');
const ctx = { period: 'day', mood: 'good', place: '溪边', kind: 'photo' };
const r1 = replyFor('photo_a', ctx);
const r2 = replyFor('photo_a', ctx);
check('同一张照片永远同一句回应', r1 === r2);
check('换一张照片换一句回应', replyFor('photo_b', ctx) !== r1);
check('回应带上了地点', r1.includes('溪边'), r1);
check('不同时段语气不同', replyFor('p1', { ...ctx, period: 'night' }) !== replyFor('p1', { ...ctx, period: 'dawn' }));
check('心情缀句随心情变化', replyFor('p2', { ...ctx, mood: 'great' }) !== replyFor('p2', { ...ctx, mood: 'low' }));
check('回应非空且长度合理', r1.length > 8 && r1.length < 60, `${r1.length} 字`);
check('邀请 CTA 带上角色名与场景动宾', inviteCta('苔米', 'drink').includes('苔米') && inviteCta('苔米', 'drink').length > 5, inviteCta('苔米', 'drink'));
check('五种素材都有邀请文案', ['wake', 'drink', 'sun', 'leaf', 'sleep'].every(k => inviteCta('苔米', k).length > 5));
check('出镜旁白确定且非空', stageLine('x', 'sun') === stageLine('x', 'sun') && stageLine('x', 'sun').length > 4);

group('故事卡片（v0.2 短途化：20–90 分钟，不跨天）');
const startedAt = new Date('2026-10-12T20:10:00').getTime();
check('归来时刻可复现', ST.returnAtOf(startedAt, 45, 'tp_a') === ST.returnAtOf(startedAt, 45, 'tp_a'));
check('归来 = 出发 + 短途时长（不跨天）', ST.returnAtOf(startedAt, 45, 'tp_a') === startedAt + 45 * 60000);
check('短途时长候选只有 20–90 分钟', JSON.stringify(ST.AWAY_DURATIONS) === JSON.stringify([20, 30, 45, 60, 75, 90]));
check('awayMinutesOf 落在候选内', ST.AWAY_DURATIONS.includes(ST.awayMinutesOf('tp_a')));
check('出发/归来台词可复现', ST.departLine('tp_a') === ST.departLine('tp_a') && ST.returnLine('tp_a') === ST.returnLine('tp_a'));
check('台词不含「它说」与对苔友喊话', [ST.departLine('tp_a'), ST.returnLine('tp_a')]
  .every(l => !l.includes('它说') && !l.includes('给你') && !l.includes('别担心')));
check('纪念品可复现且非空', ST.souvenirOf('tp_a', 'st_1') === ST.souvenirOf('tp_a', 'st_1') && ST.souvenirOf('tp_a', 'st_1').length > 3, ST.souvenirOf('tp_a', 'st_1'));
check('不同故事带回不同东西', ST.souvenirOf('tp_a', 'st_1') !== ST.souvenirOf('tp_a', 'st_2'));
check('故事库 3 张且都有封面种子', ST.STORIES.length === 3 && ST.STORIES.every(s => !!s.coverSeed));
check('倒计时文案', ST.countdownTo(startedAt + 3 * 3600 * 1000, startedAt) === '3 小时后', ST.countdownTo(startedAt + 3 * 3600 * 1000, startedAt));
check('已到点显示「该回来了」', ST.countdownTo(startedAt - 1, startedAt) === '它该回来了');

group('v0.2 短途窗口（系统随机，不由苔友发起）');
{
  // 60 天连跑：统计窗口合法性
  let withAway = 0;
  let consecutive = 0;
  let badRange = 0;
  let prevAway = false;
  for (let i = 0; i < 60; i++) {
    const iso = shiftDay(ISO, i);
    const w = S.awayWindowOf(iso, CID);
    if (w) {
      withAway += 1;
      if (prevAway) consecutive += 1;
      if (w.minutes < 20 || w.minutes > 90) badRange += 1;
      if (w.startMin < 8 * 60 + 30 || w.endMin > 18 * 60 + 30) badRange += 1;
    }
    prevAway = !!w;
  }
  check('60 天里有 3–25 天出门（≈4–5 天一次）', withAway >= 3 && withAway <= 25, `实际 ${withAway} 天`);
  check('不连续两天出门', consecutive === 0, `连续 ${consecutive} 次`);
  check('窗口都在 20–90 分钟、8:30–18:30 内', badRange === 0, `越界 ${badRange} 次`);
  const w0 = S.awayWindowOf(ISO, CID);
  check('短途窗口可复现（同一天同结果）', JSON.stringify(w0) === JSON.stringify(S.awayWindowOf(ISO, CID)));
}

group('v0.2 串门（匿名 · 系统随机）');
{
  let visits = 0;
  let withVisitAndAway = 0;
  let badTime = 0;
  for (let i = 0; i < 60; i++) {
    const iso = shiftDay(ISO, i);
    const ev = S.visitEventOf(iso, CID);
    if (ev) {
      visits += 1;
      if (S.awayWindowOf(iso, CID)) withVisitAndAway += 1;
      if (ev.atMin < 14 * 60 + 30 || ev.atMin > 18 * 60 + 30 || ev.atMin % 15 !== 0) badTime += 1;
      // 匿名红线：事件本身不得携带任何主人/名字字段
      if (JSON.stringify(ev).match(/name|owner|avatar/i)) badTime += 1;
    }
  }
  check('60 天里有 2–24 天有串门（≈4–7 天一次）', visits >= 2 && visits <= 24, `实际 ${visits} 天`);
  check('出门当天不串门', withVisitAndAway === 0, `冲突 ${withVisitAndAway} 次`);
  check('串门落在下午整刻且不带任何身份字段', badTime === 0, `越界 ${badTime} 次`);
}

group('v0.2 季节随日历（不随机）');
check('3 月是春天', S.seasonOf(new Date(2026, 2, 15).getTime()) === 'spring');
check('7 月是夏天', S.seasonOf(new Date(2026, 6, 15).getTime()) === 'summer');
check('10 月是秋天', S.seasonOf(new Date(2026, 9, 12).getTime()) === 'autumn');
check('12 月是冬天', S.seasonOf(new Date(2026, 11, 12).getTime()) === 'winter');

group('v0.2 纪念日只认 100 / 365');
check('100 天有纪念帧文案', !!S.milestoneOf(100));
check('365 天有纪念帧文案', !!S.milestoneOf(365));
check('99 / 366 / 0 天都没有', !S.milestoneOf(99) && !S.milestoneOf(366) && !S.milestoneOf(0));
check('纪念帧混在生活流里（不额外插页、总数仍是 61）', S.planDay(ISO, CID, { bondDays: 100 }).length === 61);
{
  const ms = S.planDay(ISO, CID, { bondDays: 100 }).find(c => c.milestone);
  check('纪念帧落在 16:30、语义是「它做了什么」', !!ms && new Date(ms.time).getMinutes() === 30 && new Date(ms.time).getHours() === 16
    && !ms.caption.includes('恭喜') && !ms.caption.includes('坚持'), ms && ms.caption);
}

group('v0.2 视频窗（2 小时一帧）');
{
  const six30 = new Date(2026, 9, 12, 6, 30).getTime();
  const eight29 = new Date(2026, 9, 12, 8, 29).getTime();
  const eight30At = new Date(2026, 9, 12, 8, 30).getTime();
  check('6:30 属于第一个窗', S.videoWindowOf(six30).key === '2026-10-12#0');
  check('8:29 仍属第一个窗', S.videoWindowOf(eight29).key === '2026-10-12#0');
  check('一天 8 个窗', S.windowsToday(six30).total === 8);
  const six29 = new Date(2026, 9, 12, 6, 29).getTime();
  check('6:29 时还剩 8 个窗（下一窗 6:30 开始）', S.windowsToday(six29).left === 8 && S.windowsToday(six29).next === six30);
  check('6:30 整点这一窗已开始（还剩 7 段）', S.windowsToday(six30).left === 7 && S.windowsToday(six30).next === eight30At);
  const night = new Date(2026, 9, 12, 23, 0).getTime();
  check('收束后没有下一个窗', S.nextWindowAt(night) === null);
}

/* ---------- 4. 派生与工具函数 ---------- */
group('派生状态');
check('derivedMood 在片段为空时回落到基线', derivedMood([], 'low') === 'low');
check('derivedMood 取最近片段里占多数的心情', derivedMood([
  { mood: 'great' }, { mood: 'great' }, { mood: 'flat' },
], 'low') === 'great');
check('MOOD_TEXT 覆盖四种心情', Object.keys(MOOD_TEXT).length === 4 && !!(MOOD_TEXT.good && MOOD_TEXT.low));

group('工具函数');
check('relTime：刚刚', relTime(Date.now(), Date.now()) === '刚刚');
check('relTime：分钟', relTime(Date.now() - 5 * 60000, Date.now()) === '5 分钟前');
check('relTime：跨天', relTime(Date.now() - 26 * 3600 * 1000, Date.now()) === '1 天前');
check('clockTime 补零', clockTime(new Date(2026, 9, 12, 9, 5).getTime()) === '09:05');
check('countdown：分钟', countdown(45) === '45 分钟后');
check('countdown：整小时', countdown(120) === '2 小时后');
check('countdown：时分混合', countdown(80) === '1 小时 20 分钟后');
check('shiftDay 往前一天', shiftDay(ISO, -1) === '2026-10-11', shiftDay(ISO, -1));
check('periodOfMinutes 边界', periodOfMinutes(0) === 'night' && periodOfMinutes(12 * 60) === 'day' && periodOfMinutes(19 * 60) === 'dusk');

/* ---------- 5. 健壮性：不能因为异常输入就把 App 打崩 ---------- */
group('健壮性');
try {
  const weird = planDay('2026-02-29', CID); // 闰日
  check('闰日也能排片', weird.length === 61);
} catch (e) {
  check('闰日也能排片', false, String(e && e.message));
}
try {
  const empty = derivedMood([], 'great');
  check('空流不抛异常', empty === 'great');
} catch (e) {
  check('空流不抛异常', false, String(e && e.message));
}
try {
  const p = planDay(ISO, CID);
  const same = JSON.stringify(planDay(ISO, CID).map(x => `${x.time}|${x.clip}|${x.caption}`)) === JSON.stringify(p.map(x => `${x.time}|${x.clip}|${x.caption}`));
  check('重复调用不产生漂移', same);
} catch (e) {
  check('重复调用不产生漂移', false, String(e && e.message));
}

/* ---------- 6. 一周连跑，确认长期不会退化 ---------- */
group('连续 14 天排片健康度（v0.2 新模型）');
let bad = 0;
for (let i = 0; i < 14; i++) {
  const iso = shiftDay(ISO, i);
  const plan = planDay(iso, CID);
  const life = plan.filter(c => !c.away);
  const adjacentDup = life.some((c, k) => k > 0 && life[k - 1].caption === c.caption);
  const ok = plan.length === 61
    && plan.every((c, k) => k === 0 || plan[k - 1].time < c.time)
    && plan.every(c => new Date(c.time).getMinutes() % 15 === 0)
    && !adjacentDup
    && plan.every(c => c.expiresAt - c.time === CLIP_TTL);
  if (!ok) bad += 1;
}
check('14 天全部满足 61 帧/递增/整刻/邻近不撞句', bad === 0, `不健康天数 ${bad}`);
check('连跑 14 天每天都是 61 帧', (() => {
  for (let i = 0; i < 14; i++) {
    if (planDay(shiftDay(ISO, i), CID).length !== 61) return false;
  }
  return true;
})());

/* ---------- 7. v4 数据层与云同步编排（与 timo-mp/_spec.js 的行为契约对齐） ----------
   data.ts 依赖 storage(AsyncStorage) 与 api(fetch)，Node 里跑不了真身。
   做法：tsc 会把它们一并编译出来，随后用桩件覆盖 —— 云行为可控（离线/在线），
   存储行为可见（saved 快照）。钉死的是「编排逻辑」而不是第三方 SDK。 */
group('v4 数据层与云同步');

writeFileSync(path.join(OUT, 'storage.js'), `'use strict';
let saved = null;
exports.persist = (getState) => { try { saved = JSON.stringify(getState()); } catch (e) { /* 忽略 */ } };
exports.loadState = async () => (saved ? JSON.parse(saved) : null);
exports.clearState = async () => { saved = null; };
`);

writeFileSync(path.join(OUT, 'api.js'), `'use strict';
const log = [];
global.__apiLog = log;
global.__apiMode = 'offline';
function respond(name, data) {
  if (global.__apiMode === 'offline') return { ok: false, offline: true };
  if (name === 'login') return { ok: true, user: { openid: 'o_test', nickname: '云端昵称', friendCode: 'TEST-0001', createdAt: 1 }, isNew: false };
  if (name === 'syncSave') return { ok: true, savedAt: 2 };
  if (name === 'syncLoad') return { ok: true, db: global.__cloudDb || null };
  if (name === 'noteReply') return { ok: true, replyText: '云端回信·' + (data.clip || '') };
  if (name === 'friendAdd') return { ok: true, friend: { friendOpenid: 'o_f1', name: '云好友', owner: '云好友主人', series: '雨林系列' } };
  return { ok: true };
}
exports.cloudReady = () => true;
exports.call = async (name, data) => { log.push({ name, data }); return respond(name, data); };
exports.login = (nickname) => exports.call('login', { nickname });
exports.syncSave = (db, schemaVersion) => exports.call('syncSave', { db, schemaVersion });
exports.syncLoad = () => exports.call('syncLoad', {});
exports.coCreate = (input) => exports.call('coCreate', input);
exports.friendAdd = (code) => exports.call('friendAdd', { code });
exports.socialMatch = (input) => exports.call('socialMatch', input);
exports.noteReply = (input) => exports.call('noteReply', input);
exports.subscribeSend = (type, data) => exports.call('subscribeSend', { type, data });
exports.payCreate = (seriesId, amount) => exports.call('payCreate', { seriesId, amount });
exports.payQuery = (outTradeNo) => exports.call('payQuery', { outTradeNo });
exports.uploadPhoto = async () => null;
`);

(async () => {
  const D = require(path.join(OUT, 'data.js'));

  // initData：首次无存档 → false；有存档后再来 → true（换机判断的依据）
  check('initData 首次（无存档）返回 false', (await D.initData()) === false);
  D.stickNote('测试纸条');
  check('initData 二次（有存档）返回 true', (await D.initData()) === true);

  // 登录态落地
  check('applyServerUser 写入 openid 身份',
    D.applyServerUser({ openid: 'o_x', nickname: '阿苔', friendCode: 'XAAA-0001', createdAt: 5 }) === true
    && D.DB.user.id === 'o_x' && D.DB.user.friendCode === 'XAAA-0001' && D.DB.runtime.serverId === 'o_x');
  check('applyServerUser 拒绝空参数', D.applyServerUser(null) === false && D.applyServerUser({}) === false);

  // 云存档采用：版本门槛
  const badCloud = JSON.parse(JSON.stringify(D.DB)); badCloud.schemaVersion = 99;
  check('云存档版本不符时不被采用', D.adoptCloudSave(badCloud) === false);
  const goodCloud = JSON.parse(JSON.stringify(D.DB)); goodCloud.user.nickname = '云端名字';
  check('云存档版本相符时被采用', D.adoptCloudSave(goodCloud) === true && D.DB.user.nickname === '云端名字');

  // syncNow 三态：离线不清账 / 在线成功清账记 syncedAt / 无变更短路
  D.stickNote('再写一条');
  check('commit 后 pendingSync 已置位（持久化）', D.DB.runtime.pendingSync === true);
  global.__apiMode = 'offline';
  const r1 = await D.syncNow();
  check('离线 syncNow 返回 offline（不崩、可重试）', r1 && r1.ok === false && r1.offline === true);
  check('离线后 pendingSync 保持置位（账不丢）', D.DB.runtime.pendingSync === true);
  global.__apiMode = 'online';
  const r2 = await D.syncNow();
  check('在线 syncNow 成功并清账记 syncedAt',
    r2 && r2.ok === true && D.DB.runtime.pendingSync === false && D.DB.runtime.syncedAt > 0);
  const r3 = await D.syncNow();
  check('无变更时 syncNow 短路 skipped', r3 && r3.ok === true && r3.skipped === true);

  // 纸条：查询/写入分离（回信来源可替换）
  D.stickNote('等回复的纸条');
  const due = D.dueNotes();
  check('dueNotes 返回结构化数组（note/clip/time）',
    Array.isArray(due) && due.every(d => d.note && d.clip && typeof d.time === 'number'));
  const target = D.pendingNotes().find(n => n.text === '等回复的纸条');
  const applied = D.applyNoteReplies([{ noteId: target.id, clip: 'drink', time: Date.now(), replyText: '它抬起头甩了甩水珠' }]);
  check('applyNoteReplies 写互动并清掉该纸条',
    applied === 1 && !D.pendingNotes().some(n => n.id === target.id)
    && D.interactions().some(i => i.mineText === '等回复的纸条'));
  check('空文案回信被跳过（不写空话）', D.applyNoteReplies([{ noteId: 'pn_x', replyText: '' }]) === 0);

  // 社交写入：来访 + 好友（云端字段名兼容 + 去重）
  D.addVisit({ id: 'v_t1', visitorOpenid: 'o_f1', visitorName: '团团', ownerName: '小柯', at: Date.now() });
  check('addVisit 落库且兼容 visitorOpenid', D.DB.visits[0].visitorId === 'o_f1' && D.DB.visits[0].moments.length === 2);
  check('addCloudFriend 添加并去重',
    D.addCloudFriend({ friendOpenid: 'o_f1', name: '团团', owner: '小柯', series: '苔原系列' }) === true
    && D.addCloudFriend({ friendOpenid: 'o_f1' }) === false);

  // 本地解锁契约（与小程序端 seriesReq/unlockSeries 同语义）
  check('雨林系列初始未拥有、需 3 条收藏', D.seriesReq('s_2').owned === false && D.seriesReq('s_2').need === 3);
  check('未知系列返回 null', D.seriesReq('s_x') === null);
  for (let i = 0; i < 3; i += 1) {
    D.addMemento({ characterId: D.DB.activeCharacterId, sourceId: 'mk_' + i, source: 'live', time: Date.now(), caption: '测试', place: '溪边', mood: 'good' });
  }
  check('收藏 3 条后可解锁且皮肤全部置位',
    D.seriesReq('s_2').ok === true && D.unlockSeries('s_2') === true
    && D.DB.skins.filter(s => s.seriesId === 's_2').every(s => s.unlocked));
  check('已拥有系列不重复解锁', D.unlockSeries('s_2') === false);

  // 订阅配额
  D.addSubQuota('place_change', 2);
  check('addSubQuota 累加本地配额', D.DB.runtime.subQuota.place_change === 2);

  /* ---------- 汇总 ---------- */
  console.log(`\n${'─'.repeat(52)}`);
  console.log(`  ${pass} 通过 / ${fail} 失败`);
  if (fail > 0) {
    failures.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
    console.log('');
    process.exit(1);
  }
  console.log('  \x1b[32m全部通过\x1b[0m\n');
})().catch((e) => { console.error('selftest 运行异常:', e); process.exit(1); });
