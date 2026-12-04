'use strict';
// 苔米 Timo · 自定义导航避让（状态栏 + 右上角胶囊）
//
// 背景：原先 s01/s04 各逐字复制一份、s03 另写一份简化版——同一套「胶囊矩形失真校验 +
// 经验兜底」逻辑散在三处，改一处要同步三处，是最容易漂移的一类重复。抽到这里做单一事实来源。
//
// 关键坑（别删）：微信 DevTools 模拟器的 getMenuButtonBoundingClientRect() 常返回**失真**的
// m.left（明显偏小）。直接拿它算右边距，会把顶栏元素越推越左；所以必须做区间校验，
// 校验不过就走经验兜底值。胶囊真实宽度约 87px + 右缘约 7px。

/**
 * 功能描述：读取窗口信息与胶囊矩形，做互不干扰的取值
 * 返回说明：{ m, W, statusH }，取不到时 m 为 null、W/statusH 为经验默认值
 */
function read() {
  const sys = (wx.getWindowInfo ? wx.getWindowInfo()
    : (wx.getSystemInfoSync ? wx.getSystemInfoSync() : null)) || {};
  const m = (wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null) || null;
  return {
    m,
    W: sys.windowWidth || 375,
    statusH: sys.statusBarHeight || 20,
  };
}

// 胶囊下缘合理性：应略高于状态栏底、且不会离谱地大
const bottomOk = (m, statusH) => !!m && m.bottom > statusH && m.bottom < statusH + 80;
// 胶囊左缘合理性：贴右边缘，不该小于屏宽 -120
const leftOk = (m, W) => !!m && !!m.left && m.left >= W - 120 && m.left <= W - 50;

/**
 * 功能描述：计算顶部安全内边距（避开状态栏 / 胶囊下缘）
 * 返回说明：number，rpx 之外的 px 值，由调用方 setData 到 topPad
 */
function topPad() {
  const { m, statusH } = read();
  return bottomOk(m, statusH) ? m.bottom + 8 : statusH + 10;
}

/**
 * 功能描述：计算右侧安全内边距（避开胶囊本体）
 * 返回说明：number；校验不过时返回经验兜底 96（胶囊 87 + 右缘 7 + 呼吸 2）
 */
function rightPad() {
  const { m, W, statusH } = read();
  return (leftOk(m, W) && bottomOk(m, statusH)) ? (W - m.left) + 8 : 96;
}

/**
 * 功能描述：把 topPad + rightPad 一起写进页面 data（顶栏有右侧按钮的页面用）
 * 参数说明：ctx - 页面 this
 */
function apply(ctx) {
  try {
    const { m, W, statusH } = read();
    const ok = leftOk(m, W) && bottomOk(m, statusH);
    ctx.setData({
      topPad: ok ? m.bottom + 8 : statusH + 10,
      rightPad: ok ? (W - m.left) + 8 : 96,
    });
  } catch (e) {
    ctx.setData({ topPad: 80, rightPad: 96 });
  }
}

/**
 * 功能描述：只写 topPad（页首没有右侧按钮的页面用，避免塞一个用不到的字段）
 * 参数说明：ctx - 页面 this
 */
function applyTop(ctx) {
  try {
    ctx.setData({ topPad: topPad() });
  } catch (e) {
    ctx.setData({ topPad: 80 });
  }
}

module.exports = { topPad, rightPad, apply, applyTop };
