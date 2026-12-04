const data = require('../../utils/data');

Page({
  data: {
    eqName: '',
    eqSkin: '',            // 传给人形组件，产生可见的皮肤 aura
    heroMood: 'great',
    skins: [],
  },
  onShow() { this.refresh(); },
  refresh() {
    const seriesById = {};
    data.DB.series.forEach((s) => { seriesById[s.id] = s; });
    const skins = data.DB.skins.map((s) => {
      const ser = seriesById[s.seriesId] || {};
      const req = data.seriesReq(s.seriesId) || { need: 0, have: 0, left: 0 };
      return {
        id: s.id,
        name: s.name,
        unlocked: !!s.unlocked,
        equipped: !!s.equipped,
        // 锁着的皮肤给出「怎么解锁」，而不是让用户点了跳进死胡同
        lockedHint: s.unlocked ? '' : '这一层还没长出来',
      };
    });
    const eq = data.DB.skins.find((s) => s.equipped) || data.DB.skins[0];
    this.setData({
      eqName: eq ? eq.name : '',
      eqSkin: eq ? eq.name : '',
      heroMood: data.currentMood(),      // 之前是写死的 'great' 死字段，改为与当前心情同步
      skins,
    });
  },
  onPick(e) {
    const id = e.currentTarget.dataset.id;
    const skin = data.DB.skins.find((s) => s.id === id);
    if (!skin) return;
    if (!skin.unlocked) {
      // v0.2：原「去潮玩(s05)」的解锁路已冻结 —— 收藏满 N 条解锁是养成进度条（圣经 §8.2）。
      // 这里只说清这层皮肤还没到，不给任何"攒够就能换"的暗示。
      const req = data.seriesReq(skin.seriesId);
      wx.showModal({
        title: skin.name + ' 还没解锁',
        content: (req && req.hint ? req.hint : '这一层还没长出来'),
        showCancel: false,
        confirmText: '知道了',
      });
      return;
    }
    data.DB.skins.forEach((s) => { s.equipped = s.id === id; });
    data.commit();
    this.refresh();
    wx.showToast({ title: '已装备 · ' + skin.name, icon: 'none' });
  },
});
