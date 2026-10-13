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
import { existsSync } from 'node:fs';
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
  'src/model.ts', 'src/library.ts', 'src/schedule.ts', 'src/respond.ts', 'src/story.ts',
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

group('排片结构');
check('每天 8–12 帧', planA.length >= 8 && planA.length <= 12, `实际 ${planA.length}`);
check('每条都有稳定 id（日期#序号）', planA.every(c => c.id === `${ISO}#${c.slot}`));
check('时间在营业区间内且不越界', planA.every(c => {
  const t = new Date(c.time);
  const min = t.getHours() * 60 + t.getMinutes();
  return min >= 6 * 60 + 30 && min <= 22 * 60 + 30;
}));
check('严格按时间递增', planA.every((c, i) => i === 0 || planA[i - 1].time < c.time));
check('每条存活满 24 小时', planA.every(c => c.expiresAt - c.time === CLIP_TTL));
check('相邻两条间隔不小于 40 分钟', planA.every((c, i) => {
  if (i === 0) return true;
  return (c.time - planA[i - 1].time) / 60000 >= 39;
}), () => '');
check('没有连续两条使用同一段视频', planA.every((c, i) => i === 0 || planA[i - 1].clip !== c.clip));
check('同一天不出现重复文案', new Set(planA.map(c => c.caption)).size === planA.length,
  `去重后 ${new Set(planA.map(c => c.caption)).size} / 共 ${planA.length}`);
check('同一天不出现重复地点', new Set(planA.map(c => c.place)).size === planA.length,
  `去重后 ${new Set(planA.map(c => c.place)).size} / 共 ${planA.length}`);

group('画面与天色一致（防穿帮）');
check('每条都落在素材允许的时段内', planA.every(c => {
  const t = new Date(c.time);
  const p = periodOfMinutes(t.getHours() * 60 + t.getMinutes());
  return assetsForPeriod(p).some(a => a.id === c.clip);
}));
check('每个时段都有可用素材', ['dawn', 'day', 'dusk', 'night'].every(p => assetsForPeriod(p).length > 0));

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

group('故事卡片（跨天钩子）');
const startedAt = new Date('2026-10-12T20:10:00').getTime();
const ra = ST.returnAtOf(startedAt, 1, 'tp_a');
check('归来时刻可复现', ra === ST.returnAtOf(startedAt, 1, 'tp_a'));
check('归来在次日（1 天故事）', new Date(ra).getDate() === 13 || new Date(ra).getDate() === 14, new Date(ra).toString());
check('归来落在清晨 6:30–9:00', (() => {
  const m = new Date(ra).getHours() * 60 + new Date(ra).getMinutes();
  return m >= 6 * 60 + 30 && m <= 9 * 60;
})(), new Date(ra).toTimeString().slice(0, 5));
check('2 天故事比 1 天晚一天回来',
  ST.returnAtOf(startedAt, 2, 'tp_a') - ST.returnAtOf(startedAt, 1, 'tp_a') > 20 * 3600 * 1000);
check('不同旅程归来时刻不同', ST.returnAtOf(startedAt, 1, 'tp_a') !== ST.returnAtOf(startedAt, 1, 'tp_b'));
check('出发/归来台词可复现', ST.departLine('tp_a') === ST.departLine('tp_a') && ST.returnLine('tp_a') === ST.returnLine('tp_a'));
check('纪念品可复现且非空', ST.souvenirOf('tp_a', 'st_1') === ST.souvenirOf('tp_a', 'st_1') && ST.souvenirOf('tp_a', 'st_1').length > 3, ST.souvenirOf('tp_a', 'st_1'));
check('不同故事带回不同东西', ST.souvenirOf('tp_a', 'st_1') !== ST.souvenirOf('tp_a', 'st_2'));
check('故事库至少 3 张且都有封面种子', ST.STORIES.length >= 3 && ST.STORIES.every(s => !!s.coverSeed && s.days >= 1));
check('倒计时文案', ST.countdownTo(startedAt + 3 * 3600 * 1000, startedAt) === '3 小时后', ST.countdownTo(startedAt + 3 * 3600 * 1000, startedAt));
check('已到点显示「该回来了」', ST.countdownTo(startedAt - 1, startedAt) === '它该回来了');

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
  check('闰日也能排片', weird.length >= 8);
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
group('连续 14 天排片健康度');
let worstCount = 99;
let bad = 0;
for (let i = 0; i < 14; i++) {
  const iso = shiftDay(ISO, i);
  const plan = planDay(iso, CID);
  worstCount = Math.min(worstCount, plan.length);
  const ok = plan.length >= 8 && plan.length <= 12
    && plan.every((c, k) => k === 0 || plan[k - 1].time < c.time)
    && plan.every((c, k) => k === 0 || plan[k - 1].clip !== c.clip)
    && new Set(plan.map(c => c.caption)).size === plan.length
    && plan.every((c, k) => (k === 0 ? true : (c.time - plan[k - 1].time) / 60000 >= 39));
  if (!ok) bad += 1;
}
check('14 天全部满足数量/递增/间隔/不连续同素材', bad === 0, `不健康天数 ${bad}`);
check('最少的一天也有 8 帧', worstCount >= 8, `最少 ${worstCount}`);

/* ---------- 汇总 ---------- */
console.log(`\n${'─'.repeat(52)}`);
console.log(`  ${pass} 通过 / ${fail} 失败`);
if (fail > 0) {
  failures.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
  console.log('');
  process.exit(1);
}
console.log('  \x1b[32m全部通过\x1b[0m\n');
