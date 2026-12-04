// 苔米 Timo · 屏 21–22（台账风格 · 对标 sowii 的手账相册）
//
//   21 召唤出镜 —— 相机取景器里把苔米放到你的画面里，按下快门，它回你一句话
//   22 短途档案 —— 它自己决定出门（20–90 分钟），本屏只记录它去过的地方与带回的东西
//
// 出镜不做像素合成：只记录构图参数（位置 + 缩放），展示时实时叠加渲染。
// 好处是零额外依赖、照片保持原图清晰度；代价是分享到外部时才需要真合成（后续再补）。
// v0.2 砍屏：20 全部记录已下线（互动记录随「它不回应」红线一并冻结）。
import React, { useState, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Animated, PanResponder, Dimensions, Image,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { C, PAPER, PAPER_TYPE } from './tokens';
import { useNav } from './nav';
import { Icon } from './ui';
import {
  activeCharacter, addInteraction, currentMood, syncNow,
  awayNow, awayTrips, souvenirs,
} from './data';
import { storyOf, countdownTo } from './story';
import { TimoCharacter } from './art';
import { stageLine, inviteCta } from './respond';
import { periodOf, type ClipKey, type Mood } from './model';
import { hashSeed } from './model';

/** 故事/好友/纪念品封面：按 id 哈希到 5 段 live 之一，让每个故事各有自己的图。
 *  5 段：wake / drink / sun / leaf / sleep。 */
const CLIPS: ClipKey[] = ['wake', 'drink', 'sun', 'leaf', 'sleep'];
const clipFor = (id: string): ClipKey => CLIPS[hashSeed(id) % CLIPS.length];
import {
  PaperScreen, PaperTopBar, Polaroid, NoteCard, DayDivider, PaperButton, Stamp,
  TimoSticker, Tape, DeskProps,
} from './ledger';
import { notifyNow } from './notifications';
import { shareNow, saveToAlbum } from './share';
import { FEATURES } from './config';

const { width: W } = Dimensions.get('window');

/* ============ 20 全部记录 · 已下线（v0.2 砍屏：互动记录随「它不回应」红线冻结） ============ */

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
  const [savedShot, setSavedShot] = useState(false);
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
  const saveRecord = async () => {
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
    await syncNow(); // v4：出镜照是用户最在意的一条，不等心跳，立刻上云
  };

  const keep = async () => {
    await saveRecord();
    // v0.2：记录页已下线，留存后回到出镜取景器（快门即确认）
    nav.back();
  };

  const share = async () => {
    if (!shot) return;
    await saveRecord(); // 分享即留下：这一刻进了记录，也进了分享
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
              <TouchableOpacity onPress={() => { setShot(null); setShared(false); setSavedShot(false); savedRef.current = false; }} style={s21.textBtn}>
                <Text style={s21.textBtnTxt}>重拍</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={keep} style={s21.shutter}>
                <Icon name="check" size={26} color={C.white} />
              </TouchableOpacity>
              {/* v0.3（3.1）：合照存进系统相册 —— 相机产出必须真的能带回家 */}
              <TouchableOpacity
                onPress={async () => { if (shot && await saveToAlbum(shot)) setSavedShot(true); }}
                style={s21.textBtn}>
                <Text style={s21.textBtnTxt}>{savedShot ? '已存相册' : '存相册'}</Text>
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

/* ============ 22 短途档案（v0.2 由「故事卡片 · 跨天钩子」改） ============
   对标 sowii 的「菇的故事」：整页牛皮纸 + 卡纸故事封面（海报式）+ 桌面文具平铺。
   它不是"一列拍立得 + 按钮"，而是一张摊开的桌子——道具不参与交互，只负责气氛。
   v0.2：出门改 20–90 分钟且由系统随机（圣经 §3.3），本屏不再有"开启"按钮，
   只记录它去过的那些地方与带回来的东西。 */
export function S22() {
  const nav = useNav();
  // v0.2：出门由排片引擎按 seed 决定（20–90 分钟）。awayNow = 此刻正在窗口内
  const away = awayNow();
  const got = souvenirs();
  const fmtClock = (ts: number) => {
    const d = new Date(ts);
    const m = d.getMinutes();
    return `${d.getHours()}:${m < 10 ? '0' + m : m}`;
  };
  // 档案：已经回来过的那些短途（倒序）。纯引擎重算，无"领取"动作
  const archive = awayTrips().map(t => {
    const d = new Date(t.startedAt);
    return {
      id: t.id, storyId: t.storyId, souvenir: t.souvenir,
      day: `${d.getMonth() + 1} 月 ${d.getDate()} 日`,
      window: `${fmtClock(t.startedAt)}–${fmtClock(t.returnAt)}`,
      minutes: Math.round((t.returnAt - t.startedAt) / 60000),
    };
  });

  /** 故事封面：大幅卡纸 + 斜胶带 + 一张"溢出"的苔米贴纸（sowii 的破框感）
   *  走 clip：让 3 个故事各自落到不同 live 段（不再是 dusk 同款） */
  const Cover = ({ seed, mood = 'good', cap, sub, stickerMood = 'good', stickerLeft, clip }: {
    seed: string; mood?: Mood; cap: string; sub?: string; stickerMood?: Mood; stickerLeft?: boolean; clip?: ClipKey;
  }) => (
    <View style={s22.cover}>
      <Tape rotate={-4} width={78} top={-9} left={30} />
      <Polaroid seed={seed} mood={mood} clip={clip} h={214} w={286} caption={cap} tape={false} />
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

        {/* v0.2：本屏从「故事卡开启器」改为「短途档案册」。
            出门不再由苔友点开（圣经 §0.3），也不再有「收下纪念品」这个可领取动作。 */}
        <View style={s22.head}>
          <Text style={s22.kicker}>它出去过的那些地方</Text>
          <Text style={s22.big}>短途</Text>
          <Text style={PAPER_TYPE.hand}>
            它偶尔会出去一会儿，二十分钟到一小时半不等，什么时候出去说不准。回来时会带点东西。
          </Text>
        </View>

        {away ? (
          <View style={s22.block}>
            <Cover seed={storyOf(away.storyId).coverSeed} clip={clipFor(away.storyId)} mood="flat" cap="它出去了" stickerMood="low" stickerLeft />
            <Text style={s22.line}>{away.storyName} · {countdownTo(away.endAt)}回来</Text>
            <Text style={PAPER_TYPE.hand}>{fmtClock(away.startAt)}–{fmtClock(away.endAt)} · 出去了 {away.minutes} 分钟</Text>
            <NoteCard text="这段时间它不在家，一会儿就回来。" />
          </View>
        ) : null}

        <DayDivider label={`去过的地方 ${archive.length}`} />
        {archive.map(t => (
          <View key={t.id} style={s22.block}>
            <Cover seed={storyOf(t.storyId).coverSeed} clip={clipFor(t.storyId)} mood="good" cap={storyOf(t.storyId).name} />
            <Text style={s22.line}>{t.day} · {t.window} · {t.minutes} 分钟</Text>
            {t.souvenir ? <Text style={PAPER_TYPE.hand}>带回「{t.souvenir}」</Text> : null}
          </View>
        ))}
        {!archive.length && !away ? <Text style={PAPER_TYPE.hand}>它还一次都没出过门。</Text> : null}

        <View>
          <DayDivider label={`带回来的 ${got.length}`} />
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
