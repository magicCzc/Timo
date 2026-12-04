const art = require('../../utils/art');
const data = require('../../utils/data');
const story = require('../../utils/story');

function hhmm(t) {
  const d = new Date(t);
  const h = d.getHours();
  const m = d.getMinutes();
  return { hh: (h < 10 ? '0' : '') + h, mm: (m < 10 ? '0' : '') + m };
}

Page({
  data: {
    scene: '', base: '', glow: '', vignette: '',
    trip: false, tripReturn: '',
    whisper: '',
    items: [], hidden: 0,
    expanded: false,
  },
  onLoad() { this.refresh(); },
  refresh() {
    const list = data.liveFeed();
    const trip = data.activeTrip();
    const period = art.periodOf();
    // 季节进氛围：换季是光晕色相变了，不是加个「秋」标签
    const at = art.atmosFor(period, data.seasonOf());

    const items = this.data.expanded ? list : list.slice(0, 8);
    const hidden = list.length - items.length;

    const dispItems = items.map((f) => {
      const ts = hhmm(f.time);
      return {
        id: f.id,
        scene: art.sceneVFor(f.clip),
        caption: f.caption,
        place: f.place,
        moodLabel: data.moodLabel(f.mood),
        hh: ts.hh, mm: ts.mm,
        // 串门帧：这张画面里站着两只（圣经 §3.4）。不加"来访"角标、不给名字
        duo: !!f.visit,
      };
    });

    this.setData({
      scene: art.sceneBgFor(period), base: at.base, glow: at.glow, vignette: at.vignette,
      trip: !!trip,
      tripReturn: trip ? story.countdownTo(trip.returnAt) : '',
      whisper: trip ? '它出去了一会儿' : '它今天在自己世界里走了很远',
      items: dispItems, hidden,
    });
  },
  expand() { this.setData({ expanded: true }, () => this.refresh()); },
  navigateBack() { wx.navigateBack({ delta: 1 }); },
});
