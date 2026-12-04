'use strict';
// login 云函数：认领/登录握手。
// 用 wx.login 的 code 换 openid（cloud.getWXContext 已由平台换好），
// 据此 upsert 云端用户并分配好友码。客户端永远不传 openid —— 身份只认平台上下文。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined }); // 留空 = 用默认环境

// 好友码：openid + 盐 哈希 → 4 位大写字母（去掉易混淆的 I/O/Z 视觉干扰项保留 Z）+ '-' + 4 位数字。
// 去掉 I/O：字母表里本来就不含 I 和 O，避免 1/0 混淆只在数字侧存在，可接受。
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function hashCode(s) {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
function makeFriendCode(openid, salt) {
  const h = hashCode(openid + '|timo-friend|' + salt);
  let s = '';
  let n = h;
  for (let i = 0; i < 4; i += 1) { s += LETTERS[n % LETTERS.length]; n = Math.floor(n / LETTERS.length); }
  return s + '-' + String(h % 10000).padStart(4, '0');
}

exports.main = async (event) => {
  const db = cloud.database();
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const users = db.collection('users');
    const found = await users.doc(openid).get().catch(() => null);
    const now = Date.now();

    if (found && found.data) {
      const u = found.data;
      // 老用户：补登时可能改了昵称，以客户端最新输入为准（仅当传了非空值）
      if (event && event.nickname && u.nickname !== event.nickname) {
        await users.doc(openid).update({ data: { nickname: event.nickname, updatedAt: now } });
        u.nickname = event.nickname;
      }
      return ok({
        user: { openid, nickname: u.nickname, friendCode: u.friendCode, createdAt: u.createdAt, activated: u.activated },
        isNew: false,
      });
    }

    // 新用户：分配好友码（撞码换盐重试，最多 5 次；云开发无唯一索引硬约束，这里软校验）
    let friendCode = makeFriendCode(openid, 0);
    for (let salt = 1; salt < 5; salt += 1) {
      const dup = await users.where({ friendCode }).count();
      if (!dup.total) break;
      friendCode = makeFriendCode(openid, salt);
    }
    const nickname = (event && event.nickname) || '小满';
    await users.add({
      data: {
        _id: openid,
        nickname,
        avatarUrl: null,
        friendCode,
        createdAt: now,
        updatedAt: now,
        activated: false,
        maxCharacters: 1,
        activeCharacter: null,
        subQuota: {},
        entitlements: {},
      },
    });
    return ok({
      user: { openid, nickname, friendCode, createdAt: now, activated: false },
      isNew: true,
    });
  } catch (e) {
    return fail('INTERNAL', '登录服务开小差了，稍后再试');
  }
};
