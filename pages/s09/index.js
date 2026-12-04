// 09 串门 · 事件回放（纸页）
// v0.2 重写：串门不再是「好友互访」的产物，而是世界里随机发生的事件（圣经 §3.4）。
// 三条硬改动：
//   ① 来访者匿名 —— 不给名字、不给头像、不给主人、不给好友关系；
//   ② 苔友无从发起 —— 删掉原「去串门(s19)」按钮，用户不是剧情角色；
//   ③ 删掉聊天式气泡与「它想…」类回应文案（破红线 1：它不说话）。
const data = require('../../utils/data');
const model = require('../../utils/model');

// 每个瞬间按 (id,index) 哈希到 5 段 live 之一
const CLIPS = ['wake', 'drink', 'sun', 'leaf', 'sleep'];
function momentClip(id, i) { return CLIPS[(model.hashSeed(id) + i + 1) % CLIPS.length]; }

Page({
  data: {
    dayISO: '',
    title: '',
    relTxt: '',
    dayLabel: '',
    coverClip: '',
    moments: [],
    empty: false,
  },
  onLoad(options) {
    const day = options && options.dayISO;
    // 没指定日期 → 回放最近那一次串门（今天没有就看前几天）
    const v = day ? data.visitOfDay(day) : data.latestVisit();
    if (!v) {
      this.setData({ empty: true });
      return;
    }
    const d = new Date(v.at);
    this.setData({
      dayISO: v.dayISO,
      title: v.title,
      relTxt: model.relTime(v.at),
      dayLabel: (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 ' + model.clockTime(v.at),
      coverClip: momentClip(v.id, 0),
      moments: (v.captions || []).map((c, i) => ({
        caption: c,
        clip: momentClip(v.id, i + 1),
        timeLabel: i === 0 ? model.clockTime(v.at) : '',
      })),
    });
  },
});
