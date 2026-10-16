const data = require('../../utils/data');

Page({
  data: {
    eqName: '',
    eqSkin: '',            // 传给人形组件，产生可见的皮肤 aura
    heroMood: 'great',
    skins: [],
    unlockedCount: 0,
    kept: 0,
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
        lockedHint: s.unlocked ? '' : ('「' + (ser.name || '系列') + '」还差 ' + req.left + ' 条收藏'),
      };
    });
    const eq = data.DB.skins.find((s) => s.equipped) || data.DB.skins[0];
    this.setData({
      eqName: eq ? eq.name : '',
      eqSkin: eq ? eq.name : '',
      heroMood: data.currentMood(),      // 之前是写死的 'great' 死字段，改为与当前心情同步
      skins,
      unlockedCount: data.DB.skins.filter((s) => s.unlocked).length,
      kept: data.keptCount(),
    });
  },
  onPick(e) {
    const id = e.currentTarget.dataset.id;
    const skin = data.DB.skins.find((s) => s.id === id);
    if (!skin) return;
    if (!skin.unlocked) {
      // 锁着的皮肤：说清解锁条件，并给一条真能走通的路（去潮玩页）
      const req = data.seriesReq(skin.seriesId);
      wx.showModal({
        title: skin.name + ' 还没解锁',
        content: (req && req.hint ? req.hint + '\n' : '') + '记忆盒已收藏 ' + data.keptCount() + ' 条',
        confirmText: '去潮玩',
        cancelText: '知道了',
        success: (r) => { if (r.confirm) wx.navigateTo({ url: '/pages/s05/index' }); },
      });
      return;
    }
    data.DB.skins.forEach((s) => { s.equipped = s.id === id; });
    data.commit();
    this.refresh();
    wx.showToast({ title: '已装备 · ' + skin.name, icon: 'none' });
  },
});
