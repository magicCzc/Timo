'use strict';
// noteReply 云函数：纸条回信（服务端生成）。
// 文案表与客户端 app.js 的 NOTE_REPLY 逐字一致 —— 双路径产出同源，
// 将来接入生成模型时只改这里，客户端无感。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

const REPLY = {
  wake: [
    '它揉着眼睛打了个哈欠，说"听见啦"',
    '它刚醒，迷迷糊糊地朝你的方向点了点头',
  ],
  drink: [
    '它抬起头甩了甩水珠，对你点了点头',
    '它把捧着的水珠让出一半，像是给你看',
  ],
  sun: [
    '它翻了个身，腾出一小块阳光给你',
    '它往边上挪了挪，把最暖的那块地方留给你',
  ],
  leaf: [
    '它把刚捡的叶子举了举，像在说"我也在想你"',
    '它把叶子铺平，一片一片数给你听',
  ],
  sleep: [
    '它半睁了一下眼睛，又闭上轻轻回了声',
    '它窝成一团，只在梦里应了你一句',
  ],
};
const FALLBACK = ['它听到了，正在回你的路上', '它记下了，忙完这阵就回你'];

exports.main = async (event) => {
  const db = cloud.database();
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const noteId = (event && event.noteId) || '';
    const text = (event && event.text) || '';
    const clip = (event && event.clip) || '';
    const at = (event && event.at) || Date.now();

    // 轻量确定性变化：noteId 字符码累加，同一条纸条永远同一句
    let seed = 0;
    for (let i = 0; i < noteId.length; i += 1) seed += noteId.charCodeAt(i);
    const pool = REPLY[clip] || FALLBACK;
    const replyText = pool[seed % pool.length];

    await db.collection('notes').add({
      data: {
        openid,
        characterId: (event && event.characterId) || '',
        noteId, text, at,
        state: 'replied',
        replyText,
        repliedAt: Date.now(),
      },
    });
    return ok({ replyText });
  } catch (e) {
    return fail('INTERNAL', '回信服务开小差了，它的话稍后补上');
  }
};
