Component({
  properties: {
    title: { type: String, value: '' },
    icon: { type: String, value: '' },
    tone: { type: String, value: 'default' },
    block: { type: Boolean, value: false },
    disabled: { type: Boolean, value: false },
  },
  data: { iconColor: '#ffffff' },
  observers: {
    tone: function (t) { this.setData({ iconColor: t === 'paper' ? '#3B352B' : '#ffffff' }); },
  },
  lifetimes: {
    attached() { this.setData({ iconColor: this.data.tone === 'paper' ? '#3B352B' : '#ffffff' }); },
  },
  methods: { onTap() { if (!this.data.disabled) this.triggerEvent('tap'); } },
});
