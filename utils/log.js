'use strict';
// 苔米 Timo · 调试日志
//
// 为什么不直接 console.log：小程序真机/体验版的控制台噪音会盖住真正有用的报错，
// 而且发布版本不该向用户设备输出内部状态（帧数、索引、起播结果这些）。
//
// 为什么又不直接删掉：s01 的 live 视频起播链路踩过「真机 autoplay 被系统拦截」，
// 这类问题只在真机偶发复现，没有埋点基本没法远程定位。
//
// 折中：默认静默（config.FEATURES.debugLog = false），排查期置 true 即可恢复打印。
// 发布前 _validate 会提醒把它关掉。

const { FEATURES } = require('./config');

/**
 * 功能描述：按开关打印调试日志（关闭时为零开销的空调用）
 * 参数说明：与 console.log 一致，首个参数建议带 [模块-dbg] 前缀便于过滤
 */
function dbg() {
  if (!FEATURES.debugLog) return;
  // eslint-disable-next-line no-console
  console.log.apply(console, arguments);
}

module.exports = { dbg };
