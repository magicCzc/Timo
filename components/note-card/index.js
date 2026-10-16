const model = require('../../utils/model');

Component({
  properties: {
    text: { type: String, value: '' },
    at: { type: Number, value: 0 },
    pinned: { type: Boolean, value: false },
  },
  data: { atLabel: '' },
  observers: { at: function (v) { this.setData({ atLabel: v ? model.clockTime(v) : '' }); } },
  lifetimes: {
    attached() { this.setData({ atLabel: this.data.at ? model.clockTime(this.data.at) : '' }); },
  },
});
