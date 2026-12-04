const art = require('../../utils/art');
const data = require('../../utils/data');
const model = require('../../utils/model');
const schedule = require('../../utils/schedule');
const story = require('../../utils/story');
const share = require('../../utils/share');
const insets = require('../../utils/insets');
const log = require('../../utils/log');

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

// LIVE 时间轴字幕：固定 4 条、全部真实帧（sowii 规则：15 分钟 1 条、最新红色、历史灰色）。
// list 为倒序帧流，i = 当前窗头帧在其中的位置；本条(i) + 更早 3 条(i+1..i+3)。
// 帧由排片引擎按 15 分钟整刻生成，时间戳天然对齐 :00/:15/:30/:45，
// 不足 4 条（如一天开头的窗）就只显示真实条数——像 sowii 那样第 4 条淡出。
function buildSubs(list, i) {
  const subs = [];
  for (let k = 0; k < 4; k++) {
    const f = list[i + k];
    if (!f) break;
    subs.push({ t: model.clockTime(f.time), txt: f.caption, fresh: k === 0 });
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
  // 顶栏避让统一走 utils/insets.js（胶囊失真校验 + 经验兜底只保留一份）
  applyInsets() { insets.apply(this); },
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
    // v0.2：短途只有 20–90 分钟，今天仍有 55 条以上的帧，
    // 所以不再像旧版那样"出门就整页切到过去两天" —— 今天永远是今天。
    const trip = data.activeTrip();        // 只用于顶部那句"这会儿不在家"
    // 帧流（倒序，字幕轨道的数据源）→ 视频窗（2 小时一帧，首页 swiper 翻页单位）
    const frames = data.liveFeed();
    const wins = data.liveWindows();
    log.dbg('[s01-dbg] frames len=', frames.length, 'windows len=', wins.length,
      'head clip=', wins[0] && wins[0].frames.length && wins[0].frames[wins[0].frames.length - 1].clip);
    const today = data.todayView();
    const period = art.periodOf();
    // 季节进氛围：换季是光晕色相变了，不是加个「秋」标签
    const at = art.atmosFor(period, data.seasonOf());
    const slides = wins.map((w) => {
      const head = w.frames[w.frames.length - 1]; // 窗内最新一帧
      const headIdx = frames.indexOf(head);
      return {
        item: {
          id: head.id, clip: head.clip,
          scene: art.sceneVFor(head.clip),         // 静态海报（video 的 poster / 兜底）
          video: art.sceneVideoFor(head.clip),     // live 视频（仅当前帧挂载）
          timeLabel: model.clockTime(head.time),
          place: head.place,
          moodLabel: data.moodLabel(head.mood), caption: head.caption,
          theme: themeFor(head.clip),
          cta: inviteCta(head.clip), kept: data.isKept(head.id),
          // 串门帧：画面里要多一个身影。不是"通知你来客人了"，
          // 是你翻到这一屏时苔原上就是有两只 —— 画面自己把事说了（圣经 §3.4）。
          // 纪念帧它自己就是一帧生活流，不额外加标签，避免做成"特殊卡"破坏连载感。
          duo: !!head.visit,
          // 收藏时要落库的原始值：模板只负责显示，真实 time/mood 必须透传，
          // 否则记忆盒会按 time=0 归到 1970-01-01 且排序错位。
          time: head.time, mood: head.mood,
          // LIVE 时间轴字幕：本条(红) + 更早 3 条(灰)，全部真实帧
          subs: buildSubs(frames, headIdx < 0 ? 0 : headIdx),
        },
      };
    });
    let todayTxt;
    if (trip) todayTxt = '它出去了 · ' + story.countdownTo(trip.returnAt) + '回来';
    else if (today.nextWindowAt) todayTxt = '今天还会来 ' + today.windowsLeft + ' 段 · 下一段 ' + model.countdown(Math.round((today.nextWindowAt - Date.now()) / 60000));
    else if (today.visible.length) todayTxt = '最后一段正在播 · ' + model.clockTime(schedule.startOfDay(model.dayISO(Date.now())) + schedule.DAY_END * 60000) + ' 后苔米睡觉';
    else todayTxt = '今天 ' + today.windowsTotal + ' 段都来过了，明天再看';
    this.setData({
      slides, listLen: wins.length, trip: !!trip,
      tripReturn: trip ? story.countdownTo(trip.returnAt) : '',
      base: at.base, glow: at.glow, vignette: at.vignette, bondDays: c.bondDays,
      feedState: data.DB.runtime.feedState, awayScene: art.sceneVFor('away'),
      greet: trip ? '它出去了一会儿' : greetFor(period),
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
    try {
      log.dbg('[s01-dbg] playCurrent idx=', this.data.idx, 'videoOk=', this.data.videoOk);
      wx.createVideoContext('vid-' + this.data.idx, this).play();
    } catch (e) { log.dbg('[s01-dbg] playCurrent throw', e); }
  },
  // 只有视频真正开始播，LIVE 徽章才亮 —— 真机上 autoplay 可能被系统拦截
  // （静音开关/省流模式/首次安装未授权），这时画面停在海报帧，徽章不能再装 live
  onVideoPlay() { log.dbg('[s01-dbg] onVideoPlay ✓'); this.setData({ liveOn: true }); },
  onVideoErr(e) { log.dbg('[s01-dbg] onVideoErr', JSON.stringify(e && e.detail)); this.setData({ videoOk: false, liveOn: false }); },
  // 点按画面起播：真机拦 autoplay 时的用户手势兜底（LIVE 徽章此时还灭着，点了就亮）
  touchPlay() { log.dbg('[s01-dbg] touchPlay idx=', this.data.idx); this.playCurrent(); },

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
