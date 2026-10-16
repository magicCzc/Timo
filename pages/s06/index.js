// 06 我的苔米（纸页 · 苔米站在纸上，功能是它身边一卷卷"贴纸标签"）
const data = require('../../utils/data');

// 它的抽屉：八项入口（icon / 文案 / 目标页 / 微旋转）
const ENTRIES = [
  { icon: 'clock', label: '记录', url: '/pages/s20/index', tilt: -2.4 },
  { icon: 'map', label: '故事', url: '/pages/s22/index', tilt: 1.8 },
  { icon: 'palette', label: '装扮', url: '/pages/s16/index', tilt: -1.5 },
  { icon: 'users', label: '生命', url: '/pages/s17/index', tilt: 2.3 },
  { icon: 'scan', label: '好友', url: '/pages/s18/index', tilt: -2 },
  { icon: 'bell', label: '通知', url: '/pages/s08/index', tilt: 1.3 },
  { icon: 'gift', label: '潮玩', url: '/pages/s05/index', tilt: -1.8 },
  { icon: 'sparkle', label: '关于', url: '/pages/s00/index', tilt: 2.1 },
];

Page({
  data: {
    mood: 'good',
    moodLabel: '',
    bondDays: 0,
    characters: [],
    activeId: '',
    entries: ENTRIES,
  },
  onLoad() { this.refresh(); },
  onShow() {
    if (this.getTabBar()) this.getTabBar().setData({ selected: 3, tone: 'paper' });
    this.refresh();
  },
  refresh() {
    const c = data.activeCharacter();
    const mood = data.currentMood();
    this.setData({
      mood,
      moodLabel: data.moodLabel(mood),
      bondDays: c.bondDays,
      characters: data.DB.characters,
      activeId: data.DB.activeCharacterId,
    });
  },
  pick(e) {
    const id = e.currentTarget.dataset.id;
    data.DB.activeCharacterId = id;
    data.commit();
    this.refresh();
  },
  go(e) { wx.navigateTo({ url: e.currentTarget.dataset.url }); },
});
