const art = require('../../utils/art');
const share = require('../../utils/share');

// 时段 → 封面 live 片段（竖屏低码率循环）
const COVER_CLIP = { dawn: 'wake', day: 'sun', dusk: 'leaf', night: 'sleep', rain: 'drink' };

function winInfo() {
  try { if (wx.getWindowInfo) return wx.getWindowInfo() || {}; } catch (e) {}
  try { return wx.getSystemInfoSync() || {}; } catch (e2) { return {}; }
}

Page({
  data: {
    video: '',
    poster: '',
    base: '', glow: '', vignette: '',
    topPad: 54,
    rightPad: 40,
    videoOk: true,
    canBack: false,
  },
  onLoad() {
    // 从「我的-关于」进来时有上一页，给返回钮；作为首屏/分享落地页时不显示
    const stack = (typeof getCurrentPages === 'function') ? getCurrentPages() : [];
    this.setData({ canBack: stack.length > 1 });
    const p = art.periodOf();
    const clip = COVER_CLIP[p] || 'sun';
    const at = art.atmosFor(p);
    const sys = winInfo();
    const statusBar = sys.statusBarHeight || 20;
    // 自定义导航：正文整体下移，避开状态栏；右侧留出胶囊按钮
    let rightPad = 40;
    try {
      const m = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
      if (m && m.left && sys.windowWidth) rightPad = (sys.windowWidth - m.left) + 10;
    } catch (e) {}
    this.setData({
      video: '/assets/videos/timo-cover-' + clip + '.mp4',
      poster: art.sceneVFor(clip),
      base: at.base, glow: at.glow, vignette: at.vignette,
      topPad: statusBar + 10,
      rightPad,
    });
    // 封面页是最合适的「邀请」出口：这里是新用户的第一印象，也是老朋友回来的入口
    share.enable(['shareAppMessage', 'shareTimeline']);
  },
  onVideoErr() { this.setData({ videoOk: false }); },
  // 真机拦 autoplay 时的用户手势兜底：点一下封面即起播
  touchPlay() {
    if (!this.data.videoOk) return;
    try { wx.createVideoContext('coverVid', this).play(); } catch (e) {}
  },
  enter() { wx.switchTab({ url: '/pages/s01/index' }); },
  goBack() {
    const stack = (typeof getCurrentPages === 'function') ? getCurrentPages() : [];
    if (stack.length > 1) wx.navigateBack({ delta: 1 });
  },

  /* ---------------- 分享（邀请） ---------------- */
  onShareAppMessage() {
    return {
      title: '我在苔原上养了一只叫苔米的数字生命，它有自己的天气和邻居',
      path: '/pages/s00/index',
      imageUrl: this.data.poster,   // 用当前时段的封面海报，分享图随时间变化
    };
  },
  onShareTimeline() {
    return { title: '苔米 Timo · 一只在苔原上过自己日子的数字生命', imageUrl: this.data.poster };
  },
});
