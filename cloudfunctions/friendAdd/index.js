'use strict';
// friendAdd 云函数：按好友码添加真实好友。
// 安全边界：好友码只用于「找到对方」，关系的建立以 openid 为准，
// 客户端传的任何 id 都不参与鉴权。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

const CODE_RE = /^([A-Za-z0-9]{4})-(\d{4})$/;

exports.main = async (event) => {
  const db = cloud.database();
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const code = (event && event.code || '').trim();
    if (!CODE_RE.test(code)) return fail('BAD_CODE', '好友码格式应为 XXXX-####');

    const hit = await db.collection('users').where({ friendCode: code }).limit(1).get();
    const other = (hit.data || [])[0];
    if (!other) return fail('NOT_FOUND', '没有找到这个好友码，再核对一下');
    if (other._id === openid) return fail('SELF', '这是你自己的好友码');

    // 双向建立关系，各自一份；已存在则不重复插（幂等）
    const friends = db.collection('friends');
    const now = Date.now();
    const mine = await friends.where({ openid, friendOpenid: other._id }).count();
    if (!mine.total) {
      await friends.add({ data: { openid, friendOpenid: other._id, source: 'code', status: 'accepted', createdAt: now } });
      await friends.add({ data: { openid: other._id, friendOpenid: openid, source: 'code', status: 'accepted', createdAt: now } });
    }

    // 对方没有活跃角色时给兜底资料，避免客户端拿到空对象
    const ac = other.activeCharacter || { name: '苔米', series: '苔原系列' };
    return ok({
      friend: {
        friendOpenid: other._id,
        name: ac.name || '苔米',
        owner: other.nickname || '一位苔友',
        series: ac.series || '苔原系列',
      },
    });
  } catch (e) {
    return fail('INTERNAL', '添加好友开小差了，稍后再试');
  }
};
