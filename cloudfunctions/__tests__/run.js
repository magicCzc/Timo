'use strict';
// 苔米 Timo · 云函数后端集成测试（mock wx-server-sdk，无需真实云环境）
//
// 为什么要这个测试：云函数写了 11 个，但从没在真实云环境跑过。
// 这里用内存数据库 + 桩件把 wx-server-sdk 全套 API 模拟出来，
// 逐个 require 各云函数、调 main(event)、断言行为，且能精准验证
// 那些「部署后才会暴露」的 bug（如 subscribeSend 配额清零、payCreate 缺参）。
//
// 跑法：node cloudfunctions/__tests__/run.js
// 依赖：仅 Node 内置模块（module/fs/path/os），零第三方。

const Module = require('module');
const fs = require('fs');
const path = require('path');
const os = require('os');

const CF_DIR = path.join(__dirname, '..');
process.env.TCB_ENV = 'test-env-123'; // 让 payCreate 的 envId 非空

/* ---------------- 内存数据库 ---------------- */

const store = {}; // collection -> { _id -> doc }
let seq = 0;
const genId = (p) => { seq += 1; return `${p}_${seq}_${Math.random().toString(36).slice(2, 7)}`; };
const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

// db.command：只实现函数里用到的指令
const command = {
  neq: (v) => ({ __op: 'neq', v }),
  set: (v) => ({ __op: 'set', v }),
  inc: (v) => ({ __op: 'inc', v }),
  gt: (v) => ({ __op: 'gt', v }),
};

// 把更新对象（可能含点路径 / 指令）应用到 doc
function applyUpdate(doc, data) {
  Object.keys(data).forEach((key) => {
    if (key.indexOf('.') >= 0) {
      const parts = key.split('.');
      let cur = doc;
      for (let i = 0; i < parts.length - 1; i += 1) {
        cur[parts[i]] = cur[parts[i]] || {};
        cur = cur[parts[i]];
      }
      const leaf = parts[parts.length - 1];
      const val = data[key];
      if (val && val.__op === 'inc') cur[leaf] = (cur[leaf] || 0) + val.v;
      else if (val && val.__op === 'set') cur[leaf] = val.v;
      else cur[leaf] = val;
      return;
    }
    const val = data[key];
    if (val && val.__op === 'inc') doc[key] = (doc[key] || 0) + val.v;
    else if (val && val.__op === 'set') doc[key] = val.v;
    else doc[key] = val;
  });
}

function applyWhereMatch(doc, query) {
  return Object.keys(query).every((k) => {
    const q = query[k];
    if (q && q.__op === 'neq') return doc[k] !== q.v;
    if (q && q.__op === 'gt') return (doc[k] === undefined ? false : doc[k] > q.v);
    return doc[k] === q;
  });
}

function makeCollection(name) {
  store[name] = store[name] || {};
  const coll = {
    doc(id) {
      return {
        get() {
          const d = store[name][id];
          return Promise.resolve({ data: d ? clone(d) : undefined });
        },
        set({ data }) {
          store[name][id] = Object.assign({ _id: id }, clone(data));
          return Promise.resolve({ _id: id });
        },
        update({ data }) {
          const d = store[name][id];
          if (!d) return Promise.resolve({ stats: { updated: 0 } });
          applyUpdate(d, data);
          return Promise.resolve({ stats: { updated: 1 } });
        },
        remove() { delete store[name][id]; return Promise.resolve({}); },
      };
    },
    where(query) {
      const matched = () => Object.values(store[name]).filter((d) => applyWhereMatch(d, query));
      return {
        get() { return Promise.resolve({ data: matched().map(clone) }); },
        limit(n) { return { get() { return Promise.resolve({ data: matched().slice(0, n).map(clone) }); } }; },
        count() { return Promise.resolve({ total: matched().length }); },
      };
    },
    add(arg) {
      // 与真实 wx-server-sdk 严格一致：add 只认 arg.data，顶层字段一律忽略
      // （login 曾因漏包 data 导致云端写入空文档，桩件回退 arg 太宽松把 bug 漏过了）。
      if (!arg || typeof arg.data !== 'object' || arg.data === null) {
        throw new Error(`add() 必须传 { data: {...} }（got ${JSON.stringify(arg) && Object.keys(arg || {})}）`);
      }
      const payload = arg.data;
      const id = payload._id || genId('auto');
      store[name][id] = Object.assign({ _id: id }, clone(payload));
      return Promise.resolve({ _id: id });
    },
    aggregate() {
      let pipe = [];
      const agg = {
        match(q) { pipe.push({ op: 'match', q }); return agg; },
        sample(q) { pipe.push({ op: 'sample', n: q.size || 1 }); return agg; },
        end() {
          let list = Object.values(store[name]);
          for (const step of pipe) {
            if (step.op === 'match') list = list.filter((d) => applyWhereMatch(d, step.q));
            else if (step.op === 'sample') list = list.slice(0, step.n);
          }
          return Promise.resolve({ list: list.map(clone) });
        },
      };
      return agg;
    },
  };
  return coll;
}

/* ---------------- mock wx-server-sdk ---------------- */

let currentOpenid = 'o_default';
let lastUnifiedOrder = null;
let lastQueryOrder = null;
let lastSubMsg = null;

const mockCloud = {
  init() {},
  getWXContext() { return { OPENID: currentOpenid, APPID: 'wx_test' }; },
  database() {
    return { command, collection: makeCollection };
  },
  cloudPay: {
    unifiedOrder(params) {
      lastUnifiedOrder = params;
      return Promise.resolve({
        returnCode: 'SUCCESS', resultCode: 'SUCCESS',
        payment: { timeStamp: '1', nonceStr: 'x', package: 'prepay_id=x', signType: 'MD5', paySign: 'y' },
      });
    },
    queryOrder(params) {
      lastQueryOrder = params;
      return Promise.resolve({ tradeState: 'SUCCESS', transactionId: 'T_' + Date.now() });
    },
  },
  openapi: {
    subscribeMessage: {
      send(params) { lastSubMsg = params; return Promise.resolve({ errCode: 0, errMsg: 'ok' }); },
    },
  },
};

// 拦截 require('wx-server-sdk')，让所有云函数拿到 mock
const origLoad = Module._load;
Module._load = function (request) {
  if (request === 'wx-server-sdk') return mockCloud;
  // eslint-disable-next-line prefer-rest-params
  return origLoad.apply(this, arguments);
};

/* ---------------- 加载器（支持源码打补丁，做 test double） ---------------- */

function loadFn(name, patch) {
  const srcPath = path.join(CF_DIR, name, 'index.js');
  let src = fs.readFileSync(srcPath, 'utf8');
  if (patch) src = src.replace(patch.re, patch.sub);
  // 同目录 provider.js 等相对 require：临时文件在系统 Temp 目录，重写成绝对路径
  src = src.replace(/require\(\s*'(\.\/[^']+)'\s*\)/g,
    (all, rel) => `require(${JSON.stringify(path.join(CF_DIR, name, rel))})`);
  const tmp = path.join(os.tmpdir(), `timo-cf-${name}-${Date.now()}.js`);
  fs.writeFileSync(tmp, src);
  delete require.cache[require.resolve(tmp)];
  return require(tmp);
}

/* ---------------- 断言框架 ---------------- */

const pass = [];
const fail = [];
function check(name, cond) {
  if (cond) pass.push(name);
  else fail.push(name);
}
function section(t) { console.log(`\n— ${t} —`); }

/* ---------------- 辅助 ---------------- */

function seedUser(openid, patch) {
  store.users = store.users || {};
  store.users[openid] = Object.assign({
    _id: openid, nickname: '苔友', friendCode: 'XAAA-0001', activated: true,
    activeCharacter: null, subQuota: {}, entitlements: {}, visitSentOn: '', visitCountToday: 0,
  }, patch || {});
}
const setOpenid = (o) => { currentOpenid = o; };

/* ---------------- 跑测 ---------------- */

(async () => {
  const login = loadFn('login');
  const syncSave = loadFn('syncSave');
  const syncLoad = loadFn('syncLoad');
  const friendAdd = loadFn('friendAdd');
  const socialMatch = loadFn('socialMatch');
  const noteReply = loadFn('noteReply');
  const coCreate = loadFn('coCreate');
  const genPoll = loadFn('genPoll');
  const payCreate = loadFn('payCreate');
  const payQuery = loadFn('payQuery');
  const payNotify = loadFn('payNotify');
  const subscribeSend = loadFn('subscribeSend', {
    re: /PLACE_CHANGE_TMPL_ID|MOOD_CROSS_TMPL_ID|FRIEND_VISIT_TMPL_ID/g,
    sub: (m) => ({ PLACE_CHANGE_TMPL_ID: 'REAL_PLACE', MOOD_CROSS_TMPL_ID: 'REAL_MOOD', FRIEND_VISIT_TMPL_ID: 'REAL_FRIEND' }[m]),
  });
  const subscribeSendReal = loadFn('subscribeSend'); // 占位符未替换版

  /* ---- login ---- */
  section('login');
  setOpenid('o_a');
  const l1 = await login.main({ nickname: '阿苔' });
  check('login 新用户返回 ok + isNew', l1.ok && l1.isNew === true);
  check('friendCode 格式 XXXX-####', /^([A-Z]{4})-\d{4}$/.test(l1.user.friendCode));
  const l2 = await login.main({ nickname: '阿苔2' });
  check('同 openid 二次登录 isNew=false', l2.ok && l2.isNew === false && l2.user.friendCode === l1.user.friendCode);
  setOpenid('o_b');
  const l3 = await login.main({});
  check('不同 openid 生成不同 friendCode', l3.ok && l3.user.friendCode !== l1.user.friendCode);

  /* ---- syncSave / syncLoad ---- */
  section('syncSave / syncLoad');
  setOpenid('o_a');
  const sv = await syncSave.main({ db: { schemaVersion: 5, user: { nickname: 'x' }, runtime: { subQuota: { place_change: 2 } } }, schemaVersion: 5 });
  check('syncSave 成功返回 savedAt', sv.ok && typeof sv.savedAt === 'number');
  check('saves 集合落库', !!store.saves && !!store.saves.o_a);
  const ld = await syncLoad.main({});
  check('syncLoad 取回存档且 schemaVersion 一致', ld.ok && ld.db && ld.db.schemaVersion === 5);
  const bad = await syncSave.main({ db: { schemaVersion: 4 }, schemaVersion: 4 });
  check('版本不符返回 SCHEMA_MISMATCH', bad.ok === false && bad.code === 'SCHEMA_MISMATCH');

  /* ---- friendAdd ---- */
  section('friendAdd');
  const targetCode = l1.user.friendCode; // o_a 的好友码
  setOpenid('o_requester');
  const fa = await friendAdd.main({ code: targetCode });
  check('friendAdd 成功返回对方资料', fa.ok && fa.friend.friendOpenid === 'o_a');
  check('双向好友关系各一份（共 2 条）', store.friends && Object.keys(store.friends).length === 2);
  // SELF：先给当前 openid（o_requester）注册拿到它自己的好友码，再加自己
  const lr = await login.main({ nickname: '请求者' });
  const faSelf = await friendAdd.main({ code: lr.user.friendCode });
  check('加自己的码返回 SELF', faSelf.ok === false && faSelf.code === 'SELF');
  const faBad = await friendAdd.main({ code: 'XXXX-000' }); // 3 位数字 → 格式不符
  check('格式错误返回 BAD_CODE', faBad.ok === false && faBad.code === 'BAD_CODE');
  await friendAdd.main({ code: targetCode });
  check('重复添加幂等（仍是 2 条）', Object.keys(store.friends).length === 2);

  /* ---- socialMatch（服务端配额） ---- */
  section('socialMatch 服务端配额');
  seedUser('o_seed1', { activeCharacter: { id: 'c1', name: '苔一', series: '苔原系列' } });
  seedUser('o_seed2', { activeCharacter: { id: 'c2', name: '苔二', series: '雨林系列' } });
  seedUser('o_visitor', {}); // 必须存在，否则 update 不落库、配额不累计
  setOpenid('o_visitor');
  let okCount = 0;
  for (let i = 0; i < 5; i += 1) {
    const r = await socialMatch.main({ characterId: 'c1' });
    if (r.ok) okCount += 1; else check(`第 ${i + 1} 次超出配额返回 QUOTA_EMPTY`, r.code === 'QUOTA_EMPTY');
  }
  check('每日最多 3 次成功（其余被拒）', okCount === 3);
  check('visits 集合只落地成功的 3 条', Object.keys(store.visits || {}).length === 3);
  check('用户配额账记到 3', store.users.o_visitor.visitCountToday === 3);

  /* ---- noteReply（确定性文案） ---- */
  section('noteReply');
  setOpenid('o_a');
  const nr = await noteReply.main({ noteId: 'pn_1', text: 'hi', clip: 'drink', at: Date.now() });
  // seed = 112+110+95+49 = 366; REPLY.drink 长度 2; 366%2=0 → REPLY.drink[0]
  check('noteReply 文案与文案表一致（确定性）', nr.ok && nr.replyText === '它抬起头甩了甩水珠，对你点了点头');
  const nrX = await noteReply.main({ noteId: 'pn_2', text: 'x', clip: 'unknown_clip', at: Date.now() });
  check('未知 clip 走兜底文案（非空）', nrX.ok && typeof nrX.replyText === 'string' && nrX.replyText.length > 0);

  /* ---- subscribeSend（关键：配额不互清） ---- */
  section('subscribeSend 配额扣减（修复验证）');
  seedUser('o_a', { subQuota: { place_change: 2, mood_cross: 1, friend_visit: 3 } });
  setOpenid('o_a');
  const ss = await subscribeSend.main({ type: 'place_change', data: {} });
  check('place_change 发送成功', ss.ok && ss.left === 1);
  const q = store.users.o_a.subQuota;
  check('扣减后 place_change=1', q.place_change === 1);
  check('其余类型配额不被清零（mood_cross 仍在）', q.mood_cross === 1);
  check('其余类型配额不被清零（friend_visit 仍在）', q.friend_visit === 3);
  // 事件里传 openid 不影响鉴权（永远用上下文 openid）
  const ssAttack = await subscribeSend.main({ type: 'mood_cross', data: {}, openid: 'o_someoneelse' });
  check('忽略事件里的 openid（扣的是上下文 o_a）', ssAttack.ok && store.users.o_a.subQuota.mood_cross === 0);
  // 未配置模板（占位符）应返回 TMPL_NOT_CONFIGURED
  const ssT = await subscribeSendReal.main({ type: 'place_change', data: {} });
  check('占位符模板返回 TMPL_NOT_CONFIGURED', ssT.ok === false && ssT.code === 'TMPL_NOT_CONFIGURED');
  // 配额耗尽
  seedUser('o_quota0', { subQuota: { place_change: 0 } });
  setOpenid('o_quota0');
  const ss0 = await subscribeSend.main({ type: 'place_change', data: {} });
  check('配额耗尽返回 QUOTA_EMPTY', ss0.ok === false && ss0.code === 'QUOTA_EMPTY');

  /* ---- coCreate ---- */
  section('coCreate / genPoll（生成管线 · mock provider）');
  setOpenid('o_a');
  const co = await coCreate.main({ caption: '和你的照片共创', place: '相册', fileID: 'cloud://x/y.jpg', characterId: 'c1' });
  check('coCreate 成功并带 fileID', co.ok && co.fragment.thumbUrl === 'cloud://x/y.jpg' && co.fragment.coCreated === true);
  check('coCreate 返回 jobId 与 running 态', co.ok && !!co.jobId && co.status === 'running');
  check('co_fragments 集合落地 1 条', Object.keys(store.co_fragments || {}).length === 1);
  const coBad = await coCreate.main({ caption: '', place: '相册' });
  check('空 caption 返回 BAD_CAPTION', coBad.ok === false && coBad.code === 'BAD_CAPTION');
  const coNoPhoto = await coCreate.main({ caption: 'x' });
  check('缺照片返回 BAD_PHOTO', coNoPhoto.ok === false && coNoPhoto.code === 'BAD_PHOTO');

  // 轮询生命周期：第 1 次 running，第 2 次 done 且回显原图（mock 语义）
  const p1 = await genPoll.main({ jobId: co.jobId });
  check('genPoll 首次 running', p1.ok && p1.status === 'running');
  const p2 = await genPoll.main({ jobId: co.jobId });
  check('genPoll 二次 done 且卡片同构', p2.ok && p2.status === 'done'
    && p2.fragment.thumbUrl === 'cloud://x/y.jpg' && p2.fragment.making === false);
  setOpenid('o_b');
  const pX = await genPoll.main({ jobId: co.jobId });
  check('他人任务返回 FORBIDDEN', pX.ok === false && pX.code === 'FORBIDDEN');
  setOpenid('o_a');
  const p404 = await genPoll.main({ jobId: 'no_such_job' });
  check('不存在任务返回 NOT_FOUND', p404.ok === false && p404.code === 'NOT_FOUND');
  const pNoId = await genPoll.main({});
  check('缺 jobId 返回 BAD_JOB', pNoId.ok === false && pNoId.code === 'BAD_JOB');

  // syncLoad 兜底 merge：只回传「本人 + 已 done + 未过期」的共创成品
  // （验证 _.gt 过期过滤真的生效，新增 co_fragments 查询不会污染主存档契约）
  setOpenid('o_a');
  store.co_fragments = store.co_fragments || {};
  store.co_fragments['f_valid'] = { _id: 'f_valid', openid: 'o_a', coCreated: true, status: 'done', expiresAt: Date.now() + 86400000, thumbUrl: 'cloud://a/v.jpg', making: false };
  store.co_fragments['f_expired'] = { _id: 'f_expired', openid: 'o_a', coCreated: true, status: 'done', expiresAt: Date.now() - 1000, thumbUrl: 'cloud://a/old.jpg', making: false };
  store.co_fragments['f_other'] = { _id: 'f_other', openid: 'o_b', coCreated: true, status: 'done', expiresAt: Date.now() + 86400000, thumbUrl: 'cloud://b/v.jpg', making: false };
  store.co_fragments['f_making'] = { _id: 'f_making', openid: 'o_a', coCreated: true, status: 'running', expiresAt: Date.now() + 86400000, thumbUrl: 'cloud://a/m.jpg', making: true };
  const ldF = await syncLoad.main({});
  check('syncLoad 只回传本人未过期的 done 成品', ldF.ok && Array.isArray(ldF.coFragments)
    && ldF.coFragments.length === 1 && ldF.coFragments[0]._id === 'f_valid');

  /* ---- payCreate / payQuery / payNotify ---- */
  section('payCreate / payQuery / payNotify');
  setOpenid('o_a');
  const pc = await payCreate.main({ seriesId: 's_2', amount: 169 });
  check('payCreate 返回 payment + outTradeNo', pc.ok && pc.payment && pc.outTradeNo);
  check('修复：unifiedOrder 含 spbillCreateIp', lastUnifiedOrder && lastUnifiedOrder.spbillCreateIp === '127.0.0.1');
  check('修复：unifiedOrder 含 envId（非空）', lastUnifiedOrder && typeof lastUnifiedOrder.envId === 'string' && lastUnifiedOrder.envId.length > 0);
  check('orders 集合落地 1 条 pending', Object.keys(store.orders || {}).length === 1 && Object.values(store.orders)[0].status === 'pending');
  const pcBad = await payCreate.main({ seriesId: 's_9', amount: 1 });
  check('未知系列返回 BAD_SERIES', pcBad.ok === false && pcBad.code === 'BAD_SERIES');
  const pq = await payQuery.main({ outTradeNo: pc.outTradeNo });
  check('payQuery 查单成功 paid=true', pq.ok && pq.paid === true);
  check('支付成功后权益写入 users.entitlements', store.users.o_a.entitlements && store.users.o_a.entitlements.s_2);
  const pn = await payNotify.main({ body: { outTradeNo: pc.outTradeNo } });
  check('payNotify（HTTP）回调成功返回 SUCCESS', pn.code === 'SUCCESS');
  const pnFail = await payNotify.main({ body: { outTradeNo: 'nope' } });
  check('payNotify 未知订单返回 FAIL', pnFail.code === 'FAIL');

  /* ---- 汇总 ---- */
  console.log(`\n${'─'.repeat(52)}`);
  console.log(`  云函数集成测试：${pass.length} 通过 / ${fail.length} 失败`);
  if (fail.length) {
    fail.forEach((f) => console.log('  FAIL ' + f));
    process.exit(1);
  }
  console.log('  \x1b[32m全部通过\x1b[0m');
  process.exit(0);
})().catch((e) => {
  console.error('测试运行器异常：', e);
  process.exit(2);
});
