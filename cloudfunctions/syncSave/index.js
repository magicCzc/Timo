'use strict';
// syncSave 云函数：存档上云（整库快照 + 用户态 + 订阅配额）。
// 客户端本地优先，这里只做「云端镜像」：任何校验失败都不阻塞客户端本地功能。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

exports.main = async (event) => {
  const db = cloud.database();
  const _ = db.command;
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const db0 = event && event.db;
    if (!db0 || typeof db0 !== 'object') return fail('BAD_DB', '存档内容缺失');
    if (event.schemaVersion !== 4) return fail('SCHEMA_MISMATCH', '存档结构版本不符，请更新到最新版本');

    const now = Date.now();
    // 1) 整库快照（_id = openid，整体覆盖）
    await db.collection('saves').doc(openid).set({
      data: { db: db0, schemaVersion: 4, updatedAt: now },
    });

    // 2) 用户态镜像：好友资料/串门候选读的是这些字段，必须跟着存档走。
    //    注意：visitSentOn/visitCountToday 是服务端自有字段（socialMatch 配额账），
    //    这里故意不镜像 —— 客户端的本地日期串与服务端 ISO 日期格式不同，混写会互相覆盖。
    const userPatch = { updatedAt: now };
    if (db0.user && db0.user.nickname) userPatch.nickname = db0.user.nickname;
    if (db0.user && typeof db0.user.activated === 'boolean') userPatch.activated = db0.user.activated;
    if (db0.user && db0.user.friendCode) userPatch.friendCode = db0.user.friendCode;
    const chs = Array.isArray(db0.characters) ? db0.characters : [];
    const active = chs.find((c) => c.id === db0.activeCharacterId) || chs[0];
    if (active) {
      userPatch.activeCharacter = {
        id: active.id, name: active.name, series: active.series,
        owner: (db0.user && db0.user.nickname) || '一位苔友',
      };
    }
    // 订阅配额合并：授权是客户端累加的、发送是云端扣减的，取大不丢
    const localQuota = (db0.runtime && db0.runtime.subQuota) || {};
    if (Object.keys(localQuota).length) {
      const cur = (await db.collection('users').doc(openid).get().catch(() => null) || {}).data || {};
      const merged = Object.assign({}, cur.subQuota || {});
      Object.keys(localQuota).forEach((k) => {
        merged[k] = Math.max(merged[k] || 0, localQuota[k] || 0);
      });
      userPatch.subQuota = merged;
    }
    await db.collection('users').doc(openid).update({ data: userPatch });

    return ok({ savedAt: now });
  } catch (e) {
    return fail('INTERNAL', '存档同步开小差了，稍后自动重试');
  }
};
