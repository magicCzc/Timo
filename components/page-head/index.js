// 浮层页首：取代"整条标题栏"的割裂感。
// sowii 内容页没有 bar —— 只有一个浮层圆钮（回退）+ 大圆体标题，浮在纸上。
// 自带安全区 insets（DevTools 里 env(safe-area-inset-top) 恒为 0，必须自己算）
// → 计算统一走 utils/insets.js，此处不再自带一份（原实现缺胶囊失真校验、
//   且 rightPad 兜底 40 小于胶囊实宽，右侧内容会滑到胶囊底下）。
const insets = require('../../utils/insets');

Component({
  properties: {
    title: { type: String, value: '' },
    back: { type: Boolean, value: false },
    dark: { type: Boolean, value: false },
    kicker: { type: String, value: '' },
  },
  data: { topPad: 54, rightPad: 40 },
  lifetimes: {
    attached() { insets.apply(this); },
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
