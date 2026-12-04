// 苔米 Timo · 屏 00–09
import React, { useState, useEffect, useRef } from 'react';
import { View, ScrollView, FlatList, TouchableOpacity, StyleSheet, Text, TextInput, Image, Platform, Animated, Easing, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { C, R, SP, ATMOS, type Period } from './tokens';
import { useNav } from './nav';
import { Icon, Txt, Btn, FloatBtn, Glass, SceneTopBar } from './ui';
import {
  activeTrip,
  DB,
  activeCharacter,
  liveFeed,
  isKept,
  toggleKeep,
  todayView,
  currentMood,
  cellsOf,
  removeKeep,
  moodLabel,
  clockTime,
  coFragments,
  createCoFragment,
  commit,
  applyServerUser,
  syncNow,
  visits,
  latestVisit,
  visitOfDay,
  awayTrips,
  souvenirs,
  resetLocal,
  type ScheduledClip,
  type MemoCell,
} from './data';
import * as api from './api';
import { countdown, moodWhisper, periodOf, dayISO, hashSeed, type ClipKey } from './model';
import { inviteCta } from './respond';
import { countdownTo, storyOf } from './story';
import { TimoScene } from './art';
import { LiveClip, LiveDot } from './live';
import { notifyNow } from './notifications';
import { shareNow, saveToAlbum } from './share';
import { FEATURES, PRODUCT, S, COMPLIANCE } from './config';
import { PAPER, PAPER_TYPE, PAPER_R, PAPER_SHADOW } from './tokens';
import {
  PaperScreen, PaperTopBar, PaperRow, PaperButton, PaperToggle, Polaroid, PhotoTile,
  NoteCard, DayDivider, PaperEmpty, TimoSticker, Tape,
} from './ledger';

/* 按自然日分组（记忆盒 / 共创复用，与互动记录同一套逻辑） */
function groupByDay<T extends { time: number }>(items: T[]): { key: string; label: string; items: T[] }[] {
  const days: { key: string; label: string; items: T[] }[] = [];
  items.forEach(it => {
    const key = dayISO(it.time);
    const d = new Date(it.time);
    const label = `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
    const last = days[days.length - 1];
    if (last && last.key === key) last.items.push(it);
    else days.push({ key, label, items: [it] });
  });
  return days;
}

/** 「X 月 X 日」短标签（串门列表用） */
const dayLabelOf = (ts: number) => {
  const d = new Date(ts);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
};

/* ============ 00 产品总览 · 沉浸式封面 ============
   v0.3（2.5）开场动画：苔藓球 1 秒内缩放浮现 + 底部一行定位语。
   打开首屏 1 秒内角色出现——第一印象是「看见它」，不是读介绍。 */
export function S00() {
  const nav = useNav();
  const period = periodOf();
  const at = ATMOS[period];
  // 开场浮现：0.62 → 1 缩放 + 淡入，900ms ease-out（与小程序 s00 popIn 同参数）
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(pop, { toValue: 1, duration: 900, easing: Easing.out(Easing.ease), useNativeDriver: true }).start();
  }, [pop]);
  const popStyle = {
    transform: [{ scale: pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.62, 1.04, 1] }) }],
    opacity: pop,
  };
  return (
    <View style={[s0.scene, { backgroundColor: at.base }]}>
      <TimoScene w="100%" h="100%" variant={period} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.glow }]} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.vignette }]} pointerEvents="none" />

      <View style={s0.top}>
        <Txt style={s0.kicker}>数字生命 · 观察型陪伴</Txt>
        <Txt style={s0.title}>苔米 Timo</Txt>
        <Txt style={s0.desc}>它住在自己的一片苔原里，有自己的天气、季节和邻居。你不是它的操纵者，只是被允许旁观的一个人。</Txt>
      </View>

      {/* 角色在场：封面必须先看见它（1 秒内浮现，观察型产品的第一印象） */}
      <Animated.View style={[s0.hero, popStyle]} pointerEvents="none">
        <TimoSticker mood="good" size={148} rotate={-3} />
      </Animated.View>

      <View style={s0.bottom}>
        <Txt style={s0.slogan}>它住在苔原上，你来看它</Txt>
        <Glass style={s0.fact}>
          <Txt style={s0.factTxt}>
            每天 {PRODUCT.dailyMinClips} 帧它自己的生活 · 每帧只留 {PRODUCT.clipTTLHours} 小时 · 全部在本机，不联网也能看
          </Txt>
        </Glass>
        <Btn title="进入" icon="chevron" onPress={() => nav.go('01')} />
      </View>
    </View>
  );
}

const s0 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: SP.block, paddingHorizontal: SP.padX, gap: SP.s },
  kicker: { fontSize: 12, fontWeight: '700', color: 'rgba(242,244,236,0.72)', letterSpacing: 2 },
  title: { fontSize: 40, fontWeight: '800', color: C.textPrimary },
  desc: { fontSize: 15, color: 'rgba(242,244,236,0.9)', lineHeight: 23, maxWidth: 300 },
  hero: { position: 'absolute', right: SP.padX, bottom: 150 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: SP.padX, paddingBottom: SP.block, gap: SP.m },
  slogan: { fontSize: 13, fontWeight: '700', letterSpacing: 2, color: 'rgba(242,244,236,0.85)', textAlign: 'center' },
  fact: { paddingVertical: 12 },
  factTxt: { fontSize: 13, color: 'rgba(242,244,236,0.92)', textAlign: 'center' },
});

/* ============ 01 首页 · 生活流（presence-first × 垂直滑动） ============
   范式：整个首页就是一条可以往下刷的生活流（sowii 生活剧场同款形态）——
   每一页是一段 24 小时内的 live 片段，下滑翻看「它刚才在做什么」，
   上滑回到「现在」。没有缩略图条，没有「更多」按钮，看即是滑。 */
const periodGreet = (p: Period) => (p === 'dawn' ? '早安' : p === 'day' ? '日安' : p === 'dusk' ? '傍晚好' : '夜深了');

export function S01() {
  const nav = useNav();
  const c = activeCharacter();
  const st = DB.runtime.feedState;
  const trip = activeTrip();    // 出门期间：顶部挂「它出去了」，生活流照常（v0.2 短途只有 20–90 分钟）
  const list = liveFeed();
  const today = todayView();
  const mood = currentMood();   // 由已发生的片段推导，不是写死的值
  const period = periodOf();
  const at = ATMOS[period];
  const [idx, setIdx] = useState(0);
  const [H, setH] = useState(0);

  const onView = useRef((info: any) => {
    const i = info?.viewableItems?.[0]?.index;
    if (i != null) setIdx(i);
  }).current;
  const vcfg = useRef({ viewAreaCoveragePercentThreshold: 60 }).current;

  return (
    <View style={[s1.scene, { backgroundColor: at.base }]} onLayout={e => setH(e.nativeEvent.layout.height)}>
      {list.length && H > 0 ? (
        <FlatList
          data={list}
          keyExtractor={f => f.id}
          pagingEnabled
          getItemLayout={(_, i) => ({ length: H, offset: H * i, index: i })}
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onView}
          viewabilityConfig={vcfg}
          renderItem={({ item, index }) => (
            <View style={{ height: H, overflow: 'hidden' }}>
              <LiveClip clip={item.clip ?? 'drink'} fill autoplay={index === idx} />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: at.glow }]} pointerEvents="none" />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: at.vignette }]} pointerEvents="none" />

              {/* 独白层：最新一条大字，更早的按时间往下排、逐条渐隐。
                  sowii 的 live 首页就是这个形态——画面上叠着它这半天说过的话，
                  叙事是连续的，不是一屏一句。 */}
              <View style={s1.cap} pointerEvents="none">
                {index === 0 ? <LiveDot /> : null}
                {index === 0 ? (
                  <Txt style={s1.whisper}>
                    {trip ? `它出去了 · ${countdownTo(trip.returnAt)}回来` : moodWhisper(mood)}
                  </Txt>
                ) : null}
                <Txt style={s1.capTitle}>{item.caption}</Txt>
                <Txt style={s1.capSub}>{clockTime(item.time)} · {item.place} · {moodLabel(item.mood)}</Txt>
                {list.slice(index + 1, index + 3).map((older, k) => (
                  <View key={older.id} style={[s1.monoRow, { opacity: 0.6 - k * 0.18 }]}>
                    <Txt style={s1.monoTime}>{clockTime(older.time)}</Txt>
                    <Txt style={s1.monoTxt} numberOfLines={1}>{older.caption}</Txt>
                  </View>
                ))}
              </View>

              {/* 情境化 CTA：按钮文案跟着这一帧的场景变（它在喝水 → 邀请它来喝口水）。
                  away 状态帧不是一段「它在做什么」的画面，不出邀请。 */}
              <View style={s1.ctaWrap}>
                {item.clip !== 'away' ? (
                  <TouchableOpacity activeOpacity={0.88} onPress={() => nav.go('21', { clip: item.clip })} style={s1.cta}>
                    <Icon name="camera" size={17} color={C.white} />
                    <Txt style={s1.ctaTxt}>{inviteCta(c.name, item.clip)}</Txt>
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* 右侧动作栏：收藏进记忆盒 / 看它的一天 */}
              <View style={s1.rail}>
                <TouchableOpacity activeOpacity={0.85} onPress={() => toggleKeep(item)} style={s1.railBtn}>
                  <Icon name="heart" size={22} color={isKept(item.id) ? C.accentOrange : C.textPrimary} />
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.85} onPress={() => nav.go('02')} style={s1.railBtn}>
                  <Icon name="clock" size={22} color={C.textPrimary} />
                </TouchableOpacity>
                <Txt style={s1.counter}>{String(index + 1).padStart(2, '0')}/{String(list.length).padStart(2, '0')}</Txt>
              </View>
            </View>
          )}
        />
      ) : (
        // 出门 + 无任何历史：全屏铺底"在路上"专属海报（竖屏 9:16 cover 真正填满）。
        // 不走 LiveClip 体系（"away" 段独立于 5 段 live 段；候场海报，非播放视频）。
        <View style={StyleSheet.absoluteFill}>
          <Image source={require('../assets/art/timo-scene-v-away.jpg')} style={StyleSheet.absoluteFill} resizeMode="cover" />
        </View>
      )}

      {/* 顶部浮层：问候只在「现在」这一页出现。
          web 模式兜底：pointerEvents="box-none" 在 RN web 不生效，
          且子 View 缺 flexDirection 在 web 下会被横排——显式 column 钉住。
          出门时问候改为"它出去了一会儿"，与 v0.2 短途语义一致。 */}
      <View style={[s1.top, Platform.OS === 'web' ? null : { pointerEvents: 'box-none' as any }]}>
        <View style={{ flexDirection: 'column' }} pointerEvents="none">
          <Txt style={s1.dim}>相遇第 {c.bondDays} 天</Txt>
          {idx === 0 ? (
            <Txt style={s1.big}>{trip ? '它出去了' : periodGreet(period)}</Txt>
          ) : null}
        </View>
        <FloatBtn icon="bell" onPress={() => nav.go('08')} />
      </View>

      {/* 底部：今天还剩多少没发生。观察型产品的核心张力：它不等你，也不为你表演。
          v0.2：按「视频窗」（2 小时一帧）说话，与小程序 s01 同口径。
          web 模式兜底：pointerEvents="box-none" 在 RN web 不生效——native 才挂。 */}
      <View style={[s1.bottom, Platform.OS === 'web' ? null : { pointerEvents: 'box-none' as any }]}>
        {idx === 0 && st === 'offline' ? <Txt style={s1.dim}>· 片段都在本机，不需要联网</Txt> : null}
        {idx === 0 && st === 'loading' ? <Txt style={s1.dim}>· 苔米正在安排今天…</Txt> : null}
        {idx === 0 && st === 'error' ? <Txt style={s1.dim}>· 这一帧没能生成，先沿用之前的</Txt> : null}
        <TouchableOpacity activeOpacity={0.9} onPress={() => nav.go('02')} style={s1.todayBar}>
          <Icon name={trip ? 'map' : 'clock'} size={15} color={C.textSecondary} />
          <Txt style={s1.todayTxt}>
            {trip
              ? `它出去了 · ${countdownTo(trip.returnAt)}回来`
              : today.nextWindowAt
                ? `今天还会来 ${today.windowsLeft} 段 · 下一段 ${countdown(Math.round((today.nextWindowAt - Date.now()) / 60000))}`
                : `今天 ${today.windowsTotal} 段都来过了，明天再看`}
          </Txt>
          <Icon name="chevron" size={14} color={C.textTertiary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s1 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: SP.l, paddingHorizontal: SP.padX, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: SP.padX, paddingBottom: SP.block, gap: SP.m },
  dim: { fontSize: 12, fontWeight: '600', color: 'rgba(242,244,236,0.74)', letterSpacing: 0.5 },
  big: { fontSize: 30, fontWeight: '700', color: C.textPrimary, marginTop: 2 },
  whisper: { fontSize: 14, color: 'rgba(242,244,236,0.92)', lineHeight: 21, marginBottom: SP.s },
  cap: { position: 'absolute', left: SP.padX, right: 96, bottom: 208, gap: 4 },
  monoRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 6 },
  monoTime: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.72)' },
  monoTxt: { flex: 1, fontSize: 13, color: 'rgba(255,255,255,0.86)' },
  ctaWrap: { position: 'absolute', left: SP.padX, right: 96, bottom: 148, alignItems: 'center' },
  cta: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 20,
    borderRadius: 26, backgroundColor: 'rgba(20,25,17,0.62)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)',
  },
  ctaTxt: { fontSize: 14.5, fontWeight: '700', color: C.white },
  capTitle: { fontSize: 18, fontWeight: '700', color: C.white, lineHeight: 25 },
  capSub: { fontSize: 12, color: 'rgba(255,255,255,0.82)' },
  rail: { position: 'absolute', right: SP.padX, bottom: 126, alignItems: 'center', gap: 14 },
  railBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(26,32,22,0.5)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.16)', alignItems: 'center', justifyContent: 'center' },
  counter: { fontSize: 11, fontWeight: '600', color: 'rgba(242,244,236,0.66)', letterSpacing: 1 },
  todayBar: {
    flexDirection: 'row', alignItems: 'center', gap: SP.s, paddingVertical: 12, paddingHorizontal: SP.xl,
    borderRadius: R.pill, backgroundColor: 'rgba(20,25,17,0.74)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.16)',
  },
  todayTxt: { flex: 1, fontSize: 13, color: 'rgba(242,244,236,0.9)' },
});

/* ============ 02 苔米的一天 · 竖向时间轴（v0.3 对齐小程序 s02） ============
   左时间 / 中轨道节点 / 右画面出血。不是资讯流，让它的一天按顺序自己说话。
   v0.2：短途只是 20–90 分钟的一段——顶部挂「这会儿不在家」的卡，其余该有的帧照常往下排；
   地点筛选 Pill 已删（v0.2 无此设定）。 */
export function S02() {
  const nav = useNav();
  const list = liveFeed();
  const [expanded, setExpanded] = useState(false);
  const items = expanded ? list : list.slice(0, 8);
  const hidden = list.length - items.length;
  const period = periodOf();
  const at = ATMOS[period];
  const trip = activeTrip();
  return (
    <View style={[s2.scene, { backgroundColor: at.base }]}>
      <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant={period} /></View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.glow }]} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.vignette }]} pointerEvents="none" />
      <SceneTopBar title="苔米的一天" onBack={nav.back} />
      <ScrollView style={s2.scroll} contentContainerStyle={{ paddingHorizontal: SP.padX, paddingBottom: SP.block }} showsVerticalScrollIndicator={false}>
        {/* 角色在场：这一屏讲的是"它的一天"，就得先看见它 */}
        <View style={s2.head}>
          <TimoSticker mood="good" size={54} rotate={-4} />
          <Txt style={[s2.whisper, { flex: 1 }]}>{trip ? '它出去了一会儿' : '它今天在自己世界里走了很远'}</Txt>
        </View>

        {/* 出门态：顶部挂一张状态卡。生活流不整页清空——其余帧照常往下排 */}
        {trip ? (
          <Glass style={s2.away}>
            <Txt style={s2.awayT}>它出去了</Txt>
            <Txt style={s2.awayS}>{countdownTo(trip.returnAt)}回来 · 这会儿不在家</Txt>
          </Glass>
        ) : null}

        {items.length === 0 ? (
          <Txt style={[s2.whisper, s2.empty]}>今天的一段还没发生，到点再来看</Txt>
        ) : (
          <View style={s2.timeline}>
            {items.map(f => (
              <View key={f.id} style={s2.row}>
                <View style={s2.time}>
                  <Txt style={s2.timeH}>{clockTime(f.time).slice(0, 2)}</Txt>
                  <Txt style={s2.timeM}>{clockTime(f.time).slice(3)}</Txt>
                </View>
                <View style={s2.rail}>
                  {/* 串门帧的节点是白色的——画面里有两只，节点也跟着不一样 */}
                  <View style={[s2.node, f.visit && s2.nodeDuo]} />
                </View>
                <View style={s2.card}>
                  <PhotoTile clip={f.clip} seed={f.id} mood={f.mood} ratio={9 / 16} />
                  {/* 串门的第二只，从画面右缘探进来一点。不写"来访"、不给名字，看见就是看见 */}
                  {f.visit ? (
                    <View style={s2.guest} pointerEvents="none">
                      <TimoSticker mood="great" size={48} rotate={10} />
                    </View>
                  ) : null}
                  <View style={s2.cap} pointerEvents="none">
                    <Txt style={s2.capTitle} numberOfLines={2}>{f.caption}</Txt>
                    <Txt style={s2.capSub}>{f.place} · {moodLabel(f.mood)}</Txt>
                  </View>
                </View>
              </View>
            ))}
            {hidden > 0 ? (
              <TouchableOpacity activeOpacity={0.85} onPress={() => setExpanded(true)} style={s2.more}>
                <Txt style={s2.moreTxt}>再看 {hidden} 帧</Txt>
              </TouchableOpacity>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s2 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  scroll: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 14, paddingTop: SP.s },
  whisper: { fontSize: 13, color: 'rgba(242,244,236,0.82)', lineHeight: 19, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  empty: { textAlign: 'center', paddingVertical: 40 },
  /* —— 时间轴：左时间 / 中轨道节点 / 右画面出血 —— */
  timeline: { paddingTop: 3 },
  row: { flexDirection: 'row', alignItems: 'stretch', paddingBottom: 14 },
  time: { width: 48, flexShrink: 0, alignItems: 'flex-end', paddingRight: 5, paddingTop: 6 },
  timeH: { fontSize: 19, fontWeight: '700', color: C.textPrimary, lineHeight: 20, textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  timeM: { fontSize: 11, color: 'rgba(242,244,236,0.6)', marginTop: 1 },
  rail: { width: 22, flexShrink: 0, alignItems: 'center' },
  node: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(156,190,121,0.92)', marginTop: 12, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 3, shadowOffset: { width: 0, height: 0 } }, // design-guard:allow 时间轴节点用苔绿实色，无对应 token
  nodeDuo: { backgroundColor: 'rgba(242,244,236,0.96)' }, // design-guard:allow 串门节点用白（两只）
  card: { flex: 1, position: 'relative' },
  guest: { position: 'absolute', right: -4, bottom: 44 },
  cap: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: 'rgba(19,23,16,0.55)', borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  capTitle: { fontSize: 15, fontWeight: '700', color: C.textPrimary, lineHeight: 20, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  capSub: { fontSize: 11, color: 'rgba(242,244,236,0.78)', marginTop: 2 },
  away: { padding: 18, gap: 6, alignItems: 'center', marginBottom: 14 },
  awayT: { fontSize: 17, fontWeight: '700', color: C.textPrimary },
  awayS: { fontSize: 13, color: 'rgba(242,244,236,0.82)', textAlign: 'center' },
  more: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 999, backgroundColor: 'rgba(26,32,22,0.5)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.16)', marginTop: 4, marginBottom: 12 },
  moreTxt: { fontSize: 13, fontWeight: '600', color: 'rgba(242,244,236,0.78)' },
});


/* ============ 03 共创 · 让苔米走进你的照片（台账页） ============ */
export function S03() {
  const nav = useNav();
  const [photo, setPhoto] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'gen' | 'done'>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  const [savedPhoto, setSavedPhoto] = useState(false);
  const genTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (genTimer.current) clearTimeout(genTimer.current); }, []);

  const pickPhoto = async () => {
    setMsg(null);
    try {
      const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (lib.status !== 'granted') { setMsg('需要相册权限才能共创'); return; }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1],
      });
      if (!res.canceled && res.assets?.length) { setPhoto(res.assets[0].uri); setPhase('idle'); setSavedPhoto(false); }
    } catch {
      setMsg('打开相册失败，请重试');
    }
  };

  const run = async () => {
    if (!photo) { pickPhoto(); return; }
    setMsg(null);
    setPhase('gen');
    const started = Date.now();
    const caption = '和你的照片共创的一帧';
    try {
      // v4：云端共创（照片暂以本地 URI 记录 —— App 端云存储上传见 BACKEND.md 待办）。
      // 未配置 httpBase / 调用失败 → 本地路径，共创功能不断链。
      const r = await api.coCreate({ caption, place: '你的相册', clip: 'drink', characterId: DB.activeCharacterId });
      createCoFragment((r.ok && r.fragment && r.fragment.caption) || caption, '你的相册', photo);
      notifyNow('共创完成', '苔米已经走进你的照片里了');
      await syncNow();
    } catch {
      createCoFragment(caption, '你的相册', photo);
    }
    // 云端 round-trip 可能很快，保留最低 1.2s 的「走进照片」节奏
    if (genTimer.current) clearTimeout(genTimer.current);
    genTimer.current = setTimeout(() => setPhase('done'), Math.max(0, 1200 - (Date.now() - started)));
  };

  const co = coFragments();
  return (
    <PaperScreen>
      <PaperTopBar title="共创" onBack={nav.back} right={(
        <TouchableOpacity onPress={() => nav.go(S.summon)} style={s3.goCam}>
          <Icon name="camera" size={19} color={PAPER.mossDeep} />
        </TouchableOpacity>
      )} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 14 }} showsVerticalScrollIndicator={false}>
        <Text style={PAPER_TYPE.caption}>主入口是「召唤出镜」——用相机把它请进你的画面。这里是从相册选图的老办法。</Text>

        {photo ? (
          <View style={s3.shot}>
            <Tape rotate={-5} width={74} top={-8} left={44} />
            <Polaroid uri={photo} h={248} caption={phase === 'done' ? '它已经站进去了' : '它站在画面门口'} tape={false} />
            {/* 共创的结果就是"它真的站在画面里"——贴纸压在照片角上 */}
            <TimoSticker mood="good" size={80} rotate={8} style={{ position: 'absolute', right: 6, bottom: 48 }} />
          </View>
        ) : (
          <PaperEmpty title="选一张照片" sub="你提供场景，它负责出现" icon="camera" />
        )}

        {phase === 'gen' ? <Text style={s3.say}>苔米正在走进你的照片…</Text> : null}
        {msg ? <NoteCard text={msg} /> : null}

        <View style={s3.btnRow}>
          <PaperButton title={photo ? '重选照片' : '选择照片'} tone="paper" onPress={pickPhoto} />
          <PaperButton title="开始共创" icon="sparkle" onPress={run} />
        </View>
        {phase === 'done' ? (
          <View style={{ gap: 8 }}>
            {/* v0.3（3.1）：共创产出必须真的能带回家 —— 照片存进系统相册 */}
            <PaperButton title={savedPhoto ? '已存进相册' : '存到相册'} icon="save" tone="paper"
              onPress={async () => { if (await saveToAlbum(photo)) setSavedPhoto(true); }} />
            <PaperButton title="去记忆盒里看看" tone="clay" onPress={() => nav.go(S.memory)} />
          </View>
        ) : null}

        {co.length ? (
          <View>
            <DayDivider label="最近的共创" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {co.map(f => <PhotoTile key={f.id} uri={f.thumbUrl} seed={f.id} ratio={4 / 3} caption={f.caption} />)}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>
    </PaperScreen>
  );
}

/* ============ 04 记忆盒（台账页：压花相纸墙） ============ */
export function S04() {
  const nav = useNav();
  const [tab, setTab] = useState<'kept' | 'cocreate' | 'visit'>(DB.runtime.memTab);
  const [big, setBig] = useState<MemoCell | null>(null);
  const src: MemoCell[] = tab === 'visit' ? [] : cellsOf(tab);
  // v0.2：串门是系统随机事件（匿名），不再读好友体系的 DB.visits
  const visitList = tab === 'visit' ? visits(60) : [];

  const switchTab = (k: 'kept' | 'cocreate' | 'visit') => { setTab(k); setBig(null); DB.runtime.memTab = k; commit(); };
  /* 拼贴墙：每张相纸轻微歪一点，像被手贴上去的，而不是打印出来的表格 */
  const TILT4 = [-1.8, 1.5, -1.2, 1.9, -1.5, 1.3];

  return (
    <PaperScreen>
      <PaperTopBar title="记忆盒" onBack={nav.back} />
      <View style={s4.tabs}>
        {([['kept', '留下'], ['cocreate', '共创'], ['visit', '串门']] as const).map(([k, label]) => (
          <TouchableOpacity key={k} onPress={() => switchTab(k)} style={[s4.tab, tab === k && s4.tabOn]}>
            <Text style={[s4.tabTxt, tab === k && s4.tabTxtOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 12, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        {tab === 'visit' ? (
          visitList.length ? (
            visitList.map(v => (
              <PaperRow key={v.id} icon="users" title={v.title}
                sub={dayLabelOf(v.at) + ' · ' + clockTime(v.at)}
                onPress={() => nav.go('09', { dayISO: v.dayISO })} />
            ))
          ) : (
            /* 空态规范：苔米在场 + 光晕，而不是灰色图标卡 */
            <View style={s4.emptyWrap}>
              <View style={s4.emptyAura} />
              <TimoSticker mood="good" size={136} rotate={-3} />
              <Text style={s4.emptyT}>还没有别的苔米来过</Text>
              <Text style={s4.emptyS}>这件事什么时候发生，说不准</Text>
            </View>
          )
        ) : src.length === 0 ? (
          <PaperEmpty
            title={tab === 'kept' ? '还没有留住任何一帧' : '还没有共创过'}
            sub={tab === 'kept'
              ? `在生活流里点亮小心心，那一帧就会留在这里，即使它已经过去 ${PRODUCT.clipTTLHours} 小时`
              : '去「召唤出镜」或「共创」，让苔米走进你的画面'}
          />
        ) : (
          <>
            {big ? (
              <View>
                <Polaroid uri={big.thumbUrl} clip={big.clip} seed={big.id} mood={big.mood} h={260} ratio={4 / 3} caption={big.caption} />
                <View style={s4.bigRow}>
                  <PaperButton title="把这段送出去" icon="share" onPress={() => shareNow({ t: activeCharacter().name, m: big.caption, c: clockTime(big.time) + ' · ' + big.place, s: periodOf(), k: 'memory', v: big.thumbUrl ?? undefined })} />
                  <PaperButton title="收起来" tone="paper" onPress={() => setBig(null)} />
                  <PaperButton title="不再留下" tone="paper" onPress={() => { removeKeep(big.id); setBig(null); }} />
                </View>
              </View>
            ) : null}
            {/* 它在这儿：手账的页眉，不是一条空标题 */}
            <View style={s4.masthead}>
              <TimoSticker mood="good" size={60} rotate={-4} />
              <Text style={s4.mastheadTxt}>
                {tab === 'kept' ? '你点过小心心的那些，会一直留在这里' : '你和它一起造的那些，都在这儿'}
              </Text>
            </View>
            {groupByDay(src).map(grp => (
              <View key={grp.key}>
                <DayDivider label={grp.label} />
                <View style={s4.grid}>
                  {grp.items.map((c, i) => (
                    <View key={c.id} style={[s4.cell, { transform: [{ rotate: `${TILT4[i % TILT4.length]}deg` }] }]}>
                      <PhotoTile uri={c.thumbUrl} clip={c.clip} seed={c.id} mood={c.mood} ratio={4 / 3}
                        caption={c.caption} onPress={() => setBig(c)} />
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </PaperScreen>
  );
}

/* ============ 05 潮玩系列 · 已下线（v0.2 砍屏：商业化节奏后置） ============ */

/* ============ 06 我的苔米（台账页 · 它站在纸上） ============
   原来是"3 列等权图标网格"——那是设置 App 的骨架，跟首页的在场感不是一套语言。
   现在改成手账：苔米贴纸站在纸上，功能是它身边一卷卷"贴纸标签"，不是方格。 */
export function S06() {
  const nav = useNav();
  const c = activeCharacter();
  const mood = currentMood();
  const [confirmDel, setConfirmDel] = useState(false);
  // 三行册子：都有真实数字，不是入口网格（v0.2：好友/多角色/潮玩已冻结 §8.3）
  const away = awayTrips();
  const goods = souvenirs();
  const visitList = visits(60);
  const entries: [string, string, string][] = [
    ['map', '故事', S.story],
    ['palette', '装扮', S.dress],
    ['bell', '通知', S.notifications],
  ];
  const TILT = [-2.4, 1.8, -1.5];

  return (
    <PaperScreen>
      <PaperTopBar title="我的苔米" />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 16, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        <View style={s6.hero}>
          <Tape rotate={-5} width={72} top={0} left={46} />
          <TimoSticker mood={mood} size={198} rotate={-2} />
          <Text style={s6.rel}>你们相遇第 {c.bondDays} 天 · 它今天{moodLabel(mood)}</Text>
        </View>

        <DayDivider label="它经历过的事" />
        <View style={{ gap: 8 }}>
          <PaperRow icon="map" title="出去过"
            sub={away.length ? '最近一次是 ' + storyOf(away[0].storyId).name : '还没出过门'}
            right={<Text style={s6.count}>{away.length}</Text>}
            onPress={() => nav.go(S.story)} />
          <PaperRow icon="gift" title="带回来的"
            sub={goods.length ? goods[0].name : '还没有'}
            right={<Text style={s6.count}>{goods.length}</Text>}
            onPress={() => nav.go(S.story)} />
          <PaperRow icon="users" title="有苔米来过"
            sub={visitList.length ? '最近一次是 ' + dayLabelOf(visitList[0].at) : '还没遇到过'}
            right={<Text style={s6.count}>{visitList.length}</Text>}
            onPress={() => {
              const v = latestVisit();
              if (v) nav.go('09', { dayISO: v.dayISO });
              else nav.go(S.memory);
            }} />
        </View>

        {/* 剩下的入口收成一行小标签：它们是设置，不是内容 */}
        <DayDivider label="它的抽屉" />
        <View style={s6.tags}>
          {entries.map((e, i) => (
            <TouchableOpacity key={e[1]} onPress={() => nav.go(e[2])}
              style={[s6.tag, { transform: [{ rotate: `${TILT[i % TILT.length]}deg` }] }]}>
              <View style={s6.tagIco}><Icon name={e[0]} size={16} color={PAPER.mossDeep} /></View>
              <Text style={s6.tagLbl}>{e[1]}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={PAPER_TYPE.micro}>它是自己过日子的，这些只是它过日子的痕迹。</Text>

        {/* v0.3（3.3）合规三件套：隐私政策 + 账号删除入口（iOS 5.1.1(v)） */}
        <DayDivider label="账号与合规" />
        <PaperRow icon="settings" title="隐私政策" sub="我们收集什么、怎么保护"
          onPress={() => { Linking.openURL(COMPLIANCE.privacyPolicyUrl).catch(() => {}); }} />
        <PaperRow icon="user" title={confirmDel ? '再点一次，确认删除' : '删除账号与数据'}
          sub={confirmDel ? '不可恢复：苔米、记忆、短途档案全部清除' : '清空这台设备上的全部数据'}
          onPress={() => {
            if (!confirmDel) { setConfirmDel(true); return; }
            setConfirmDel(false);
            api.accountDelete().catch(() => {});
            resetLocal();
            nav.go(S.cover);
          }} />

        {/* 内部区（specDocs 开启才出现）：设计规范 / IP 手册 / 系统能力说明。
            S10–S12 是「规格说明」页而非功能入口 —— ActivityKit/WidgetKit 未接入
            Xcode target，放在内部区既保留设计沉淀，又不上架宣称未接能力。 */}
        {FEATURES.specDocs ? (
          <View>
            <DayDivider label="内部" />
            <PaperRow icon="settings" title="设计规范" onPress={() => nav.go(S.spec)} />
            <PaperRow icon="palette" title="IP 角色手册" onPress={() => nav.go(S.ipManual)} />
            {FEATURES.systemSpecs ? (
              <>
                <PaperRow icon="bolt" title="灵动岛与锁屏" onPress={() => nav.go(S.liveActivity)} />
                <PaperRow icon="clock" title="待机显示" onPress={() => nav.go(S.standby)} />
              </>
            ) : null}
            {FEATURES.homeWidget ? (
              <PaperRow icon="phone" title="桌面小组件" onPress={() => nav.go(S.widget)} />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </PaperScreen>
  );
}

/* ============ 07 认领你的苔米（台账页） ============ */
export function S07() {
  const nav = useNav();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const activate = async () => {
    if (busy) return;
    setBusy(true);
    DB.user.nickname = name.trim() || '小满';
    DB.user.activated = true;
    commit();
    // v4：云端注册身份。失败不阻塞认领 —— 本地已生效，下次启动握手会补登。
    try {
      const r = await api.login(DB.user.nickname);
      if (r.ok && r.user) {
        applyServerUser(r.user);
        commit();
        await syncNow();
      }
    } catch { /* 离线：本地认领依然有效 */ }
    setBusy(false);
    nav.go('01');
  };
  return (
    <PaperScreen>
      <PaperTopBar onBack={nav.back} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 14, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        <View style={s7.pick}>
          <Tape rotate={-5} width={66} top={-2} left={62} />
          <TimoSticker mood="flat" size={180} rotate={-2} />
          <Text style={s7.pickCap}>还没有名字</Text>
        </View>
        <Text style={PAPER_TYPE.title}>认领你的苔米</Text>
        <Text style={PAPER_TYPE.body}>
          给它起个名字，从今天起它就在那片苔原上过自己的日子。
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="给它起个名字（可留空）"
          placeholderTextColor={PAPER.ink3}
          style={s7.input}
        />
        <PaperButton title={busy ? '认领中…' : '开始认领'} icon={FEATURES.nfcClaim ? 'nfc' : 'leaf'} onPress={activate} full />
        <NoteCard text={
          `认领后每天会有 ${PRODUCT.dailyMinClips} 帧它自己的生活，每帧保留 ${PRODUCT.clipTTLHours} 小时。` +
          '我们只在你同意后发通知，不要定位、不要通讯录。'
        } />
        <Text style={PAPER_TYPE.micro}>一个账号只有一只苔米，它的全部心思都在这片苔原上。</Text>
      </ScrollView>
    </PaperScreen>
  );
}

/* ============ 08 通知（台账页） ============ */
export function S08() {
  const nav = useNav();
  const t = DB.runtime.settings;
  const today = todayView();
  const trip = activeTrip();
  const flip = (k: keyof typeof t) => {
    DB.runtime.settings = { ...DB.runtime.settings, [k]: !DB.runtime.settings[k] };
    commit();
  };
  return (
    <PaperScreen>
      <PaperTopBar title="通知" onBack={nav.back} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 10, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        <NoteCard text={
          trip
            ? `苔米出门了 · ${countdownTo(trip.returnAt)}回来。回来的那天，它会带回一件东西。`
            : today.next
              ? `下一段在 ${clockTime(today.next.time)} 左右，还有 ${today.remaining} 帧没到`
              : `今天 ${today.total} 帧都来过了，明天又是新的一天`
        } />

        {FEATURES.homeWidget ? (
          <PaperRow icon="phone" title="桌面小组件" sub="每小时换一帧" onPress={() => nav.go(S.widget)} />
        ) : null}

        <DayDivider label="什么时候打扰你" />
        <PaperRow icon="map" title="换地点时告诉我" sub="苔米出门或回家"
          toggle={<PaperToggle on={t.place} onToggle={() => flip('place')} />} />
        <PaperRow icon="heart" title="心情跨档时告诉我" sub="高兴或低落时才打扰"
          toggle={<PaperToggle on={t.mood} onToggle={() => flip('mood')} />} />
        <PaperRow icon="users" title="有朋友来访" sub="串门开始时提醒"
          toggle={<PaperToggle on={t.visit} onToggle={() => flip('visit')} />} />
        <PaperRow icon="clock" title="48 小时没打开时提醒" sub="怕你把它忘了"
          toggle={<PaperToggle on={t.idle} onToggle={() => flip('idle')} />} />
        <Text style={PAPER_TYPE.micro}>
          每天最多 {PRODUCT.maxDailyPushes} 条 · {PRODUCT.quietFromHour}:00–{PRODUCT.quietToHour}:00 不打扰
        </Text>
      </ScrollView>
    </PaperScreen>
  );
}

/* ============ 09 串门 · 事件回放（台账页） ============
   v0.2 重写：串门不再是「好友互访」的产物，而是世界里随机发生的事件（圣经 §3.4）。
   三条硬改动：
   ① 来访者匿名 —— 不给名字、不给头像、不给主人、不给好友关系；
   ② 苔友无从发起 —— 删掉「去回访」按钮，用户不是剧情角色；
   ③ 删掉聊天式气泡与「它想…」类回应文案（破红线 1：它不说话）。 */
export function S09() {
  const nav = useNav();
  // 没指定日期 → 回放最近那一次串门（今天没有就看前几天）
  const v = nav.params?.dayISO ? visitOfDay(nav.params.dayISO) : latestVisit();
  const momentClip = (id: string, i: number): ClipKey =>
    _CLIPS[(hashSeed(id) + i + 1) % _CLIPS.length];
  return (
    <PaperScreen>
      <PaperTopBar title="串门" onBack={nav.back} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 12, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        {v ? (
          <>
            <Polaroid seed={'visit-' + v.id} mood="great" clip={momentClip(v.id, 0)} h={216} w={288} caption={v.title} />
            <Text style={PAPER_TYPE.hand}>{dayLabelOf(v.at)} · {clockTime(v.at)}</Text>
            <Text style={PAPER_TYPE.body}>有别的苔米路过，在门口停了一会儿。</Text>
            <DayDivider label="那几个瞬间" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {v.captions.map((cap, i) => (
                <PhotoTile key={i} clip={momentClip(v.id, i + 1)} seed={v.id + '-' + i} ratio={4 / 3} caption={cap} />
              ))}
            </ScrollView>
            <Text style={PAPER_TYPE.micro}>串门是它世界里自己发生的事，不是谁安排的</Text>
          </>
        ) : (
          /* 空态规范：苔米在场 + aura 光晕 */
          <View style={s4.emptyWrap}>
            <View style={s4.emptyAura} />
            <TimoSticker mood="good" size={136} rotate={-3} />
            <Text style={s4.emptyT}>还没有别的苔米来过</Text>
            <Text style={s4.emptyS}>这件事什么时候发生，说不准</Text>
          </View>
        )}
      </ScrollView>
    </PaperScreen>
  );
}

/** 每个瞬间按 (id,index) 哈希到 5 段 live 之一（封面取 index=0 的前一格） */
const _CLIPS: ClipKey[] = ['wake', 'drink', 'sun', 'leaf', 'sleep'];

const s3 = StyleSheet.create({
  goCam: { width: 34, height: 34, borderRadius: 17, backgroundColor: PAPER.mossWash, alignItems: 'center', justifyContent: 'center' },
  shot: { alignItems: 'center', paddingTop: 10 },
  say: { ...PAPER_TYPE.body, textAlign: 'center', color: PAPER.mossDeep },
  btnRow: { flexDirection: 'row', gap: 10 },
});

const s4 = StyleSheet.create({
  masthead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 2 },
  mastheadTxt: { ...PAPER_TYPE.hand, flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 6 },
  tab: { paddingVertical: 7, paddingHorizontal: 15, borderRadius: PAPER_R.pill, backgroundColor: PAPER.sunken, borderWidth: 1, borderColor: PAPER.edge },
  tabOn: { backgroundColor: PAPER.moss, borderColor: PAPER.mossDeep },
  tabTxt: { ...PAPER_TYPE.caption, color: PAPER.ink2 },
  tabTxtOn: { color: PAPER.btnInk, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48%' },
  bigRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  // 空态规范：苔米在场 + aura 光晕（新增空态沿用此语法）
  emptyWrap: { alignItems: 'center', paddingVertical: 30, gap: 6 },
  emptyAura: {
    position: 'absolute', top: 6, width: 150, height: 150, borderRadius: 75,
    backgroundColor: 'rgba(156,190,121,0.22)',
  },
  emptyT: { ...PAPER_TYPE.body, marginTop: 10, color: PAPER.ink },
  emptyS: { ...PAPER_TYPE.micro, color: PAPER.ink3 },
});

const s6 = StyleSheet.create({
  hero: { alignItems: 'center', paddingTop: 4, gap: 8 },
  rel: { ...PAPER_TYPE.caption, textAlign: 'center' },
  count: { ...PAPER_TYPE.caption, color: PAPER.ink3, fontWeight: '700' },
  // 功能不用等权方格（那是设置 App 的骨架），用一卷卷"贴纸标签"
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  tag: {
    flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: PAPER.card,
    borderRadius: 11, paddingVertical: 9, paddingHorizontal: 14, borderWidth: 1,
    borderColor: PAPER.edge, ...PAPER_SHADOW.flat,
  },
  tagIco: { width: 26, height: 26, borderRadius: 13, backgroundColor: PAPER.mossWash, alignItems: 'center', justifyContent: 'center' },
  tagLbl: { fontSize: 14, fontWeight: '600', color: PAPER.ink },
});

const s7 = StyleSheet.create({
  pick: { alignItems: 'center', paddingTop: 4, gap: 6 },
  pickCap: { ...PAPER_TYPE.hand },
  input: {
    ...PAPER_TYPE.body, backgroundColor: PAPER.note, borderRadius: 10, padding: 13,
    borderWidth: 1, borderColor: PAPER.dashline, borderStyle: 'dashed', textAlign: 'center',
  },
});
