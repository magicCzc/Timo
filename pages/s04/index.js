const data = require('../../utils/data');
const model = require('../../utils/model');
const share = require('../../utils/share');
const insets = require('../../utils/insets');

const TILT = [-1.8, 1.5, -1.2, 1.9, -1.5, 1.3];
const H = 3600e3;

// 零空态：真实记忆为 0 时，用种子生成的「示例记忆」填满时间轴（图文耦合的完整 entry 卡，
// 和真卡同构、可点开大图）。明确标注「示例」，不冒充真实记录；合成管线落地后删除即可。
function buildDemoGroups(tab) {
  const now = Date.now();
  const items = tab === 'kept' ? [
    { id: 'demo-k1', clip: 'sun',   caption: '它在光里坐了很久',       time: now - 2 * H,  place: '南坡',   mood: 'great' },
    { id: 'demo-k2', clip: 'drink', caption: '它喝到了最干净的一口水', time: now - 5 * H,  place: '溪边',   mood: 'good' },
    { id: 'demo-k3', clip: 'leaf',  caption: '它把叶子排成了一小队',   time: now - 26 * H, place: '北坡',   mood: 'good' },
    { id: 'demo-k4', clip: 'sleep', caption: '它抱着一块石头睡着了',   time: now - 28 * H, place: '树根下', mood: 'flat' },
  ] : [
    { id: 'demo-c1', clip: 'drink', caption: '它走进了你的咖啡杯旁边',     time: now - 3 * H,  place: '你的书桌', mood: 'great' },
    { id: 'demo-c2', clip: 'sun',   caption: '它在你的窗台上晒了会儿太阳', time: now - 27 * H, place: '你的窗台', mood: 'good' },
  ];
  // 与真实数据同一套 live 预算：最多 3 条实况在跑，让示例墙也是「活」的
  let liveBudget = 3;
  return data.groupByDay(items).map((g) => ({
    label: g.label,
    items: g.items.map((c, i) => {
      const live = !!c.clip && liveBudget > 0;
      if (live) liveBudget -= 1;
      return {
        id: c.id, clip: c.clip, seed: c.id, mood: c.mood, uri: null,
        caption: c.caption, time: c.time, place: c.place,
        tilt: TILT[i % TILT.length], live, demo: true,
      };
    }),
  }));
}

Page({
  data: {
    tab: 'kept',
    // v0.2：第三格从「好友来访」改成「串门」。好友体系冻结（圣经 §8.3），
    // 串门改为系统随机事件（§3.4），产物是事件回放卡，不牵扯任何好友关系。
    tabs: [
      { k: 'kept', label: '留下' },
      { k: 'cocreate', label: '共创' },
      { k: 'visit', label: '串门' },
    ],
    big: null, bigKept: false, milestone: null,
    groups: [], demoGroups: [], masthead: '', visits: [],
    topPad: 80, rightPad: 100,
  },
  onLoad() {
    share.enable(['shareAppMessage', 'shareTimeline']);
    this.applyInsets();
    this.setData({ tab: data.DB.runtime.memTab || 'kept' });
  },
  // 顶栏避让统一走 utils/insets.js（胶囊失真校验 + 经验兜底只保留一份）
  applyInsets() { insets.apply(this); },
  onShow() {
    if (this.getTabBar()) this.getTabBar().setData({ selected: 2, tone: 'paper' });
    this.refresh();
  },
  switchTab(e) {
    const k = e.currentTarget.dataset.k;
    data.DB.runtime.memTab = k;
    data.commit();
    this.setData({ tab: k, big: null }, () => this.refresh());
  },
  refresh() {
    const tab = this.data.tab;
    if (tab === 'visit') {
      // 串门事件由排片引擎按日期重算：没有好友、没有名字、没有主人。
      const visits = data.visits(60).map((v) => ({
        id: v.id,
        dayISO: v.dayISO,
        title: v.title,
        sub: model.relTime(v.at) + ' · ' + v.captions.length + ' 个瞬间',
      }));
      this.setData({ visits });
      return;
    }
    // 纪念日：做成一摊斜叠的小相纸 —— 它把这段时间捡的都摆了出来。
    // 刻意不是弹窗、不是徽章、不写"恭喜"（圣经 §3.5）。
    // 摆出来的本来就是它捡的那些：优先用已收藏的记忆，没有就用共创的。
    const ms = data.milestoneToday();
    const kept = data.cellsOf('kept');
    const pileSrc = kept.length ? kept.slice(0, 5) : data.cellsOf('cocreate').slice(0, 3);
    const milestone = ms
      ? {
          days: ms.days,
          caption: ms.caption,
          pile: pileSrc.map((c, i) => ({
            k: i, clip: c.clip || 'leaf', tilt: [-6, 4, -3, 7, -5][i % 5],
          })),
        }
      : null;

    const src = data.cellsOf(tab);
    const masthead = tab === 'kept'
      ? '你点过小心心的那些，会一直留在这里'
      : '它走进你画面里的那些，都在这儿';
    // 同时最多 3 条实况视频在跑：既让记忆墙"活"起来，
    // 又不至于整页十几个 <video> 同时解码拖垮性能。
    let liveBudget = 3;
    const groups = data.groupByDay(src).map((g) => ({
      label: g.label,
      items: g.items.map((c, i) => {
        // 有真视频（共创合成）优先吃实况预算；否则按 clip 内置片段
        const live = (!!c.videoUrl || !!c.clip) && liveBudget > 0;
        if (live) liveBudget -= 1;
        return {
          id: c.id, clip: c.clip, seed: c.id, mood: c.mood,
          uri: c.thumbUrl, video: c.videoUrl || '', caption: c.caption, time: c.time, place: c.place,
          tilt: TILT[i % TILT.length], live, making: !!c.making,
        };
      }),
    }));
    const big = this.data.big;
    // 零空态：真实记忆为 0 时 demoGroups 顶替渲染（可点开大图），保证记忆盒永远不空
    const demoGroups = src.length ? [] : buildDemoGroups(tab);
    this.setData({ groups, demoGroups, masthead, milestone, big, bigKept: big ? data.isKept(big.id) : false });
  },
  openBig(e) {
    const id = e.currentTarget.dataset.id;
    let found = null;
    this.data.groups.forEach((g) => g.items.forEach((it) => { if (it.id === id) found = it; }));
    if (!found) this.data.demoGroups.forEach((g) => g.items.forEach((it) => { if (it.id === id) found = it; }));
    if (!found) return;
    this.setData({ big: found, bigKept: data.isKept(id) });
  },
  closeBig() { this.setData({ big: null }); },
  toggleKeep() {
    const big = this.data.big;
    if (!big || big.demo) return;   // 示意记忆只读：不允许落进真实收藏（防示例污染真数据）
    data.toggleKeep({ id: big.id, time: big.time, caption: big.caption, place: big.place, mood: big.mood, clip: big.clip });
    this.setData({ bigKept: data.isKept(big.id) });
    if (this.data.tab === 'kept') this.refresh();
  },
  goVisit(e) {
    const d = e.currentTarget.dataset.day;
    wx.navigateTo({ url: '/pages/s09/index?dayISO=' + d });
  },

  /* ---------------- 导出到相册（共创合成结果） ---------------- */
  // 有视频存视频（循环短视频，可自己拿去当 live），否则存图。
  // fileID 先 wx.cloud.downloadFile 换临时路径；本地路径直接用。
  saveBig() {
    const big = this.data.big;
    if (!big || big.demo) return;
    const src = big.video || big.uri;
    if (!src) return;
    const that = this;
    const doSave = (path) => {
      const api = big.video ? wx.saveVideoToPhotosAlbum : wx.saveImageToPhotosAlbum;
      api({
        filePath: path,
        success: () => wx.showToast({ title: '已存进相册', icon: 'success' }),
        fail: (e) => {
          if (e && (e.errMsg || '').indexOf('auth') >= 0) {
            wx.showModal({
              title: '需要相册权限', content: '请在设置里允许保存到相册',
              confirmText: '去设置', cancelText: '算了',
              success: (r) => { if (r.confirm) wx.openSetting(); },
            });
          } else {
            wx.showToast({ title: '保存失败，再试一次', icon: 'none' });
          }
        },
      });
    };
    if (src.indexOf('cloud://') === 0) {
      wx.showLoading({ title: '取回成片…' });
      wx.cloud.downloadFile({
        fileID: src,
        success: (r) => { wx.hideLoading(); if (r && r.tempFilePath) doSave(r.tempFilePath); },
        fail: () => { wx.hideLoading(); wx.showToast({ title: '取回失败，稍后再试', icon: 'none' }); },
      });
    } else {
      doSave(src);
    }
  },

  /* ---------------- 分享 ---------------- */
  // 正在放大看的那一张最值得分享；没放大时给一句通用话术。
  // 不传 imageUrl，让微信自动截取当前页面 —— 分享图就是用户眼前这张记忆盒。
  onShareAppMessage() {
    const big = this.data.big;
    return {
      title: big
        ? ('苔米留下的一帧：' + (big.caption || '看看这个瞬间'))
        : '苔米 Timo · 我给它留了一盒子瞬间',
      path: '/pages/s00/index',   // 收分享的人落到「相遇」页，而不是我本地的记忆盒
    };
  },
  onShareTimeline() {
    const big = this.data.big;
    return { title: big ? ('苔米留下的一帧：' + (big.caption || '')) : '苔米 Timo · 记忆盒' };
  },
});
