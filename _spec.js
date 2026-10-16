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

/* ---- 3) s19 串门：跨天归零 + 防连点 ---- */
section('s19 串门计数');
const s19 = loadPage('./pages/s19/index.js', (i) => { i.onShow(); });
data.DB.runtime.visitSentOn = 'Mon Jan 01 2001';   // 假装上次是昨天
data.DB.runtime.visitCountToday = 3;               // 昨天已用满
s19.data.pickId = 'u_2'; s19.data.stage = 'found';
s19.goVisit();
ok('跨天后计数归零并重新计为 1（旧写法会变成 4）', data.DB.runtime.visitCountToday === 1);
ok('已记录今天日期', data.DB.runtime.visitSentOn === new Date().toDateString());
s19.data.pickId = 'u_3'; s19.goVisit();
ok('同一天第二次累加到 2', data.DB.runtime.visitCountToday === 2);
s19.data.stage = 'finding';
const cntBefore = (data.DB.visits || []).length;
s19.find();
ok('finding 中再点 find() 不重复触发', data.DB.visits.length === cntBefore && s19.data.stage === 'finding');
s19.onUnload();

/* ---- 4) s08 订阅状态回填 + 占位模板拦截 ---- */
section('s08 订阅');
data.DB.runtime.subscribed = true;
const s08 = loadPage('./pages/s08/index.js', (i) => { i.refresh(); });
ok('已授权时按钮文案回填为「已授权」', /已授权/.test(s08.data.subBtnText));
toastLog = [];
s08.onSubscribe();
ok('占位模板 ID 被识别为未配置（给出明确提示）', /还没配置/.test(toastLog.join('')));

/* ---- 5) 时间事件结算：出门回家 + 纸条回信（v4：查询/写入分离，回信来源可替换） ---- */
section('时间事件结算');
const trip = data.startTrip('st_1');
data.DB.trips.find((t) => t.id === trip.id).returnAt = Date.now() - 1000;
const back = data.settleTrips();
ok('到点的 trip 结算为 back', back.length === 1 && back[0].state === 'back');
ok('结算后带回纪念品', !!back[0].souvenir);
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
  const trip2 = data.startTrip('st_2');
  data.DB.trips.find((t) => t.id === trip2.id).returnAt = Date.now() - 1000;
  app.globalData.lastSettleAt = 0;
  const changed = app.settle(true);
  ok('心跳结算返回变更数（同步部分：回家数）', changed >= 1);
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
  ok('运行期已有存档', !!storage['timo.db.v4']);
  const freshData = () => {
    delete require.cache[require.resolve('./utils/data')];
    delete require.cache[require.resolve('./utils/store')];
    delete require.cache[require.resolve('./utils/api')];
    delete require.cache[require.resolve('./utils/config')];
    return require('./utils/data');
  };
  let d = freshData(); d.initData();
  ok('重启后从存档还原（收藏还在）', d.keeps().some((k) => k.sourceId === 'k1'));
  const good = JSON.parse(storage['timo.db.v4']);
  const badVer = JSON.parse(JSON.stringify(good)); badVer.schemaVersion = 99;
  storage['timo.db.v4'] = JSON.stringify(badVer);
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

  /* ---- 11) s05 支付权益落地 + s18 离线回退 ----
     注意：_spec.js 的 freshData() 动过 require.cache，页面此刻 require 到的
     data 实例未必等于顶部的 data —— 这里显式重建一份并让断言对准它。 */
  section('s05 支付与 s18 好友回退');
  delete require.cache[require.resolve('./utils/data')];
  delete require.cache[require.resolve('./utils/api')];
  delete require.cache[require.resolve('./utils/config')];
  const pageData = require('./utils/data');
  pageData.initData();
  const s05 = loadPage('./pages/s05/index.js', (i) => { i.refresh(); });
  ok('payments 开启且非 iOS 时展示可购买态', s05.data.payable === true && s05.data.payments === true);
  s05.grantSeries('s_2');
  ok('grantSeries 解锁该系列全部皮肤', pageData.DB.skins.filter((s) => s.seriesId === 's_2').every((s) => s.unlocked));
  const s18 = loadPage('./pages/s18/index.js', (i) => { i.onShow(); });
  s18.setData({ code: 'ABCD-1234' });
  const friendsBefore = pageData.DB.friends.length;
  s18.onAdd();
  await flush();   // api.friendAdd 离线 → 立即 resolve → 本地回退
  ok('离线时加好友回退本地演示数据（不断链）', pageData.DB.friends.length === friendsBefore + 1);

  /* ---- 12) 云函数契约快照（防两端漂移：模板 ID / 文案表 / 定价 / 配额） ---- */
  section('云函数契约对账');
  const cfRead = (n) => fs.readFileSync(path.join('cloudfunctions', n, 'index.js'), 'utf8');
  const cfExists = (n) => fs.existsSync(path.join('cloudfunctions', n, 'index.js'));
  ['login', 'syncSave', 'syncLoad', 'coCreate', 'friendAdd', 'socialMatch', 'noteReply', 'subscribeSend', 'payCreate', 'payQuery', 'payNotify']
    .forEach((n) => ok('云函数 ' + n + ' 存在', cfExists(n)));
  ok('subscribeSend 覆盖三类订阅类型', ['place_change', 'mood_cross', 'friend_visit']
    .every((t) => cfRead('subscribeSend').indexOf(t + ':') >= 0));
  ok('noteReply 文案表覆盖全部 5 个 clip', ['wake', 'drink', 'sun', 'leaf', 'sleep']
    .every((c) => cfRead('noteReply').indexOf(c + ':') >= 0));
  ok('payCreate 定价与 DB.series 一致（149/169）',
    cfRead('payCreate').indexOf('149') >= 0 && cfRead('payCreate').indexOf('169') >= 0
    && data.DB.series.every((s) => s.price === 149 || s.price === 169));
  ok('syncSave 校验 schemaVersion 4', /schemaVersion !== 4/.test(cfRead('syncSave')));
  ok('socialMatch 有服务端串门配额（QUOTA_EMPTY）',
    /MAX_DAILY_VISITS/.test(cfRead('socialMatch')) && /QUOTA_EMPTY/.test(cfRead('socialMatch')));
  ok('云函数均不信任客户端 openid（getWXContext）',
    ['login', 'syncSave', 'friendAdd', 'socialMatch', 'noteReply', 'subscribeSend', 'payCreate', 'payQuery']
      .every((n) => cfRead(n).indexOf('getWXContext') >= 0));

  /* ================= 汇总 ================= */
  console.log('\n=== SPEC ===');
  pass.forEach((p) => console.log('  OK   ' + p));
  fail.forEach((p) => console.log('  FAIL ' + p));
  console.log(`pass ${pass.length} / fail ${fail.length}`);
  process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error('SPEC 运行异常:', e); process.exit(1); });
