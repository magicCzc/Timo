// 苔米 Timo · 分享能力（小程序版）
// 把「shareLink 开关 → 分享菜单」的语义集中在这里，
// 免得每个需要分享的页面各自写一遍 try/catch showShareMenu。
const config = require('./config');

/**
 * 功能描述：按 config.FEATURES.shareLink 开关，打开或收起右上角分享菜单
 *
 * 参数说明：
 * - menus: string[] [可选] 要开启的菜单项，默认 ['shareAppMessage']
 *          需要分享到朋友圈时传 ['shareAppMessage', 'shareTimeline']
 *
 * 返回说明：
 * - boolean：true = 分享已开启；false = 开关关闭（已隐藏分享菜单）
 *
 * 使用示例：
 * >>> // 页面 onLoad 里
 * >>> share.enable(['shareAppMessage', 'shareTimeline']);
 * >>> // 分享内容由页面自己的 onShareAppMessage / onShareTimeline 提供
 *
 * 异常情况：
 * - 基础库过低不支持 showShareMenu 或 shareTimeline：静默忽略，不影响主流程
 * - shareLink=false 时 hideShareMenu 失败：同样忽略（最差情况是菜单还在，但分享内容仍受页面控制）
 */
function enable(menus) {
  if (!config.FEATURES.shareLink) {
    try {
      if (wx.hideShareMenu) wx.hideShareMenu();
    } catch (e) { /* 忽略：不影响主流程 */ }
    return false;
  }
  try {
    if (wx.showShareMenu) {
      wx.showShareMenu({ withShareTicket: false, menus: menus || ['shareAppMessage'] });
    }
  } catch (e) { /* 老基础库：忽略 */ }
  return true;
}

/**
 * 功能描述：把本地临时图片/视频保存到系统相册（v0.3 · 3.1）
 *
 * 参数说明：
 * - filePath: string 本地临时文件路径（chooseMedia/camera 的 tempFilePath）
 * - onDenied: function [可选] 授权被拒时的回调（缺省弹 modal 引导去设置页）
 *
 * 返回说明：
 * - Promise<boolean>：true = 已存入相册；false = 失败/被拒/环境不支持
 *
 * 使用示例：
 * >>> share.saveToAlbum(this.data.shot).then((ok) => {
 * >>>   if (ok) this.setData({ savedShot: true });
 * >>> });
 *
 * 异常情况：
 * - 授权被拒：errMsg 含 auth/deny → 走 onDenied（引导去设置），不重复弹系统框
 * - 非授权失败（路径失效/磁盘满）：toast 提示重试
 * - 云 fileID：先 downloadFile 换临时路径再存（本函数只收本地路径，云路径由调用方换好）
 */
function saveToAlbum(filePath, onDenied) {
  return new Promise((resolve) => {
    if (typeof wx === 'undefined' || !wx.saveImageToPhotosAlbum) {
      resolve(false);          // Node/测试环境：静默
      return;
    }
    wx.saveImageToPhotosAlbum({
      filePath,
      success: () => {
        try { wx.showToast({ title: '已存进相册', icon: 'success' }); } catch (e) { /* 忽略 */ }
        resolve(true);
      },
      fail: (e) => {
        const msg = (e && e.errMsg) || '';
        if (msg.indexOf('auth') >= 0 || msg.indexOf('deny') >= 0) {
          // 授权被拒：引导去设置页（一次性 modal，不骚扰）
          const opener = () => { try { wx.openSetting(); } catch (e2) { /* 忽略 */ } };
          if (onDenied) onDenied(opener);
          else {
            try {
              wx.showModal({
                title: '需要相册权限',
                content: '请在设置里允许保存到相册',
                confirmText: '去设置',
                success: (r) => { if (r.confirm) opener(); },
              });
            } catch (e2) { /* 忽略 */ }
          }
        } else {
          try { wx.showToast({ title: '保存失败，再试一次', icon: 'none' }); } catch (e2) { /* 忽略 */ }
        }
        resolve(false);
      },
    });
  });
}

module.exports = { enable, saveToAlbum };
