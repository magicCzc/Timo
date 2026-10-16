const data = require('../../../utils/data');

Page({
  data: { seed: '', mood: 'good', caption: '' },
  onLoad() {
    const c = data.activeCharacter();
    const today = data.todayView();
    const cap = (today.visible[0] && today.visible[0].caption) || '它现在安安静静的';
    this.setData({
      seed: 'standby-' + c.id,
      mood: data.currentMood(),
      caption: cap,
    });
  },
});
