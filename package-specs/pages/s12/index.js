// 12 桌面挂件（spec 文档 / FEATURES.specDocs 开启时由 s06 抽屉进入）
const data = require('../../../utils/data');
const model = require('../../../utils/model');

Page({
  data: { cap: '', stepCount: 0, moodLabel: '', keeps: 0, visits: 0, updatedAt: '' },
  onLoad() {
    const c = data.activeCharacter();
    const today = data.todayView();
    const cap = (today.visible[0] && today.visible[0].caption) || '它现在安安静静的';
    this.setData({
      cap,
      stepCount: c.stepCount,
      moodLabel: data.moodLabel(data.currentMood()),
      keeps: data.keeps().length,
      visits: data.DB.visits.length,
      updatedAt: model.clockTime(data.DB.runtime.lastUpdatedAt),
    });
  },
});
