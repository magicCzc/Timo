'use strict';
// coCreate 云函数：共创落库。
// 照片本体已在客户端经 wx.cloud.uploadFile 存进云存储（fileID），
// 这里负责生成共创 fragment 记录。当前为「服务端落库」形态：
// 后续接入 AI 合成（图生图/视频）时，只改这个函数内部，客户端契约不变。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

const H = 3600 * 1000;

exports.main = async (event) => {
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    if (!event || typeof event.caption !== 'string' || !event.caption) {
      return fail('BAD_CAPTION', '共创内容缺失');
    }
    const now = Date.now();
    const fragment = {
      id: 'co_' + now + '_' + Math.random().toString(36).slice(2, 6),
      characterId: event.characterId || '',
      time: now,
      duration: 6,
      caption: event.caption,
      place: event.place || '你的相册',
      mood: 'great',
      // fileID 形如 cloud://...，<image> 组件原生支持；无图时为 null
      thumbUrl: event.fileID || null,
      videoUrl: null,
      expiresAt: now + 24 * H,
      coCreated: true,
      openid,
    };
    // fragment 同时写入用户存档快照由客户端 syncSave 完成，这里只做服务端留痕
    await cloud.database().collection('co_fragments').add({ data: fragment });
    return ok({ fragment });
  } catch (e) {
    return fail('INTERNAL', '共创服务开小差了，稍后再试');
  }
};
