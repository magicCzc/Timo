// 18 好友码 ——【v0.2 冻结】好友体系整体冻结，本屏已从 app.json 摘除（圣经 §8.3）。
// 文件保留不删，等好友体系有定论再议；恢复时必须重新回答：
// 「苔友按下这个按钮，它会有所反应吗？」—— 串门既然是系统随机事件，答案就是不该有。
const data = require('../../utils/data');
const config = require('../../utils/config');
const api = require('../../utils/api');

const SRC_LABEL = { scan: '扫一扫', code: '好友码', random: '随机串门' };

Page({
  data: {
    friendCode: '',
    copied: false,
    showCode: false,
    code: '',
    msg: '',
    maxDailyVisits: 3,
    friends: [],
  },
  onShow() {
    this.setData({ friendCode: data.DB.user.friendCode, maxDailyVisits: config.PRODUCT.maxDailyVisits });
    this.refreshFriends();
  },
  refreshFriends() {
    const friends = data.DB.friends.map((f) => {
      const p = data.DB.friendProfiles[f.friendUserId] || { name: '朋友', owner: '一位苔友', series: '苔原系列' };
      return {
        id: f.id,
        name: p.name,
        owner: p.owner,
        src: SRC_LABEL[f.source] || '好友',
        series: p.series,
      };
    });
    this.setData({ friends });
  },
  onCopy() {
    wx.setClipboardData({
      data: this.data.friendCode,
      success: () => {
        this.setData({ copied: true });
        wx.showToast({ title: '已复制', icon: 'none' });
        setTimeout(() => this.setData({ copied: false }), 1600);
      },
    });
  },
  // v0.2 冻结：原 onVisit 跳 s19（随机串门），该屏已砍 —— 串门改为系统随机事件，
  // 苔友无从发起（圣经 §3.4 / §8.3）。本文件整体冻结，仅保留不删待后续决策。
  onScan() {
    // 真实扫码：相机权限失败 / 取消 / 格式不匹配都有兜底文案
    wx.scanCode({
      onlyFromCamera: false,
      scanType: ['qrCode'],
      success: (res) => {
        const code = (res.result || '').trim();
        if (!/^([A-Za-z0-9]{4})-(\d{4})$/.test(code)) {
          this.setData({ showCode: true, code, msg: '扫到了，但不像好友码，已自动填到输入框' });
          return;
        }
        this.setData({ showCode: true, code, msg: '' }, () => this.onAdd());
      },
      fail: (err) => {
        // 用户取消 (errMsg 含 "cancel") 不弹错误，其它给引导
        if (err && err.errMsg && /cancel/i.test(err.errMsg)) return;
        wx.showToast({ title: '扫一扫不可用', icon: 'none' });
      },
    });
  },
  onToggleCode() { this.setData({ showCode: !this.data.showCode, msg: '' }); },
  onCodeInput(e) { this.setData({ code: e.detail.value }); },
  onAdd() {
    const code = (this.data.code || '').trim();
    if (!/^([A-Za-z0-9]{4})-(\d{4})$/.test(code)) {
      this.setData({ msg: '好友码格式应为 XXXX-####' });
      return;
    }
    const that = this;
    // v4：真实好友查找（按好友码找云端用户，双向建立关系）。
    // 仅在「离线」时回退到本地演示好友；查无此人必须是明确失败，不糊弄。
    api.friendAdd(code).then((r) => {
      if (r && r.ok && r.friend) {
        data.addCloudFriend(r.friend);
        const app = getApp();
        if (app && app.flushSync) app.flushSync();
        this.setData({ msg: '已添加 ' + (r.friend.name || '新朋友') + '，去「随机串门」看看吧', showCode: false, code: '' });
        this.refreshFriends();
        return;
      }
      if (r && !r.ok && !r.offline) {
        // 云端明确说没有 → 诚实告知，不落假数据
        const m = r.code === 'SELF' ? '这是你自己的好友码' : '没有找到这个好友码，再核对一下';
        this.setData({ msg: m });
        return;
      }
      // 离线回退：本地演示好友（开发/断网可玩，云端恢复后不重复同步陌生人）
      const fid = 'u_new_' + Date.now();
      data.DB.friends.push({
        id: 'fr_' + Date.now(), userId: data.DB.user.id, friendUserId: fid,
        source: 'code', status: 'accepted', createdAt: Date.now(),
      });
      data.DB.friendProfiles[fid] = { name: '新朋友' + (data.DB.friends.length), owner: '一位苔友', series: '苔原系列' };
      data.commit();
      this.setData({ msg: '离线模式：已添加本地演示好友', showCode: false, code: '' });
      this.refreshFriends();
    });
  },
  onCancelCode() { this.setData({ showCode: false, code: '' }); },
});
