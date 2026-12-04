// 08 通知（纸页）
const data = require('../../utils/data');
const model = require('../../utils/model');
const story = require('../../utils/story');
const config = require('../../utils/config');
const api = require('../../utils/api');

// 模板 ID 与云端订阅类型的对应关系（顺序必须与 config.PRODUCT.subscribeTmplIds 一致）：
// 授权成功后按这个映射累加 users.subQuota，云端发送时扣减。
const SUB_TYPES = ['place_change', 'mood_cross', 'friend_visit'];

Page({
  data: {
    headText: '',
    settings: {},
    pushText: '',
    subBtnText: '申请一次推送',
    subHintText: '授权后，苔米换地点 / 心情跨档时，会在系统通知里轻敲你一下。',
    deleteArmed: false,
  },
  onLoad() { this.refresh(); },
  refresh() {
    const today = data.todayView();
    // v0.2：短途只有 20–90 分钟，不再"出门一整天"。话术跟着改成"出去一会儿"。
    const away = data.awayNow();
    let head;
    if (away) {
      head = '它出去了，' + story.countdownTo(away.endAt) + '回来 · 回来时会带点东西';
    } else if (today.nextWindowAt) {
      head = '下一段在 ' + model.clockTime(today.nextWindowAt) + ' 左右，还有 ' + today.windowsLeft + ' 段没到';
    } else {
      head = '今天 ' + today.windowsTotal + ' 段都来过了，明天又是新的一天';
    }
    const P = config.PRODUCT;
    // 回填授权状态：上次同意过的话，重进页面不该又显示成「申请一次推送」
    const subbed = !!data.DB.runtime.subscribed;
    this.setData({
      headText: head,
      settings: Object.assign({}, data.DB.runtime.settings),
      pushText: '每天最多 ' + P.maxDailyPushes + ' 条 · ' + P.quietFromHour + ':00–' + P.quietToHour + ':00 不打扰',
      subBtnText: subbed ? '已授权 · 通知已开启' : '申请一次推送',
      subHintText: subbed
        ? '感谢信任。它只在该提醒时才会响，其它时间都安静。'
        : '授权后，苔米换地点 / 心情跨档时，会在系统通知里轻敲你一下。',
    });
  },
  flip(e) {
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    data.DB.runtime.settings[k] = v;
    data.commit();
    this.setData({ ['settings.' + k]: v });
  },
  // v0.3（3.3）合规：隐私政策（链接集中管理在 config.ASSETS.privacyUrl）
  openPrivacy() {
    const url = (config.ASSETS && config.ASSETS.privacyUrl) || '';
    if (!url) return;
    try {
      wx.setClipboardData({ url: url, success: () => wx.showToast({ title: '链接已复制', icon: 'none' }) });
    } catch (e) { /* 忽略 */ }
  },
  // v0.3（3.3）合规：账号删除（iOS 5.1.1(v) 同款）。双重确认 → 云端清除 → 本地清库 → 回封面
  onDelete() {
    if (!this.data.deleteArmed) {
      this.setData({ deleteArmed: true });
      return;
    }
    this.setData({ deleteArmed: false });
    wx.showModal({
      title: '删除全部数据',
      content: '不可恢复。苔米、记忆、短途档案会全部清除。',
      confirmText: '删除',
      confirmColor: '#B4552D',
      success: (r) => {
        if (!r.confirm) return;
        api.accountDelete().then(() => {
          try { wx.clearStorageSync(); } catch (e2) { /* 忽略 */ }
          wx.reLaunch({ url: '/pages/s00/index' });
        });
      },
    });
  },
  onSubscribe() {    // 订阅消息：必须用户点击触发；模板 ID 在 config.PRODUCT 里集中管理
    // 过滤掉仍是占位符的 ID（形如 XXX_TMPL_ID），否则会拿假 ID 去调接口，
    // 系统只会返回一个语焉不详的失败，用户看不出是「还没配置」
    const tmplIds = (config.PRODUCT.subscribeTmplIds || [])
      .filter((id) => id && !/_TMPL_ID$/.test(id));
    if (!tmplIds.length) {
      wx.showToast({ title: '通知模板还没配置，需先在公众平台申请', icon: 'none' });
      return;
    }
    wx.requestSubscribeMessage({
      tmplIds,
      success: (res) => {
        // 一次申请多个模板时，逐个检查。'accept' 视为同意，其它都算拒绝
        const accepted = tmplIds.filter((id) => res[id] === 'accept');
        if (accepted.length) {
          this.setData({
            subBtnText: '已授权 · ' + accepted.length + ' 个通知',
            subHintText: '感谢信任。它只在该提醒时才会响，其它时间都安静。',
          });
          data.DB.runtime.subscribed = true;
          data.DB.runtime.subscribedAt = Date.now();
          // v4：把「每条模板各授权了几次」记进本地配额账，syncSave 时同步到云端。
          // 一次性订阅：授权 1 次 = 可下发 1 条，云端发送成功才扣减。
          accepted.forEach((tid) => {
            const type = SUB_TYPES[tmplIds.indexOf(tid)];
            if (type) data.addSubQuota(type, 1);
          });
          data.commit();
        } else {
          this.setData({ subBtnText: '再试一次', subHintText: '你刚才点的是"取消"。再点一次，可逐条勾选同意。' });
        }
      },
      fail: (err) => {
        // errMsg 含 "cancel" 是用户关掉系统弹窗；其它（2001 / 10001）才是真错
        const msg = (err && err.errMsg || '').includes('cancel')
          ? '已为你保留选择'
          : '订阅服务暂不可用';
        wx.showToast({ title: msg, icon: 'none' });
      },
    });
  },
});
