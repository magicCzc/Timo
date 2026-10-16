Component({
  properties: {
    icon: { type: String, value: 'leaf' },
    title: { type: String, value: '' },
    sub: { type: String, value: '' },
  },
  methods: { onTap() { this.triggerEvent('tap'); } },
});
