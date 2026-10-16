Component({
  data: {
    selected: 0,
    tone: 'dark',
    items: [
      { idx: 0, label: '今天', page: '/pages/s01/index' },
      { idx: 1, label: '共创', page: '/pages/s03/index' },
      { idx: 2, label: '记忆盒', page: '/pages/s04/index' },
      { idx: 3, label: '我的', page: '/pages/s06/index' },
    ],
  },
  methods: {
    switchTab(e) {
      const i = e.currentTarget.dataset.i;
      wx.switchTab({ url: this.data.items[i].page });
    },
  },
});
