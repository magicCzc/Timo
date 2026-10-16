// 10 事件一览（spec 文档 / FEATURES.specDocs 开启时由 s06 抽屉进入）
const data = require('../../../utils/data');

Page({
  data: {
    events: [
      { title: '共创生成中', sub: '进度条 + 预计剩余秒数 → 生成完成' },
      { title: '出门远行', sub: 'ETA 倒计时 → 到家' },
      { title: '睡眠', sub: '唤醒倒计时 → 醒来' },
      { title: '等待互动', sub: '限时倒计时 → 互动或超时' },
    ],
  },
});
