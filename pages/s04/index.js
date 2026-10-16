const data = require('../../utils/data');
const model = require('../../utils/model');
const share = require('../../utils/share');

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
    tabs: [
      { k: 'kept', label: '留下' },
      { k: 'cocreate', label: '共创' },
      { k: 'visit', label: '好友来访' },
    ],
    big: null, bigKept: false,
    groups: [], demoGroups: [], masthead: '', visits: [],
    topPad: 80, rightPad: 100,
  },
  onLoad() {
    share.enable(['shareAppMessage', 'shareTimeline']);
    this.applyInsets();
    this.setData({ tab: data.DB.runtime.memTab || 'kept' });
  },
  // 去掉 top-bar 后，页首大标题要自己避开状态栏/胶囊（DevTools 里 env()=0，必须 JS 算）
  // 胶囊矩形须校验：DevTools 模拟器的 m.left 经常失真（偏小），直接算 rightPad 会把
  // 页首元素越推越左；胶囊 ~87px + 右缘 ~7px，m.left 不该 < windowWidth-120，失真走经验值
  applyInsets() {
    try {
      const sys = (wx.getWindowInfo ? wx.getWindowInfo() : (wx.getSystemInfoSync ? wx.getSystemInfoSync() : {})) || {};
      const m = (wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null);
      const W = sys.windowWidth || 375;
      const statusH = sys.statusBarHeight || 20;
      let topPad = statusH + 10;
      let rightPad = 96;   // 经验兜底：胶囊 87 + 右缘 7 + 呼吸 2
      if (m && m.left && m.left >= W - 120 && m.left <= W - 50 && m.bottom > statusH && m.bottom < statusH + 80) {
        rightPad = (W - m.left) + 8;
        topPad = m.bottom + 8;
      }
      this.setData({ topPad, rightPad });
    } catch (e) { this.setData({ topPad: 80, rightPad: 96 }); }
  },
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
      const visits = data.DB.visits.map((v) => ({
        id: v.id,
        title: v.visitorName + ' 来过',
        sub: model.relTime(v.at) + ' · ' + v.moments.length + ' 个瞬间',
      }));
      this.setData({ visits });
      return;
    }
    const src = data.cellsOf(tab);
    const masthead = tab === 'kept'
      ? '你点过小心心的那些，会一直留在这里'
      : '你和它一起造的那些，都在这儿';
    // 同时最多 3 条实况视频在跑：既让记忆墙"活"起来，
    // 又不至于整页十几个 <video> 同时解码拖垮性能。
    let liveBudget = 3;
    const groups = data.groupByDay(src).map((g) => ({
      label: g.label,
      items: g.items.map((c, i) => {
        const live = !!c.clip && liveBudget > 0;
        if (live) liveBudget -= 1;
        return {
          id: c.id, clip: c.clip, seed: c.id, mood: c.mood,
          uri: c.thumbUrl, caption: c.caption, time: c.time, place: c.place,
          tilt: TILT[i % TILT.length], live,
        };
      }),
    }));
    const big = this.data.big;
    // 零空态：真实记忆为 0 时 demoGroups 顶替渲染（可点开大图），保证记忆盒永远不空
    const demoGroups = src.length ? [] : buildDemoGroups(tab);
    this.setData({ groups, demoGroups, masthead, big, bigKept: big ? data.isKept(big.id) : false });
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
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/s09/index?visitId=' + id });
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
