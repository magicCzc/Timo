const data = require('../../utils/data');
const api = require('../../utils/api');
const config = require('../../utils/config');
const insets = require('../../utils/insets');
const share = require('../../utils/share');

// 生成中的最短展示时长：云端 round-trip 可能很快，但「苔米正在走进你的照片…」
// 这一刻是产品节奏的一部分，压得太快反而显得假。设 1.2s 下限。
const MIN_GEN_MS = 1200;

// 示例带：零空态原则——空页也要让用户看到共创长什么样。
// 标注「示例」而非「示意/在路上」：文案要经得起时间，合成管线接上后它依然是示例、
// 不是占位，别写那种接上就变假话的承诺。
const DEMOS = [
  { seed: 'demo-coffee', clip: 'drink', caption: '它蹲在了咖啡杯旁边' },
  { seed: 'demo-window', clip: 'sun',   caption: '它在窗台晒到了太阳' },
  { seed: 'demo-desk',   clip: 'leaf',  caption: '它在书桌上捡了片叶子' },
];

Page({
  data: {
    photo: '', phase: 'idle', msg: '', co: [], demos: DEMOS, savedPhoto: false,
    topPad: 80,
  },
  onLoad() { this.applyInsets(); this.refreshCo(); },
  // 页首只有大标题，只需避开状态栏/胶囊下缘（DevTools 里 env()=0，必须 JS 算）。
  // 页首不再放右侧按钮 —— 右上角按钮依赖胶囊定位（DevTools m.left 常失真），
  // 且「实时合拍」已有 s01 邀请 CTA + 本页次级入口，页首再放就是第三个重复入口。
  applyInsets() { insets.applyTop(this); },
  onShow() {
    if (this.getTabBar()) this.getTabBar().setData({ selected: 1, tone: 'paper' });
  },
  refreshCo() {
    const co = data.coFragments().map((f) => ({
      id: f.id, uri: f.thumbUrl, seed: f.id, caption: f.caption, mood: f.mood || 'great',
      video: f.videoUrl || '', live: !!f.videoUrl, making: !!f.making,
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
    // v5 生成管线：照片上传云存储 → coCreate 建任务 → genPoll 轮询 → 原位换真图/视频。
    // 云端还是旧版 coCreate（无 jobId）或离线时，自动回落 v4 本地路径，不断链。
    api.uploadPhoto(this.data.photo).then((fileID) => {
      if (!fileID) return null;
      return api.coCreate({
        caption: '和你的照片共创的一帧', place: '你的相册', clip: 'drink',
        characterId: data.DB.activeCharacterId, fileID,
        wantVideo: !!(config.FEATURES.coGen && config.FEATURES.coGenVideo),
      });
    }).then((r) => {
      if (r && r.ok && r.jobId && r.fragment) {
        // 管线模式：卡片立即占位（原图先顶着），轮询完成后 patch 换合成结果
        const localId = data.createCoFragment(r.fragment.caption, r.fragment.place, that.data.photo, {
          id: r.fragment.id, jobId: r.jobId, making: true,
        });
        const app0 = getApp();
        if (app0 && app0.flushSync) app0.flushSync();
        that.refreshCo();
        that._poll(r.jobId, localId, started);
        return;
      }
      if (r && r.ok && r.fragment) {
        // 云端旧版（已部署的 v4 coCreate）：直接落库
        data.createCoFragment(r.fragment.caption, r.fragment.place,
          r.fragment.thumbUrl || that.data.photo, { id: r.fragment.id });
      } else {
        data.createCoFragment('和你的照片共创的一帧', '你的相册', that.data.photo);
      }
      that._finish(started);
    });
  },
  // 轮询生成任务：3s 间隔、约 2 分钟封顶；页面关闭后停止（onHide 置标志）
  _poll(jobId, localId, started) {
    const that = this;
    let tries = 0;
    this._polling = true;
    const tick = () => {
      if (!that._polling) return;
      tries += 1;
      if (tries > 40) {
        data.patchCoFragment(localId, { making: false });
        that._busy = false;
        that.setData({ msg: '合成还在进行中，过会儿去记忆盒看成品', phase: 'done' });
        that.refreshCo();
        return;
      }
      api.genPoll(jobId).then((r) => {
        if (r && r.ok && r.status === 'done' && r.fragment) {
          data.patchCoFragment(localId, {
            thumbUrl: r.fragment.thumbUrl || that.data.photo,
            videoUrl: r.fragment.videoUrl || null,
            making: false,
          });
          that._finish(started);
        } else if (r && r.ok && r.status === 'running') {
          setTimeout(tick, 3000);
        } else {
          // 失败/离线：保留原图卡片，不销毁用户的照片
          data.patchCoFragment(localId, { making: false });
          that._busy = false;
          that.setData({
            msg: (r && r.msg) || '这次合成没成功，照片先替你收好了',
            phase: 'done',
          });
          that.refreshCo();
        }
      });
    };
    setTimeout(tick, 2200);
  },
  _finish(started) {
    const that = this;
    const app = getApp();
    if (app && app.flushSync) app.flushSync();
    const wait = Math.max(0, MIN_GEN_MS - (Date.now() - started));
    setTimeout(() => {
      wx.showToast({ title: '共创完成', icon: 'success' });
      that._busy = false;
      that.setData({ phase: 'done' });
      that.refreshCo();
    }, wait);
  },
  onHide() { this._polling = false; },
  onUnload() { this._polling = false; },
  goCam() { wx.navigateTo({ url: '/pages/s21/index' }); },
  // v0.3（3.1）：共创照片存进系统相册（本地临时图；云端合成成品在记忆盒 s04 里另有保存入口）
  savePhoto() {
    if (!this.data.photo || this.data.savedPhoto) return;
    share.saveToAlbum(this.data.photo).then((ok) => {
      if (ok) this.setData({ savedPhoto: true });
    });
  },
  // v0.2：原「记录」跳 s20（纸条往来）已砍 —— 它不回信，往来页是伪装成纸条的对话（圣经 §8.2）。
  goRecords() { wx.switchTab({ url: '/pages/s04/index' }); },
});
