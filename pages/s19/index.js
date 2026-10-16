const data = require('../../utils/data');
const config = require('../../utils/config');
const model = require('../../utils/model');
const api = require('../../utils/api');

Page({
  data: {
    stage: 'idle',
    pickId: '',
    pick: null,
    msg: '',
    left: 0,
    maxDailyVisits: 3,
    timer: null,
  },
  onShow() { this.setData({ maxDailyVisits: config.PRODUCT.maxDailyVisits, left: this.computeLeft() }); },
  onUnload() { if (this.data.timer) clearTimeout(this.data.timer); },
  computeLeft() {
    const todayStr = new Date().toDateString();
    const used = data.DB.runtime.visitSentOn === todayStr ? (data.DB.runtime.visitCountToday || 0) : 0;
    return Math.max(0, config.PRODUCT.maxDailyVisits - used);
  },
  find() {
    // 防连点：已经在找的时候再点一次，会起第二个 timer，
    // 两个 timer 先后覆盖 pickId，用户会看到结果"跳一下"
    if (this.data.stage === 'finding') return;
    const left = this.computeLeft();
    if (left <= 0) { this.setData({ msg: '今天的串门次数用完了，明天再来' }); return; }
    this.setData({ msg: '', stage: 'finding', pickId: '', pick: null });
    const timer = setTimeout(() => {
      // v4：优先从真实用户里匹配（云端 socialMatch）；离线/无候选时
      // 回退到本地好友 —— 两条路都走同一条「900ms 匹配节奏」。
      api.socialMatch({ characterId: data.DB.activeCharacterId }).then((r) => {
        if (r && r.ok && r.visit) {
          this.setData({
            pickId: r.visit.visitorOpenid,
            pick: r.profile || { name: r.visit.visitorName, owner: r.visit.ownerName, series: '苔原系列' },
            stage: 'found',
            cloudVisit: r.visit,   // 去串门时直接落这条云端来访，不再本地编
          });
          return;
        }
        if (r && !r.ok && !r.offline) {
          // 云端明确拒绝（配额用尽 / 无候选）：以服务端为准，不回落本地 ——
          // 服务端配额是防重装重置的硬账，回落本地就等于没这道墙
          this.setData({ msg: r.msg || '今天先到这里', stage: 'idle' });
          return;
        }
        this.pickLocal();
      });
    }, 900);
    this.setData({ timer });
  },
  // 离线回退：与排片引擎同源，种子确定性挑选，不碰 Math.random
  pickLocal() {
    const keys = Object.keys(data.DB.friendProfiles);
    if (!keys.length) {
      this.setData({ msg: '附近暂时没有别的苔米，先去添加好友吧', stage: 'idle' });
      return;
    }
    const rnd = model.mulberry32(model.hashSeed('visit|' + Date.now()));
    const id = model.pickFrom(rnd, keys, keys[0]);
    const p = data.DB.friendProfiles[id];
    this.setData({ pickId: id, pick: p, stage: 'found', cloudVisit: null });
  },
  goVisit() {
    const id = this.data.pickId;
    if (!id) return;
    const now = Date.now();
    if (this.data.cloudVisit) {
      // 云端匹配到的真实来访：直接用云端记录落地（moments 也是云端生成的）
      data.addVisit(this.data.cloudVisit);
    } else {
      // 本地回退路径：profile 以 friendProfiles 为准（页面重渲染丢掉 pick 也能跑）。
      // id 不传 —— 由 data.addVisit 生成（带随机后缀，防同毫秒碰撞）
      const p = this.data.pick || data.DB.friendProfiles[id] || { name: '朋友', owner: '一位苔友' };
      data.addVisit({
        visitorId: id, visitorName: p.name, ownerName: p.owner, at: now,
      });
    }
    // 计数必须在「覆盖 visitSentOn」之前算好当天已用次数，否则跨天永远不归零：
    // 旧写法先写 visitSentOn=今天，再比较 visitSentOn===今天（恒为真），
    // 于是第二天的计数接着昨天的 3 继续加到 4，上限永久耗尽。
    const todayStr = new Date().toDateString();
    const usedToday = data.DB.runtime.visitSentOn === todayStr
      ? (data.DB.runtime.visitCountToday || 0)
      : 0;
    data.DB.runtime.visitCountToday = usedToday + 1;
    data.DB.runtime.visitSentOn = todayStr;
    data.commit();
    const app = getApp();
    if (app && app.flushSync) app.flushSync();
    wx.showToast({ title: '串门结束', icon: 'none' });
    wx.navigateTo({ url: '/pages/s09/index?visitId=' + (this.data.cloudVisit ? this.data.cloudVisit.id : data.DB.visits[0].id) });
  },
});
