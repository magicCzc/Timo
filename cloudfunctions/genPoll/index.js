'use strict';
// genPoll 云函数：共创生成任务轮询。
// 客户端提交共创后拿 jobId 轮询本函数；running 时向 provider 探进度，
// done 时把 provider 的临时 https 结果下载转存云存储（fileID 才永久有效），
// 返回卡片 fragment（与 coCreate 同构，客户端原位替换）。
const cloud = require('wx-server-sdk');
const provider = require('./provider.js');
cloud.init({ env: process.env.TCB_ENV || undefined });

const https = require('https');
const JOB_TIMEOUT = 30 * 60 * 1000; // 30 分钟未完成的判超时失败

// 下载 https 资源到内存（provider 结果链接多为临时签名 URL，容量可控）
function downloadBuffer(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return downloadBuffer(res.headers.location).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('download ' + res.statusCode)); }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    }).on('error', reject);
  });
}

async function fetchToStorage(url, cloudPath) {
  const buf = await downloadBuffer(url);
  const up = await cloud.uploadFile({ cloudPath, fileContent: buf });
  return up.fileID;
}

function buildFragment(job) {
  return {
    id: 'co_' + job.id.slice(-8),
    characterId: job.input.characterId || '',
    time: job.createdAt,
    duration: 6,
    caption: job.input.caption,
    place: job.input.place || '你的相册',
    mood: 'great',
    clip: (job.input && job.input.clip) || 'drink',
    thumbUrl: job.result.imageFileID || job.input.photoFileID || null,
    videoUrl: job.result.videoFileID || null,
    expiresAt: job.createdAt + 24 * 3600 * 1000,
    coCreated: true,
    openid: job.openid,
    jobId: job.id,
    making: job.status !== 'done',
  };
}

exports.main = async (event) => {
  const openid = cloud.getWXContext().OPENID;
  const db = cloud.database();
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const jobId = event && event.jobId;
    if (!jobId) return fail('BAD_JOB', '任务号缺失');

    const snap = await db.collection('genJobs').doc(jobId).get().catch(() => null);
    if (!snap || !snap.data) return fail('NOT_FOUND', '没有找到这个共创任务');
    const job = snap.data;
    job.id = jobId;
    if (job.openid !== openid) return fail('FORBIDDEN', '这不是你的任务');

    // 已终态：直接回快照
    if (job.status === 'done' || job.status === 'failed') {
      if (job.status === 'failed') return fail('GEN_FAILED', job.error || '生成失败了，再试一次吧');
      return ok({ jobId, status: 'done', fragment: buildFragment(job) });
    }

    // 超时治理
    if (Date.now() - job.createdAt > JOB_TIMEOUT) {
      await db.collection('genJobs').doc(jobId).update({
        data: { status: 'failed', error: '生成超时了，再试一次吧', updatedAt: Date.now() },
      }).catch(() => {});
      return fail('TIMEOUT', '生成超时了，再试一次吧');
    }

    // 探 provider 进度
    let r;
    try { r = await provider.check(job); }
    catch (e) {
      if (e && e.code === 'PROVIDER_NOT_CONFIGURED') return fail('PROVIDER_NOT_CONFIGURED', '生成服务未配置密钥，请联系开发者');
      return fail('PROVIDER_FAIL', '生成服务开小差了，稍后再试');
    }

    if (r.status === 'running') {
      await db.collection('genJobs').doc(jobId).update({
        data: { status: 'running', providerState: r.providerState || job.providerState, updatedAt: Date.now() },
      }).catch(() => {});
      return ok({ jobId, status: 'running' });
    }

    if (r.status === 'failed') {
      const err = (r.error || '生成失败了，再试一次吧');
      await db.collection('genJobs').doc(jobId).update({
        data: { status: 'failed', error: err, updatedAt: Date.now() },
      }).catch(() => {});
      return fail('GEN_FAILED', err);
    }

    // done：临时链接 → 转存云存储（fileID 永久有效）；内容安全校验（失败不阻塞，仅记档）
    const imageUrl = r.result && r.result.imageUrl;
    const videoUrl = r.result && r.result.videoUrl;
    let imageFileID = null;
    let videoFileID = null;
    try {
      if (imageUrl) imageFileID = await fetchToStorage(imageUrl, `gen/${jobId}/image.jpg`);
      else imageFileID = job.input.photoFileID; // mock 语义：回显原图
      if (videoUrl) videoFileID = await fetchToStorage(videoUrl, `gen/${jobId}/video.mp4`);
    } catch (e) {
      await db.collection('genJobs').doc(jobId).update({
        data: { status: 'failed', error: '成片存到相册柜时失败了', updatedAt: Date.now() },
      }).catch(() => {});
      return fail('STORAGE_FAIL', '成片存到相册柜时失败了，稍后再试');
    }
    try {
      if (imageFileID && String(imageFileID).indexOf('cloud://') === 0) {
        await cloud.openapi.security.imgSecCheck({ media: { fileID: imageFileID } }).catch(() => null);
      }
    } catch (e) { /* 校验服务不可用不阻塞交付 */ }

    await db.collection('genJobs').doc(jobId).update({
      data: {
        status: 'done',
        result: { imageFileID, videoFileID },
        providerState: r.providerState || job.providerState,
        updatedAt: Date.now(),
      },
    }).catch(() => {});

    // 回写成品到云端 co_fragments 成品库（与 genJobs 同步）。
    // 否则 co_fragments 永远是 coCreate 那条的「审计留痕」——thumbUrl 停在原图、
    // 没有真合成图/视频、making 没摘。这一步让「生成即入库」在云端真正成立：
    // 共创完成的真图/视频落进云端成品库，客户端（含换机恢复）才能取回。
    try {
      await db.collection('co_fragments').where({ jobId }).update({
        data: {
          thumbUrl: imageFileID,
          videoUrl: videoFileID || null,
          making: false,
          status: 'done',
          updatedAt: Date.now(),
        },
      });
    } catch (e) { /* 审计留痕回写失败不阻塞交付，仅记档 */ }

    job.status = 'done';
    job.result = { imageFileID, videoFileID };
    return ok({ jobId, status: 'done', fragment: buildFragment(job) });
  } catch (e) {
    return fail('INTERNAL', '共创服务开小差了，稍后再试');
  }
};
