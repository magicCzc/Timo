const data = require('./utils/data');
const api = require('./utils/api');
const config = require('./utils/config');
const content = require('./utils/content');
const cloudFeed = require('./utils/cloudFeed');

// 纸条回复模板：按 clip 选一句"它在做什么 + 顺便回你"。
// 文本与 story.js / library.js 同源，也与云端 noteReply 云函数的文案表一致 ——
// 云端在线时回信由服务端生成（可平滑替换为模型），这里是在线/离线都被保证的本地回退。
const NOTE_REPLY = {
  wake:  '它揉着眼睛打了个哈欠，说"听见啦"',
  drink: '它抬起头甩了甩水珠，对你点了点头',
  sun:   '它翻了个身，腾出一小块阳光给你',
  leaf:  '它把刚捡的叶子举了举，像在说"我也在想你"',
  sleep: '它半睁了一下眼睛，又闭上轻轻回了声',
};
function replyOf(noteId, clip) {
  return NOTE_REPLY[clip] || '它听到了，正在回你的路上';
}

// 前台驻留时的心跳间隔。App 一直挂在前台时，也要让「到点的出门 / 待回的纸条」自己发生，
// 而不是必须切后台再回来。settle 很便宜（无待办时会短路），60s 足够让用户感到"它一直在"。
const SETTLE_TICK_MS = 60 * 1000;
// 每 5 个心跳（约 5 分钟）尝试一次上云：本地写操作只标记 dirty，不阻塞在网络上。
const SYNC_EVERY_TICKS = 5;

App({
  globalData: {
    // 上次结算时刻：给非强制调用做去抖用
    lastSettleAt: 0,
    // 前台心跳定时器句柄（onHide 必须清掉，否则后台空转）
    settleTimer: null,
    // 心跳计数：用于上云节流
    tickCount: 0,
    // 启动握手（登录 + 拉云存档）是否已完成：未完成时 settle 的推送/上云都跳过
    bootSynced: false,
  },
  onLaunch() {
    // v4：云环境初始化（wx.cloud.init）必须发生在任何云 API 调用之前 ——
    // content.load / cloudFeed.warm / api.call 全部经由 api.ready() 的初始化闸门。
    api.ready();
    // v2：优先还原本地存档，首次启动则用种子数据并落盘
    data.initData();
    // v4：圆体标题字接线。微信禁用本地 @font-face，必须走网络字体；
    // config.ASSETS.fontUrl 留空时静默跳过（回退系统字体栈，不报错）。
    this.loadDisplayFont();
    // v5：内容清单（资产入库表）云端拉取 + 本地缓存。失败/未配云 → 静默回落本地 seed。
    // 加素材只需重部署 cloudfunctions/content，无需小程序发版。
    content.load();
    // v0.3（2.2）：当日 61 条字幕预热（dailyFeed 云函数）。拉到就注入排片引擎，
    // 没拉到本地排片照常 —— fire-and-forget，绝不阻塞启动。
    cloudFeed.warm();
    // 冷启动也跑一次 —— 补上「上次离开期间」到点的回家 / 回信（本地路径，不依赖网络）
    this.settle();
    // v4：登录握手 + 云存档下拉。异步不阻塞首屏；失败就继续当本地单机用。
    this.bootstrapCloud();
  },
  onShow() {
    // 切回前台：立刻补结算（例如出门的苔米在你不在时已经回来了）
    this.settle();
    this.armHeartbeat();
  },
  onHide() { this.disarmHeartbeat(); this.flushSync(); },
  onError() { this.disarmHeartbeat(); },

  /* ---------------- v4：云端握手 ---------------- */

  /**
   * 功能描述：加载圆体标题字（网络字体，一次性）
   *
   * 参数说明：无
   *
   * NOTE：微信小程序禁用本地 ttf 的 @font-face（do-not-use-local-path），
   * 唯一合法通道是 wx.loadFontFace(网络URL)。字体文件托管在 CDN，
   * 地址填 config.ASSETS.fontUrl；留空 = 保持系统字体栈回退（ DESIGN-SOWII 的既有取舍）。
   * 同名 family 必须与 app.wxss 的 --font-display 首位一致（"ZCOOL KuaiLe"）。
   */
  loadDisplayFont() {
    const url = config.ASSETS.fontUrl;
    if (!url || typeof wx === 'undefined' || !wx.loadFontFace) return;
    try {
      wx.loadFontFace({
        family: 'ZCOOL KuaiLe',
        source: 'url("' + url + '")',
        success: () => {},
        fail: () => {},   // 字体加载失败不该影响任何功能，静默回退
      });
    } catch (e) { /* 低版本基础库无此 API：忽略 */ }
  },

  /**
   * 功能描述：启动时登录并同步云端存档（认领身份 + 换机恢复）
   *
   * 参数说明：无
   *
   * 返回说明：无（异步）
   *
   * NOTE：
   * - 登录失败/未配置 cloud → 保持本地单机模式，所有功能照常（api 一律回退）。
   * - 本地无存档但云端有（换机/重装）→ 采用云存档后再落盘。
   * - 认领过的老用户 DB.user.activated=true 但本地是种子身份时，
   *   applyServerUser 会把 user.id 换成 openid，之后云端存档才认得出是谁。
   */
  bootstrapCloud() {
    api.login(data.DB.user.nickname).then((r) => {
      if (!r || !r.ok) { this.globalData.bootSynced = true; return; }
      data.applyServerUser(r.user);
      data.commit();               // 身份变了必须落一次账：否则首启种子没有 pendingSync，永远推不上云
      if (data.wasRestored()) { this.globalData.bootSynced = true; this.flushSync(); return; }
      // 本地没有存档：看看云端有没有（新设备第一次打开）
      return api.syncLoad().then((lr) => {
        if (lr && lr.ok && lr.db) {
          if (data.adoptCloudSave(lr.db)) data.commit();
        } else {
          data.commit();   // 云端也没有：把当前（种子/本地）身份推上去占位
        }
        data.mergeCoFragments(lr && lr.coFragments);   // 兜底补回本地缺失的共创成品
        this.globalData.bootSynced = true;
        this.flushSync();
      });
    }).catch(() => { this.globalData.bootSynced = true; });
  },

  /** 立刻尝试一次上云（onHide / 认领完成等关键点调用） */
  flushSync() {
    if (!config.FEATURES.cloud) return;
    data.syncNow().catch(() => {});
  },

  /* ---------------- 时间事件结算 ---------------- */

  /**
   * 功能描述：结算所有「按时间到期」的事件，并（可选）通知当前页面刷新
   *
   * 参数说明：
   * - force: boolean 是否强制结算并通知页面。定时器心跳传 true；
   *          前后台切换传 undefined（走 1s 去抖，且不主动通知页面）
   *
   * 返回说明：number 本次真正发生变化的条目数（回家数 + 回信数）。0 表示什么都没发生。
   *
   * 重要说明（NOTE）：
   * - 这里绝不放进 data.commit()：commit 由页面自身操作触发，
   *   若 commit 里反过来通知页面 refresh，会形成 refresh→commit→通知 的死循环。
   * - 回信双路径（v4）：先试云端 noteReply（服务端生成），离线时用本地同源文案，
   *   两条路产出同结构的互动记录，用户侧无感知。
   */
  settle(force) {
    const now = Date.now();
    if (!force && now - this.globalData.lastSettleAt < 1000) return 0;
    this.globalData.lastSettleAt = now;

    // v0.2：纸条回信链路随 s20 一并冻结（圣经 §8.2）—— 它不回信，也没有"往来"这回事。
    // settleNotesCloud 保留不调用，等将来有合规形态再启用。
    const back = data.settleTrips();          // 到点的短途 → 标记已回来
    const changed = back ? back.length : 0;
    if (changed && force) this.notifyCurrentPage();
    // 事件推送 + 上云：只在启动握手之后做，避免冷启动瞬间连发
    if (changed && this.globalData.bootSynced) {
      this.pushEvents(back, 0);
      this.flushSync();
    }
    return changed;
  },

  /**
   * 功能描述：结算纸条回信（云端优先，本地回退）
   *
   * 参数说明：无
   *
   * 返回说明：Promise<number> 本次回信条数
   */
  settleNotesCloud() {
    const due = data.dueNotes();
    if (!due.length) return Promise.resolve(0);
    return Promise.all(due.map((d) =>
      api.noteReply({ noteId: d.note.id, text: d.note.text, clip: d.clip, at: d.time })
        .then((r) => ({ noteId: d.note.id, clip: d.clip, time: d.time, replyText: (r && r.ok && r.replyText) || replyOf(d.note.id, d.clip) }))
        .catch(() => ({ noteId: d.note.id, clip: d.clip, time: d.time, replyText: replyOf(d.note.id, d.clip) }))
    )).then((items) => data.applyNoteReplies(items));
  },

  /**
   * 功能描述：把「发生了什么」变成一条订阅消息推送（云端记账配额）
   *
   * 参数说明：- back: Array 本次回家的旅程；- replied: number 本次回信条数
   *
   * NOTE：模板仍是占位符 / 配额用尽 / 用户没订阅时，云端返回失败码即可，
   * 前端不弹任何错误 —— 推送是锦上添花，不是功能承诺。
   */
  pushEvents(back, replied) {
    if (back && back.length) {
      api.subscribeSend('place_change', { thing1: { value: '苔米旅行回来了' }, time2: { value: new Date().toLocaleString() } });
    }
    if (replied) {
      api.subscribeSend('mood_cross', { thing1: { value: '苔米回了你的纸条' }, time2: { value: new Date().toLocaleString() } });
    }
  },

  /**
   * 功能描述：让「当前可见页」重新读取数据
   *
   * 参数说明：- 无
   *
   * 重要说明（IMPORTANT）：
   * - 项目里每个页面都约定了 refresh() 方法，这里直接复用，避免让十几个页面
   *   各自去 store.subscribe —— 那样改动面大、容易漏，也会让页面在隐藏时仍被通知。
   * - 只通知栈顶页：被压在下面的页面不可见，刷新它没有意义还浪费 setData 流量。
   */
  notifyCurrentPage() {
    try {
      const pages = getCurrentPages ? getCurrentPages() : [];
      const top = pages[pages.length - 1];
      if (top && typeof top.refresh === 'function') top.refresh();
    } catch (e) {
      /* 页面正在销毁等边界情况：忽略，不影响结算结果 */
    }
  },

  /* ---------------- 前台心跳 ---------------- */

  // 挂上心跳（onShow 调用，重复调用会先清旧的）
  armHeartbeat() {
    this.disarmHeartbeat();
    if (typeof setInterval !== 'function') return;
    this.globalData.tickCount = 0;
    this.globalData.settleTimer = setInterval(() => {
      this.globalData.tickCount += 1;
      this.settle(true);
      if (this.globalData.tickCount % SYNC_EVERY_TICKS === 0) this.flushSync();
    }, SETTLE_TICK_MS);
  },

  // 摘掉心跳（onHide / onError 调用）
  disarmHeartbeat() {
    if (this.globalData.settleTimer) {
      clearInterval(this.globalData.settleTimer);
      this.globalData.settleTimer = null;
    }
  },
});
