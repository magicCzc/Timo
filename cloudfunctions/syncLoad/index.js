'use strict';
// syncLoad 云函数：存档下拉（换机 / 重装恢复）。
// 返回的 db 由客户端决定是否采用（版本相符才覆盖本地），这里不做合并裁决。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

exports.main = async (event) => {
  const db = cloud.database();
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const found = await db.collection('saves').doc(openid).get().catch(() => null);
    const data = (found && found.data) || null;
    return ok({ db: data && data.db ? data.db : null, updatedAt: data ? data.updatedAt : 0 });
  } catch (e) {
    return fail('INTERNAL', '存档读取开小差了，稍后再试');
  }
};
