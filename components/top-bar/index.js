// 自定义导航顶栏
// 开发者工具里 env(safe-area-inset-top) 恒为 0，必须自己取状态栏高度；
// 顶栏与微信胶囊同处一排（同原生导航栏），右侧留出胶囊宽度，避免右侧插槽被胶囊压住。
function insets() {
  let topPad = 54, rightPad = 40;
  try {
    const sys = (wx.getWindowInfo ? wx.getWindowInfo() : (wx.getSystemInfoSync ? wx.getSystemInfoSync() : {})) || {};
    topPad = (sys.statusBarHeight || 20) + 10;
    const m = (wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null);
    if (m && m.left && sys.windowWidth) rightPad = (sys.windowWidth - m.left) + 8;
  } catch (e) {}
  return { topPad, rightPad };
}

Component({
  properties: {
    title: { type: String, value: '' },
    dark: { type: Boolean, value: false },
    back: { type: Boolean, value: true },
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
