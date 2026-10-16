// 14 IP 手册（spec 文档 / FEATURES.specDocs 开启时由 s06 抽屉进入）
const data = require('../../../utils/data');

Page({
  data: {
    moods: [],
    no: [
      '不拟人：不做人脸、不做手指、不穿衣服（皮肤除外）',
      '不说话：没有台词气泡、没有字幕',
      '只有环境音：水声、风声、虫鸣',
      '不做惊悚、不做拟人化表情',
    ],
  },
  onLoad() {
    const moods = ['great', 'good', 'flat', 'low'].map((m) => ({
      m, seed: 'ip-' + m, label: data.moodLabel(m),
    }));
    this.setData({ moods });
  },
});
