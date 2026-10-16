const data = require('../../utils/data');
const config = require('../../utils/config');
const api = require('../../utils/api');

Page({
  data: { series: [], payments: false, payable: false, platform: 'devtools', kept: 0 },
  onLoad() { this.refresh(); },
  onShow() {
    if (this.getTabBar()) this.getTabBar().setData({ selected: -1, tone: 'paper' });
    this.refresh();          // 从记忆盒收藏后回来，进度要跟着变
  },
  refresh() {
    const payments = config.FEATURES.payments;
    // iOS 端虚拟支付权限（MiniApps 合作伙伴计划）审批中前，
    // 按微信运营规范不展示虚拟商品购买入口 —— 这是平台合规，不是功能缺失。
    let platform = 'devtools';
    try {
      const sys = wx.getSystemInfoSync ? wx.getSystemInfoSync() : {};
      platform = sys.platform || 'devtools';
    } catch (e) { /* 开发者工具外取不到就用默认值 */ }
    const payable = payments && platform !== 'ios';
    const series = data.DB.series.map((s) => {
      const req = data.seriesReq(s.id) || { owned: false, need: 0, have: 0, left: 0, ok: false, hint: '' };
      const owned = req.owned;
      let caption;
      let mood;
      if (owned) {
        caption = s.name + ' · 已拥有';
        mood = 'great';
      } else if (payable) {
        caption = s.name + ' · ¥' + s.price;
        mood = 'flat';
      } else {
        // 本地解锁途径：把「还差几条收藏」直接写在封面上，用户一眼知道差多少
        caption = s.name + ' · 还差 ' + req.left + ' 条收藏';
        mood = 'flat';
      }
      return {
        id: s.id,
        name: s.name,
        price: s.price,
        owned,
        scenes: s.unlockScenes.join(' · '),
        caption,
        mood,
        // payable = 可走真实支付；localLocked = 展示本地收藏进度
        payable: !owned && payable,
        localLocked: !owned && !payable,
        canUnlock: !owned && !payable && req.ok,
        need: req.need,
        have: req.have,
        left: req.left,
        hint: req.hint,
      };
    });
    this.setData({ series, payments, payable, platform, kept: data.keptCount() });
  },
  // 真实支付路径：cloudPay 下单 → wx.requestPayment → 主动查单确认 → 落权益
  unlock(e) {
    if (!this.data.payable) return;
    const id = e.currentTarget.dataset.id;
    const s = data.DB.series.find((x) => x.id === id);
    if (!s || !s.price) return;
    const that = this;
    api.payCreate(id, s.price).then((r) => {
      if (!r || !r.ok || !r.payment) {
        wx.showToast({ title: (r && r.msg) || '支付发起失败，稍后再试', icon: 'none' });
        return;
      }
      wx.requestPayment({
        timeStamp: r.payment.timeStamp,
        nonceStr: r.payment.nonceStr,
        package: r.payment.package,
        signType: r.payment.signType || 'MD5',
        paySign: r.payment.paySign,
        success: () => {
          // 不信任客户端回调：主动查单（幂等），云端确认收款才给权益
          api.payQuery(r.outTradeNo).then((q) => {
            if (q && q.ok && q.paid) {
              that.grantSeries(id);
              return;
            }
            wx.showToast({ title: '支付结果确认中，稍后回来看', icon: 'none' });
          });
        },
        fail: () => { wx.showToast({ title: '已取消支付', icon: 'none' }); },
      });
    });
  },
  // 权益落地：解锁该系列全部皮肤 + 上云（跨设备生效）
  grantSeries(id) {
    const s = data.DB.series.find((x) => x.id === id);
    if (!s) return;
    s.skins.forEach((sid) => {
      const sk = data.DB.skins.find((x) => x.id === sid);
      if (sk) sk.unlocked = true;
    });
    data.commit();
    const app = getApp();
    if (app && app.flushSync) app.flushSync();
    wx.showToast({ title: '已解锁，去装扮看看', icon: 'success' });
    this.refresh();
  },
  // 本地解锁路径：用记忆盒收藏进度换，不依赖任何后端
  onUnlockLocal(e) {
    const id = e.currentTarget.dataset.id;
    if (data.unlockSeries(id)) {
      wx.showToast({ title: '已解锁，去装扮看看', icon: 'none' });
      this.refresh();
      return;
    }
    // 没达成：把还差多少说清楚，而不是静默失败
    const req = data.seriesReq(id);
    wx.showToast({ title: (req && req.left ? '还差 ' + req.left + ' 条收藏' : '还没达成解锁条件'), icon: 'none' });
  },
  goDress() { wx.navigateTo({ url: '/pages/s16/index' }); },
  // s04 在 tabBar.list 里：跳 tab 页必须用 switchTab，navigateTo 会静默失败
  goMemory() { wx.switchTab({ url: '/pages/s04/index' }); },
});
