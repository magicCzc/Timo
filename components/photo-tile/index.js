const art = require('../../utils/art');

Component({
  properties: {
    seed: { type: String, value: 'timo' },
    clip: { type: String, value: '' },
    mood: { type: String, value: 'good' },
    uri: { type: String, value: '' },
    caption: { type: String, value: '' },
    h: { type: Number, value: 200 },
    // live：有实况片段（clip）时播放 <video>，让记忆墙上的格子"活"起来；
    // 无 clip（用户自选照片等）自动回落静态 <image>。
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
        poster: d.video ? img : (live ? art.sceneVFor(d.clip) : img),
        videoOk: true,
      });
    },
    onVideoErr() { this.setData({ videoOk: false }); },
    onTap() { this.triggerEvent('tap'); },
  },
});
