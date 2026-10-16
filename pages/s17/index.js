const data = require('../../utils/data');
const config = require('../../utils/config');

Page({
  data: { characters: [], maxCharacters: 3 },
  onShow() { this.refresh(); },
  refresh() {
    const characters = data.DB.characters.map((c) => ({
      id: c.id,
      name: c.name,
      on: c.id === data.DB.activeCharacterId,
      sub: c.series + ' · 第 ' + c.bondDays + ' 天 · ' + data.moodLabel(c.mood),
    }));
    this.setData({ characters, maxCharacters: config.PRODUCT.maxCharacters });
  },
  onPick(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === data.DB.activeCharacterId) return;
    data.DB.activeCharacterId = id;
    data.commit();
    this.refresh();
  },
  onClaim() { wx.navigateTo({ url: '/pages/s07/index' }); },
});
