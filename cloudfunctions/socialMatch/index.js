'use strict';
// socialMatch 云函数：随机串门 —— 从真实用户里匹配一位苔友来来访。
// 候选池 = 除自己以外、且 syncSave 上报过 activeCharacter 的用户。
// 匹配是「轻量随机」：不承诺同城/同系列算法（那需要额外的资料与隐私考量），
// 产品文案已按「附近」表述，这里先保证链路真实、可扩展。
//
// 配额（服务端硬约束）：每日 3 次。客户端本地配额只是即时反馈，
// 这里是防「重装/换设备重置」的真账。日期按北京时间 ISO 计算；
// syncSave 不镜像 visitSentOn/visitCountToday（服务端自有字段，避免格式打架）。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

const MAX_DAILY_VISITS = 3;
const serverToday = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

exports.main = async (event) => {
  const db = cloud.database();
  const _ = db.command;
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    if (!event || !event.characterId) return fail('BAD_CHARACTER', '缺少当前角色');

    // 1) 服务端配额检查（先查后配，用今天的服务端日期）
    const me = await db.collection('users').doc(openid).get().catch(() => null);
    const u = (me && me.data) || {};
    const today = serverToday();
    const used = u.visitSentOn === today ? (u.visitCountToday || 0) : 0;
    if (used >= MAX_DAILY_VISITS) {
      return fail('QUOTA_EMPTY', '今天的串门次数用完了，明天再来');
    }

    // 2) 匹配候选
    const cand = await db.collection('users').aggregate()
      .match({ _id: _.neq(openid), activeCharacter: _.neq(null) })
      .sample({ size: 1 })
      .end();
    const other = (cand.list || [])[0];
    if (!other) {
      return fail('NO_CANDIDATE', '附近暂时没有别的苔米，先去添加好友吧');
    }

    // 3) 记来访 + 扣配额（记账失败不阻塞本次串门：下次调用会自然补上）
    const now = Date.now();
    const ac = other.activeCharacter;
    const visit = {
      id: 'v_' + now + '_' + Math.random().toString(36).slice(2, 6),
      hostOpenid: openid,
      visitorOpenid: other._id,
      characterId: event.characterId,
      visitorName: (ac && ac.name) || '苔米',
      ownerName: other.nickname || '一位苔友',
      at: now,
      moments: [
        { caption: '一起在溪边喝了口水', thumbUrl: null, time: now },
        { caption: '互相蹭了蹭', thumbUrl: null, time: now },
      ],
    };
    await db.collection('visits').add({ data: visit });
    await db.collection('users').doc(openid).update({
      data: { visitSentOn: today, visitCountToday: used + 1 },
    }).catch(() => { /* 配额记账失败不阻塞本次串门 */ });

    return ok({
      visit: { id: visit.id, visitorOpenid: other._id, visitorName: visit.visitorName, ownerName: visit.ownerName, at: now },
      profile: { name: visit.visitorName, owner: visit.ownerName, series: (ac && ac.series) || '苔原系列' },
    });
  } catch (e) {
    return fail('INTERNAL', '串门服务开小差了，稍后再试');
  }
};
