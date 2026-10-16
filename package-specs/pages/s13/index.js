// 13 系统规格（spec 文档 / FEATURES.specDocs 开启时由 s06 抽屉进入）
const data = require('../../../utils/data');

const STATES = [
  { st: 'ready', label: '正常' },
  { st: 'loading', label: '加载' },
  { st: 'offline', label: '离线' },
  { st: 'error', label: '生成失败' },
];

Page({
  data: {
    tokens: [
      // 与 app.wxss 的 page 变量逐字对齐（曾因纸底校准漂移出现 #F5EFE0 旧值）
      { name: 'paper-bg', val: '#F7F3E9' },
      { name: 'paper-card', val: '#FFFBF2' },
      { name: 'moss', val: '#6B7B4F' },
      { name: 'clay', val: '#C97B4A' },
      { name: 'ink', val: '#3B352B' },
      { name: 'tape', val: '#E2D6BC' },
    ],
    refresh: [
      { title: '桌面组件', sub: '系统时间线，每小时 1 帧 · 整点抖动 0~min' },
      { title: '锁屏实时活动', sub: '事件发生启动 / 结束收起 · 单次最长 12h' },
      { title: '灵动岛', sub: '跟随 Live Activity · 事件期间才占位' },
      { title: '推送通知', sub: '换地点 / 心情跨档 / 访客上门 / 48h 未打开 · 每日 ≤ 3' },
      { title: '降级', sub: '生成失败 / 无网络 · 复用上一帧' },
    ],
    states: STATES,
    feedState: '',
  },
  onLoad() { this.setData({ feedState: data.DB.runtime.feedState }); },
  setState(e) {
    const st = e.currentTarget.dataset.st;
    data.DB.runtime.feedState = st;
    data.commit();
    this.setData({ feedState: st });
  },
});
