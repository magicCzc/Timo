const data = require('../../utils/data');
const api = require('../../utils/api');

// 生成中的最短展示时长：云端 round-trip 可能很快，但「苔米正在走进你的照片…」
// 这一刻是产品节奏的一部分，压得太快反而显得假。设 1.2s 下限。
const MIN_GEN_MS = 1200;

// 示例带：合成管线落地前的「玩法示意」（零空态原则——空页也要让用户看到共创长什么样）。
// 明确标注「示意」，不冒充真实合成记录。
const DEMOS = [
  { seed: 'demo-coffee', clip: 'drink', caption: '它蹲在了咖啡杯旁边' },
  { seed: 'demo-window', clip: 'sun',   caption: '它在窗台晒到了太阳' },
  { seed: 'demo-desk',   clip: 'leaf',  caption: '它在书桌上捡了片叶子' },
];

Page({
  data: {
    photo: '', phase: 'idle', msg: '', co: [], demos: DEMOS,
    topPad: 80,
  },
  onLoad() { this.applyInsets(); this.refreshCo(); },
  // 页首只有大标题，只需避开状态栏/胶囊下缘（DevTools 里 env()=0，必须 JS 算）。
  // 页首不再放右侧按钮 —— 右上角按钮依赖胶囊定位（DevTools m.left 常失真），
  // 且「实时合拍」已有 s01 邀请 CTA + 本页次级入口，页首再放就是第三个重复入口。
  applyInsets() {
    try {
      const sys = (wx.getWindowInfo ? wx.getWindowInfo() : (wx.getSystemInfoSync ? wx.getSystemInfoSync() : {})) || {};
      const m = (wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null);
      const statusH = sys.statusBarHeight || 20;
      let topPad = statusH + 10;
      if (m && m.bottom > statusH && m.bottom < statusH + 80) topPad = m.bottom + 8;
      this.setData({ topPad });
    } catch (e) { this.setData({ topPad: 80 }); }
  },
  onShow() {
    if (this.getTabBar()) this.getTabBar().setData({ selected: 1, tone: 'paper' });
  },
  refreshCo() {
    const co = data.coFragments().map((f) => ({
      id: f.id, uri: f.thumbUrl, seed: f.id, caption: f.caption, mood: f.mood || 'great',
    }));
    this.setData({ co });
  },
  // 本页主场 = 相册上传；拍照走 s21 实时合拍组件（形态选择/构图引导都在那边）
  pickPhoto() {
    const that = this;
    this.setData({ msg: '' });
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album'],
      sizeType: ['compressed'],
      success(res) {
        const f = res.tempFiles && res.tempFiles[0];
        if (f && f.tempFilePath) that.setData({ photo: f.tempFilePath, phase: 'idle' });
      },
      fail() { that.setData({ msg: '打开相册失败，请重试' }); },
    });
  },
  run() {
    if (this._busy) return;                      // 防连点/重复触发（生成期内不再受理）
    if (!this.data.photo) { this.pickPhoto(); return; }
    const that = this;
    const started = Date.now();
    this._busy = true;
    this.setData({ msg: '', phase: 'gen' });
    // v4：真实链路 = 照片上传云存储 → 云端 coCreate 落库 → 本地并入。
    // 任一步离线/未配置，自动回落纯本地路径（照片仍在本地，只是不跨端）。
    api.uploadPhoto(this.data.photo).then((fileID) => {
      if (!fileID) return null;
      return api.coCreate({
        caption: '和你的照片共创的一帧', place: '你的相册', clip: 'drink',
        characterId: data.DB.activeCharacterId, fileID,
      }).then((r) => ((r && r.ok && r.fragment) ? r.fragment : null));
    }).then((fragment) => {
      if (fragment) {
        // 云端 fragment 的 thumbUrl 是 fileID（cloud://...），<image> 原生支持
        data.createCoFragment(fragment.caption, fragment.place, fragment.thumbUrl);
      } else {
        data.createCoFragment('和你的照片共创的一帧', '你的相册', that.data.photo);
      }
      const app = getApp();
      if (app && app.flushSync) app.flushSync();
      const wait = Math.max(0, MIN_GEN_MS - (Date.now() - started));
      setTimeout(() => {
        wx.showToast({ title: '共创完成', icon: 'success' });
        that._busy = false;
        that.setData({ phase: 'done' });
        that.refreshCo();
      }, wait);
    });
  },
  goCam() { wx.navigateTo({ url: '/pages/s21/index' }); },
  goRecords() { wx.navigateTo({ url: '/pages/s20/index' }); },
});
