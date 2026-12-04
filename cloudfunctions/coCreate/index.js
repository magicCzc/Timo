'use strict';
// coCreate 云函数：共创生成任务提交（v5 · 生成管线）。
// 流程：客户端 wx.cloud.uploadFile 上传照片（fileID）→ 本函数建 genJobs 任务 →
//       provider.submit 启动合成（图生图/图转视频）→ 客户端用 genPoll 轮询 →
//       完成后拿到云存储 fileID，记忆盒卡片有真图/可 live 播放。
// 契约兼容：仍返回 { ok, fragment }（卡片立即可显示，thumbUrl 先回显原图），
//           额外带 jobId + status='making'，客户端轮询到 done 后原位换真图/视频。
const cloud = require('wx-server-sdk');
const provider = require('./provider.js');
cloud.init({ env: process.env.TCB_ENV || undefined });

const H = 3600 * 1000;
const JOB_TTL = 24 * H; // 任务记录保留时长

function buildFragment(job, extra) {
  return Object.assign({
    id: 'co_' + job.id.slice(-8),
    characterId: job.input.characterId || '',
    time: job.createdAt,
    duration: 6,
    caption: job.input.caption,
    place: job.input.place || '你的相册',
    mood: 'great',
    clip: (job.input && job.input.clip) || 'drink',
    thumbUrl: null,   // 完成后 = 合成图 fileID；等待期由客户端用原图先顶着
    videoUrl: null,   // 完成后 = 合成视频 fileID（有则记忆盒 live 播放）
    expiresAt: job.createdAt + 24 * H,
    coCreated: true,
    openid: job.openid,
  }, extra || {});
}

exports.main = async (event) => {
  const openid = cloud.getWXContext().OPENID;
  const db = cloud.database();
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    if (!event || typeof event.caption !== 'string' || !event.caption) {
      return fail('BAD_CAPTION', '共创内容缺失');
    }
    if (!event.fileID || String(event.fileID).indexOf('cloud://') !== 0) {
      return fail('BAD_PHOTO', '请先选择一张照片');
    }
    const wantVideo = !!(event.wantVideo);
    const now = Date.now();

    // 1) 建任务（genJobs 首写自动建集合；勿忘 data 外壳）
    const job = {
      openid,
      kind: wantVideo ? 'cocreate_video' : 'cocreate_image',
      status: 'queued',
      input: {
        caption: event.caption,
        place: event.place || '你的相册',
        characterId: event.characterId || '',
        photoFileID: event.fileID,
        clip: event.clip || '',
      },
      result: { imageFileID: null, videoFileID: null },
      providerTaskId: null,
      providerState: null,
      error: null,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + JOB_TTL,
    };
    const added = await db.collection('genJobs').add({ data: job });
    job.id = added._id;

    // 2) 提交 provider（mock 立即 running；真实 provider 可能秒完成也可能异步）
    let status = 'running';
    try {
      const r = await provider.submit(job);
      status = r.status || 'running';
      job.providerTaskId = r.providerTaskId || null;
      job.providerState = r.providerState || null;
    } catch (e) {
      job.status = 'failed';
      job.error = (e && e.message) || '生成服务未就绪';
      await db.collection('genJobs').doc(job.id).update({
        data: { status: 'failed', error: job.error, updatedAt: Date.now() },
      }).catch(() => {});
      return fail((e && e.code) || 'PROVIDER_FAIL', job.error);
    }
    job.status = status;
    await db.collection('genJobs').doc(job.id).update({
      data: { status, providerTaskId: job.providerTaskId, providerState: job.providerState, updatedAt: Date.now() },
    }).catch(() => {});

    // 3) 服务端留痕（审计契约不变）
    const fragment = buildFragment(job, { thumbUrl: event.fileID, jobId: job.id, making: status !== 'done' });
    await db.collection('co_fragments').add({ data: Object.assign({ jobId: job.id, provider: provider.providerName }, fragment) });

    return ok({ jobId: job.id, status: job.status, fragment });
  } catch (e) {
    return fail('INTERNAL', '共创服务开小差了，稍后再试');
  }
};
