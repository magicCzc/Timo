const art = require('../../utils/art');
const share = require('../../utils/share');
const { ASSETS } = require('../../utils/config');
const insets = require('../../utils/insets');

// 封面 live 视频：cdnBase 非空 = 走 CDN（发布态，ttf/视频已移出主包）；
// 留空 = 走本地 assets/videos（开发/预览态）。poster 用本地 scene 图兜底。
function coverVideoUrl(clip) {
  const name = 'timo-cover-' + clip + '.mp4';
  return ASSETS.cdnBase ? (ASSETS.cdnBase + 'videos/' + name) : ('/assets/videos/' + name);
}

// 时段 → 封面 live 片段（竖屏低码率循环）
const COVER_CLIP = { dawn: 'wake', day: 'sun', dusk: 'leaf', night: 'sleep', rain: 'drink' };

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
    // 自定义导航：正文整体下移避开状态栏，右侧留出胶囊。
    // 统一走 utils/insets.js —— 原先这里既没做 m.left 失真校验（DevTools 常失真会算歪），
    // 兜底 40 又小于胶囊实宽，内容会滑到胶囊底下。
    this.setData({
      video: coverVideoUrl(clip),
      poster: art.sceneVFor(clip),
      base: at.base, glow: at.glow, vignette: at.vignette,
      topPad: insets.topPad(),
      rightPad: insets.rightPad(),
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
