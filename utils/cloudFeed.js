// 苔米 Timo · 云端当日字幕预热（小程序版）
//
// v0.3（圣经 §5.3 接线点）：启动时异步调 dailyFeed 云函数，拉到当日 61 条字幕后
// 注入排片引擎（schedule.installFeed）——生活流文案由 AI 管线接管；没拉到
//（断网/云未部署/审核回落）时什么都不做，本地排片照常，行为与现在完全一致。
//
// 纪律：
// 1) fire-and-forget：不 await、不阻塞启动、失败静默（本地功能绝不依赖网络）。
// 2) 一次会话只 warm 一次（幂等），跨天由下次冷启动覆盖（短会话内跨 6:30 的
//    边界场景可接受——本地排片仍是对的，只是少一段云端文案）。
// 3) state 由本端引擎推导（季节/短途窗口/串门/纪念日/前情尾句），
//    不交给云函数或模型判断（圣经 §5.3）。

const api = require('./api');
const model = require('./model');
const schedule = require('./schedule');
const data = require('./data');

let warmed = false;
let warming = null;

/** 从本地引擎推导当日 state（云端 prompt 需要的全部事实） */
function stateFor(iso) {
  const cid = data.DB.activeCharacterId;
  const c = data.activeCharacter();
  const away = schedule.awayWindowOf(iso, cid);
  const visit = schedule.visitEventOf(iso, cid);
  const milestone = schedule.milestoneOf(c.bondDays);
  // 前情尾句：昨天本地排片的最后一条（承接昨日收束，圣经 §5.2 规则 7）
  const yester = schedule.planDay(schedule.shiftDay(iso, -1), cid, { bondDays: c.bondDays });
  const tail = yester.length ? yester[yester.length - 1].caption : '';
  // carrying：上一件纪念品（它带着什么出门/回来的连续性），没有就空
  const trips = data.trips().filter((t) => t.souvenir);
  return {
    season: schedule.seasonOf(Date.now()),
    awayWindow: away ? { startMin: away.startMin, endMin: away.endMin } : null,
    // 串门时刻 HH:MM（云端 prompt 规则 9 需要；无则 null）
    visitAt: visit ? model.clockTime(schedule.startOfDay(iso) + visit.atMin * 60000) : null,
    milestone: milestone ? { days: milestone.days } : null,
    prevDayTail: tail,
    carrying: trips.length ? trips[0].souvenir : '',
    weather: '未知',
  };
}

/**
 * 功能描述：预热当日云端字幕（fire-and-forget，失败静默）
 *
 * 使用示例：
 *   const cloudFeed = require('./utils/cloudFeed');
 *   cloudFeed.warm();                    // app.js onLaunch 里调用，不 await
 *
 * 异常情况：
 * - 云未配置/断网：api.call 返回 {ok:false}，本函数直接忽略
 * - 云端返回形状异常：同样忽略，本地排片兜底
 */
function warm() {
  if (warmed) return warming || Promise.resolve(false);
  warmed = true;
  const iso = model.dayISO(Date.now());
  const state = stateFor(iso);
  warming = api.call('dailyFeed', {
    date: iso,
    characterId: data.DB.activeCharacterId,
    state,
  }).then((r) => {
    if (r && r.ok && Array.isArray(r.lines) && r.lines.length) {
      schedule.installFeed(iso, r.lines);
      return true;
    }
    return false;
  }).catch(() => false);
  return warming;
}

module.exports = { warm };
