'use strict';
// 共创生成管线 · 部署前本地自验（不部署云函数、不改任何云上配置）
//
// 作用：直接跑 cloudfunctions/genPoll/provider.js 的真实代码路径，
// 只把「云存储下载」和「图片压缩」两层换成本地桩件，其余全是真代码：
//   环境变量读取 → prompt 构造 → 请求体形状 → Bearer 鉴权 → 真实 HTTPS → 响应解析
// 因此它验证的就是你待会儿要部署上去的那段逻辑，不是另写一份演示代码。
//
// 用法（在项目根目录 timo-mp/ 下）：
//   node scripts/_gen_check.js                          # 无 key：跑 mock 路径，验证脚本自身可用
//   GEN_PROVIDER=sensenova node scripts/_gen_check.js    # 无 key：应显式报 PROVIDER_NOT_CONFIGURED
//   SENSENOVA_API_KEY=sk-xxx node scripts/_gen_check.js  # 真跑：调商汤 /v1/images/edits
//   SENSENOVA_API_KEY=sk-xxx node scripts/_gen_check.js D:/tmp/my.jpg   # 用你自己的照片
//
// 说明：key 只从环境变量读，脚本不会把它写进任何文件。

const path = require('path');
const fs = require('fs');
const Module = require('module');

// ---- 解析参数 ----
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(fs.readFileSync(__filename, 'utf8').split('// ---- 解析参数 ----')[0]);
  process.exit(0);
}
const customPhoto = args.find((a) => !a.startsWith('-'));
const hasKey = !!process.env.SENSENOVA_API_KEY;
const provider = (process.env.GEN_PROVIDER || (hasKey ? 'sensenova' : 'mock')).toLowerCase();

// 有 key 就默认切 sensenova，省得用户还要多配一个变量
if (hasKey && !process.env.GEN_PROVIDER) process.env.GEN_PROVIDER = 'sensenova';

// ---- 准备参考图 ----
const DEFAULT_PHOTO = path.join(__dirname, '..', 'assets', 'scene', 'timo-scene-day.jpg');
const photoPath = customPhoto ? path.resolve(customPhoto) : DEFAULT_PHOTO;
if (!fs.existsSync(photoPath)) {
  console.error('找不到参考图：' + photoPath);
  console.error('可显式指定：node scripts/_gen_check.js <你的图片路径>');
  process.exit(2);
}
const photoBuf = fs.readFileSync(photoPath);

// ---- 桩件：只替换「云存储下载」与「图片压缩」两层 ----
const mockCloud = {
  init() { /* 本地无需初始化 */ },
  getWXContext: () => ({ OPENID: 'local_check' }),
  downloadFile: async () => ({ fileContent: photoBuf }),
};
const mockJimp = {
  MIME_JPEG: 'image/jpeg',
  read: async (buf) => ({
    getWidth: () => 1024,
    getHeight: () => 1024,
    scaleToFit() { return this; },
    quality() { return this; },
    getBufferAsync: async () => buf,
  }),
};
const origLoad = Module._load;
Module._load = function (request) {
  if (request === 'wx-server-sdk') return mockCloud;
  if (request === 'jimp') return mockJimp;
  // eslint-disable-next-line prefer-rest-params
  return origLoad.apply(this, arguments);
};

// ---- 载入真实 provider ----
const PROVIDER_PATH = path.join(__dirname, '..', 'cloudfunctions', 'genPoll', 'provider.js');
const genProvider = require(PROVIDER_PATH);

const job = {
  id: 'local_check',
  input: {
    photoFileID: 'cloud://local/test.jpg',
    caption: '午后在窗边打盹',
    place: '窗台',
  },
  providerState: { phase: 'queued' },
};

// 把常见失败翻译成可执行动作，别只甩一个 HTTP 码
function advise(err) {
  const m = String((err && err.message) || err);
  const code = (err && err.code) || '';
  const lines = [];
  if (code === 'PROVIDER_NOT_CONFIGURED') {
    lines.push('→ 这是「显式失败」而非静默降级，符合预期：缺 key 时不该假装合成成功。');
    lines.push('→ 带上 key 重跑：SENSENOVA_API_KEY=sk-xxx node scripts/_gen_check.js');
  } else if (/SN_API_401|401/.test(code + m)) {
    lines.push('→ 401：key 无效 / 已过期 / 被重置。去 platform.sensenova.cn 确认key状态，或换一把新 key。');
  } else if (/SN_API_404|404/.test(code + m)) {
    lines.push('→ 404：模型名不存在。试 SENSENOVA_MODEL=sensenova-u1.5-lite（缺省值）或换个可用模型。');
  } else if (/SN_API_429|429/.test(code + m)) {
    lines.push('→ 429：限流或额度用尽。等一会儿再试，或去控制台看余额。');
  } else if (/超时|timeout/i.test(m)) {
    lines.push('→ 超时：生成本身可能 20~60s。本地网络到 token.sensenova.cn 不通也会超时，确认能访问该域名。');
  } else if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED/.test(m)) {
    lines.push('→ 网络不通：本机连不上 token.sensenova.cn。云函数部署后走的是腾讯云网络，本地不通不代表线上不通。');
  }
  return lines;
}

(async () => {
  console.log('参考图：' + photoPath + '（' + Math.round(photoBuf.length / 1024) + 'KB）');
  console.log('provider（provider.js 实际读到）：' + genProvider.providerName);
  console.log('key：' + (hasKey ? '已提供（sk-' + process.env.SENSENOVA_API_KEY.slice(3, 7) + '…）' : '未提供'));
  console.log('');

  try {
    let r = await genProvider.check(job);
    // mock 语义：第 2 次 check 才 done。无 key 时自动多轮一次，
    // 让「provider 代码路径通」这个结论有明确落点，而不是停在 running 让人误会。
    if (genProvider.providerName === 'mock' && r.status === 'running') {
      job.providerState = r.providerState || job.providerState;
      r = await genProvider.check(job);
    }
    if (r.status === 'running') {
      console.log('结果：running（未完成）');
      console.log(JSON.stringify(r, null, 2));
      process.exit(0);
    }
    if (r.status === 'failed') {
      console.log('结果：failed —— ' + r.error);
      process.exit(1);
    }
    const url = (r.result && r.result.imageUrl) || '';
    if (!url) {
      console.log('结果：done，但 imageUrl 为空');
      console.log('→ mock 语义下空串表示「回显原图 / 无视频」，属正常：说明 provider 代码路径是通的。');
      console.log('→ 要拿到真合成图，请带 key 重跑。');
      process.exit(0);
    }
    console.log('✅ 真实合成成功');
    console.log('图片链接：' + url);
    console.log('（该链接是临时签名 URL，云函数里会下载转存云存储；本地自验到此为止）');
    process.exit(0);
  } catch (e) {
    console.log('❌ 失败：' + ((e && e.message) || e) + (e && e.code ? '  [code=' + e.code + ']' : ''));
    advise(e).forEach((l) => console.log(l));
    process.exit(1);
  }
})();
