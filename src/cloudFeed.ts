// 苔米 Timo · 云端当日字幕预热（App 端，与小程序 utils/cloudFeed.js 同构）
//
// v0.3（圣经 §5.3 接线点）：启动时异步调 dailyFeed 云函数，拉到当日 61 条字幕后
// 注入排片引擎（schedule.installCloudFeed）——生活流文案由 AI 管线接管；没拉到
//（断网/云未部署/审核回落）时什么都不做，本地排片照常，行为与现在完全一致。
//
// 纪律：
// 1) fire-and-forget：不 await、不阻塞启动、失败静默（本地功能绝不依赖网络）。
// 2) 一次会话只 warm 一次（幂等）。
// 3) state 由本端引擎推导（季节/短途窗口/串门/纪念日/前情尾句），
//    不交给云函数或模型判断（圣经 §5.3）。
import * as api from './api';
import { dayISO, clockTime } from './model';
import {
  awayWindowOf, visitEventOf, milestoneOf, planDay, seasonOf, shiftDay,
  installCloudFeed, type FeedLine,
} from './schedule';

let warmed = false;
let warming: Promise<boolean> | null = null;

/** 从本地引擎推导当日 state（云端 prompt 需要的全部事实） */
function stateFor(iso: string, characterId: string, bondDays: number) {
  const away = awayWindowOf(iso, characterId);
  const visit = visitEventOf(iso, characterId);
  const milestone = milestoneOf(bondDays);
  // 前情尾句：昨天本地排片的最后一条（承接昨日收束，圣经 §5.2 规则 7）
  const yester = planDay(shiftDay(iso, -1), characterId, { bondDays });
  const tail = yester.length ? yester[yester.length - 1].caption : '';
  return {
    season: seasonOf(Date.now()),
    awayWindow: away ? { startMin: away.startMin, endMin: away.endMin } : null,
    // 串门时刻 HH:MM（云端 prompt 规则 9 需要；无则 null）
    visitAt: visit ? clockTime(startOfDayOf(iso) + visit.atMin * 60000) : null,
    milestone: milestone ? { days: milestone.days } : null,
    prevDayTail: tail,
    // carrying（它带着什么出门的连续性）由 data 层有纪念品时再补，这里留空由云端兜底
    carrying: '',
    weather: '未知',
  };
}

import { startOfDay as startOfDayOf } from './schedule';

/**
 * 功能描述：预热当日云端字幕（fire-and-forget，失败静默）
 *
 * 使用示例：
 *   import { warmCloudFeed } from './cloudFeed';
 *   warmCloudFeed(cid, bondDays);        // initData 里调用，不 await
 *
 * 异常情况：
 * - 云未配置/断网：api.call 返回 {ok:false}，本函数直接忽略
 * - 云端返回形状异常：同样忽略，本地排片兜底
 */
export function warmCloudFeed(characterId: string, bondDays: number): Promise<boolean> {
  if (warmed) return warming || Promise.resolve(false);
  warmed = true;
  const iso = dayISO(Date.now());
  const state = stateFor(iso, characterId, bondDays);
  warming = api.call('dailyFeed', { date: iso, characterId, state })
    .then(r => {
      if (r && r.ok && Array.isArray(r.lines) && r.lines.length) {
        installCloudFeed(iso, r.lines as FeedLine[]);
        return true;
      }
      return false;
    })
    .catch(() => false);
  return warming;
}
