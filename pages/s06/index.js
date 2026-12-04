// 06 我的一本册子（纸页 · 苔米站在纸上，其余是它的一台手机）
// v0.2：砍掉「记录(s20)/生命(s17)/好友(s18)/潮玩(s05)」四项后，手机桌面只剩 3 个图标会变成空壳。
// 所以这一屏换内容：屏幕上不再列"你能按什么"，而是记"它经历过什么"——
// 出去过几次、带回来几件、有苔米来过几次。三行都是有真实数字的册子，不是入口网格。
const data = require('../../utils/data');
const story = require('../../utils/story');

// 剩下的入口收成一行小字：它们是设置，不是内容
const ENTRIES = [
  { icon: 'map', label: '故事', url: '/pages/s22/index' },
  { icon: 'palette', label: '装扮', url: '/pages/s16/index' },
  { icon: 'bell', label: '通知', url: '/pages/s08/index' },
];

function dayLabel(ts) {
  const d = new Date(ts);
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
}

Page({
  data: {
    mood: 'good',
    moodLabel: '',
    bondDays: 0,
    entries: ENTRIES,
    awayCount: 0, awayRecent: '',
    souvenirCount: 0, souvenirRecent: '',
    visitCount: 0, visitRecent: '',
  },
  onLoad() { this.refresh(); },
  onShow() {
    if (this.getTabBar()) this.getTabBar().setData({ selected: 3, tone: 'paper' });
    this.refresh();
  },
  refresh() {
    const c = data.activeCharacter();
    const mood = data.currentMood();

    // 短途档案
    const trips = data.awayTrips();
    const souvenirs = data.souvenirs();
    const visits = data.visits(60);

    this.setData({
      mood,
      moodLabel: data.moodLabel(mood),
      bondDays: c.bondDays,
      awayCount: trips.length,
      awayRecent: trips.length ? story.storyOf(trips[0].storyId).name : '',
      souvenirCount: souvenirs.length,
      souvenirRecent: souvenirs.length ? souvenirs[0].name : '',
      visitCount: visits.length,
      visitRecent: visits.length ? dayLabel(visits[0].at) : '',
    });
  },
  go(e) {
    const url = e.currentTarget.dataset.url;
    if (url === '/pages/s04/index') { wx.switchTab({ url }); return; }
    wx.navigateTo({ url });
  },
  // 有串门记录就直接看最近那次的回放；没有就去记忆盒（那里有它的位置）
  goMemory() {
    const v = data.latestVisit();
    if (v) { wx.navigateTo({ url: '/pages/s09/index?dayISO=' + v.dayISO }); return; }
    wx.switchTab({ url: '/pages/s04/index' });
  },
});
