'use strict';
// content 云函数：内容清单（资产入库表）下发。
//
// 价值：让「加一段画面 / 改一句文案」= 改 content.json + 重新部署本函数，
//      无需小程序发版 / 平台审核。客户端 content.js 启动时拉取并缓存到 wx.storage，
//      与本地 seed 合并（云端优先、离线回落）。
//
// 约定（与 syncLoad 等一致）：自包含单函数目录，禁跨目录 require；
//      本文件 require 的是同目录的 content.json 副本（由 scripts/ingest.js 同步），
//      改根 content.json 后必须重跑 ingest 同步再部署，否则云与端会漂移。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

const CONTENT = require('./content.json');

exports.main = async (event) => {
  const ok = (extra) => Object.assign({ ok: true }, extra);
  const fail = (code, msg) => ({ ok: false, code, msg });
  try {
    // 客户端带本地版本上来：一致就不下发整包，省流量
    if (event && event.version !== undefined && event.version !== null
        && String(event.version) === String(CONTENT.version)) {
      return ok({ unchanged: true, version: CONTENT.version });
    }
    return ok({
      unchanged: false,
      version: CONTENT.version,
      updatedAt: CONTENT.updatedAt,
      note: CONTENT.note,
      clips: CONTENT.clips,
      backdrops: CONTENT.backdrops,
    });
  } catch (e) {
    return fail('INTERNAL', '内容清单开小差了，稍后再试');
  }
};
