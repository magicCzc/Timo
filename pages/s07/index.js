// 07 认领你的苔米（纸页）
const data = require('../../utils/data');
const config = require('../../utils/config');
const api = require('../../utils/api');

Page({
  data: {
    name: '',
    noteText: '',
    maxChars: 0,
    nfc: false,
  },
  onLoad() {
    const P = config.PRODUCT;
    this.setData({
      noteText: '认领后它每天 6:30–21:30 过自己的生活：每 15 分钟一条小动态，' +
        '凑成 ' + P.dailyWindows + ' 段 live 视频，保留 ' + P.clipTTLHours + ' 小时。' +
        '四季随日子走，天气说不准，串门也是它自己撞上的 —— 这些都不是你能安排的。' +
        '我们只在你同意后发通知，不要定位、不要通讯录。',
      maxChars: P.maxCharacters,
      nfc: config.FEATURES.nfcClaim,
    });
  },
  onInput(e) { this.setData({ name: e.detail.value }); },
  activate() {
    const name = (this.data.name || '').trim() || '小满';
    data.DB.user.nickname = name;
    data.DB.user.activated = true;
    data.commit();
    // 云端注册身份（openid 由云函数从 code2Session 换取，客户端不伪造）。
    // 失败不阻塞认领：本地已生效，下次启动握手会补登，云存档随后自动跟上。
    api.login(name).then((r) => {
      if (r && r.ok) {
        data.applyServerUser(r.user);
        data.commit();
        const app = getApp();
        if (app && app.flushSync) app.flushSync();
      }
    });
    wx.switchTab({ url: '/pages/s01/index' });
  },
});
