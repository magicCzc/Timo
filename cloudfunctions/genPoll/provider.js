'use strict';
// 共创生成 provider 抽象（mock 实现 + 商汤 SenseNova 图生图 + 混元接入位）。
// ★ 复制件：微信云函数上传粒度 = 单函数目录，禁跨目录 require，
//   本文件必须逐字复制到每个用到的函数目录（coCreate / genPoll），改一处务必同步。
//
// 环境变量（云开发控制台 → 云函数 → 版本与配置 → 环境变量）：
//   GEN_PROVIDER   = mock | sensenova | hunyuan（缺省 mock = 无密钥开发/演示，任务秒回）
//   SENSENOVA_API_KEY  = 商汤 SenseNova 密钥（Bearer，platform.sensenova.cn 申请；
//                        只放环境变量，切勿写进代码/客户端/聊天记录）
//   SENSENOVA_MODEL    = 可选，缺省 sensenova-u1.5-lite
//   SENSENOVA_WATERMARK = 可选，缺省 false（公测期显式 false 免费；true 走付费档）
//
// 契约：
//   submit(job)  → { status:'running', providerTaskId, providerState? } 或抛错
//   check(job)   → { status:'running' } | { status:'done', result:{ imageUrl?, videoUrl? } }
//                 | { status:'failed', error }
//   result.imageUrl/videoUrl 为可公网下载的临时 https 链接，由调用方下载转存云存储。
//
// 商汤说明：/v1/images/edits 是【同步】接口且无 taskId，
// 真正的生成动作放在 genPoll 首次 check 时内联执行（coCreate 只建 queued 任务），
// 既避开 callFunction 短超时，又保持「任务制」契约对客户端不变。
// 生成成功后把临时 https 链接缓存在 providerState.generatedUrl，重复轮询幂等。

const PROVIDER = (process.env.GEN_PROVIDER || 'mock').toLowerCase();
const https = require('https');

// ---- mock：把「异步任务」生命周期完整走一遍，无外部依赖 ----
// 第 2 次 check 才完成；合成图 = 回显用户原图（imageUrl 留空 = 回显语义），视频不出。
const MOCK_DONE_AFTER_POLLS = 2;

function submitMock(job) {
  return {
    status: 'running',
    providerTaskId: 'mock_' + job.id,
    providerState: { polls: 0 },
  };
}

function checkMock(job) {
  const st = (job.providerState && typeof job.providerState.polls === 'number')
    ? job.providerState
    : { polls: 0 };
  st.polls += 1;
  if (st.polls < MOCK_DONE_AFTER_POLLS) return { status: 'running', providerState: st };
  return {
    status: 'done',
    providerState: st,
    result: { imageUrl: '', videoUrl: '' }, // 空串 = 回显原图 / 无视频（mock 语义）
  };
}

// ---- sensenova：商汤 SenseNova 图生图（同步 edits 接口）----
const SN_BASE = 'token.sensenova.cn';
const SN_MODEL = process.env.SENSENOVA_MODEL || 'sensenova-u1.5-lite';
const SN_WATERMARK = String(process.env.SENSENOVA_WATERMARK || 'false').toLowerCase() === 'true';
// 参考图压到 ≤1024px：控制 base64 body 体积（全尺寸手机照片 base64 后可达 6MB+）
const SN_MAX_EDGE = 1024;

function snNotConfigured() {
  const err = new Error('GEN_PROVIDER=sensenova 但缺少 SENSENOVA_API_KEY 环境变量');
  err.code = 'PROVIDER_NOT_CONFIGURED';
  throw err;
}

// 共创合成指令：苔米角色契约（圆球/嫩叶/琥珀棕大眼白高光/无嘴）+ 融入用户照片
function snPrompt(job) {
  const cap = ((job.input && job.input.caption) || '').trim();
  const place = ((job.input && job.input.place) || '').trim();
  let p = '在这张照片里自然融入一只圆滚滚的深绿色苔藓球小精灵：头顶一片嫩绿新叶，'
    + '琥珀棕色大眼睛带白色高光，没有嘴巴，像毛绒玩具一样安静可爱；'
    + '保持原照片的场景、构图、光线与色调完全一致，写实治愈系风格';
  if (place) p += '；场景：' + place;
  if (cap) p += '；此刻氛围：' + cap;
  return p;
}

function snPostJson(path, body, apiKey) {
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: SN_BASE, path, method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey,
        'Content-Length': Buffer.byteLength(payload),
      },
      timeout: 120000, // 生成本身可能 20~60s，给足余量
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let j = null;
        try { j = JSON.parse(text); } catch (e) { /* 非 JSON 按原始文本报错 */ }
        if (res.statusCode === 200 && j && j.data && j.data[0] && j.data[0].url) {
          resolve(j.data[0].url);
        } else {
          const msg = (j && j.error && j.error.message) || text.slice(0, 200) || ('HTTP ' + res.statusCode);
          const err = new Error('SenseNova edits 失败: ' + msg);
          err.code = 'SN_API_' + res.statusCode;
          reject(err);
        }
      });
    });
    req.on('timeout', () => { req.destroy(new Error('SenseNova 请求超时')); });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

// 云存储 fileID → 压缩 → base64 Data-URL（edits 的 images[].image_url 收 data URI）
async function snPhotoDataUrl(photoFileID) {
  const cloud = require('wx-server-sdk');
  try { cloud.init({ env: process.env.TCB_ENV || undefined }); } catch (e) { /* 已初始化则忽略 */ }
  const dl = await cloud.downloadFile({ fileID: photoFileID });
  const buf = dl.fileContent;
  // jimp 为纯 JS 图像库，云端安装依赖即可；惰性 require —— coCreate 目录无此依赖也不炸
  const Jimp = require('jimp');
  const img = await Jimp.read(buf);
  if (Math.max(img.getWidth(), img.getHeight()) > SN_MAX_EDGE) {
    img.scaleToFit(SN_MAX_EDGE, SN_MAX_EDGE);
  }
  const small = await img.quality(80).getBufferAsync(Jimp.MIME_JPEG);
  return 'data:image/jpeg;base64,' + small.toString('base64');
}

async function submitSensenova(job) {
  if (!process.env.SENSENOVA_API_KEY) snNotConfigured();
  // 同步接口：submit 不真正生成（避免 callFunction 超时），首次 check 内联执行
  return { status: 'running', providerTaskId: 'sn_' + job.id, providerState: { phase: 'queued' } };
}

async function checkSensenova(job) {
  if (!process.env.SENSENOVA_API_KEY) snNotConfigured();
  const st = job.providerState || { phase: 'queued' };
  // 幂等：已生成过直接回缓存链接（重复轮询不重复计费）
  if (st.generatedUrl) return { status: 'done', providerState: st, result: { imageUrl: st.generatedUrl, videoUrl: '' } };

  const photoFileID = job.input && job.input.photoFileID;
  if (!photoFileID) {
    return { status: 'failed', error: '缺少参考照片，无法合成' };
  }
  const dataUrl = await snPhotoDataUrl(photoFileID);
  const url = await snPostJson('/v1/images/edits', {
    model: SN_MODEL,
    images: [{ image_url: dataUrl }],
    prompt: snPrompt(job),
    size: 'auto',
    response_format: 'url',
    watermark: SN_WATERMARK,
  }, process.env.SENSENOVA_API_KEY);
  st.phase = 'generated';
  st.generatedUrl = url;
  return { status: 'done', providerState: st, result: { imageUrl: url, videoUrl: '' } };
}

// ---- hunyuan：腾讯云混元生图/生视频（接入时填实现，见 BACKEND.md「共创生成管线」节）----
// 未配置密钥时显式失败，绝不静默降级——「假装合成好了」比报错更伤产品。
function notConfigured() {
  const err = new Error('GEN_PROVIDER=hunyuan 但密钥/适配器未就绪：见 BACKEND.md「共创生成管线」');
  err.code = 'PROVIDER_NOT_CONFIGURED';
  throw err;
}

async function submitHunyuan() { notConfigured(); }
async function checkHunyuan() { notConfigured(); }

const IMPL = PROVIDER === 'sensenova'
  ? { submit: submitSensenova, check: checkSensenova }
  : PROVIDER === 'hunyuan'
    ? { submit: submitHunyuan, check: checkHunyuan }
    : { submit: submitMock, check: checkMock };

exports.providerName = PROVIDER;
exports.submit = (job) => IMPL.submit(job);
exports.check = (job) => IMPL.check(job);
