// 22 短途档案（纸页）
// v0.2 重写：旧版是「故事卡开启器」——苔友点一下，它第二天出发、一两天后回来。
// 三处都不合规：① 用户能指挥它出门（圣经 §0.3）；② 一去一两天，整天的生活流是空的；
// ③ 「收下纪念品」把纪念品变成了可领取的奖励。
// 新版：出门由排片引擎按 seed 随机（20–90 分钟，§3.3），本页只做档案册 ——
// 记录它去过的那些地方、什么时候去的、带回了什么。没有任何可点的"让它做什么"。
const data = require('../../utils/data');
const story = require('../../utils/story');
const art = require('../../utils/art');

function dayLabel(ts) {
  const d = new Date(ts);
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
}
function clockLabel(ts) {
  const d = new Date(ts);
  const m = d.getMinutes();
  return d.getHours() + ':' + (m < 10 ? '0' + m : m);
}

Page({
  data: {
    away: null,
    archive: [],
    got: [],
    empties: [],
    awayCount: 0,
  },
  onShow() { this.refresh(); },
  refresh() {
    const away = data.awayNow();
    let awayView = null;
    if (away) {
      awayView = {
        name: away.storyName,
        coverSeed: story.storyOf(away.storyId).coverSeed,
        clip: art.clipCoverFor(away.storyId),
        returnText: story.countdownTo(away.endAt),
        minutes: away.minutes,
        window: clockLabel(away.startAt) + '–' + clockLabel(away.endAt),
      };
    }

    // 档案：已经回来过的那些短途（倒序）
    const archive = data.awayTrips().map((t) => ({
      id: t.id,
      name: story.storyOf(t.storyId).name,
      coverSeed: story.storyOf(t.storyId).coverSeed,
      clip: art.clipCoverFor(t.storyId),
      day: dayLabel(t.startedAt),
      window: clockLabel(t.startedAt) + '–' + clockLabel(t.returnAt),
      minutes: Math.round((t.returnAt - t.startedAt) / 60000),
      souvenir: t.souvenir || '',
    }));

    const got = data.souvenirs().map((g) => ({ name: g.name, date: dayLabel(g.at) }));
    const empties = [];
    for (let i = 0; i < Math.max(0, 6 - got.length); i++) empties.push({ i });

    this.setData({
      away: awayView,
      archive,
      got,
      empties,
      awayCount: archive.length,
    });
  },
});
