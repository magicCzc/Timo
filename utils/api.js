// 苔米 Timo · 云开发后端客户端（小程序版）
//
// 设计纪律：
// 1) 唯一出口：页面不直接写 wx.cloud，统一走这里 —— 将来换传输层（HTTP/自建服务）
//    只改这一个文件，且与 timo-app/src/api.ts 保持同构接口。
// 2) 永远有本地回退：cloud 未配置 / 未初始化 / 调用失败，一律返回 { ok:false, offline:true }
//    而不是抛错或挂住 Promise —— 本地功能（排片/收藏/结算）绝不依赖网络。
// 3) 登录态在云端：云函数内用 cloud.getWXContext().OPENID 识别用户，
//    客户端不传 openid、不持 token（防伪造身份）。
// 4) 所有调用返回 Promise 且必然 resolve（内部吞掉 fail），页面侧用 .then 即可。
const config = require('./config');

let inited = false;
let initTried = false;

/**
 * 功能描述：cloud 是否可用（开关 + 环境 + 运行时三重判断）
 *
 * 参数说明：无
 *
 * 返回说明：boolean。false 时所有业务接口直接走本地回退
 *
 * NOTE：initTried 保证只初始化一次 —— 重复 cloud.init 在真机上会告警。
 */
function ready() {
  if (!config.FEATURES.cloud) return false;
  if (typeof wx === 'undefined' || !wx.cloud) return false;   // Node/测试环境
  if (initTried) return inited;
  initTried = true;
  try {
    // env 留空即用默认环境；显式传 undefined 比传 '' 安全（'' 会报环境不存在）
    wx.cloud.init(config.CLOUD.env ? { env: config.CLOUD.env } : undefined);
    inited = true;
  } catch (e) {
    inited = false;
  }
  return inited;
}

/**
 * 功能描述：调用云函数（统一出口）
 *
 * 参数说明：
 * - name: string 云函数名（目录名）
 * - data: object 业务参数
 *
 * 返回说明：Promise<object>，永远 resolve。云端返回体原样透出；
 * 离线/失败为 { ok:false, offline:true }，调用方按 ok 判断即可
 */
function call(name, data) {
  return new Promise((resolve) => {
    if (!ready()) { resolve({ ok: false, offline: true }); return; }
    try {
      wx.cloud.callFunction({
        name,
        data: data || {},
        success: (res) => {
          const r = (res && res.result) || {};
          // 兜底形状：云端万一返回非对象，不当成成功
          resolve(r && typeof r === 'object' ? r : { ok: false, code: 'BAD_SHAPE' });
        },
        fail: () => resolve({ ok: false, offline: true }),
      });
    } catch (e) {
      resolve({ ok: false, offline: true });
    }
  });
}

/* ---------------- 业务接口（与 timo-app/src/api.ts 同构） ---------------- */

/** 登录/认领：upsert 云端用户，返回 friendCode 等身份信息 */
function login(nickname) { return call('login', { nickname: nickname || '' }); }

/** 存档上云（整库快照 + 用户态 + 订阅配额） */
function syncSave(db) { return call('syncSave', { db, schemaVersion: (db && db.schemaVersion) || 0 }); }

/** 存档下拉（换机/重装恢复） */
function syncLoad() { return call('syncLoad', {}); }

/** 共创：提交生成任务（照片已上传云存储，云端走 provider 合成，返回 jobId + 预置卡片） */
function coCreate(input) { return call('coCreate', input || {}); }

/** 共创任务轮询：running → done(合成图/视频 fileID 就位) / failed，FORBIDDEN = 非本人任务 */
function genPoll(jobId) { return call('genPoll', { jobId: jobId || '' }); }

/** 按好友码加好友（真实用户查找，双向建立关系） */
function friendAdd(code) { return call('friendAdd', { code: code || '' }); }

/** 随机串门：从真实用户里匹配一位苔友，生成来访记录 */
function socialMatch(input) { return call('socialMatch', input || {}); }

/** 纸条回信：回信文案由服务端生成（与本地文案同源，可平滑替换为模型） */
function noteReply(input) { return call('noteReply', input || {}); }

/** 订阅消息下发（云端记账配额，占位模板时返回 TMPL_NOT_CONFIGURED） */
function subscribeSend(type, data) { return call('subscribeSend', { type, data: data || {} }); }

/** 支付下单（cloudPay 统一订单） */
function payCreate(seriesId, amount) { return call('payCreate', { seriesId, amount }); }

/** 支付结果确认（主动查单，幂等） */
function payQuery(outTradeNo) { return call('payQuery', { outTradeNo }); }
/** 账号删除（iOS 5.1.1(v) 同款合规入口）：云端清除该用户全部数据；离线返回 offline */
function accountDelete() { return call('accountDelete', {}); }

/**
 * 功能描述：把本地临时照片上传到云存储，拿到 fileID
 *
 * 参数说明：- tempFilePath: string wx.chooseMedia 返回的临时文件路径
 *
 * 返回说明：Promise<string|null>。fileID；未配置 cloud 或上传失败返回 null
 *           （调用方应回落为「仅本地记录」路径，不让用户卡住）
 */
function uploadPhoto(tempFilePath) {
  return new Promise((resolve) => {
    if (!tempFilePath || !ready()) { resolve(null); return; }
    try {
      // 路径带日期分区，便于按用户/时间检索与清理
      const cloudPath = 'photos/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.jpg';
      wx.cloud.uploadFile({
        cloudPath,
        filePath: tempFilePath,
        success: (res) => resolve(res && res.fileID ? res.fileID : null),
        fail: () => resolve(null),
      });
    } catch (e) {
      resolve(null);
    }
  });
}

module.exports = {
  ready, call,
  login, syncSave, syncLoad,
  coCreate, genPoll, friendAdd, socialMatch, noteReply, subscribeSend,
  payCreate, payQuery, uploadPhoto, accountDelete,
};
