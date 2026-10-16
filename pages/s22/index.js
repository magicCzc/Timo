const data = require('../../utils/data');
const story = require('../../utils/story');
const art = require('../../utils/art');

Page({
  data: {
    trip: null,
    waiting: [],
    stories: [],
    got: [],
    empties: [],
  },
  onShow() { this.refresh(); },
  refresh() {
    const trip = data.activeTrip();
    let tripView = null;
    if (trip) {
      const st = story.storyOf(trip.storyId);
      tripView = {
        name: st.name,
        coverSeed: st.coverSeed,
        clip: art.clipCoverFor(trip.storyId),
        returnText: story.countdownTo(trip.returnAt),
        depart: story.departLine(trip.id),
      };
    }
    const waiting = data.trips()
      .filter((t) => t.state === 'back' && !t.claimed)
      .map((t) => ({ id: t.id, souvenir: t.souvenir, returnText: story.returnLine(t.id) }));

    const stories = story.STORIES.map((st) => ({
      id: st.id, name: st.name, subtitle: st.subtitle,
      coverSeed: st.coverSeed, clip: art.clipCoverFor(st.id),
      days: st.days, disabled: !!trip,
    }));

    const got = data.souvenirs().map((g) => {
      const d = new Date(g.at);
      return { name: g.name, date: (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日' };
    });
    const empties = [];
    for (let i = 0; i < Math.max(0, 6 - got.length); i++) empties.push({ i });

    this.setData({ trip: tripView, waiting, stories, got, empties });
  },
  onStart(e) {
    const id = e.currentTarget.dataset.id;
    data.startTrip(id);
    this.refresh();
  },
  onClaim(e) {
    const id = e.currentTarget.dataset.id;
    data.claimSouvenir(id);
    this.refresh();
  },
});
