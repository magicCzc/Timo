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
  },
  data: { img: '', vid: '', poster: '', videoOk: true },
  observers: { 'seed,clip,mood,uri,live': function () { this.compute(); } },
  lifetimes: { attached() { this.compute(); } },
  methods: {
    compute() {
      const d = this.data;
      let img = d.uri;
      if (!img) img = d.clip ? art.sceneVFor(d.clip) : art.sceneBgFor(art.variantFor(d.seed || 'timo', d.mood));
      const live = !!(d.live && d.clip);
      this.setData({
        img,
        vid: live ? art.sceneVideoFor(d.clip) : '',
        poster: live ? art.sceneVFor(d.clip) : img,
        videoOk: true,
      });
    },
    onVideoErr() { this.setData({ videoOk: false }); },
    onTap() { this.triggerEvent('tap'); },
  },
});
