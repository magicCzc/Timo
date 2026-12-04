'use strict';
// dailyFeed 云函数：按圣经 §5.2 system prompt 生成当日 61 条字幕 → 落 feeds 集合。
//
// 调用：客户端传 { date:'YYYY-MM-DD', characterId, state }，state 由排片引擎推导
//（季节/短途窗口/串门/纪念日/前情尾句——圣经 §5.3：这些不交给模型判断）。
//
// 幂等：同一天同角色命中 feeds 缓存直接返回（cached:true），重复调用不重复计费。
// 失败回落：provider 抛错或校验不过 → 回落本地确定性文案（feedcore.mockGenerate），
//          结果打 provider:'fallback'；msgSecCheck 逐条审核，失败条目替换并记 feedAudit。
// 客户端契约不变：{time, place, mood, caption}，UI 零改动（圣经 §5.3）。
//
// 环境变量：
//   GEN_PROVIDER_TEXT = mock | hunyuan（缺省 mock；mock = 确定性模板产出，无外部依赖）
//   HUNYUAN_API_KEY / HUNYUAN_MODEL = 混元文本接入位（未配置时显式回落，不静默假装）

const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });
const core = require('./feedcore.js');

// ---- 文本 provider 抽象（与 genPoll 的图生成 provider 同一套纪律）----
function providerName() {
  return (process.env.GEN_PROVIDER_TEXT || 'mock').toLowerCase();
}

/** 混元文本接入位：未配置密钥时显式抛错（调用方回落本地，绝不静默假装） */
function hunyuanGenerate(prompt) {
  if (!process.env.HUNYUAN_API_KEY) {
    const err = new Error('GEN_PROVIDER_TEXT=hunyuan 但缺少 HUNYUAN_API_KEY');
    err.code = 'PROVIDER_NOT_CONFIGURED';
    throw err;
  }
  // TODO(接入位): POST https://hunyuan.tencentcloudapi.com chat/completions，
  // 解析 choices[0].message.content 后交 core.parseLines。结构已备好，填实现即可。
  const err = new Error('混元文本适配器未实现：见 BACKEND.md「每日字幕管线」');
  err.code = 'PROVIDER_NOT_IMPLEMENTED';
  throw err;
}

/** msgSecCheck 包装：返回 (text)=>boolean；异常按「通过」处理（不阻塞交付，圣经 §5.4） */
function makeSecCheck(openid) {
  return (text) => {
    try {
      const res = cloud.openapi.security.msgSecCheck({
        openid,
        scene: 2,
        version: 2,
        content: text,
      });
      // v2 版本返回 { errCode:0, result:{ suggest:'pass' } }
      const suggest = res && res.result && res.result.suggest;
      return !suggest || suggest === 'pass';
    } catch (e) {
      // 审核服务不可用：放行（回落由 provider 失败路径兜底），但不中断
      return true;
    }
  };
}

exports.main = async (event) => {
  const db = cloud.database();
  const openid = cloud.getWXContext().OPENID;
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    const date = (event && event.date) || shToday();
    const characterId = (event && event.characterId) || 'c_1';
    const state = (event && event.state) || {};

    // ① 幂等缓存：同一天同角色只生成一次
    try {
      const got = await db.collection('feeds')
        .where({ date, characterId })
        .limit(1)
        .get();
      if (got.data && got.data.length) {
        const doc = got.data[0];
        return ok({ cached: true, provider: doc.provider, date, lines: doc.lines });
      }
    } catch (e) { /* 集合不存在等：走生成路径 */ }

    // ② 生成（provider 分支）→ 校验；失败一律回落本地确定性文案
    let lines = null;
    let provider = providerName();
    try {
      if (provider === 'hunyuan') {
        const text = await hunyuanGenerate(core.buildPrompt(state));
        const parsed = core.parseLines(text);
        const v = core.validateLines(parsed, state);
        if (!v.ok) throw new Error('LLM 输出未过契约校验: ' + v.problems[0]);
        lines = parsed;
      } else {
        provider = 'mock';
        lines = core.mockGenerate(date, characterId, state);
      }
    } catch (e) {
      provider = 'fallback';
      lines = core.mockGenerate(date, characterId, state); // 本地文案表同源回落
    }

    // ③ 审核（圣经 §5.4）：失败条目回落占位表并记档
    const sec = makeSecCheck(openid);
    const sanitized = core.sanitizeLines(lines, date, sec);
    if (sanitized.audit.length) {
      try {
        await db.collection('feedAudit').add({
          data: { date, characterId, at: Date.now(), hits: sanitized.audit.slice(0, 20) },
        });
      } catch (e) { /* 记档失败不阻塞交付 */ }
    }
    lines = sanitized.lines;

    // ④ 落库（幂等键 date+characterId）
    try {
      await db.collection('feeds').add({
        data: { date, characterId, provider, lines, createdAt: Date.now() },
      });
    } catch (e) { /* 落库失败仍返回给客户端（本次会话可用，下次重试） */ }

    return ok({ cached: false, provider, date, lines });
  } catch (e) {
    return fail('INTERNAL', '字幕生成开小差了，先用本地排片');
  }
};

/** 上海时区当天（云函数默认 UTC，必须显式换算，否则 16:00 前生成的是「昨天」） */
function shToday() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  const p = (n) => (n < 10 ? '0' + n : String(n));
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}
