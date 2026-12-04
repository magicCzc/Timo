'use strict';
// syncLoad 云函数：存档下拉（换机 / 重装恢复）。
// 返回的 db 由客户端决定是否采用（版本相符才覆盖本地），这里不做合并裁决。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

exports.main = async (event) => {
  const db = cloud.database();
  const _ = db.command;
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const found = await db.collection('saves').doc(openid).get().catch(() => null);
    const data = (found && found.data) || null;
    // 兜底拉取云端共创成品库：co_fragments 里已 done、未过期的条目。
    // 正常路径下共创产物已随本地 DB.fragments 经 saves 同步（换机可恢复），
    // 但「生成完成 → app 强杀未 flushSync」的极端场景 saves 可能缺这一条，
    // 此时 co_fragments 是权威兜底源。客户端只补本地缺失的、绝不覆盖 saves。
    const frags = await db.collection('co_fragments')
      .where({ openid, coCreated: true, status: 'done', expiresAt: _.gt(Date.now()) })
      .limit(200)
      .get()
      .catch(() => ({ data: [] }));
    return ok({
      db: data && data.db ? data.db : null,
      updatedAt: data ? data.updatedAt : 0,
      coFragments: (frags && frags.data) || [],
    });
  } catch (e) {
    return fail('INTERNAL', '存档读取开小差了，稍后再试');
  }
};
