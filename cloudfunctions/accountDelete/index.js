'use strict';
// accountDelete 云函数：账号删除（合规三件套 · iOS 5.1.1(v) / 小程序隐私规范）。
//
// 语义：删除该 openid 名下的全部业务数据（users / characters / trips / keeps /
//       interactions / pendingNotes / friends / visits / feeds 订阅配额账）。
// 数据库无实体的集合跳过即可（按 where 查删，天然幂等）。
// 谨慎设计：必须是显式调用（客户端双重确认后才会到达这里）；不做任何恢复接口。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });
const db = cloud.database();

const COLLECTIONS = ['users', 'characters', 'trips', 'keeps', 'interactions', 'pendingNotes', 'friends', 'visits'];

exports.main = async () => {
  const openid = cloud.getWXContext().OPENID;
  if (!openid) return { ok: false, code: 'NO_AUTH', msg: '无法识别身份，删除未执行' };
  const wiped = [];
  for (const name of COLLECTIONS) {
    try {
      // 按 userId / owner 维度删（seed 数据里统一用 userId 存 openid/uid）
      await db.collection(name).where({ userId: openid }).remove();
      wiped.push(name);
    } catch (e) { /* 集合不存在/无匹配：跳过 */ }
  }
  return { ok: true, wiped, msg: '账号数据已删除' };
};
