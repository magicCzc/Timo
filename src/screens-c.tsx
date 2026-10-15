// 苔米 Timo · 屏 20–22（台账风格 · 对标 sowii 的手账相册）
//
// 这三屏是「它对你世界的反应」这条链路的全部：
//   20 互动记录 —— 你做了什么 / 它怎么回应，按日期成对排布
//   21 召唤出镜 —— 相机取景器里把苔米放到你的画面里，按下快门，它回你一句话
//   22 故事卡片 —— 开启故事后它第二天出门，回来带一件纪念品（跨天钩子）
//
// 出镜不做像素合成：只记录构图参数（位置 + 缩放），展示时实时叠加渲染。
// 好处是零额外依赖、照片保持原图清晰度；代价是分享到外部时才需要真合成（后续再补）。
import React, { useState, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput,
  Animated, PanResponder, Dimensions, Image,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { C, PAPER, PAPER_TYPE, PAPER_R } from './tokens';
import { useNav } from './nav';
import { Icon } from './ui';
import {
  activeCharacter, interactions, addInteraction, stickNote, pendingNotes, currentMood,
  trips, activeTrip, startTrip, claimSouvenir, souvenirs,
} from './data';
import { STORIES, storyOf, countdownTo, departLine, returnLine } from './story';
import { TimoCharacter } from './art';
import { stageLine, inviteCta } from './respond';
import { dayISO, periodOf, type ClipKey, type Mood } from './model';
import { hashSeed } from './model';

/** 故事/好友/纪念品封面：按 id 哈希到 5 段 live 之一，让每个故事各有自己的图。
 *  5 段：wake / drink / sun / leaf / sleep。 */
const CLIPS: ClipKey[] = ['wake', 'drink', 'sun', 'leaf', 'sleep'];
const clipFor = (id: string): ClipKey => CLIPS[hashSeed(id) % CLIPS.length];
import {
  PaperScreen, PaperTopBar, Polaroid, NoteCard, DayDivider, ReplyRow, MineRow, PaperEmpty, PaperButton, Stamp,
  TimoSticker, Tape, DeskProps,
} from './ledger';
import { notifyNow } from './notifications';
import { shareNow } from './share';
import { FEATURES, S } from './config';

const { width: W } = Dimensions.get('window');

/* ============ 20 互动记录 ============ */
export function S20() {
  const nav = useNav();
  const [note, setNote] = useState('');
  const [writing, setWriting] = useState(false);
  const list = interactions();
  const pending = pendingNotes();

  // 按自然日分组
  const days: { key: string; label: string; items: typeof list }[] = [];
  list.forEach(i => {
    const key = dayISO(i.at);
    const last = days[days.length - 1];
    const d = new Date(i.at);
    const label = `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
    if (last && last.key === key) last.items.push(i);
    else days.push({ key, label, items: [i] });
  });

  const send = () => {
    const t = note.trim();
    if (!t) return;
    stickNote(t);
    setNote('');
    setWriting(false);
  };

  return (
    <PaperScreen>
      <View style={s20.bar}>
        <TouchableOpacity onPress={nav.back} style={s20.back}>
          <Icon name="back" size={20} color={PAPER.ink} />
        </TouchableOpacity>
        <Text style={s20.barTitle}>全部记录</Text>
        <TouchableOpacity onPress={() => nav.go(S.summon)} style={s20.barBtn}>
          <Icon name="camera" size={19} color={PAPER.mossDeep} />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 24, gap: 4, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        {list.length === 0 ? (
          <PaperEmpty
            title="还没有和苔米的往来"
            sub="用相机召唤它出镜，或者给它贴张小纸条。它看到就会回你。"
            icon="camera"
          />
        ) : (
          days.map(day => (
            <View key={day.key}>
              <DayDivider label={day.label} />
              {day.items.map(i => {
                const m = currentMood(i.at);
                return (
                  <View key={i.id} style={s20.pair}>
                    <MineRow text={i.mineText} at={i.at} uri={i.mineUri} stage={i.stage} mood={m} />
                    <ReplyRow caption={i.replyText} at={i.at + 60000} mood={m} seed={i.id} />
                    <View style={s20.pairLine} />
                  </View>
                );
              })}
            </View>
          ))
        )}

        {pending.length ? (
          <View style={{ marginTop: 18 }}>
            <DayDivider label={`等着回的 ${pending.length} 张纸条`} />
            <Text style={s20.hint}>它还在忙自己的事，等下一段生活发生时会回你</Text>
            {pending.map(n => <NoteCard key={n.id} text={n.text} at={n.at} pinned />)}
          </View>
        ) : null}
      </ScrollView>

      {/* 贴纸条 */}
      <View style={s20.composer}>
        {writing ? (
          <View style={s20.composerBox}>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="想跟它说点什么…"
              placeholderTextColor={PAPER.ink3}
              multiline
              style={s20.input}
            />
            <View style={s20.composerRow}>
              <PaperButton title="取消" tone="paper" onPress={() => { setWriting(false); setNote(''); }} />
              <PaperButton title="贴上去" icon="check" onPress={send} />
            </View>
          </View>
        ) : (
          <PaperButton title="给苔米贴张纸条" icon="leaf" onPress={() => setWriting(true)} />
        )}
      </View>
    </PaperScreen>
  );
}

/* ============ 21 召唤出镜 ============ */
export function S21() {
  const nav = useNav();
  const [permission, requestPermission] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const clip = (nav.params?.clip ?? 'drink') as ClipKey;
  const c = activeCharacter();
  const mood = currentMood();

  // 拖拽：用「基准点 + 手势增量」直接 setValue。
  // 老写法在 release 时 extractOffset() 会把位移搬进 _offset 并把 _value 清零，
  // 之后 keep() 读 _value 存进 stage 永远是 (0,0)——照片里苔米的位置就丢了。
  const pan = useRef(new Animated.ValueXY()).current;
  const base = useRef({ x: 0, y: 0 });
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        base.current = { x: (pan.x as any)._value ?? 0, y: (pan.y as any)._value ?? 0 };
      },
      onPanResponderMove: (_e, g) => {
        pan.setValue({ x: base.current.x + g.dx, y: base.current.y + g.dy });
      },
    }),
  ).current;

  const [scale, setScale] = useState(1);
  const [shot, setShot] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [shared, setShared] = useState(false);
  const savedRef = useRef(false);

  const shoot = async () => {
    if (!cam.current) return;
    setSaving(true);
    try {
      const photo = await cam.current.takePictureAsync({ quality: 0.85 });
      if (photo?.uri) setShot(photo.uri);
    } catch {
      setShot(null);
    } finally {
      setSaving(false);
    }
  };

  /** 存进「全部记录」。stage 记下它在画面里的位置，记录页据此实时叠加渲染 */
  const saveRecord = () => {
    if (!shot || savedRef.current) return;
    savedRef.current = true;
    const x = (pan.x as any)._value ?? 0;
    const y = (pan.y as any)._value ?? 0;
    addInteraction({
      kind: 'photo',
      mineText: '召唤苔米出镜',
      mineUri: shot,
      replyText: stageLine(shot, clip),
      replyClip: clip,
      stage: { x, y, scale },
    });
    notifyNow('苔米出镜了', stageLine(shot, clip));
  };

  const keep = () => {
    saveRecord();
    nav.go(S.records);
  };

  const share = async () => {
    if (!shot) return;
    saveRecord(); // 分享即留下：这一刻进了记录，也进了分享
    if (!FEATURES.shareLink) return;
    setShared(true);
    await shareNow({ t: c.name, m: stageLine(shot, clip), c: '召唤出镜', s: periodOf(), k: 'memory' });
  };

  if (!permission) return <PaperScreen />;
  if (!permission.granted) {
    return (
      <PaperScreen style={{ alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <Text style={PAPER_TYPE.title}>需要相机权限</Text>
        <Text style={[PAPER_TYPE.caption, { textAlign: 'center', marginTop: 8 }]}>
          召唤苔米出镜要用相机。给它权限，它才能站进你的画面里。
        </Text>
        <View style={{ marginTop: 20 }}>
          <PaperButton title="允许使用相机" icon="camera" onPress={requestPermission} />
        </View>
      </PaperScreen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.black }}>
      {shot ? (
        <View style={StyleSheet.absoluteFill}>
          <Image source={{ uri: shot }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <Animated.View
            style={[s21.stage, { transform: [{ translateX: pan.x }, { translateY: pan.y }, { scale }] }]}
            {...panResponder.panHandlers}
          >
            <TimoCharacter size={130} mood={mood} />
          </Animated.View>
        </View>
      ) : (
        <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" />
      )}

      {!shot ? (
        <Animated.View
          style={[s21.stage, { transform: [{ translateX: pan.x }, { translateY: pan.y }, { scale }] }]}
          {...panResponder.panHandlers}
        >
          <TimoCharacter size={130} mood={mood} />
        </Animated.View>
      ) : null}

      <View style={s21.top}>
        <TouchableOpacity onPress={nav.back} style={s21.roundBtn}>
          <Icon name="back" size={20} color={C.white} />
        </TouchableOpacity>
        <Text style={s21.topTitle}>{shot ? '它已经站进去了' : inviteCta(c.name, clip)}</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={s21.bottom}>
        {shot ? (
          <>
            <Text style={s21.say}>{stageLine(shot, clip)}</Text>
            <View style={s21.btnRow}>
              <TouchableOpacity onPress={() => { setShot(null); setShared(false); savedRef.current = false; }} style={s21.textBtn}>
                <Text style={s21.textBtnTxt}>重拍</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={keep} style={s21.shutter}>
                <Icon name="check" size={26} color={C.white} />
              </TouchableOpacity>
              <TouchableOpacity onPress={share} style={s21.textBtn}>
                <Text style={s21.textBtnTxt}>{shared ? '已分享' : '分享'}</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            <Text style={s21.tip}>拖一拖，把它放到你想让它站的地方</Text>
            <View style={s21.btnRow}>
              <TouchableOpacity onPress={() => setScale(v => Math.max(0.6, v - 0.15))} style={s21.roundBtn}>
                <Text style={s21.roundTxt}>−</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={shoot} style={s21.shutter} disabled={saving}>
                <Text style={s21.shutterTxt}>{saving ? '…' : ''}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setScale(v => Math.min(1.8, v + 0.15))} style={s21.roundBtn}>
                <Text style={s21.roundTxt}>+</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

/* ============ 22 故事卡片（跨天钩子） ============
   对标 sowii 的「菇的故事」：整页牛皮纸 + 卡纸故事封面（海报式）+ 桌面文具平铺。
   它不是"一列拍立得 + 按钮"，而是一张摊开的桌子——道具不参与交互，只负责气氛。 */
export function S22() {
  const nav = useNav();
  const trip = activeTrip();
  const waiting = trips().filter(t => t.state === 'back' && !t.claimed);
  const got = souvenirs();

  /** 故事封面：大幅卡纸 + 斜胶带 + 一张"溢出"的苔米贴纸（sowii 的破框感）
   *  走 clip：让 3 个故事各自落到不同 live 段（不再是 dusk 同款） */
  const Cover = ({ seed, mood = 'good', cap, sub, stickerMood = 'good', stickerLeft, clip }: {
    seed: string; mood?: Mood; cap: string; sub?: string; stickerMood?: Mood; stickerLeft?: boolean; clip?: ClipKey;
  }) => (
    <View style={s22.cover}>
      <Tape rotate={-4} width={78} top={-9} left={30} />
      <Polaroid seed={seed} mood={mood} clip={clip} h={214} w={120} caption={cap} tape={false} />
      {sub ? <Text style={s22.coverSub}>{sub}</Text> : null}
      <TimoSticker
        mood={stickerMood} size={72} rotate={stickerLeft ? -9 : 9}
        style={stickerLeft
          ? { position: 'absolute', left: -6, bottom: 4 }
          : { position: 'absolute', right: -6, bottom: 4 }}
      />
    </View>
  );

  return (
    <PaperScreen texture="kraft">
      <PaperTopBar title="故事" onBack={nav.back} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 44, gap: 16 }} showsVerticalScrollIndicator={false}>
        {/* 桌面道具：斜放的尺子与铅笔。不参与交互，只说明"这是一张桌子"。 */}
        <DeskProps rotate={-7} rulerWidth={196} style={{ alignSelf: 'flex-end' }} />

        <View style={s22.head}>
          <Text style={s22.kicker}>它的一段奇遇</Text>
          <Text style={s22.big}>故事</Text>
          <Text style={PAPER_TYPE.hand}>
            每张故事卡，都是苔米的一次出门。开启后它第二天出发，回来会带回一件纪念品。
          </Text>
        </View>

        {trip ? (
          <View style={s22.block}>
            <Cover seed={storyOf(trip.storyId).coverSeed} clip={clipFor(trip.storyId)} mood="flat" cap="它出门了" stickerMood="low" stickerLeft />
            <Text style={s22.line}>{storyOf(trip.storyId).name} · {countdownTo(trip.returnAt)}回来</Text>
            <Text style={PAPER_TYPE.hand}>{departLine(trip.id)}</Text>
            <NoteCard text="它不在的这段时间，生活流会安静下来。回来那天会带回一件东西。" />
          </View>
        ) : null}

        {waiting.map(t => (
          <View key={t.id} style={s22.block}>
            <Cover seed={storyOf(t.storyId).coverSeed} clip={clipFor(t.storyId)} mood="great" cap="它回来了" />
            <Text style={s22.line}>{returnLine(t.id)}</Text>
            <PaperButton title={`收下「${t.souvenir}」`} icon="gift" onPress={() => claimSouvenir(t.id)} />
          </View>
        ))}

        <DayDivider label="开启一段故事" />
        {STORIES.map(st => (
          <View key={st.id} style={s22.block}>
            <Cover seed={st.coverSeed} clip={clipFor(st.id)} mood="good" cap={st.name} sub={st.subtitle} />
            <PaperButton
              title={trip ? '它还在路上' : `开启 · ${st.days} 天后回来`}
              icon="map"
              disabled={!!trip}
              onPress={() => startTrip(st.id)}
            />
          </View>
        ))}

        <View>
          <DayDivider label={`纪念品 ${got.length}`} />
          <View style={s22.stamps}>
            {got.map((g, i) => {
              const d = new Date(g.at);
              return <Stamp key={i} title={g.name} sub={`${d.getMonth() + 1} 月 ${d.getDate()} 日`} got />;
            })}
            {Array.from({ length: Math.max(0, 6 - got.length) }).map((_, i) => (
              <Stamp key={'empty-' + i} title="还没拿到" />
            ))}
          </View>
        </View>
      </ScrollView>
    </PaperScreen>
  );
}

const s20 = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10,
    borderBottomWidth: 1, borderBottomColor: PAPER.hairline,
  },
  back: { width: 34, height: 34, borderRadius: 17, backgroundColor: PAPER.sunken, alignItems: 'center', justifyContent: 'center' },
  barTitle: { flex: 1, ...PAPER_TYPE.title, fontSize: 17 },
  barBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: PAPER.mossWash, alignItems: 'center', justifyContent: 'center' },
  pair: { paddingVertical: 4 },
  pairLine: { height: 1, backgroundColor: PAPER.hairline, marginTop: 8 },
  hint: { ...PAPER_TYPE.micro, marginBottom: 8 },
  composer: { paddingHorizontal: 18, paddingBottom: 18, paddingTop: 10, borderTopWidth: 1, borderTopColor: PAPER.hairline },
  composerBox: { gap: 10 },
  input: {
    ...PAPER_TYPE.body, minHeight: 62, backgroundColor: PAPER.note, borderRadius: 10, padding: 12,
    borderWidth: 1, borderColor: PAPER.dashline, borderStyle: 'dashed', textAlignVertical: 'top',
  },
  composerRow: { flexDirection: 'row', gap: 10 },
});

const s22 = StyleSheet.create({
  block: { gap: 8 },
  line: { ...PAPER_TYPE.body, fontWeight: '600', color: PAPER.ink },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // 摊开的桌面：大标题 + 大幅卡纸封面 + 溢出贴纸
  head: { gap: 6, paddingBottom: 2 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, color: PAPER.mossDeep },
  big: { ...PAPER_TYPE.display, fontSize: 30, lineHeight: 38 },
  cover: { alignItems: 'center', gap: 8, paddingTop: 6 },
  coverSub: { ...PAPER_TYPE.hand, textAlign: 'center' },
});

const s21 = StyleSheet.create({
  top: {
    position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 18, paddingHorizontal: 18,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: C.white },
  roundBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.42)',
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)',
  },
  roundTxt: { fontSize: 20, fontWeight: '700', color: C.white },
  stage: { position: 'absolute', left: W / 2 - 65, top: '38%' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 14, paddingBottom: 34 },
  tip: { fontSize: 13, color: 'rgba(255,255,255,0.86)' },
  say: {
    fontSize: 15, color: C.white, textAlign: 'center', paddingHorizontal: 32, lineHeight: 22,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 },
  },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 26 },
  shutter: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: 'rgba(0,0,0,0.25)',
  },
  shutterTxt: { color: PAPER.inkDeep, fontWeight: '700' },
  textBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  textBtnTxt: { color: C.white, fontSize: 14, fontWeight: '600' },
});
