// 浮层页首：取代"整条标题栏"的割裂感。
// sowii 内容页没有 bar —— 只有一个浮层圆钮（回退）+ 大圆体标题，浮在纸上。
// 自带安全区 insets（DevTools 里 env(safe-area-inset-top) 恒为 0，必须自己算）。
function insets() {
  let topPad = 54, rightPad = 40;
  try {
    const sys = (wx.getWindowInfo ? wx.getWindowInfo() : (wx.getSystemInfoSync ? wx.getSystemInfoSync() : {})) || {};
    topPad = (sys.statusBarStatusHeight || sys.statusBarHeight || 20) + 12;
    const m = (wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null);
    if (m && m.left && sys.windowWidth) rightPad = (sys.windowWidth - m.left) + 8;
  } catch (e) {}
  return { topPad, rightPad };
}

Component({
  properties: {
    title: { type: String, value: '' },
    back: { type: Boolean, value: false },
    dark: { type: Boolean, value: false },
    kicker: { type: String, value: '' },
  },
  data: { topPad: 54, rightPad: 40 },
  lifetimes: {
    attached() { this.setData(insets()); },
  },
  methods: {
    onBack() {
      // 有上一页才回退；否则回首页 tab —— 避免出现「点了没反应」的死返回
      const stack = (typeof getCurrentPages === 'function') ? getCurrentPages() : [];
      if (stack.length > 1) wx.navigateBack({ delta: 1 });
      else wx.switchTab({ url: '/pages/s01/index' });
    },
  },
});
