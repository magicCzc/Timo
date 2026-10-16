const art = require('../../utils/art');
const data = require('../../utils/data');
const story = require('../../utils/story');

Page({
  data: {
    scene: '', base: '', glow: '', vignette: '',
    trip: false, tripReturn: '',
    whisper: '',
    pills: [], items: [], hidden: 0,
    place: '', expanded: false,
  },
  onLoad() { this.refresh(); },
  refresh() {
    const list = data.liveFeed();
    const trip = data.activeTrip();
    const period = art.periodOf();
    const at = art.atmosFor(period);

    const places = [];
    list.forEach((f) => { if (!places.includes(f.place)) places.push(f.place); });
    const place = this.data.place;
    const filtered = place ? list.filter((f) => f.place === place) : list;
    const items = this.data.expanded ? filtered : filtered.slice(0, 8);
    const hidden = filtered.length - items.length;

    const dispItems = items.map((f) => ({
      id: f.id,
      scene: art.sceneVFor(f.clip),
      caption: f.caption,
      place: f.place,
      moodLabel: data.moodLabel(f.mood),
    }));

    const pills = [{ key: 'all', p: '', on: !place, label: '全部' }].concat(
      places.map((p, i) => ({ key: 'pl' + i, p: p, on: place === p, label: p }))
    );

    this.setData({
      scene: art.sceneBgFor(period), base: at.base, glow: at.glow, vignette: at.vignette,
      trip: !!trip,
      tripReturn: trip ? story.countdownTo(trip.returnAt) : '',
      whisper: trip ? '它出门去经历自己的故事了' : '它今天在自己世界里走了很远',
      pills, items: dispItems, hidden,
    });
  },
  selectPlace(e) {
    this.setData({ place: e.currentTarget.dataset.p }, () => this.refresh());
  },
  expand() { this.setData({ expanded: true }, () => this.refresh()); },
  navigateBack() { wx.navigateBack({ delta: 1 }); },
});
