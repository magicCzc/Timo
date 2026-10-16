const art = require('../../utils/art');

Component({
  properties: {
    mood: { type: String, value: 'good' },
    size: { type: Number, value: 120 },
    rotate: { type: Number, value: 0 },
    // skin：皮肤名（如 '初雪'）。不传 = 原色，不画光晕（其它调用点不受影响）
    skin: { type: String, value: '' },
  },
  data: { src: '', tint: '' },
  observers: {
    mood: function (m) { this.setData({ src: art.characterFor(m) }); },
    skin: function (n) {
      // 皮肤在素材层没有各自的图，但可以用 SKIN_TINT 给角色打一层aura光晕，
      // 这样「装备皮肤」在页面上真的看得出变化 —— 之前 skinTint 是死代码，
      // 换皮肤视觉上完全没反应，用户以为功能坏了。
      this.setData({ tint: n ? art.skinTint(n) : '' });
    },
  },
  lifetimes: {
    attached() {
      this.setData({
        src: art.characterFor(this.data.mood),
        tint: this.data.skin ? art.skinTint(this.data.skin) : '',
      });
    },
  },
});
