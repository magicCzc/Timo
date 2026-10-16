const art = require('../../utils/art');
const data = require('../../utils/data');
const model = require('../../utils/model');
const story = require('../../utils/story');
const share = require('../../utils/share');

function greetFor(p) { return p === 'dawn' ? '早安' : p === 'day' ? '日安' : p === 'dusk' ? '傍晚好' : '夜深了'; }
const CTA = { wake: '一起伸个懒腰', drink: '来喝口水', sun: '一起晒会儿太阳', leaf: '去捡一片大叶子', sleep: '陪它眯一会儿' };
function inviteCta(clip) { return CTA[clip] || '看看它在做什么'; }

// 大标题用「场景主题」，字幕第一条才是事件本身（sowii 结构：主题 + 时间轴事件，
// 避免标题与首条字幕重复同一句文案）
const THEMES = {
  wake: '天刚亮的苔原', drink: '溪水边', sun: '晒太阳的老地方',
  leaf: '落叶堆深处', sleep: '晚安时刻',
};
function themeFor(clip) { return THEMES[clip] || '它的小苔原'; }

// 时间轴字幕的「更早一刻」兜底文案：帧不够 3 条时用场景氛围补齐，保证字幕轨道永远 3 行（sowii LIVE 硬机制）
const AMBIENCE = {
  wake:  ['它刚睁开眼，还在发呆', '叶尖的露水晃了一下'],
  drink: ['它捧起一小汪水', '水面映出它的脸'],
  sun:   ['它往光里挪了挪', '背晒得暖洋洋的'],
  leaf:  ['它在数地上的叶子', '一片、两片…'],
  sleep: ['它的呼吸慢了下来', '周围安静了'],
  away:  ['它在门口望了望', '风把门关上了'],
};
function ambienceFor(clip, n) {
  const arr = AMBIENCE[clip] || AMBIENCE.away;
  return arr[n % arr.length];
}

// 为第 i 帧构造 3 条带时间戳的滚动字幕：本条 + 更早两条（真实帧优先，不足用氛围文案补）
// sowii 的在场感 = 三条时间戳字幕叠在画面上，最新一条高亮、越旧越淡。
// 「更早两条」按 time 取，不依赖数组顺序——出门态 pastFeed 是倒序，list[i-1] 并非更早。
function buildSubs(list, i) {
  const cur = list[i];
  if (!cur) return [];
  const subs = [{ t: model.clockTime(cur.time), txt: cur.caption, fresh: true }];
  const older = list.filter((x) => x.time < cur.time).sort((a, b) => b.time - a.time).slice(0, 2);
  for (let k = 0; k < 2; k++) {
    const p = older[k];
    if (p) subs.push({ t: model.clockTime(p.time), txt: p.caption });
    else subs.push({ t: '', txt: ambienceFor(cur.clip, k) });
  }
  return subs;
}

Page({
  data: {
    slides: [], listLen: 0, trip: false, tripReturn: '', base: '', glow: '', vignette: '',
    idx: 0, bondDays: 0, feedState: '', awayScene: '', greet: '', todayTxt: '', topPad: 80, rightPad: 100, videoOk: true, liveOn: false,
  },
  onLoad() { this.applyInsets(); this.enableShare(); this.refresh(); },
  onReady() {
    // swiper 里的 video 在部分真机上 autoplay 不自动起（尤其 Android 首次渲染）：
    // 页面 ready 后主动 play 一次，仍不亮就等用户点按画面（touchPlay 走用户手势，必能起）
    setTimeout(() => this.playCurrent(), 200);
  },
  applyInsets() {
    // 自定义导航：避开状态栏/胶囊，并给底部 tabBar 留白。
    // 胶囊矩形须校验：DevTools 模拟器常返回失真的 m.left（偏小），直接算 rightPad
    // 会把顶栏元素越推越左。胶囊 ~87px 宽 + 右缘 ~7px，m.left 不该 < windowWidth-120。
    try {
      const sys = (wx.getWindowInfo ? wx.getWindowInfo() : (wx.getSystemInfoSync ? wx.getSystemInfoSync() : {})) || {};
      const m = (wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null);
      const W = sys.windowWidth || 375;
      const statusH = sys.statusBarHeight || 20;
      let topPad = statusH + 10;
      let rightPad = 96;   // 经验兜底：胶囊 87 + 右缘 7 + 呼吸 2
      if (m && m.left && m.left >= W - 120 && m.left <= W - 50 && m.bottom > statusH && m.bottom < statusH + 80) {
        rightPad = (W - m.left) + 8;
        topPad = m.bottom + 8;
      }
      this.setData({ topPad, rightPad });
    } catch (e) { this.setData({ topPad: 80, rightPad: 96 }); }
  },
  onShow() {
    this.refresh();
    // 重入时让当前帧的 video 真正播起来（autoplay 在 swiper 切回时会停）
    setTimeout(() => this.playCurrent(), 60);
    if (this.getTabBar()) this.getTabBar().setData({ selected: 0, tone: 'dark' });
  },

  /**
   * 功能描述：构造生活流 slides（正常态=今天 live；出门态=过去两天的回忆）
   *
   * 关键点：
   * - 出门态不再走"单独一张海报"分支，而是和正常态用同一套 swiper 翻页
   *   （data.pastFeed() 已经会返回过去 2 天的可见帧，按时间倒序）
   * - 每帧 scene / video 各自独立，video 全屏绝对定位即可自适应
   * - 出门态时底部 today 改成"X 小时后回来"
   */
  refresh() {
    const c = data.activeCharacter();
    const trip = data.activeTrip();
    const list = trip ? data.pastFeed() : data.liveFeed();
    const today = data.todayView();
    const mood = data.currentMood();
    const period = art.periodOf();
    const at = art.atmosFor(period);
    const slides = list.map((it, i) => ({
      item: {
        id: it.id, clip: it.clip,
        scene: art.sceneVFor(it.clip),         // 静态海报（video 的 poster / 兜底）
        video: art.sceneVideoFor(it.clip),     // live 视频（仅当前帧挂载）
        timeLabel: model.clockTime(it.time), place: it.place,
        moodLabel: data.moodLabel(it.mood), caption: it.caption,
        theme: themeFor(it.clip),
        cta: inviteCta(it.clip), kept: data.isKept(it.id),
        // 收藏时要落库的原始值：模板只负责显示，真实 time/mood 必须透传，
        // 否则记忆盒会按 time=0 归到 1970-01-01 且排序错位。
        time: it.time, mood: it.mood,
        // LIVE 时间轴字幕：本条高亮 + 更早两条渐淡（帧不够时用氛围文案补齐 3 条）
        subs: buildSubs(list, i),
      },
    }));
    let todayTxt;
    if (trip) todayTxt = '苔米出门了 · ' + story.countdownTo(trip.returnAt) + '回来';
    else if (today.next) todayTxt = '今天还会来 ' + today.remaining + ' 帧 · 下一段 ' + model.countdown(Math.round((today.next.time - Date.now()) / 60000));
    else todayTxt = '今天 ' + today.total + ' 帧都来过了，明天再看';
    this.setData({
      slides, listLen: list.length, trip: !!trip,
      tripReturn: trip ? story.countdownTo(trip.returnAt) : '',
      base: at.base, glow: at.glow, vignette: at.vignette, bondDays: c.bondDays,
      feedState: data.DB.runtime.feedState, awayScene: art.sceneVFor('away'),
      greet: trip ? '它今天出门了' : greetFor(period),
      todayTxt, videoOk: true, liveOn: false,   // 重置视频状态（liveOn 由 bindplay 点亮，不预设）
    });
  },

  /**
   * 功能描述：swiper 翻页事件 + 视频播放控制
   *
   * 关键点：
   * - 切到新帧时，主动调用旧 idx 的 pause() 和新 idx 的 play()，
   *   保证同时只有一条 video 在跑。
   * - autoplay 在新挂载时通常会自动起，但 swiper 翻页不会自动触发，
   *   所以这里用 VideoContext 显式 play。
   */
  onChange(e) {
    const newIdx = e.detail.current;
    const oldIdx = this.data.idx;
    if (oldIdx !== newIdx) {
      try { wx.createVideoContext('vid-' + oldIdx, this).pause(); } catch (e) {}
    }
    this.setData({ idx: newIdx, liveOn: false }, () => this.playCurrent());
  },
  playCurrent() {
    if (!this.data.videoOk) return;
    try { wx.createVideoContext('vid-' + this.data.idx, this).play(); } catch (e) {}
  },
  // 只有视频真正开始播，LIVE 徽章才亮 —— 真机上 autoplay 可能被系统拦截
  // （静音开关/省流模式/首次安装未授权），这时画面停在海报帧，徽章不能再装 live
  onVideoPlay() { this.setData({ liveOn: true }); },
  onVideoErr() { this.setData({ videoOk: false, liveOn: false }); },
  // 点按画面起播：真机拦 autoplay 时的用户手势兜底（LIVE 徽章此时还灭着，点了就亮）
  touchPlay() { this.playCurrent(); },

  keep(e) {
    const i = e.currentTarget.dataset.i;
    const s = this.data.slides[i];
    if (!s) return;
    const it = s.item;
    // 必须用这一帧真实的 time / mood，否则记忆盒会把收藏项归到 1970-01-01 并排到最后
    data.toggleKeep({
      id: it.id, time: it.time, caption: it.caption,
      place: it.place, mood: it.mood, clip: it.clip,
    });
    this.refresh();
  },
  goClip(e) {
    const i = e.currentTarget.dataset.i;
    const clip = this.data.slides[i].item.clip;
    wx.navigateTo({ url: '/pages/s21/index?clip=' + clip });
  },
  goTimeline() { wx.navigateTo({ url: '/pages/s02/index' }); },
  goBell() { wx.navigateTo({ url: '/pages/s08/index' }); },

  /* ---------------- 分享 ---------------- */
  // 今天这一帧是最值得分享的内容：它是这只数字生命"此刻"的样子。
  enableShare() { share.enable(['shareAppMessage', 'shareTimeline']); },
  // 取当前正在看的那一帧（swiper 用 idx 记录），兜底给一句产品话术
  shareCur() {
    const cur = this.data.slides[this.data.idx];
    return (cur && cur.item) || null;
  },
  onShareAppMessage() {
    const it = this.shareCur();
    return {
      title: it ? ('苔米今天：' + it.caption) : '苔米 Timo · 一只在苔原上过日子的数字生命',
      // 收分享的人没有我这只苔米，所以落到「相遇」介绍页，走完整的第一印象
      path: '/pages/s00/index',
      imageUrl: it ? it.scene : undefined,   // 用这一帧的场景海报做分享图
    };
  },
  onShareTimeline() {
    const it = this.shareCur();
    return {
      title: it ? ('苔米今天：' + it.caption) : '苔米 Timo',
      imageUrl: it ? it.scene : undefined,
    };
  },
});
