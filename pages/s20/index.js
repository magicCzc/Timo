const data = require('../../utils/data');

Page({
  data: {
    days: [],
    pending: [],
    writing: false,
    note: '',
  },
  onShow() { this.refresh(); },
  refresh() {
    const list = data.interactions().map((i) => Object.assign({}, i, { time: i.at }));
    const days = data.groupByDay(list).map((d) => ({
      key: d.key,
      label: d.label,
      items: d.items.map((i) => ({
        id: i.id,
        mineText: i.mineText || '',
        mineUri: i.mineUri || '',
        replyText: i.replyText || '',
        replyMood: data.currentMood(),
      })),
    }));
    this.setData({ days, pending: data.pendingNotes() });
  },
  onGoS21() { wx.navigateTo({ url: '/pages/s21/index' }); },
  onStartWrite() { this.setData({ writing: true }); },
  onCancelWrite() { this.setData({ writing: false, note: '' }); },
  onNote(e) { this.setData({ note: e.detail.value }); },
  onSend() {
    const t = (this.data.note || '').trim();
    if (!t) return;
    data.stickNote(t);
    // v4：纸条立刻上云（下次心跳前就推上去），云端按时间事件回信 + 订阅消息轻敲
    const app = getApp();
    if (app && app.flushSync) app.flushSync();
    this.setData({ writing: false, note: '' });
    this.refresh();
  },
});
