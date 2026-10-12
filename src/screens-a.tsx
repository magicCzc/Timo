// 苔米 Timo · 屏 00–09
import React, { useState, useEffect, useRef } from 'react';
import { View, ScrollView, FlatList, TouchableOpacity, StyleSheet, Text, Image, Platform, TextInput } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { C, R, SP, TYPE, ATMOS, type Period } from './tokens';
import { Header, useNav } from './nav';
import { Icon, Txt, Card, Thumb, Btn, Chip, Badge, Capsule, Stat, Notice, EmptyState, Skeleton, ListRow, Toggle, Row, Spread, MoodAura, Breathe, FloatBtn, Glass, GlassRow, SceneTopBar, SectionLabel } from './ui';
import {
  DB, activeCharacter, liveFeed, keeps, isKept, toggleKeep, todayView, currentMood, cellsOf, removeKeep,
  moodLabel, band, clockTime, relTime, coFragments, createCoFragment, commit,
  type Series, type ScheduledClip, type MemoCell,
} from './data';
import { countdown, moodWhisper, periodOf } from './model';
import { inviteCta } from './respond';
import { TimoCharacter, TimoScene, MomentArt, skinTint } from './art';
import { LiveClip, LiveDot, MediaChip } from './live';
import { notifyNow } from './notifications';
import { shareNow } from './share';
import { FEATURES, PRODUCT, S } from './config';

/** 铺满视频的画面层底色是暗的，状态栏文字必须转白；内容页默认是深墨色 */
const StatusBarBarLight = () => { StatusBar.setStyle('light'); return null; };

const Page = ({ children }: { children: React.ReactNode }) => (
  <ScrollView contentContainerStyle={{ paddingHorizontal: SP.padX, paddingBottom: SP.block, gap: SP.l }} showsVerticalScrollIndicator={false}>
    {children}
  </ScrollView>
);

/* ============ 00 产品总览 · 沉浸式封面 ============ */
export function S00() {
  const nav = useNav();
  StatusBarBarLight();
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
  title: { fontSize: 40, fontWeight: '800', color: '#F2F4EC' },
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
  StatusBarBarLight();
  const c = activeCharacter();
  const st = DB.runtime.feedState;
  const list = liveFeed();      // 到点才出现的今日生活流，随时间自然增长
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
                {index === 0 ? <Txt style={s1.whisper}>{moodWhisper(mood)}</Txt> : null}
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
                  <Icon name="camera" size={17} color="#FFF" />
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
        <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant={period} /></View>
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
        <TouchableOpacity activeOpacity={0.9} onPress={() => nav.go('02')} style={s1.todayBar}>
          <Icon name="clock" size={15} color={C.textSecondary} />
          <Txt style={s1.todayTxt}>
            {today.next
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
  big: { fontSize: 30, fontWeight: '700', color: '#F2F4EC', marginTop: 2 },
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
  ctaTxt: { fontSize: 14.5, fontWeight: '700', color: '#FFF' },
  capTitle: { fontSize: 18, fontWeight: '700', color: '#FFF', lineHeight: 25 },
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

/* ============ 02 苔米的一天 · 生活胶片（在场式） ============
   不是仪表盘：整屏是它生活的苔原铺底，一天是竖向翻的胶片；
   地点筛选是轻药丸，不再是大字步数卡 + 页签。 */
export function S02() {
  const nav = useNav();
  StatusBarBarLight();
  const list = liveFeed();
  const [place, setPlace] = useState<string | null>(null);
  const places: string[] = [];
  list.forEach(f => { if (!places.includes(f.place)) places.push(f.place); });
  const shown = place ? list.filter(f => f.place === place) : list;
  const period = periodOf();
  const at = ATMOS[period];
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
          <Txt style={s2.whisper}>它今天在自己世界里走了很远，与你无关</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SP.s }}>
            <Pill title="全部" on={!place} onPress={() => setPlace(null)} />
            {places.map(p => <Pill key={p} title={p} on={place === p} onPress={() => setPlace(p)} />)}
          </ScrollView>
        </View>
        {shown.slice(0, 8).map(f => (
          <View key={f.id} style={s2.item}>
            <LiveClip clip={f.clip ?? 'drink'} ratio={16 / 9}>
              <View style={s2.capTop}><MediaChip title={clockTime(f.time)} icon="clock" /></View>
            </LiveClip>
            <Txt style={s2.capTitle}>{f.caption}</Txt>
            <Txt style={s2.capSub}>{f.place} · {moodLabel(f.mood)}</Txt>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const s2 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  scroll: { flex: 1 },
  whisper: { fontSize: 13, color: 'rgba(242,244,236,0.82)', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  pill: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: R.pill, backgroundColor: 'rgba(26,32,22,0.5)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.16)' },
  pillOn: { backgroundColor: 'rgba(156,190,121,0.30)', borderColor: 'rgba(156,190,121,0.55)' },
  pillTxt: { fontSize: 13, fontWeight: '600', color: 'rgba(242,244,236,0.78)' },
  pillTxtOn: { color: '#F2F4EC' },
  item: { gap: SP.s },
  capTop: { position: 'absolute', top: SP.l, left: SP.l, right: SP.l, flexDirection: 'row' },
  capTitle: { fontSize: 16, fontWeight: '700', color: '#F2F4EC' },
  capSub: { fontSize: 12, color: 'rgba(242,244,236,0.72)' },
});

/* ============ 03 共创 · 让苔米走进你的画面（在场式） ============
   不再是表单页：整屏就是舞台。你选的照片是布景，苔米自己站进去；
   「生成中」不是进度条，是一段看得见的呼吸；共创史是横滑的胶片架。 */
export function S03() {
  const nav = useNav();
  const [photo, setPhoto] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'gen' | 'done'>('idle');
  const [msg, setMsg] = useState<string | null>(null);

  const pickPhoto = async () => {
    setMsg(null);
    try {
      const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (lib.status !== 'granted') { setMsg('需要相册权限才能共创'); return; }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7, allowsEditing: true, aspect: [1, 1],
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
    setTimeout(() => {
      createCoFragment('和你的照片共创的一帧', '你的相册', photo);
      notifyNow('共创完成', '苔米已经走进你的照片里了');
      setPhase('done');
    }, 2600);
  };

  const co = coFragments();
  const period = periodOf();
  const c = activeCharacter();
  return (
    <View style={s3.scene}>
      {/* 舞台：你的照片（或默认场景）铺满整屏 */}
      {photo ? (
        <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <TimoScene w="100%" h="100%" variant={period} />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,12,6,0.34)' }]} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: ATMOS[period].vignette }]} pointerEvents="none" />

      <SceneTopBar title="共创" onBack={nav.back} />

      {/* 舞台中央：苔米的状态即界面 */}
      <View style={s3.mid} pointerEvents="none">
        {phase === 'gen' ? (
          <>
            <MoodAura mood="great" size={96} />
            <Txt style={s3.whisper}>苔米正在走进你的照片…</Txt>
          </>
        ) : phase === 'done' ? (
          <>
            <Breathe><TimoCharacter size={110} mood="great" /></Breathe>
            <Txt style={s3.whisper}>它已经走进去了 · 去记忆盒看看</Txt>
          </>
        ) : photo ? (
          <>
            <Breathe><TimoCharacter size={110} mood="good" /></Breathe>
            <Txt style={s3.whisper}>它已经站在你的画面门口</Txt>
          </>
        ) : (
          <>
            <Txt style={s3.heroTitle}>选一张照片{'\n'}让苔米走进去</Txt>
            <Txt style={s3.heroSub}>你提供场景，它负责出现。约 30 秒，完成会轻轻告诉你。</Txt>
          </>
        )}
      </View>

      {msg ? (
        <View style={s3.msg} pointerEvents="none">
          <Txt style={s3.msgTxt}>{msg}</Txt>
        </View>
      ) : null}

      {/* 底部：共创胶片架（横滑）+ 轻动作区 */}
      <View style={s3.bottom} pointerEvents="box-none">
        <ScrollView
          horizontal showsHorizontalScrollIndicator={false}
          snapToInterval={148} decelerationRate="fast"
          contentContainerStyle={{ gap: SP.l, paddingHorizontal: SP.padX }}
          style={s3.shelf}
        >
          {(co.length ? co : [null, null, null]).map((f, i) => (
            <View key={f ? f.id : 'co-demo-' + i} style={s3.tile}>
              {f && f.thumbUrl ? (
                <Image source={{ uri: f.thumbUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <MomentArt seed={f ? f.id : 'co-demo-' + i} mood="great" w="100%" h={176} />
              )}
              <View style={s3.tileShade} />
              <View style={s3.tileCap}>
                <Txt style={s3.tileTxt} numberOfLines={1}>{f ? f.caption : '还没共创过'}</Txt>
                <Txt style={s3.tileSub}>{f ? clockTime(f.time) : '选张照片开始'}</Txt>
              </View>
            </View>
          ))}
        </ScrollView>

        {phase === 'gen' ? (
          <Txt style={s3.genHint}>生成中… 完成后会轻轻告诉你</Txt>
        ) : phase === 'done' ? (
          <View style={{ gap: SP.m }}>
            <Btn title="分享这段共创" icon="share" onPress={() => shareNow({ t: c.name, m: '和你的照片共创的一帧', c: '你的相册', s: period, k: 'co', v: photo ?? undefined })} />
            <Row gap={SP.m} style={{ alignSelf: 'stretch' }}>
              <Btn title="再共创一张" icon="camera" ghost onPress={() => setPhase('idle')} style={{ flex: 1 }} />
              <Btn title="去记忆盒" ghost onPress={() => nav.go('04')} style={{ flex: 1 }} />
            </Row>
          </View>
        ) : (
          <Row gap={SP.m} style={{ alignSelf: 'stretch' }}>
            <Btn title={photo ? '重选照片' : '选择照片'} icon="camera" ghost onPress={pickPhoto} style={{ flex: 1 }} />
            <Btn title="开始共创" icon="sparkle" onPress={run} style={{ flex: 1 }} />
          </Row>
        )}
      </View>
    </View>
  );
}

const s3 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  mid: { position: 'absolute', top: '26%', left: SP.padX, right: SP.padX, alignItems: 'center', gap: SP.l },
  heroTitle: { fontSize: 30, fontWeight: '800', color: '#F2F4EC', textAlign: 'center', lineHeight: 40 },
  heroSub: { fontSize: 13, color: 'rgba(242,244,236,0.82)', textAlign: 'center', lineHeight: 20, maxWidth: 280 },
  whisper: { fontSize: 15, color: 'rgba(242,244,236,0.94)', textAlign: 'center', lineHeight: 22 },
  msg: { position: 'absolute', top: '46%', alignSelf: 'center', backgroundColor: 'rgba(20,25,17,0.74)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.16)', borderRadius: R.pill, paddingVertical: 10, paddingHorizontal: SP.xxl },
  msgTxt: { fontSize: 13, color: 'rgba(242,244,236,0.94)' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: SP.block, gap: SP.l },
  shelf: { flexGrow: 0 },
  tile: { width: 132, height: 176, borderRadius: R.card, overflow: 'hidden', backgroundColor: C.tileGreen, position: 'relative' },
  tileShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 64, backgroundColor: 'rgba(10,14,8,0.45)' },
  tileCap: { position: 'absolute', left: 10, right: 10, bottom: 10, gap: 2 },
  tileTxt: { fontSize: 12, fontWeight: '600', color: '#FFF' },
  tileSub: { fontSize: 10, color: 'rgba(255,255,255,0.8)' },
  genHint: { fontSize: 13, color: 'rgba(242,244,236,0.8)', textAlign: 'center' },
});

/* ============ 04 记忆盒 · 记忆胶卷（在场式） ============
   记忆不是网格，是一卷可以慢慢翻的胶片：
   每翻一页是一个被留下的瞬间，全屏铺开；筛选是浮在顶部的轻玻璃药丸，
   不是页签。收藏在这一页点亮，而不是先勾选再浏览。 */
export function S04() {
  const nav = useNav();
  const [tab, setTab] = useState<'kept' | 'cocreate' | 'visit'>(DB.runtime.memTab);
  const [idx, setIdx] = useState(0);
  const [H, setH] = useState(0);
  // 记忆存的是快照：片段早就过期了，这一格依然在。这是「记忆」应有的行为。
  const src: MemoCell[] = tab === 'visit' ? [] : cellsOf(tab);

  const onView = useRef((info: any) => {
    const i = info?.viewableItems?.[0]?.index;
    if (i != null) setIdx(i);
  }).current;
  const vcfg = useRef({ viewAreaCoveragePercentThreshold: 60 }).current;

  const switchTab = (k: 'kept' | 'cocreate' | 'visit') => {
    setTab(k);
    setIdx(0);
    DB.runtime.memTab = k;
    commit();
  };

  const Pill = ({ k, title }: { k: 'kept' | 'cocreate' | 'visit'; title: string }) => (
    <TouchableOpacity onPress={() => switchTab(k)} style={[s4.pill, tab === k && s4.pillOn]}>
      <Txt style={[s4.pillTxt, tab === k && s4.pillTxtOn]}>{title}</Txt>
    </TouchableOpacity>
  );

  return (
    <View style={s4.scene} onLayout={e => setH(e.nativeEvent.layout.height)}>
      {tab !== 'visit' ? (
        src.length && H > 0 ? (
          <FlatList
            data={src}
            keyExtractor={f => f.id}
            pagingEnabled
            getItemLayout={(_, i) => ({ length: H, offset: H * i, index: i })}
            showsVerticalScrollIndicator={false}
            onViewableItemsChanged={onView}
            viewabilityConfig={vcfg}
            renderItem={({ item, index }) => (
              <View style={{ height: H, overflow: 'hidden' }}>
                {item.clip ? (
                  <LiveClip clip={item.clip} fill autoplay={index === idx} />
                ) : (
                  <View style={StyleSheet.absoluteFill}>
                    <MomentArt seed={item.id} mood={item.mood} w="100%" h={H} />
                  </View>
                )}
                <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,12,6,0.30)' }]} pointerEvents="none" />

                {/* 这一页的独白 */}
                <View style={s4.cap} pointerEvents="none">
                  <Txt style={s4.capTitle}>{item.caption}</Txt>
                  <Txt style={s4.capSub}>{clockTime(item.time)} · {item.place}{item.source === 'cocreate' ? ' · 共创' : ''}</Txt>
                </View>

                {/* 右侧：把这段送出去 / 不再留下 / 翻页 */}
                <View style={s4.rail}>
                  <TouchableOpacity activeOpacity={0.85}
                    onPress={() => shareNow({ t: activeCharacter().name, m: item.caption, c: clockTime(item.time) + ' · ' + item.place, s: periodOf(), k: 'memory', v: item.thumbUrl ?? undefined })}
                    style={s4.railBtn}>
                    <Icon name="share" size={22} color={C.textPrimary} />
                  </TouchableOpacity>
                  <TouchableOpacity activeOpacity={0.85} onPress={() => removeKeep(item.id)} style={s4.railBtn}>
                    <Icon name="heart" size={22} color={C.accentOrange} />
                  </TouchableOpacity>
                  <Txt style={s4.counter}>{String(index + 1).padStart(2, '0')}/{String(src.length).padStart(2, '0')}</Txt>
                </View>
              </View>
            )}
          />
        ) : (
          <>
            <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant="day" /></View>
            <View style={s4.empty}>
              <Breathe><TimoCharacter size={120} mood="flat" /></Breathe>
              <Txt style={s4.emptyTitle}>{tab === 'kept' ? '还没有留住任何一帧' : '还没有共创过'}</Txt>
              <Txt style={s4.emptySub}>
                {tab === 'kept'
                  ? `在生活流里点亮小心心，那一帧就会留在这里，即使它已经过去 ${PRODUCT.clipTTLHours} 小时`
                  : '去「共创」选一张照片，让苔米走进你的画面'}
              </Txt>
            </View>
          </>
        )
      ) : (
        <>
          <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant="dusk" /></View>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,12,6,0.45)' }]} pointerEvents="none" />
          <ScrollView style={s4.visitScroll} contentContainerStyle={{ paddingHorizontal: SP.padX, paddingTop: 150, paddingBottom: SP.block, gap: SP.s }}>
            {DB.visits.map(v => (
              <GlassRow key={v.id} icon="users" title={v.visitorName + ' 来过'} sub={relTime(v.at) + ' · ' + v.moments.length + ' 个瞬间'} onPress={() => nav.go('09', { visitId: v.id })} />
            ))}
          </ScrollView>
        </>
      )}

      {/* 顶部浮层：回去 + 轻玻璃筛选（不是页签） */}
      <View style={s4.topWrap} pointerEvents="box-none">
        <SceneTopBar title="记忆盒" onBack={nav.back} />
          <Row gap={SP.s} style={{ paddingHorizontal: SP.padX }}>
            <Pill k="kept" title="留下" />
            <Pill k="cocreate" title="共创" />
            <Pill k="visit" title="好友来访" />
          </Row>
      </View>
    </View>
  );
}

const s4 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  topWrap: { position: 'absolute', top: 0, left: 0, right: 0 },
  pill: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: R.pill, backgroundColor: 'rgba(26,32,22,0.5)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.16)' },
  pillOn: { backgroundColor: 'rgba(156,190,121,0.30)', borderColor: 'rgba(156,190,121,0.55)' },
  pillTxt: { fontSize: 13, fontWeight: '600', color: 'rgba(242,244,236,0.78)' },
  pillTxtOn: { color: '#F2F4EC' },
  cap: { position: 'absolute', left: SP.padX, right: 96, bottom: SP.block, gap: 4 },
  capTitle: { fontSize: 20, fontWeight: '700', color: '#FFF', lineHeight: 27 },
  capSub: { fontSize: 12, color: 'rgba(255,255,255,0.82)' },
  rail: { position: 'absolute', right: SP.padX, bottom: SP.block, alignItems: 'center', gap: 14 },
  railBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(26,32,22,0.5)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.16)', alignItems: 'center', justifyContent: 'center' },
  counter: { fontSize: 11, fontWeight: '600', color: 'rgba(242,244,236,0.66)', letterSpacing: 1 },
  visitScroll: { flex: 1 },
  empty: { position: 'absolute', top: '34%', left: SP.padX, right: SP.padX, alignItems: 'center', gap: SP.m },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: '#F2F4EC' },
  emptySub: { fontSize: 13, color: 'rgba(242,244,236,0.8)', textAlign: 'center', lineHeight: 20 },
});

/* ============ 05 潮玩系列（在场式） ============ */
export function S05() {
  const nav = useNav();
  const period = periodOf();
  const at = ATMOS[period];

  // 唯一数据源就是 DB.skins.unlocked。
  // 之前这里额外用组件内 useState 存了一份 owned 副本，离开页面再回来就退回未解锁——
  // 同一个事实记两本账，出错只是时间问题。
  const isOwned = (s: Series) => s.skins.every(id => DB.skins.find(x => x.id === id)?.unlocked);
  const unlock = (s: Series) => {
    if (!FEATURES.payments) return; // 没接 StoreKit 之前，不做假购买
    s.skins.forEach(id => { const sk = DB.skins.find(x => x.id === id); if (sk) sk.unlocked = true; });
    commit();
  };
  return (
    <View style={[s5.scene, { backgroundColor: at.base }]}>
      <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant={period} /></View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.glow }]} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.vignette }]} pointerEvents="none" />
      <SceneTopBar title="潮玩系列" onBack={nav.back} />
      <ScrollView style={s5.scroll} contentContainerStyle={{ paddingHorizontal: SP.padX, paddingBottom: SP.block, gap: SP.l }} showsVerticalScrollIndicator={false}>
        {DB.series.map(s => {
          const owned = isOwned(s);
          const tint = skinTint(DB.skins.find(x => x.id === s.skins[0])?.name);
          return (
            <Glass key={s.id} style={s5.card}>
              <Breathe><TimoCharacter size={132} tint={tint} mood={owned ? 'great' : 'flat'} /></Breathe>
              <Spread>
                <Txt style={s5.name}>{s.name}</Txt>
                {owned ? <Badge title="已拥有" icon="check" /> : <Badge title={'¥' + s.price} tone="new" />}
              </Spread>
              <Txt style={s5.scenes}>解锁场景：{s.unlockScenes.join(' · ')}</Txt>
              {owned ? (
                <Btn title="去装扮" ghost onPress={() => nav.go('16')} />
              ) : FEATURES.payments ? (
                <Btn title={'解锁 ¥' + s.price} icon="gift" onPress={() => unlock(s)} />
              ) : (
                <Btn title="内购暂未开放" ghost disabled />
              )}
            </Glass>
          );
        })}
        <Txt style={s5.note}>解锁只影响苔米的世界，不会读取你的任何数据。</Txt>
      </ScrollView>
    </View>
  );
}

const s5 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  scroll: { flex: 1 },
  card: { alignItems: 'center', gap: SP.l },
  name: { ...TYPE.title, color: C.textPrimary },
  scenes: { fontSize: 13, color: C.textSecondary, textAlign: 'center', lineHeight: 19 },
  note: { ...TYPE.micro, color: C.textTertiary, textAlign: 'center' },
});

/* ============ 06 我的苔米 · 关系现场（presence-first） ============
   范式：不做"账号 / 设置中心"。整屏是苔米生活的世界，它呼吸着、在场；
   你和它的关系用轻声文案说出，不做 KPI 数字块；
   功能入口是浮在场景上的玻璃钮，而不是 iOS 设置列表。 */
export function S06() {
  const nav = useNav();
  const c = activeCharacter();
  const mood = currentMood();
  const period = periodOf();
  const at = ATMOS[period];
  // 切换当前数字生命：只改数据，重渲染由 store 广播完成，不需要本屏记得刷新
  const pick = (id: string) => { DB.activeCharacterId = id; commit(); };

  const entries: [string, string, string][] = [
    ['clock', '记录', S.records],
    ['palette', '装扮', S.dress],
    ['users', '生命', S.characters],
    ['scan', '好友', S.addFriend],
    ['bell', '通知', S.notifications],
    ['gift', '潮玩', S.series],
  ];
  return (
    <View style={[s6.scene, { backgroundColor: at.base }]}>
      {/* 背景：它生活的苔原，而非白底卡片 */}
      <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant={period} /></View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.glow }]} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.vignette }]} pointerEvents="none" />

      {/* 浮层：背景不截获交互，按钮自身可点 */}
      <View style={s6.layer} pointerEvents="box-none">
        {/* 顶：退后栏，轻声标题 */}
        <SceneTopBar title="我的苔米" onBack={nav.back} />

        {/* 中：在场 —— 它呼吸着，你和它的关系被轻声说出 */}
        <View style={s6.mid}>
          <Breathe><TimoCharacter size={196} mood={mood} /></Breathe>
          <Txt style={s6.name}>{c.name}</Txt>
          <Txt style={s6.rel}>你们相遇第 {c.bondDays} 天 · 它今天{moodLabel(mood)}</Txt>
          {/* 数字生命切换：轻药丸，而非列表 */}
          <Row gap={SP.s} style={s6.switchRow}>
            {DB.characters.map(ch => (
              <Chip key={ch.id} title={ch.name} active={ch.id === DB.activeCharacterId} onPress={() => pick(ch.id)} />
            ))}
          </Row>
        </View>

        {/* 底：玻璃浮层入口（横向聚合，不做设置列表） */}
        <View style={s6.bottom}>
          <Glass style={s6.dock}>
            {entries.map(e => (
              <TouchableOpacity key={e[1]} activeOpacity={0.85} onPress={() => nav.go(e[2])} style={s6.entry}>
                <View style={s6.entryIco}><Icon name={e[0]} size={22} color={C.brand} /></View>
                <Txt style={s6.entryLbl}>{e[1]}</Txt>
              </TouchableOpacity>
            ))}
          </Glass>
          <Row gap={SP.l} style={s6.about}>
            <TouchableOpacity onPress={() => nav.go(S.timeline)}><Txt style={s6.aboutTxt}>它的一天</Txt></TouchableOpacity>
            <View style={s6.dot} />
            <TouchableOpacity onPress={() => nav.go(S.visit)}><Txt style={s6.aboutTxt}>来看它的朋友</Txt></TouchableOpacity>
          </Row>
          {FEATURES.specDocs ? (
            <Row gap={SP.l} style={s6.about}>
              <TouchableOpacity onPress={() => nav.go(S.spec)}><Txt style={s6.aboutTxt}>设计规范</Txt></TouchableOpacity>
              <View style={s6.dot} />
              <TouchableOpacity onPress={() => nav.go(S.ipManual)}><Txt style={s6.aboutTxt}>IP 角色手册</Txt></TouchableOpacity>
            </Row>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const s6 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, paddingHorizontal: SP.padX, paddingBottom: SP.block },
  mid: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SP.m },
  name: { fontSize: 30, fontWeight: '800', color: '#F2F4EC', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 1 } },
  rel: { fontSize: 14, color: 'rgba(242,244,236,0.9)', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  switchRow: { flexWrap: 'wrap', justifyContent: 'center', marginTop: SP.s },
  bottom: { gap: SP.m },
  dock: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: SP.l, paddingHorizontal: SP.m },
  entry: { alignItems: 'center', gap: 6, flex: 1 },
  entryIco: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(156,190,121,0.16)', alignItems: 'center', justifyContent: 'center' },
  entryLbl: { fontSize: 12, fontWeight: '600', color: 'rgba(242,244,236,0.92)' },
  about: { justifyContent: 'center' },
  aboutTxt: { fontSize: 12, color: 'rgba(242,244,236,0.62)' },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(242,244,236,0.45)' },
});

/* ============ 07 首次激活 · NFC 配对时刻 ============ */
export function S07() {
  const nav = useNav();
  const [name, setName] = useState('');
  const activate = () => {
    DB.user.nickname = name.trim() || '小满';
    DB.user.activated = true;
    commit();
    nav.go('01');
  };
  const period = periodOf();
  const at = ATMOS[period];
  return (
    <View style={[s7.scene, { backgroundColor: at.base }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.glow }]} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.vignette }]} pointerEvents="none" />
      <SceneTopBar onBack={nav.back} />

      <View style={s7.mid}>
        <Breathe><TimoCharacter size={190} mood="great" /></Breathe>
        <Txt style={s7.title}>{FEATURES.nfcClaim ? '把手机靠近苔米' : '认领你的苔米'}</Txt>
        <Txt style={s7.desc}>
          {FEATURES.nfcClaim ? '读一次标签，它就知道自己归你了' : '给它起个名字，从今天起它就在那片苔原上过自己的日子'}
        </Txt>
        <Glass style={s7.input}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="给它起个名字（可留空）"
            placeholderTextColor={C.textTertiary}
            style={[TYPE.bodyBold, { color: C.textPrimary, textAlign: 'center' }]}
          />
        </Glass>
        <Btn title="开始认领" icon={FEATURES.nfcClaim ? 'nfc' : 'leaf'} onPress={activate} />
        <Glass style={s7.note}>
          <Txt style={s7.noteTxt}>
            认领后每天会有 {PRODUCT.dailyMinClips}–{PRODUCT.dailyMaxClips} 帧它自己的生活，每帧保留 {PRODUCT.clipTTLHours} 小时。
            我们只在你同意后发通知，不要定位、不要通讯录、不要相册以外的任何权限。
          </Txt>
        </Glass>
        <Txt style={s7.micro}>一个账号最多同时照料 {PRODUCT.maxCharacters} 只数字生命。</Txt>
      </View>
    </View>
  );
}

const s7 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  mid: { position: 'absolute', top: '16%', left: 0, right: 0, alignItems: 'center', paddingHorizontal: SP.padX, gap: SP.l },
  title: { fontSize: 24, fontWeight: '700', color: '#F2F4EC', textAlign: 'center' },
  desc: { fontSize: 14, color: 'rgba(242,244,236,0.85)', textAlign: 'center', marginBottom: SP.m },
  input: { width: '100%', paddingVertical: 4, paddingHorizontal: SP.l },
  note: { width: '100%', paddingVertical: 14 },
  noteTxt: { fontSize: 13, color: 'rgba(242,244,236,0.85)', textAlign: 'center', lineHeight: 20 },
  micro: { fontSize: 11, color: 'rgba(242,244,236,0.6)', textAlign: 'center' },
});

/* ============ 08 组件与通知（在场式） ============ */
export function S08() {
  const nav = useNav();
  const t = DB.runtime.settings;
  const today = todayView();
  // 只改数据：store 会把变化广播给所有订阅了数据版本的屏
  const flip = (k: keyof typeof t) => {
    DB.runtime.settings = { ...DB.runtime.settings, [k]: !DB.runtime.settings[k] };
    commit();
  };
  const period = periodOf();
  const at = ATMOS[period];
  return (
    <View style={[s8.scene, { backgroundColor: at.base }]}>
      <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant={period} /></View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.glow }]} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.vignette }]} pointerEvents="none" />
      <SceneTopBar title="组件与通知" onBack={nav.back} />
      <ScrollView style={s8.scroll} contentContainerStyle={{ paddingHorizontal: SP.padX, paddingBottom: SP.block, gap: SP.m }} showsVerticalScrollIndicator={false}>
        {FEATURES.homeWidget ? (
          <Glass style={s8.widget}>
            <Breathe><TimoCharacter size={96} mood="good" /></Breathe>
            <Txt style={s8.widgetTxt}>每小时换一帧，缓存 1 张图 + 1 行文案</Txt>
            <Btn title="添加到手机桌面" icon="phone" onPress={() => nav.go(S.widget)} />
          </Glass>
        ) : (
          /* WidgetKit 还没接进 Xcode target，所以这里不放一个点了没反应的按钮。
             换成同样有用、且真实的东西：今天的下一段什么时候来。 */
          <Glass style={s8.widget}>
            <Breathe><TimoCharacter size={96} mood="good" /></Breathe>
            <Txt style={s8.widgetTxt}>
              {today.next
                ? `下一段在 ${clockTime(today.next.time)} 左右，还有 ${today.remaining} 帧没到`
                : `今天 ${today.total} 帧都来过了，明天又是新的一天`}
            </Txt>
            <Txt style={s8.widgetSub}>它按自己的节奏活，不等你打开，也不为你赶进度</Txt>
          </Glass>
        )}

        <SectionLabel>通知</SectionLabel>
        <GlassRow icon="map" title="换地点时告诉我" sub="苔米出门或回家" toggle={<Toggle on={t.place} onToggle={() => flip('place')} />} />
        <GlassRow icon="heart" title="心情跨档时告诉我" sub="高兴或低落时才打扰" toggle={<Toggle on={t.mood} onToggle={() => flip('mood')} />} />
        <GlassRow icon="users" title="有朋友来访" sub="串门开始时提醒" toggle={<Toggle on={t.visit} onToggle={() => flip('visit')} />} />
        <GlassRow icon="clock" title="48 小时没打开时提醒" sub="怕你把它忘了" toggle={<Toggle on={t.idle} onToggle={() => flip('idle')} />} />
        <Txt style={s8.quiet}>每天最多 3 条 · 23:00–08:00 不打扰</Txt>
      </ScrollView>
    </View>
  );
}

const s8 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  scroll: { flex: 1 },
  widget: { alignItems: 'center', gap: SP.l },
  widgetTxt: { ...TYPE.caption, color: C.textSecondary, textAlign: 'center' },
  widgetSub: { ...TYPE.micro, color: C.textTertiary, textAlign: 'center' },
  quiet: { ...TYPE.micro, color: C.textTertiary, textAlign: 'center', marginTop: SP.s },
});

/* ============ 09 好友来访（在场式） ============ */
export function S09() {
  const nav = useNav();
  const v = DB.visits.find(x => x.id === nav.params?.visitId) || DB.visits[0];
  return (
    <View style={s9.scene}>
      <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant="dusk" /></View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: ATMOS.dusk.vignette }]} pointerEvents="none" />
      <SceneTopBar title="好友来访" onBack={nav.back} />
      <ScrollView style={s9.scroll} contentContainerStyle={{ paddingHorizontal: SP.padX, paddingBottom: SP.block, gap: SP.l }} showsVerticalScrollIndicator={false}>
        <Glass style={s9.head}>
          <Breathe><TimoCharacter size={104} mood="good" /></Breathe>
          <View style={{ alignItems: 'center', gap: 3 }}>
            <Txt style={s9.headTitle}>{v.visitorName} 来过</Txt>
            <Txt style={s9.headSub}>{relTime(v.at)} · 主人是 {v.ownerName}</Txt>
          </View>
        </Glass>
        <Txt style={s9.whisper}>它俩在门口蹭了一会儿，然后一起滚下了山坡。</Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SP.m, paddingHorizontal: SP.padX }}>
          {v.moments.map((m, i) => (
            <View key={i} style={s9.moment}>
              {m.thumbUrl ? (
                <Image source={{ uri: m.thumbUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <MomentArt seed={v.id + '-' + i} mood="good" w="100%" h={200} />
              )}
              <View style={s9.momentCap}>
                <Txt style={s9.momentTxt}>{m.caption}</Txt>
                <Txt style={s9.momentSub}>{clockTime(m.time)}</Txt>
              </View>
            </View>
          ))}
        </ScrollView>
        <Btn title="去回访" icon="dice" onPress={() => nav.go('19')} />
        <Txt style={s9.priv}>串门只共享苔米的虚拟世界，不共享你的位置</Txt>
      </ScrollView>
    </View>
  );
}

const s9 = StyleSheet.create({
  scene: { flex: 1, overflow: 'hidden' },
  scroll: { flex: 1 },
  head: { alignItems: 'center', gap: SP.l },
  headTitle: { ...TYPE.title, color: C.textPrimary },
  headSub: { ...TYPE.micro, color: C.textSecondary },
  whisper: { ...TYPE.body, color: C.textSecondary, textAlign: 'center', lineHeight: 21 },
  moment: { width: 220, height: 200, borderRadius: R.card, overflow: 'hidden', backgroundColor: C.tileGreen, position: 'relative' },
  momentCap: { position: 'absolute', left: SP.l, right: SP.l, bottom: SP.l, gap: 2 },
  momentTxt: { fontSize: 15, fontWeight: '700', color: '#FFF' },
  momentSub: { fontSize: 12, color: 'rgba(255,255,255,0.85)' },
  priv: { ...TYPE.micro, color: C.textTertiary, textAlign: 'center' },
});
