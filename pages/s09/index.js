// 09 好友来访（纸页）
const data = require('../../utils/data');
const model = require('../../utils/model');

// 好友封面按 visit.id 哈希到 5 段 live 之一；每张 moment 按 (id,index) 各自分配
const CLIPS = ['wake', 'drink', 'sun', 'leaf', 'sleep'];
function coverClip(id) { return CLIPS[model.hashSeed(id) % CLIPS.length]; }
function momentClip(id, i) { return CLIPS[(model.hashSeed(id) + i + 1) % CLIPS.length]; }

// 苔米对访客每个瞬间的回应（聊天式记录流的右侧气泡文案）
const REPLIES = [
  '它盯着看了好久',
  '它把这个瞬间收进了自己的小盒子',
  '它想回送一片最绿的叶子',
  '它在门口又多站了一会儿',
  '它把这一幕讲给了风听',
];

Page({
  data: {
    visitId: '',
    caption: '',
    relTxt: '',
    ownerName: '',
    visitorName: '',
    visitorAva: '',
    coverClip: '',
    moments: [],
  },
  onLoad(options) {
    const id = options && options.visitId;
    const list = data.DB.visits || [];
    const v = list.find((x) => x.id === id) || list[0];
    // 没有任何来访记录（例如存档被清空后从历史分享链接直接进本页）：
    // 直接退回上一页，避免下方 v.id 读取 undefined 崩溃
    if (!v) {
      wx.navigateBack({ delta: 1 });
      return;
    }
    this.setData({
      visitId: v.id,
      caption: v.visitorName + ' 来过',
      relTxt: model.relTime(v.at),
      ownerName: v.ownerName,
      visitorName: v.visitorName,
      visitorAva: (v.visitorName || '?').slice(0, 1),
      coverClip: coverClip(v.id),
      // 聊天式记录流：访客左（分享瞬间）→ 苔米右（手写回应），一左一右交替
      moments: v.moments.map((m, i) => ({
        caption: m.caption,
        clip: momentClip(v.id, i),
        timeLabel: m.time ? model.clockTime(m.time) : '',
        reply: REPLIES[i % REPLIES.length],
      })),
    });
  },
  goVisit() { wx.navigateTo({ url: '/pages/s19/index' }); },
});
