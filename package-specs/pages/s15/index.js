const config = require('../../../utils/config');

Page({
  data: { size: 396 },
  goClaim() {
    wx.navigateTo({ url: '/pages/s' + config.S.claim + '/index' });
  },
});
