// 苔米 Timo · 行为回归 spec（开发自检脚本，不参与小程序打包）
// 运行：node _spec.js
// 分工：_validate.js 查「结构/语法」，本文件查「行为不变量」——
//       每一条都对应一个曾经踩过或容易踩的坑，改代码后跑一遍就知道有没有回归。
// 说明：小程序运行时才有 wx / Page / App，这里用最小桩件把它们模拟出来。

/* ================= 桩件 ================= */
const storage = {};                        // 模拟 wx 本地存储
let toastLog = [];
global.wx = {
  setStorageSync(k, v) { storage[k] = JSON.stringify(v); },
  getStorageSync(k) { return storage[k] ? JSON.parse(storage[k]) : ''; },
  showToast(o) { toastLog.push(o.title); },
  navigateTo() {}, navigateBack() {}, switchTab() {},
  showShareMenu() {}, hideShareMenu() {},
  getSystemInfoSync() { return { windowWidth: 375, windowHeight: 667, statusBarHeight: 20 }; },
  getWindowInfo() { return { windowWidth: 375, windowHeight: 667, statusBarHeight: 20 }; },
  getMenuButtonBoundingClientRect() { return { left: 280, top: 20, bottom: 60 }; },
};

let captured = null;
global.Page = (o) => { captured = o; };
global.Component = (o) => { captured = o; };
global.App = (o) => { captured = o; };
global.getApp = () => ({ globalData: {} });
let fakePages = [];
global.getCurrentPages = () => fakePages;

// 记下 navigateTo / switchTab 真实调用过几次 / target 谁
const navLog = [];
const _origNav = global.wx.navigateTo;
const _origSwitch = global.wx.switchTab;
global.wx.navigateTo = (o) => { navLog.push({ kind: 'navigateTo', url: (o && o.url) || '' }); };
global.wx.switchTab = (o) => { navLog.push({ kind: 'switchTab', url: (o && o.url) || '' }); };

// 把 Page 选项对象变成可调用实例：data 与 setData 落到同一对象
function makeInstance(opts) {
  const inst = Object.assign({}, opts);
  inst.data = JSON.parse(JSON.stringify(opts.data || {}));
  inst.setData = function (patch, cb) {
    Object.keys(patch).forEach((k) => {
      if (k.indexOf('.') > 0) {                 // 支持 'settings.place' 路径写法
        const p = k.split('.');
        inst.data[p[0]] = inst.data[p[0]] || {};
        inst.data[p[0]][p[1]] = patch[k];
      } else {
        inst.data[k] = patch[k];
      }
    });
    if (typeof cb === 'function') cb();
  };
  inst.getTabBar = () => null;
  return inst;
}
// 载入某个页面并通过回调拿到实例
function loadPage(file, fn) {
  delete require.cache[require.resolve(file)];
  require(file);
  const inst = makeInstance(captured);
  if (fn) fn(inst);
  return inst;
}

/* ================= 断言 ================= */
const pass = [], fail = [];
const ok = (name, cond) => (cond ? pass : fail).push(name);
const section = (t) => console.log('\n# ' + t);

/* ---- 0) 静态不变量：navigateTo 不能 target tabBar（s05 的静默失败坑） ---- */
section('navigateTo 不得 target tabBar');
const fs = require('fs');
const path = require('path');
const appJson = JSON.parse(fs.readFileSync('./app.json', 'utf8'));
const tabSet = new Set((appJson.tabBar && appJson.tabBar.list || []).map((it) => it.pagePath));
function walkJS(dir, acc) {
  fs.readdirSync(dir).forEach((f) => {
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) { if (f !== 'node_modules') walkJS(p, acc); }
    else if (f.endsWith('.js')) acc.push(p);
  });
  return acc;
}
let badNav = 0;
walkJS('./', []).forEach((f) => {
  if (f.includes('node_modules') || f.includes('\\assets\\') || f.includes('/assets/')) return;
  const src = fs.readFileSync(f, 'utf8');
  const re = /navigateTo\s*\(\s*\{\s*url\s*:\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(src))) {
    const seg = m[1].replace(/^\//, '').split('/').slice(0, 2).join('/');
    if (tabSet.has(seg)) { badNav += 1; console.log('   hit:', f, '→', seg); }
  }
});
ok('所有 .js 里 navigateTo 均不 target tabBar', badNav === 0);

/* ================= 主体 ================= */
const data = require('./utils/data');
const model = require('./utils/model');
const config = require('./utils/config');
data.initData();

/* ---- 1) 收藏必须落真实 time / mood（否则记忆盒归到 1970-01-01） ---- */
section('收藏落库');
const T = Date.now() - 1234567;
data.toggleKeep({ id: 'k1', time: T, caption: '测试帧', place: '溪边', mood: 'great', clip: 'drink' });
const kept = data.keeps().find((k) => k.sourceId === 'k1');
ok('收藏项 time 是真实时间戳（不是 0）', kept && kept.time === T);
ok('收藏项 mood 如实保存（great）', kept && kept.mood === 'great');
ok('记忆盒按真实日期归组（非 1970-01-01）',
  data.groupByDay(data.cellsOf('kept'))[0].key === model.dayISO(T));

/* ---- 2) s01 收藏动作走真实值（页面级，防再次写死） ---- */
section('s01 页面收藏');
const s01 = loadPage('./pages/s01/index.js', (i) => { i.applyInsets(); i.refresh(); });
ok('s01 首屏渲染出帧', s01.data.slides.length > 0);
const target = s01.data.slides[0].item;
ok('slide.item 带出真实 time', typeof target.time === 'number' && target.time > 0);
ok('slide.item 带出真实 mood', typeof target.mood === 'string' && target.mood.length > 0);
s01.keep({ currentTarget: { dataset: { i: 0 } } });
const kept2 = data.keeps().find((k) => k.sourceId === target.id);
ok('s01 收藏写入了 frame 的真实 time', kept2 && kept2.time === target.time);

/* ---- 2a2) 顶栏避让唯一实现：胶囊计算只允许出现在 utils/insets.js ---- */
section('顶栏避让去重');
// 历史债：s00/s01/s03/s04 + page-head + top-bar 各带一份胶囊计算（6 处），
// 且都缺 m.left 失真校验、rightPad 兜底 40 小于胶囊实宽 → 右侧内容滑到胶囊底下。
// 收敛到 utils/insets.js 后，此断言防止再散回去。
const FROZEN_PAGES = ['s05', 's17', 's18', 's19', 's20']; // v0.2 已砍屏，文件冻结不参与编译
function scanCapsuleUsers(relDir) {
  const base = path.join(__dirname, relDir);
  const out = [];
  for (const d of fs.readdirSync(base)) {
    if (FROZEN_PAGES.includes(d)) continue;
    const f = path.join(base, d, 'index.js');
    if (fs.existsSync(f)) {
      out.push({ name: relDir + '/' + d, src: fs.readFileSync(f, 'utf8') });
    }
  }
  return out;
}
const capsuleOffenders = [...scanCapsuleUsers('pages'), ...scanCapsuleUsers('components')]
  .filter((x) => x.src.includes('getMenuButtonBoundingClientRect'))
  .map((x) => x.name);
ok('胶囊计算只存在于 utils/insets.js（页面/组件不得自带一份）', capsuleOffenders.length === 0);
const insetsMod = require('./utils/insets');
ok('utils/insets 导出 apply / applyTop',
  typeof insetsMod.apply === 'function' && typeof insetsMod.applyTop === 'function');
const insetsSrc = fs.readFileSync(path.join(__dirname, 'utils', 'insets.js'), 'utf8');
ok('insets 保留胶囊失真区间校验（防被当成冗余删掉）',
  /W - 120/.test(insetsSrc) && /W - 50/.test(insetsSrc) && /96/.test(insetsSrc));

/* ---- 2b) 排片：15 分钟网格字幕 + 2 小时视频窗（sowii 规则，防回退成随机分钟） ---- */
section('排片两层时间结构');
ok('单角色产品：DB 只有苔米一只（防团团回潮）',
  data.DB.characters.length === 1 && data.DB.characters[0].name === '苔米' && config.PRODUCT.maxCharacters === 1);
const schedule = require('./utils/schedule');
const lib = require('./utils/library');
// 圣经文案规范（outputs/苔米圣经-v0.1.md §4）：防 AI 生成或手改写出违规文案
const CANON_BAN = {
  内心独白: /它想|它觉得|它说|它以为|它心里/,
  拟人器官: /嘴|哈欠|笑|说话|鼻子|脸|手指|手掌|脚/,
  对用户喊话: /你|您|我们|一起吧/,
  标点与符号: /[！!]|["“”]|～|~/,
};
const canonBad = [];
lib.ASSETS.forEach((a) => a.captions.forEach((c) => {
  Object.keys(CANON_BAN).forEach((k) => { if (CANON_BAN[k].test(c)) canonBad.push(k + '：' + c); });
}));
ok('字幕不含圣经禁用模式（内心独白/有嘴/喊话/叹号引号）', canonBad.length === 0);
ok('字幕长度 8–20 字', lib.ASSETS.every((a) => a.captions.every((c) => c.length >= 8 && c.length <= 20)));
const plan = schedule.planDay('2026-10-17', 'char-test');
ok('每天 61 帧（6:30–21:30 每 15 分钟一条）', plan.length === 61);
ok('帧时间全部对齐 15 分钟整刻', plan.every((f) => {
  const d = new Date(f.time);
  return d.getMinutes() % 15 === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0;
}));
const w = schedule.videoWindowOf(plan[8].time);
ok('视频窗 = 2 小时', w.end - w.start === 2 * 3600 * 1000);
ok('s01 字幕轨道 ≤4 条全真帧（首条 fresh、全部带时间戳）',
  Array.isArray(target.subs) && target.subs.length >= 1 && target.subs.length <= 4
    && target.subs[0].fresh === true
    && target.subs.every((s) => /^\d{2}:\d{2}$/.test(s.t)));
ok('字幕时间戳对齐 15 分钟整刻', target.subs.every((s) => /^\d{2}:(00|15|30|45)$/.test(s.t)));
const winsNow = data.liveWindows(Date.now());
ok('liveWindows 分组：每窗 2 小时跨度（末窗收尾到 21:30 可不足）', winsNow.every((win) => {
  const last = win.frames[win.frames.length - 1];
  const vw = schedule.videoWindowOf(last.time);
  const dayEnd = schedule.startOfDay(last.dayISO || '2026-10-17') + schedule.DAY_END * 60000;
  return vw.end - vw.start === 2 * 3600 * 1000 || vw.end === dayEnd;
}));

/* ---- 3) v0.2 串门 = 系统随机事件（s19 已砍，计数/冷却/匹配全部作废） ---- */
section('串门：系统随机事件');
const todayIso = model.dayISO(Date.now());
const visitPicks = [];
for (let i = 0; i < 60; i++) {
  const iso = schedule.shiftDay(todayIso, i);
  const v = data.visitOfDay(iso);
  if (v) visitPicks.push({ iso, v });
}
ok('串门按日期可重算（同一天永远同一结果）',
  visitPicks.every((p) => JSON.stringify(data.visitOfDay(p.iso)) === JSON.stringify(p.v)));
ok('来访者匿名：无名字 / 无主人 / 无头像',
  visitPicks.every((p) => !p.v.visitorName && !p.v.ownerName && !p.v.visitorAva && p.v.title === '有苔米来过'));
ok('串门频率落在统计带内（60 天 ' + visitPicks.length + ' 次；期望 ≈8，±2σ ≈ [3,14]）',
  visitPicks.length >= 3 && visitPicks.length <= 14);
let noConsecutiveVisit = true;
for (let i = 1; i < visitPicks.length; i++) {
  const prev = data.visitOfDay(schedule.shiftDay(visitPicks[i].iso, -1));
  if (prev) noConsecutiveVisit = false;
}
ok('不连续两天串门', noConsecutiveVisit);
ok('串门当天不与短途撞车', visitPicks.every((p) => !schedule.awayWindowOf(p.iso, 'c_1')));

/* ---- 4) s08 订阅状态回填 + 占位模板拦截 ---- */
section('s08 订阅');
data.DB.runtime.subscribed = true;
const s08 = loadPage('./pages/s08/index.js', (i) => { i.refresh(); });
ok('已授权时按钮文案回填为「已授权」', /已授权/.test(s08.data.subBtnText));
toastLog = [];
s08.onSubscribe();
ok('占位模板 ID 被识别为未配置（给出明确提示）', /还没配置/.test(toastLog.join('')));

/* ---- 5) v0.2 短途：系统随机 20–90 分钟，不跨夜（startTrip 已砍） ---- */
section('短途：系统随机');
ok('startTrip 已被移除（苔友不能指挥它出门）', typeof data.startTrip === 'undefined');
const awayPicks = [];
for (let i = 0; i < 60; i++) {
  const iso = schedule.shiftDay(todayIso, i);
  const w = schedule.awayWindowOf(iso, 'c_1');
  if (w) awayPicks.push({ iso, w });
}
ok('短途时长恒在 20–90 分钟',
  awayPicks.every((p) => p.w.minutes >= 20 && p.w.minutes <= 90));
ok('窗口落在 8:30–18:30，不跨夜也不跨 21:30 收束',
  awayPicks.every((p) => p.w.startMin >= schedule.AWAY_FROM && p.w.endMin <= schedule.AWAY_TO));
ok('频率 ≈ 4–5 天一次（60 天内 ' + awayPicks.length + ' 次）', awayPicks.length >= 9 && awayPicks.length <= 20);
let noConsecutive = true;
for (let i = 0; i < awayPicks.length; i++) {
  if (schedule.awayWindowOf(schedule.shiftDay(awayPicks[i].iso, -1), 'c_1')) noConsecutive = false;
}
ok('不连续两天出门', noConsecutive);
ok('出门当天生活流不空：仍有 55 条以上',
  awayPicks.every((p) => schedule.planDay(p.iso, 'c_1').filter((f) => !f.away).length >= 55));
ok('短途当天有「出发」与「回来」两条边',
  awayPicks.every((p) => {
    const frames = schedule.planDay(p.iso, 'c_1');
    return frames.some((f) => f.awayEdge === 'depart') && frames.some((f) => f.awayEdge === 'return');
  }));

section('季节与纪念日');
ok('季节随真实日历：1 月冬 / 4 月春 / 7 月夏 / 10 月秋',
  schedule.seasonOf(new Date(2026, 0, 15)) === 'winter'
  && schedule.seasonOf(new Date(2026, 3, 15)) === 'spring'
  && schedule.seasonOf(new Date(2026, 6, 15)) === 'summer'
  && schedule.seasonOf(new Date(2026, 9, 15)) === 'autumn');
ok('只认 100 / 365 两个纪念日',
  !!schedule.milestoneOf(100) && !!schedule.milestoneOf(365)
  && !schedule.milestoneOf(36) && !schedule.milestoneOf(30) && !schedule.milestoneOf(7));
ok('纪念日文案不出现「恭喜 / 坚持 / 成就」',
  !/恭喜|坚持|成就|感谢/.test(schedule.milestoneOf(100).caption + schedule.milestoneOf(365).caption));
ok('季节不随机：同一天任意次调用结果一致',
  schedule.seasonOf(Date.now()) === schedule.seasonOf(Date.now()));

/* ---- v0.2 收口：三条线必须真的排进帧流，不能只算不显示 ---- */
section('新机制真的进了生活流');
const visitFrameDays = [];
for (let i = 0; i < 40; i++) {
  const iso = schedule.shiftDay(todayIso, i);
  const vf = schedule.planDay(iso, 'c_1').filter((f) => f.visit);
  if (vf.length) visitFrameDays.push(vf[0]);
}
ok('串门天的生活流里真有串门帧（40 天 ' + visitFrameDays.length + ' 条）',
  visitFrameDays.length >= 4 && visitFrameDays.length <= 12);
ok('串门帧有画面可渲染（clip 非空、mood 为 great）',
  visitFrameDays.every((f) => !!f.clip && f.mood === 'great' && !!f.visitId));
ok('串门帧不暴露来访者身份（无名字 / 无主人 / 无头像）',
  visitFrameDays.every((f) => !f.visitorName && !f.ownerName && !f.visitorAva));

const msFrame = schedule.planDay(todayIso, 'c_1', { bondDays: 100 }).filter((f) => f.milestone);
ok('bondDays=100 当天排进一条纪念帧', msFrame.length === 1 && msFrame[0].milestoneDays === 100);
ok('bondDays=36 当天没有纪念帧',
  schedule.planDay(todayIso, 'c_1', { bondDays: 36 }).filter((f) => f.milestone).length === 0);
ok('纪念帧混在生活流里（不额外插页、总数仍是 61）',
  schedule.planDay(todayIso, 'c_1', { bondDays: 100 }).length === 61);

const art = require('./utils/art');
const glows = ['spring', 'summer', 'autumn', 'winter'].map((s) => art.atmosFor('day', s).glow);
ok('季节是整屏氛围：四季光晕色相互不相同', new Set(glows).size === 4);
ok('不传季节时回退原时段氛围', art.atmosFor('day').glow === 'rgba(156,190,121,0.30)');
ok('换季不换暗角（只动光线，不换皮肤）',
  ['spring', 'summer', 'autumn', 'winter'].every((s) => art.atmosFor('day', s).vignette === art.atmosFor('day').vignette));

section('时间事件结算');
data.stickNote('今天在忙');
const due = data.dueNotes();
ok('dueNotes 返回结构化数组（note/clip/time）',
  Array.isArray(due) && due.every((d) => d.note && d.clip && typeof d.time === 'number'));
const note0 = data.pendingNotes()[0];
const applied = data.applyNoteReplies([
  { noteId: note0.id, clip: 'drink', time: Date.now(), replyText: '它抬起头甩了甩水珠，对你点了点头' },
]);
ok('applyNoteReplies 写互动记录并清掉待回纸条',
  applied === 1 && data.pendingNotes().length === 0
  && data.interactions().some((i) => i.mineText === '今天在忙' && i.replyClip === 'drink'));
ok('回信文案为空的项被跳过（不写空话）', data.applyNoteReplies([{ noteId: 'pn_x', replyText: '' }]) === 0);

/* ---- 6) app.js：心跳结算 + 通知当前页（v4：回信链路异步，断言改在微冲刷后） ---- */
section('app 心跳与跨页刷新');
loadPage('./app.js');                      // 载入 app.js，captured = App 选项
const app = Object.assign({}, captured);
app.globalData = { lastSettleAt: 0, settleTimer: null, tickCount: 0, bootSynced: false };
app.armHeartbeat();
ok('onShow 后心跳已挂上', !!app.globalData.settleTimer);
app.disarmHeartbeat();
ok('onHide 后心跳已摘掉', app.globalData.settleTimer === null);

/* ================= 后续断言（异步） ================= */
const flush = () => new Promise((r) => setTimeout(r, 0));

(async () => {
  let refreshed = 0;
  fakePages = [{ refresh() { refreshed += 1; } }];
  // v0.2：短途不再由 startTrip 创建，而是 ensureTrips() 按引擎窗口补写。
  // 这里显式造一条「还在外面、但已经到点」的短途，验证心跳确实把它结算回来。
  data.ensureTrips();
  data.DB.trips.unshift({
    id: 'tp_spec', storyId: 'st_2', characterId: data.DB.activeCharacterId,
    dayISO: model.dayISO(Date.now()),
    startedAt: Date.now() - 60 * 60 * 1000,
    returnAt: Date.now() - 1000,
    state: 'out', souvenir: null, claimed: false,
  });
  app.globalData.lastSettleAt = 0;
  const changed = app.settle(true);
  ok('心跳结算返回变更数（同步部分：回家数）', changed >= 1);
  ok('结算后短途状态翻为 back', data.DB.trips.find((t) => t.id === 'tp_spec').state === 'back');
  await flush();   // settleNotesCloud 是纯 microtask 链（离线时 api 立即 resolve）
  ok('结算后主动通知了栈顶页 refresh', refreshed === 1);
  fakePages = [];

  /* ---- 7) 分享钩子：都必须给出合法 path/title ---- */
  section('分享钩子');
  const s00 = loadPage('./pages/s00/index.js', (i) => { i.onLoad(); });
  const sh00 = s00.onShareAppMessage();
  ok('s00 分享落到介绍页且带封面图', sh00.path === '/pages/s00/index' && !!sh00.imageUrl);
  const sh01 = s01.onShareAppMessage();
  ok('s01 分享标题含当前帧文案', typeof sh01.title === 'string' && sh01.title.length > 0);
  ok('s01 分享落到 s00（新用户走完整第一印象）', sh01.path === '/pages/s00/index');
  const sh04 = loadPage('./pages/s04/index.js', (i) => { i.onLoad(); }).onShareAppMessage();
  ok('s04 分享落到 s00', sh04.path === '/pages/s00/index');
  ok('s01 支持分享到朋友圈', typeof s01.onShareTimeline === 'function' && !!s01.onShareTimeline().title);

  /* ---- 8) v4 落盘：还原 / 丢弃 / 抗脏（放最后，避免污染前面的模块实例） ---- */
  section('v4 落盘');
  ok('运行期已有存档', !!storage['timo.db.v5']);
  const freshData = () => {
    delete require.cache[require.resolve('./utils/data')];
    delete require.cache[require.resolve('./utils/store')];
    delete require.cache[require.resolve('./utils/api')];
    delete require.cache[require.resolve('./utils/config')];
    return require('./utils/data');
  };
  let d = freshData(); d.initData();
  ok('重启后从存档还原（收藏还在）', d.keeps().some((k) => k.sourceId === 'k1'));
  const good = JSON.parse(storage['timo.db.v5']);
  const badVer = JSON.parse(JSON.stringify(good)); badVer.schemaVersion = 99;
  storage['timo.db.v5'] = JSON.stringify(badVer);
  d = freshData(); d.initData();
  ok('版本不符时丢弃存档并重种子（不崩）', d.DB.user.nickname === '小满');
  const badKey = JSON.parse(JSON.stringify(good)); delete badKey.trips;
  storage['timo.db.v4'] = JSON.stringify(badKey);
  d = freshData(); d.initData();
  ok('缺关键键时丢弃存档', Array.isArray(d.DB.trips));
  storage['timo.db.v4'] = 'not-an-object';
  d = freshData(); d.initData();
  ok('脏存档不抛错', !!d.DB.user);

  /* ---- 9) 皮肤本地解锁：进度查询 / 条件未达成拒绝 / 达成后解锁 ---- */
  section('皮肤本地解锁');
  ok('苔原系列默认已拥有', d.seriesReq('s_1').owned === true);
  ok('雨林系列初始未拥有且需要 3 条收藏', d.seriesReq('s_2').owned === false && d.seriesReq('s_2').need === 3);
  ok('条件未达成时解锁被拒（不静默成功）', d.unlockSeries('s_2') === false);
  ok('未知系列返回 null 且解锁返回 false', d.seriesReq('s_x') === null && d.unlockSeries('s_x') === false);
  // 攒够 3 条收藏
  for (let i = 0; i < 3; i += 1) {
    d.addMemento({ characterId: d.DB.activeCharacterId, sourceId: 'mk_' + i, time: Date.now() });
  }
  ok('收藏 3 条后进度变为可解锁', d.keptCount() === 3 && d.seriesReq('s_2').ok === true);
  ok('达成条件后解锁成功且皮肤全部置为已解锁', d.unlockSeries('s_2') === true
    && d.DB.skins.filter((s) => s.seriesId === 's_2').every((s) => s.unlocked === true));
  ok('已拥有的系列不会重复解锁', d.seriesReq('s_2').owned === true && d.unlockSeries('s_2') === false);

  /* ---- 10) v4：云同步编排 + 假功能真实化（离线回退不破坏本地功能） ---- */
  section('v4 云同步与假功能真实化');
  const api = require('./utils/api');
  const apiFns = ['login', 'syncSave', 'syncLoad', 'coCreate', 'friendAdd', 'socialMatch',
    'noteReply', 'subscribeSend', 'payCreate', 'payQuery', 'uploadPhoto'];
  ok('api 导出全套云端接口', apiFns.every((k) => typeof api[k] === 'function'));
  ok('无 wx.cloud 时 api.ready() 为 false（离线回退）', api.ready() === false);
  const syncFns = ['applyServerUser', 'adoptCloudSave', 'syncNow', 'wasRestored',
    'addVisit', 'addCloudFriend', 'dueNotes', 'applyNoteReplies', 'addSubQuota'];
  ok('data 导出 v4 同步编排接口', syncFns.every((k) => typeof d[k] === 'function'));

  // 登录态落地：user.id 换成 openid，之后云端存档才认得出是谁
  ok('applyServerUser 写入 openid 身份',
    d.applyServerUser({ openid: 'o_test', nickname: '阿苔', friendCode: 'TEST-0001', createdAt: 1 }) === true
    && d.DB.user.id === 'o_test' && d.DB.runtime.serverId === 'o_test' && d.DB.user.friendCode === 'TEST-0001');
  ok('applyServerUser 拒绝空参数', d.applyServerUser(null) === false && d.applyServerUser({}) === false);

  // 云存档采用：版本不符拒绝，相符采用
  const badCloud = JSON.parse(JSON.stringify(d.DB)); badCloud.schemaVersion = 99;
  ok('云存档版本不符时不被采用', d.adoptCloudSave(badCloud) === false);
  const goodCloud = JSON.parse(JSON.stringify(d.DB)); goodCloud.user.nickname = '云端名字';
  ok('云存档版本相符时被采用', d.adoptCloudSave(goodCloud) === true && d.DB.user.nickname === '云端名字');

  // syncNow 离线时不抛错、不清 dirty（下次有机会重试）
  d.stickNote('触发一次变更');              // 先制造 dirty，否则 syncNow 会短路成 skipped
  const r = await d.syncNow();
  ok('离线时 syncNow 返回 offline（不崩、可重试）', r && r.ok === false && r.offline === true);

  // 订阅配额：授权累加，云端发送才扣减
  d.addSubQuota('place_change', 2);
  ok('addSubQuota 累加本地配额', d.DB.runtime.subQuota.place_change === 2);

  // 串门来访落地（云端 visit 字段 visitorOpenid 兼容）
  const v = d.addVisit({ id: 'v_c1', visitorOpenid: 'o_friend', visitorName: '团团', ownerName: '小柯', at: Date.now() });
  ok('addVisit 落库并兼容云端字段名', d.DB.visits[0].visitorId === 'o_friend' && d.DB.visits[0].moments.length === 2);

  // 好友添加：去重
  ok('addCloudFriend 添加真实好友', d.addCloudFriend({ friendOpenid: 'o_f2', name: '阿苔', owner: '林子', series: '雨林系列' }) === true);
  ok('addCloudFriend 重复添加返回 false', d.addCloudFriend({ friendOpenid: 'o_f2', name: '阿苔', owner: '林子', series: '雨林系列' }) === false);

  /* ---- 11) v0.2 收权：5 屏已摘出导航，且全仓没有跳转指向它们（圣经 §8） ----
     这是防回归的硬闸：只要有人又加回一个入口，这里立刻红。 */
  section('页面收权（圣经 §8）');
  const appJsonRaw = fs.readFileSync('app.json', 'utf8');
  const appJson = JSON.parse(appJsonRaw);
  const FROZEN = ['05', '17', '18', '19', '20'];
  ok('5 屏已从 app.json pages 摘除',
    FROZEN.every((n) => appJson.pages.indexOf('pages/s' + n + '/index') < 0));

  // 扫描所有页面源码（主包 + 分包），找指向已砍屏的跳转
  const walk = (dir, acc) => {
    if (!fs.existsSync(dir)) return acc;
    fs.readdirSync(dir).forEach((name) => {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) walk(p, acc);
      else if (/\.(js|wxml|json)$/.test(name)) acc.push(p);
    });
    return acc;
  };
  const srcFiles = walk('pages', []).concat(walk(path.join('package-specs', 'pages'), []));
  const offenders = [];
  srcFiles.forEach((f) => {
    const txt = fs.readFileSync(f, 'utf8');
    FROZEN.forEach((n) => {
      // 只抓"跳转/声明"，注释里提到不算
      const re = new RegExp("(navigateTo|redirectTo|switchTab|reLaunch|url\\s*:\\s*['\\\"])[^\\n]{0,40}pages/s" + n + "\\b");
      const lines = txt.split('\n');
      lines.forEach((ln, i) => {
        if (re.test(ln) && !/^\s*(\/\/|\*|<!--)/.test(ln)) offenders.push(f + ':' + (i + 1));
      });
    });
  });
  ok('没有任何页面跳转到已砍的 5 屏' + (offenders.length ? ' → ' + offenders.join(', ') : ''),
    offenders.length === 0);
  ok('tabBar 四项不变（今天/共创/记忆盒/我的）',
    appJson.tabBar.list.map((t) => t.pagePath).join(',')
    === 'pages/s01/index,pages/s03/index,pages/s04/index,pages/s06/index');

  /* ---- 12) 云函数契约快照（防两端漂移：模板 ID / 文案表 / 定价 / 配额） ---- */
  section('云函数契约对账');
  const cfRead = (n) => fs.readFileSync(path.join('cloudfunctions', n, 'index.js'), 'utf8');
  const cfExists = (n) => fs.existsSync(path.join('cloudfunctions', n, 'index.js'));
  ['login', 'syncSave', 'syncLoad', 'coCreate', 'genPoll', 'friendAdd', 'socialMatch', 'noteReply', 'subscribeSend', 'payCreate', 'payQuery', 'payNotify']
    .forEach((n) => ok('云函数 ' + n + ' 存在', cfExists(n)));
  ok('genPoll 校验任务归属（FORBIDDEN）', /FORBIDDEN/.test(cfRead('genPoll')));
  ok('genPoll 有超时治理（TIMEOUT）', /JOB_TIMEOUT/.test(cfRead('genPoll')));
  ok('coCreate/genPoll provider 同源复制', fs.readFileSync(path.join('cloudfunctions', 'coCreate', 'provider.js'), 'utf8')
    === fs.readFileSync(path.join('cloudfunctions', 'genPoll', 'provider.js'), 'utf8'));
  ok('provider 有商汤 sensenova 分支（images:[{image_url}] 结构）', (() => {
    const p = fs.readFileSync(path.join('cloudfunctions', 'genPoll', 'provider.js'), 'utf8');
    return /sensenova/.test(p) && /images:\s*\[\{\s*image_url/.test(p);
  })());
  ok('genPoll 依赖 jimp（参考图压缩）', /"jimp"/.test(fs.readFileSync(path.join('cloudfunctions', 'genPoll', 'package.json'), 'utf8')));
  ok('api.js 暴露 genPoll', api.genPoll && typeof api.genPoll === 'function');
  ok('data.patchCoFragment 原位更新共创卡（带清理）', (() => {
    const id = data.createCoFragment('测试共创', '测试地', 'local://x', { jobId: 'j1', making: true });
    const f = data.patchCoFragment(id, { videoUrl: 'cloud://v.mp4', making: false });
    const pass = !!(f && f.videoUrl === 'cloud://v.mp4' && f.making === false
      && f.thumbUrl === 'local://x' && f.jobId === 'j1');
    const i = data.DB.fragments.findIndex((x) => x.id === id);
    if (i >= 0) data.DB.fragments.splice(i, 1);
    return pass;
  })());
  ok('subscribeSend 覆盖三类订阅类型', ['place_change', 'mood_cross', 'friend_visit']
    .every((t) => cfRead('subscribeSend').indexOf(t + ':') >= 0));
  ok('noteReply 文案表覆盖全部 5 个 clip', ['wake', 'drink', 'sun', 'leaf', 'sleep']
    .every((c) => cfRead('noteReply').indexOf(c + ':') >= 0));
  ok('payCreate 定价与 DB.series 一致（149/169）',
    cfRead('payCreate').indexOf('149') >= 0 && cfRead('payCreate').indexOf('169') >= 0
    && data.DB.series.every((s) => s.price === 149 || s.price === 169));
  ok('syncSave 校验 schemaVersion 5', /schemaVersion !== 5/.test(cfRead('syncSave')));
  ok('socialMatch 有服务端串门配额（QUOTA_EMPTY）',
    /MAX_DAILY_VISITS/.test(cfRead('socialMatch')) && /QUOTA_EMPTY/.test(cfRead('socialMatch')));
  ok('云函数均不信任客户端 openid（getWXContext）',
    ['login', 'syncSave', 'friendAdd', 'socialMatch', 'noteReply', 'subscribeSend', 'payCreate', 'payQuery']
      .every((n) => cfRead(n).indexOf('getWXContext') >= 0));

  /* ---- 13) v0.3 每日字幕管线（dailyFeed · 圣经 §5.2/§5.3/§5.4） ---- */
  section('云端 feed 契约（dailyFeed）');
  const feedcore = require('./cloudfunctions/dailyFeed/feedcore.js');
  ok('云函数 dailyFeed 存在', cfExists('dailyFeed'));
  ok('dailyFeed 有幂等缓存（查 feeds 集合）', /collection\('feeds'\)/.test(cfRead('dailyFeed')));
  ok('dailyFeed 有审核回落（msgSecCheck + feedAudit 记档）',
    /msgSecCheck/.test(cfRead('dailyFeed')) && /feedAudit/.test(cfRead('dailyFeed')));
  ok('dailyFeed provider 未配置时显式暴露（PROVIDER_NOT_CONFIGURED）',
    /PROVIDER_NOT_CONFIGURED/.test(cfRead('dailyFeed')));
  ok('app.js 启动时预热 cloudFeed.warm()（fire-and-forget）',
    fs.existsSync('utils/cloudFeed.js') && /cloudFeed\.warm\(\)/.test(fs.readFileSync('app.js', 'utf8')));
  {
    // mock 生成契约：61 条 / 整刻 / away 窗口内不出字幕 / 收束 / 可复现
    const st = {
      season: 'autumn',
      awayWindow: { startMin: 9 * 60 + 30, endMin: 10 * 60 + 15 },
      visitAt: '15:45', milestone: { days: 100 },
      prevDayTail: '它把东西摆好，慢慢闭上了眼睛', carrying: '一片叶', weather: '未知',
    };
    const lines = feedcore.mockGenerate('2026-10-12', 'c_1', st);
    ok('mock 条数 = 61 − away 窗口格数（2026-10-12 away=3 格 → 58）', lines.length === 58, String(lines.length));
    ok('无 away 时 mock 恰好 61 条', feedcore.mockGenerate('2026-10-12', 'c_1', Object.assign({}, st, { awayWindow: null })).length === 61);
    ok('mock 可复现（同天同角色同结果）',
      JSON.stringify(lines) === JSON.stringify(feedcore.mockGenerate('2026-10-12', 'c_1', st)));
    ok('全部落在 15 分钟整刻', lines.every((l) => {
      const p = String(l.time).split(':');
      return (Number(p[0]) * 60 + Number(p[1])) % 15 === 0;
    }));
    ok('短途窗口内不出字幕（规则 8）', lines.every((l) => {
      const p = String(l.time).split(':');
      const min = Number(p[0]) * 60 + Number(p[1]);
      return min < st.awayWindow.startMin || min >= st.awayWindow.endMin;
    }));
    ok('最后一条是收束句（规则 11）', /睡|回|摆/.test(lines[lines.length - 1].caption), lines[lines.length - 1].caption);
    ok('校验器通过 mock 产出', feedcore.validateLines(lines, st).ok === true);
    ok('解析器容忍空行/围栏/坏行',
      feedcore.parseLines('```\n{"time":"06:30","place":"窗台","mood":"flat","caption":"a"}\n坏行\n```').length === 1);
    // 审核回落：注入「全拒」假检查器 → 全部条目回落占位表并输出 audit
    const san = feedcore.sanitizeLines(lines, '2026-10-12', () => false);
    ok('审核失败条目回落本地文案表并记档',
      san.audit.length === lines.length && san.lines.every((l) => !!l.caption && l.caption.length <= 30));
    ok('回落文案确定性（同格同句）', (() => {
      const p = String(san.lines[0].time).split(':');
      return san.lines[0].caption
        === feedcore.fallbackCaptionAt(Number(p[0]) * 60 + Number(p[1]), '2026-10-12');
    })());
    // 客户端注入：installFeed 后 planDay 普通帧吃云端字幕；垃圾行被拒，行为不变
    const sched = require('./utils/schedule');
    const tf = (ts) => {
      const d = new Date(ts);
      const p = (n) => (n < 10 ? '0' + n : String(n));
      return p(d.getHours()) + ':' + p(d.getMinutes());
    };
    sched.installFeed('2030-01-01', lines);
    const planC = sched.planDay('2030-01-01', 'c_1', { bondDays: 100 });
    const cloudUsed = planC.filter((c) => !c.away && !c.awayEdge && !c.visit && !c.milestone
      && lines.some((l) => l.time === tf(c.time) && l.caption === c.caption)).length;
    ok('注入后普通帧消费云端字幕（≥45/61）', cloudUsed >= 45, String(cloudUsed));
    sched.installFeed('2030-01-02', [{ time: 'bad' }, null, { time: '06:30', mood: 'nope' }]);
    const planB = sched.planDay('2030-01-02', 'c_1');
    ok('垃圾 feed 行全部被拒（回落本地排片）', planB.length === 61 && !sched.hasFeed('2030-01-02') === false && planB.every((c) => !!c.caption));
    // v0.3（2.4）：相邻视频窗的窗头素材不同（夜窗 sleep / away 帧除外）
    const planH = sched.planDay('2026-10-13', 'c_1');
    const headMin = (c) => {
      const d = new Date(c.time);
      return d.getHours() * 60 + d.getMinutes();
    };
    const heads = planH.filter((c) => ((headMin(c) - 390) % 120) === 105);
    let sameHead = 0;
    for (let i = 1; i < heads.length; i++) {
      const a = heads[i - 1].clip;
      const b = heads[i].clip;
      if (a === b && a !== 'sleep' && a !== 'away') sameHead += 1;
    }
    ok('相邻窗头素材不同（夜窗/away 除外）', sameHead === 0, `同素材 ${sameHead} 次`);
  }

  /* ================= 汇总 ================= */
  console.log('\n=== SPEC ===');
  pass.forEach((p) => console.log('  OK   ' + p));
  fail.forEach((p) => console.log('  FAIL ' + p));
  console.log(`pass ${pass.length} / fail ${fail.length}`);
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error('SPEC 运行异常:', e); process.exit(1); });
