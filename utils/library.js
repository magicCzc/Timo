// 苔米 Timo · 内容数据（已迁移）
//
// 原先硬编码在这里的 5 条 clip（文案/地点/时段/心情）已整体迁移到：
//   - content.json        —— 资产入库表 + 内容表（单一数据源）
//   - utils/content.js    —— 本地种子加载 + CDN 解析 + 查询接口
//
// 本文件保留仅为向后兼容排片引擎（schedule.js）的 require('./library') 路径，
// 不再持有任何硬编码内容数据。加素材改 content.json，不要回改这里。
module.exports = require('./content');
