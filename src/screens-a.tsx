// 苔米 Timo · 屏 00–09
import React, { useState, useEffect, useRef } from 'react';
import { View, ScrollView, FlatList, TouchableOpacity, StyleSheet, Text, TextInput } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { C, R, SP, ATMOS, type Period } from './tokens';
import { useNav } from './nav';
import { Icon, Txt, Btn, FloatBtn, Glass, SceneTopBar } from './ui';
import {
  activeTrip,
  DB,
  activeCharacter,
  liveFeed,
  pastFeed,
  isKept,
  toggleKeep,
  todayView,
  currentMood,
  cellsOf,
  removeKeep,
  moodLabel,
  clockTime,
  relTime,
  coFragments,
  createCoFragment,
  commit,
  type Series,
  type ScheduledClip,
  type MemoCell,
} from './data';
import { countdown, moodWhisper, periodOf, dayISO } from './model';
import { inviteCta } from './respond';
import { countdownTo } from './story';
import { TimoScene } from './art';
import { LiveClip, LiveDot, MediaChip } from './live';
import { notifyNow } from './notifications';
import { shareNow } from './share';
import { FEATURES, PRODUCT, S } from './config';
import { PAPER, PAPER_TYPE, PAPER_R, PAPER_SHADOW } from './tokens';
import {
  PaperScreen, PaperTopBar, PaperRow, PaperButton, PaperToggle, Polaroid, PhotoTile,
  NoteCard, DayDivider, PaperEmpty, TimoSticker, Tape,
} from './ledger';

/* 按自然日分组（记忆盒 / 共创复用，与 S20 互动记录同一套逻辑） */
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

/* ============ 00 产品总览 · 沉浸式封面 ============ */
export function S00() {
  const nav = useNav();
  const period = periodOf();
  const at = ATMOS[period];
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

      <View style={s0.bottom}>
        <Glass style={s0.fact}>
          <Txt style={s0.factTxt}>
            每天 {PRODUCT.dailyMinClips}–{PRODUCT.dailyMaxClips} 帧它自己的生活 · 每帧只留 {PRODUCT.clipTTLHours} 小时 · 全部在本机，不联网也能看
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
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: SP.padX, paddingBottom: SP.block, gap: SP.m },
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
  const list = liveFeed();      // 到点才出现的今日生活流，随时间自然增长
  const trip = activeTrip();    // 出门期间，这屏要如实说它不在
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
  // 出门时生活流安静，但「它的过去」仍在——用过去两天的帧作回忆滚动条
  const past = pastFeed();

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
                    {trip ? `苔米出门了 · ${countdownTo(trip.returnAt)}回来` : moodWhisper(mood)}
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

              {/* 情境化 CTA：按钮文案跟着这一帧的场景变（它在喝水 → 邀请它来喝口水） */}
              <View style={s1.ctaWrap}>
                <TouchableOpacity activeOpacity={0.88} onPress={() => nav.go('21', { clip: item.clip })} style={s1.cta}>
                  <Icon name="camera" size={17} color={C.white} />
                  <Txt style={s1.ctaTxt}>{inviteCta(c.name, item.clip)}</Txt>
                </TouchableOpacity>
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
        // 出门期间：全屏铺一张「它出门在路上」的剧照（liveFeed 静默时仍有「在飞/在路上」一张可看）
        <View style={StyleSheet.absoluteFill}>
          {/* 出门场景：选 sun 段（正午窗台陶杯 = 它收拾完出门的前一帧）作静态铺底；后续有出门 live 视频后改 LiveClip */}
          <TimoScene w="100%" h="100%" variant="day" />
        </View>
      )}

      {/* 顶部浮层：问候只在「现在」这一页出现 */}
      <View style={s1.top} pointerEvents="box-none">
        <View pointerEvents="none">
          <Txt style={s1.dim}>相遇第 {c.bondDays} 天</Txt>
          {idx === 0 ? <Txt style={s1.big}>{periodGreet(period)}</Txt> : null}
        </View>
        <FloatBtn icon="bell" onPress={() => nav.go('08')} />
      </View>

      {/* 底部：今天还剩多少没发生。观察型产品的核心张力：它不等你，也不为你表演 */}
      <View style={s1.bottom} pointerEvents="box-none">
        {idx === 0 && st === 'offline' ? <Txt style={s1.dim}>· 片段都在本机，不需要联网</Txt> : null}
        {idx === 0 && st === 'loading' ? <Txt style={s1.dim}>· 苔米正在安排今天…</Txt> : null}
        {idx === 0 && st === 'error' ? <Txt style={s1.dim}>· 这一帧没能生成，先沿用之前的</Txt> : null}
        {/* 出门态：把「它过去的两天」作为回忆滚动条露出来，避免回家前一片空 */}
        {trip && past.length ? (
          <View style={s1.pastWrap}>
            <View style={s1.pastHead}>
              <Txt style={s1.pastHeadT}>它出门前还在这儿</Txt>
              <Txt style={s1.pastHeadS}>过去 {past.length} 帧 · 滑动看</Txt>
            </View>
            <FlatList
              data={past}
              keyExtractor={f => f.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, paddingHorizontal: SP.padX }}
              renderItem={({ item }) => (
                <View style={s1.pastCard}>
                  <LiveClip clip={item.clip ?? 'drink'} w={120} ratio={9 / 16} />
                  <View style={s1.pastCardCap}>
                    <Txt style={s1.pastCardTime}>{clockTime(item.time)}</Txt>
                    <Txt style={s1.pastCardTxt} numberOfLines={1}>{item.caption}</Txt>
                  </View>
                </View>
              )}
            />
          </View>
        ) : null}
        <TouchableOpacity activeOpacity={0.9} onPress={() => nav.go('02')} style={s1.todayBar}>
          <Icon name={trip ? 'map' : 'clock'} size={15} color={C.textSecondary} />
          <Txt style={s1.todayTxt}>
            {trip
              ? `苔米出门了 · ${countdownTo(trip.returnAt)}回来`
              : today.next
                ? `今天还会来 ${today.remaining} 帧 · 下一段 ${countdown(Math.round((today.next.time - Date.now()) / 60000))}`
                : `今天 ${today.total} 帧都来过了，明天再看`}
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
  /* 出门态：回忆滚动条（在 todayBar 上方；出门时填充「它的过去」不让屏空荡） */
  pastWrap: { gap: 8 },
  pastHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: SP.padX },
  pastHeadT: { fontSize: 13, fontWeight: '700', color: 'rgba(242,244,236,0.92)' },
  pastHeadS: { fontSize: 11, color: 'rgba(242,244,236,0.62)' },
  pastCard: { width: 120, gap: 6 },
  pastCardCap: { gap: 1 },
  pastCardTime: { fontSize: 11, fontWeight: '700', color: 'rgba(242,244,236,0.72)' },
  pastCardTxt: { fontSize: 12, color: 'rgba(242,244,236,0.86)' },
});

/* ============ 02 苔米的一天 · 生活胶片（在场式） ============
   不是仪表盘：整屏是它生活的苔原铺底，一天是竖向翻的胶片；
   地点筛选是轻药丸，不再是大字步数卡 + 页签。 */
export function S02() {
  const nav = useNav();
  const list = liveFeed();
  const [place, setPlace] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const places: string[] = [];
  list.forEach(f => { if (!places.includes(f.place)) places.push(f.place); });
  const filtered = place ? list.filter(f => f.place === place) : list;
  const items = expanded ? filtered : filtered.slice(0, 8);
  const hidden = filtered.length - items.length;
  const period = periodOf();
  const at = ATMOS[period];
  const trip = activeTrip();
  const Pill = ({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) => (
    <TouchableOpacity onPress={onPress} style={[s2.pill, on && s2.pillOn]}>
      <Txt style={[s2.pillTxt, on && s2.pillTxtOn]}>{title}</Txt>
    </TouchableOpacity>
  );
  return (
    <View style={[s2.scene, { backgroundColor: at.base }]}>
      <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant={period} /></View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.glow }]} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.vignette }]} pointerEvents="none" />
      <SceneTopBar title="苔米的一天" onBack={nav.back} />
      <ScrollView style={s2.scroll} contentContainerStyle={{ paddingHorizontal: SP.padX, paddingBottom: SP.block, gap: SP.l }} showsVerticalScrollIndicator={false}>
        <View style={{ gap: SP.m, paddingTop: SP.s }}>
          {/* 角色在场：这一屏讲的是"它的一天"，就得先看见它 */}
          <View style={s2.head}>
            <TimoSticker mood="good" size={54} rotate={-4} />
            <Txt style={[s2.whisper, { flex: 1 }]}>{trip ? '它出门去经历自己的故事了，与你无关' : '它今天在自己世界里走了很远，与你无关'}</Txt>
          </View>
          {!trip && places.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SP.s }}>
              <Pill title="全部" on={!place} onPress={() => setPlace(null)} />
              {places.map(p => <Pill key={p} title={p} on={place === p} onPress={() => setPlace(p)} />)}
            </ScrollView>
          ) : null}
        </View>
        {trip ? (
          <Glass style={s2.away}>
            <Txt style={s2.awayT}>苔米出门了</Txt>
            <Txt style={s2.awayS}>{countdownTo(trip.returnAt)}回来 · 生活流要等它回家才继续</Txt>
          </Glass>
        ) : items.length === 0 ? (
          <Txt style={s2.whisper}>今天的一段还没发生，到点再来看</Txt>
        ) : (
          <>
            {items.map(f => (
              <View key={f.id} style={s2.item}>
                <LiveClip clip={f.clip ?? 'drink'} ratio={9 / 16}>
                  <View style={s2.capTop}><MediaChip title={clockTime(f.time)} icon="clock" /></View>
                </LiveClip>
                <Txt style={s2.capTitle}>{f.caption}</Txt>
                <Txt style={s2.capSub}>{f.place} · {moodLabel(f.mood)}</Txt>
              </View>
            ))}
            {hidden > 0 ? (
              <TouchableOpacity activeOpacity={0.85} onPress={() => setExpanded(true)} style={s2.more}>
                <Txt style={s2.moreTxt}>再看 {hidden} 帧</Txt>
              </TouchableOpacity>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const s2 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  scroll: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  whisper: { fontSize: 13, color: 'rgba(242,244,236,0.82)', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  pill: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: R.pill, backgroundColor: 'rgba(26,32,22,0.5)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.16)' },
  pillOn: { backgroundColor: 'rgba(156,190,121,0.30)', borderColor: 'rgba(156,190,121,0.55)' },
  pillTxt: { fontSize: 13, fontWeight: '600', color: 'rgba(242,244,236,0.78)' },
  pillTxtOn: { color: C.textPrimary },
  item: { gap: SP.s },
  capTop: { position: 'absolute', top: SP.l, left: SP.l, right: SP.l, flexDirection: 'row' },
  capTitle: { fontSize: 16, fontWeight: '700', color: C.textPrimary },
  capSub: { fontSize: 12, color: 'rgba(242,244,236,0.72)' },
  away: { padding: 18, gap: 6, alignItems: 'center' },
  awayT: { fontSize: 17, fontWeight: '700', color: C.textPrimary },
  awayS: { fontSize: 13, color: 'rgba(242,244,236,0.82)', textAlign: 'center' },
  more: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20, borderRadius: R.pill, backgroundColor: 'rgba(26,32,22,0.5)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.16)' },
  moreTxt: { fontSize: 13, fontWeight: '600', color: 'rgba(242,244,236,0.78)' },
});


/* ============ 03 共创 · 让苔米走进你的照片（台账页） ============ */
export function S03() {
  const nav = useNav();
  const [photo, setPhoto] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'gen' | 'done'>('idle');
  const [msg, setMsg] = useState<string | null>(null);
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
      if (!res.canceled && res.assets?.length) { setPhoto(res.assets[0].uri); setPhase('idle'); }
    } catch {
      setMsg('打开相册失败，请重试');
    }
  };

  const run = () => {
    if (!photo) { pickPhoto(); return; }
    setMsg(null);
    setPhase('gen');
    if (genTimer.current) clearTimeout(genTimer.current);
    genTimer.current = setTimeout(() => {
      createCoFragment('和你的照片共创的一帧', '你的相册', photo);
      notifyNow('共创完成', '苔米已经走进你的照片里了');
      setPhase('done');
    }, 2600);
  };

  const co = coFragments();
  return (
    <PaperScreen>
      <PaperTopBar title="共创" onBack={nav.back} right={(
        <TouchableOpacity onPress={() => nav.go(S.summon)} style={s3.goCam}>
          <Icon name="camera" size={19} color={PAPER.mossDeep} />
        </TouchableOpacity>
      )} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 40, gap: 14 }} showsVerticalScrollIndicator={false}>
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
        {phase === 'done' ? <PaperButton title="去记录里看看" tone="clay" onPress={() => nav.go(S.records)} /> : null}

        {co.length ? (
          <View>
            <DayDivider label="最近的共创" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {co.map(f => <PhotoTile key={f.id} uri={f.thumbUrl} seed={f.id} h={132} caption={f.caption} />)}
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

  const switchTab = (k: 'kept' | 'cocreate' | 'visit') => { setTab(k); setBig(null); DB.runtime.memTab = k; commit(); };
  /* 拼贴墙：每张相纸轻微歪一点，像被手贴上去的，而不是打印出来的表格 */
  const TILT4 = [-1.8, 1.5, -1.2, 1.9, -1.5, 1.3];

  return (
    <PaperScreen>
      <PaperTopBar title="记忆盒" onBack={nav.back} />
      <View style={s4.tabs}>
        {([['kept', '留下'], ['cocreate', '共创'], ['visit', '好友来访']] as const).map(([k, label]) => (
          <TouchableOpacity key={k} onPress={() => switchTab(k)} style={[s4.tab, tab === k && s4.tabOn]}>
            <Text style={[s4.tabTxt, tab === k && s4.tabTxtOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 40, gap: 12 }} showsVerticalScrollIndicator={false}>
        {tab === 'visit' ? (
          DB.visits.length ? (
            DB.visits.map(v => (
              <PaperRow key={v.id} icon="users" title={v.visitorName + ' 来过'}
                sub={relTime(v.at) + ' · ' + v.moments.length + ' 个瞬间'}
                onPress={() => nav.go('09', { visitId: v.id })} />
            ))
          ) : (
            <PaperEmpty title="还没有好友来访" sub="去「添加好友」或「随机串门」，让别的苔米来找它玩" icon="users" />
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
                <Polaroid uri={big.thumbUrl} seed={big.id} mood={big.mood} h={260} caption={big.caption} />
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
                      <PhotoTile uri={c.thumbUrl} seed={c.id} mood={c.mood} h={126}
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

/* ============ 05 潮玩系列（台账页） ============ */
export function S05() {
  const nav = useNav();
  const isOwned = (s: Series) => s.skins.every(id => DB.skins.find(x => x.id === id)?.unlocked);
  const unlock = (s: Series) => {
    if (!FEATURES.payments) return;
    s.skins.forEach(id => { const sk = DB.skins.find(x => x.id === id); if (sk) sk.unlocked = true; });
    commit();
  };
  return (
    <PaperScreen>
      <PaperTopBar title="潮玩系列" onBack={nav.back} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 40, gap: 14 }} showsVerticalScrollIndicator={false}>
        {DB.series.map(s => {
          const owned = isOwned(s);
          return (
            <Polaroid key={s.id} seed={'series-' + s.id} mood={owned ? 'great' : 'flat'} h={188}
              caption={s.name + ' · ' + (owned ? '已拥有' : '¥' + s.price)} />
          );
        })}
        <View style={s5.meta}>
          {DB.series.map(s => {
            const owned = isOwned(s);
            return (
              <PaperRow key={s.id} icon={owned ? 'check' : 'gift'} title={s.name}
                sub={'解锁场景：' + s.unlockScenes.join(' · ')}
                right={owned
                  ? <PaperButton title="去装扮" tone="paper" onPress={() => nav.go(S.dress)} />
                  : FEATURES.payments
                    ? <PaperButton title={'¥' + s.price} onPress={() => unlock(s)} />
                    : <Text style={s5.soon}>内购暂未开放</Text>} />
            );
          })}
        </View>
        <Text style={PAPER_TYPE.micro}>解锁只影响苔米的世界，不会读取你的任何数据。</Text>
      </ScrollView>
    </PaperScreen>
  );
}

/* ============ 06 我的苔米（台账页 · 它站在纸上） ============
   原来是"3 列等权图标网格"——那是设置 App 的骨架，跟首页的在场感不是一套语言。
   现在改成手账：苔米贴纸站在纸上，功能是它身边一卷卷"贴纸标签"，不是方格。 */
export function S06() {
  const nav = useNav();
  const c = activeCharacter();
  const mood = currentMood();
  const pick = (id: string) => { DB.activeCharacterId = id; commit(); };

  const entries: [string, string, string][] = [
    ['clock', '记录', S.records],
    ['map', '故事', S.story],
    ['palette', '装扮', S.dress],
    ['users', '生命', S.characters],
    ['scan', '好友', S.addFriend],
    ['bell', '通知', S.notifications],
    ['gift', '潮玩', S.series],
    ['sparkle', '关于', S.cover],
  ];
  const TILT = [-2.4, 1.8, -1.5, 2.3, -2, 1.3, -1.8, 2.1];

  return (
    <PaperScreen>
      <PaperTopBar title="我的苔米" />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 40, gap: 16 }} showsVerticalScrollIndicator={false}>
        <View style={s6.hero}>
          <Tape rotate={-5} width={72} top={0} left={46} />
          <TimoSticker mood={mood} size={198} rotate={-2} />
          <Text style={s6.rel}>你们相遇第 {c.bondDays} 天 · 它今天{moodLabel(mood)}</Text>
          <View style={s6.chips}>
            {DB.characters.map(ch => (
              <TouchableOpacity key={ch.id} onPress={() => pick(ch.id)}
                style={[s6.chip, ch.id === DB.activeCharacterId && s6.chipOn]}>
                <Text style={[s6.chipTxt, ch.id === DB.activeCharacterId && s6.chipTxtOn]}>{ch.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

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

        {FEATURES.specDocs ? (
          <View>
            <DayDivider label="内部" />
            <PaperRow icon="settings" title="设计规范" onPress={() => nav.go(S.spec)} />
            <PaperRow icon="palette" title="IP 角色手册" onPress={() => nav.go(S.ipManual)} />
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
  const activate = () => {
    DB.user.nickname = name.trim() || '小满';
    DB.user.activated = true;
    commit();
    nav.go('01');
  };
  return (
    <PaperScreen>
      <PaperTopBar onBack={nav.back} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 40, gap: 14 }} showsVerticalScrollIndicator={false}>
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
        <PaperButton title="开始认领" icon={FEATURES.nfcClaim ? 'nfc' : 'leaf'} onPress={activate} full />
        <NoteCard text={
          `认领后每天会有 ${PRODUCT.dailyMinClips}–${PRODUCT.dailyMaxClips} 帧它自己的生活，每帧保留 ${PRODUCT.clipTTLHours} 小时。` +
          '我们只在你同意后发通知，不要定位、不要通讯录。'
        } />
        <Text style={PAPER_TYPE.micro}>一个账号最多同时照料 {PRODUCT.maxCharacters} 只数字生命。</Text>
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
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 40, gap: 10 }} showsVerticalScrollIndicator={false}>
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

/* ============ 09 好友来访（台账页） ============ */
export function S09() {
  const nav = useNav();
  const v = DB.visits.find(x => x.id === nav.params?.visitId) || DB.visits[0];
  return (
    <PaperScreen>
      <PaperTopBar title="好友来访" onBack={nav.back} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 40, gap: 12 }} showsVerticalScrollIndicator={false}>
        <Polaroid seed={'visit-' + v.id} mood="good" h={216} caption={v.visitorName + ' 来过'} />
        <Text style={PAPER_TYPE.hand}>{relTime(v.at)} · 主人是 {v.ownerName}</Text>
        <Text style={PAPER_TYPE.body}>它俩在门口蹭了一会儿，然后一起滚下了山坡。</Text>
        <DayDivider label="那几个瞬间" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {v.moments.map((m, i) => (
            <PhotoTile key={i} uri={m.thumbUrl} seed={v.id + '-' + i} h={132} caption={m.caption} />
          ))}
        </ScrollView>
        <PaperButton title="去回访" icon="dice" onPress={() => nav.go(S.randomVisit)} />
        <Text style={PAPER_TYPE.micro}>串门只共享苔米的虚拟世界，不共享你的位置</Text>
      </ScrollView>
    </PaperScreen>
  );
}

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
});

const s5 = StyleSheet.create({
  meta: { gap: 8 },
  soon: { ...PAPER_TYPE.caption, color: PAPER.ink3 },
});

const s6 = StyleSheet.create({
  hero: { alignItems: 'center', paddingTop: 4, gap: 8 },
  rel: { ...PAPER_TYPE.caption, textAlign: 'center' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  chip: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: PAPER_R.pill, backgroundColor: PAPER.sunken, borderWidth: 1, borderColor: PAPER.edge },
  chipOn: { backgroundColor: PAPER.moss, borderColor: PAPER.mossDeep },
  chipTxt: { ...PAPER_TYPE.caption, color: PAPER.ink2 },
  chipTxtOn: { color: PAPER.btnInk, fontWeight: '600' },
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
