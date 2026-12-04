const art = require('../../utils/art');

Component({
  properties: {
    seed: { type: String, value: 'timo' },
    clip: { type: String, value: '' },
    mood: { type: String, value: 'good' },
    uri: { type: String, value: '' },
    caption: { type: String, value: '' },
    h: { type: Number, value: 220 },
    w: { type: Number, value: 280 },
    tape: { type: Boolean, value: true },
    rotate: { type: Number, value: 0 },
    // live：有实况片段（clip）时用 <video> 替代静态照片，
    // 让"记忆盒里的记忆"真的会动 —— 收藏的那一帧本来就是会动的片段。
    // 没有 clip（例如用户自选照片）时自动回落静态 <image>，不假装。
    live: { type: Boolean, value: false },
    // video：显式视频源（共创合成的 fileID/临时路径），优先级高于 clip 内置片段
    video: { type: String, value: '' },
  },
  data: { img: '', vid: '', poster: '', videoOk: true },
  observers: { 'seed,clip,mood,uri,live,video': function () { this.compute(); } },
  lifetimes: { attached() { this.compute(); } },
  methods: {
    compute() {
      const d = this.data;
      let img = d.uri;
      if (!img) img = d.clip ? art.sceneVFor(d.clip) : art.sceneBgFor(art.variantFor(d.seed || 'timo', d.mood));
      const live = !!(d.live && (d.video || d.clip));
      this.setData({
        img,
        vid: live ? (d.video || art.sceneVideoFor(d.clip)) : '',
        poster: d.video ? img : (live ? art.sceneVFor(d.clip) : img),   // poster 与视频同源，避免首帧跳色
        videoOk: true,
      });
    },
    onVideoErr() { this.setData({ videoOk: false }); },
  },
});
