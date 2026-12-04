const data = require('../../utils/data');
const config = require('../../utils/config');
const art = require('../../utils/art');
const share = require('../../utils/share');

// 被邀请出镜时的邀请文案（按当前这一帧的场景）
const CTA = {
  wake: '一起伸个懒腰', drink: '来喝口水', sun: '一起晒会儿太阳',
  leaf: '去捡一片大叶子', sleep: '陪它眯一会儿',
};

const BASE = 150; // 贴纸基础边长（px）

// 出镜形态：同一角色的不同心情真抠图（sowii 的「形态选择条」——相机失败/未授权时
// 也能在海报上摆位玩，错误只是一行弱提示，不主导整屏）
const FORMS = [
  { k: 'good',  label: '经典' },
  { k: 'great', label: '开心' },
  { k: 'flat',  label: '发呆' },
  { k: 'low',   label: '瞌睡' },
];

Page({
  data: {
    clip: 'drink',
    mood: 'good',
    topTitle: '来喝口水',
    scale: 1,
    shot: '',
    charSrc: '',
    sceneBg: '',
    camErr: false,
    form: 'good',
    forms: [],
    x: 100,
    y: 300,
    sw: BASE,
    sh: BASE,
    safeTop: 20,
    safeBottom: 40,
    saving: false,
    saved: false,
    savedShot: false,
    shared: false,
    sayText: '它已经站进去了',
  },
  onLoad(options) {
    const clip = (options && options.clip) || 'drink';
    let sys = {};
    try { sys = wx.getSystemInfoSync() || {}; } catch (e) { sys = {}; }
    const W = sys.windowWidth || 375;
    const H = sys.windowHeight || 667;
    const safeTop = (sys.statusBarHeight || 20) + 8;
    const safeBottom = (sys.screenHeight - (sys.safeArea ? sys.safeArea.bottom : H)) || 40;
    const sw = BASE, sh = BASE;
    const mood = data.currentMood();
    this.setData({
      clip,
      mood,
      topTitle: CTA[clip] || '看看它在做什么',
      charSrc: art.characterFor(mood),
      sceneBg: art.sceneVFor(clip),
      form: mood,
      forms: FORMS.map((f) => ({ k: f.k, label: f.label, src: art.characterFor(f.k) })),
      x: (W - sw) / 2,
      y: (H - sh) / 2,
      sw, sh,
      safeTop, safeBottom,
    });
  },
  // 相机失败（拒绝授权/设备不可用）：降级为「海报摆位」——错误只是一行弱提示，
  // 页面仍可玩（拖贴纸/换形态/缩放），不让错误占满整屏
  onCamErr() { this.setData({ camErr: true }); },
  pickForm(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ form: k, charSrc: art.characterFor(k) });
  },
  // 触摸拖动：让贴纸中心跟随手指
  onTouch(e) {
    const t = e.touches && e.touches[0];
    if (!t) return;
    const sw = this.data.sw, sh = this.data.sh;
    let x = t.clientX - sw / 2;
    let y = t.clientY - sh / 2;
    this.setData({ x, y });
  },
  shrink() {
    const s = Math.max(0.6, this.data.scale - 0.15);
    this.applyScale(s);
  },
  grow() {
    const s = Math.min(1.8, this.data.scale + 0.15);
    this.applyScale(s);
  },
  applyScale(s) {
    const cx = this.data.x + this.data.sw / 2;
    const cy = this.data.y + this.data.sh / 2;
    const sw = BASE * s, sh = BASE * s;
    this.setData({ scale: s, sw, sh, x: cx - sw / 2, y: cy - sh / 2 });
  },
  shoot() {
    const ctx = wx.createCameraContext && wx.createCameraContext();
    if (!ctx) { wx.showToast({ title: '相机不可用', icon: 'none' }); return; }
    this.setData({ saving: true });
    ctx.takePhoto({
      quality: 'high',
      success: (r) => { this.setData({ shot: r.tempImagePath, saved: false, savedShot: false, shared: false }); },
      fail: () => { wx.showToast({ title: '拍照失败', icon: 'none' }); },
      complete: () => { this.setData({ saving: false }); },
    });
  },
  retake() { this.setData({ shot: '', saved: false, savedShot: false, shared: false }); },
  // v0.3（3.1）：合照存进系统相册 —— 相机/共创的产出必须真的能带回家
  saveShot() {
    if (!this.data.shot || this.data.savedShot) return;
    share.saveToAlbum(this.data.shot).then((ok) => {
      if (ok) this.setData({ savedShot: true });
    });
  },
  saveRecord() {
    if (!this.data.shot || this.data.saved) return;
    this.data.saved = true;
    data.addInteraction({
      kind: 'photo',
      mineText: '召唤苔米出镜',
      mineUri: this.data.shot,
      replyText: '它站进去了',
      replyClip: this.data.clip,
      stage: { x: this.data.x, y: this.data.y, scale: this.data.scale },
    });
  },
  // v0.2：原跳 s20（纸条往来）已砍。合照的去处就是记忆盒，没有"往来"这一层。
  keep() {
    this.saveRecord();
    wx.switchTab({ url: '/pages/s04/index' });
  },
  share() {
    if (!this.data.shot) return;
    this.saveRecord();
    // 小程序没有「程序化触发分享」的 API：分享只能由用户在右上角菜单，
    // 或 open-type="share" 的 button 触发。之前这里直接弹「已分享」是假反馈，
    // 用户以为发出去了，其实什么都没发生 —— 改为引导到真正的分享入口。
    if (config.FEATURES.shareLink) {
      try { wx.showShareMenu({ withShareTicket: false, menus: ['shareAppMessage'] }); } catch (e) { /* 忽略 */ }
      wx.showToast({ title: '点右上角 ··· 分享合照', icon: 'none' });
    }
  },
  // 真正被分享时，用刚拍的合照做分享图
  onShareAppMessage() {
    return {
      title: '我和苔米拍了张合照',
      path: '/pages/s00/index',
      imageUrl: this.data.shot || undefined,
    };
  },
  onBack() { wx.navigateBack({ delta: 1 }); },
});
