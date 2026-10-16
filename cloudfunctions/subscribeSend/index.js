'use strict';
// subscribeSend 云函数：订阅消息下发（云端记账配额）。
// 规则背景：一次性订阅 = 用户授权 1 次可下发 1 条；陪伴类目拿不到长期订阅。
// 因此配额账（users.subQuota）由客户端授权时累加、这里发送成功时扣减。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

// 模板 ID 与订阅类型的映射。占位符（以 _TMPL_ID 结尾）表示尚未在公众平台申请，
// 与客户端 utils/config.js 的 PRODUCT.subscribeTmplIds 保持同一份真相。
const TEMPLATES = {
  place_change: 'PLACE_CHANGE_TMPL_ID',   // 出门 / 回家
  mood_cross: 'MOOD_CROSS_TMPL_ID',       // 心情跨档（复用为「回了你的纸条」）
  friend_visit: 'FRIEND_VISIT_TMPL_ID',   // 好友来访
};

exports.main = async (event) => {
  const db = cloud.database();
  const _ = db.command;
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const type = event && event.type;
    const templateId = TEMPLATES[type];
    if (!templateId) return fail('BAD_TYPE', '未知的通知类型');
    if (/_TMPL_ID$/.test(templateId)) {
      return fail('TMPL_NOT_CONFIGURED', '通知模板尚未在公众平台申请');
    }

    // 配额检查：没有剩余可发次数就直接静默失败（客户端不弹错）
    const me = await db.collection('users').doc(openid).get().catch(() => null);
    const quota = (me && me.data && me.data.subQuota && me.data.subQuota[type]) || 0;
    if (quota <= 0) return fail('QUOTA_EMPTY', '订阅次数已用完');

    // data 字段名以实际申请到的模板为准；这里用通用占位，
    // 申请模板时把关键词配成「事件」「时间」两类即可对上。
    const data = (event && event.data) || { thing1: { value: '苔米有新动静' }, time2: { value: new Date().toLocaleString() } };
    const res = await cloud.openapi.subscribeMessage.send({ touser: openid, templateId, data });
    if (!res || res.errCode !== 0) {
      return fail('SEND_FAIL', (res && res.errMsg) || '下发失败');
    }

    // 发送成功才扣减；按点路径 + inc 只减当前类型，不动其它类型配额
    // （旧写法 _.set({[type]:quota-1}) 会把整个 subQuota 替换成单键对象，
    //  发一次「出门」会把「心情跨档」「好友来访」的配额一并清零）
    await db.collection('users').doc(openid).update({
      data: { ['subQuota.' + type]: _.inc(-1) },
    }).catch(() => {});
    return ok({ left: quota - 1 });
  } catch (e) {
    return fail('INTERNAL', '通知服务开小差了');
  }
};
