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

module.exports = { enable };
