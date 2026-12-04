// 苔米 Timo · 台账组件库（v3，对标 sowii 的手账相册）
//
// 设计来源：sowii 的界面不是"卡片列表"，是**一本被翻开的手账**——
// 纸有厚度、照片是压花相纸、留言是便利贴、条目之间贴着胶带。
// 我们把这套拟物搬过来，只把橙换成苔绿，做成"苔原的台账"。
//
// 使用范围：所有内容页（记录 / 纸条 / 装扮 / 功能面板）。
// 铺满视频的画面层（首页 live）继续用 src/ui.tsx 的深色玻璃原语，不要混用。
import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, ViewStyle, StyleProp, Dimensions } from 'react-native';
import { PAPER, PAPER_R, PAPER_SHADOW, PAPER_TYPE } from './tokens';
import { Icon } from './ui';
import { CLIP_POSTER } from './live';
import type { FrameClip } from './schedule';
import { TimoCharacter, MomentArt, MOOD_CUT } from './art';
import type { Mood } from './model';

/* 手账材质（见 tokens.TEXTURE）：纸纹 / 牛皮纹。
   平铺在内容页最底层，只提供颗粒与纤维，不改变色相。 */
const GRAIN = {
  paper: require('../assets/art/paper-grain.png'),
  kraft: require('../assets/art/kraft-grain.png'),
};

/* 召唤出镜的记录位图尺寸：照片 + 苔米实时叠加就在这个格子里重放 */
const { width: SW, height: SH } = Dimensions.get('window');
const SHOT_W = 200;
const SHOT_H = 150;

/* ---------------- 纸底容器 ---------------- */
/* 平铺的纸纹层：RN 没有 background-repeat，所以按容器真实尺寸铺一张 256 的网格。
   用 onLayout 拿尺寸，避免用窗口尺寸在嵌入容器里溢出。 */
function PaperTexture({ variant = 'paper' }: { variant?: 'paper' | 'kraft' }) {
  const [box, setBox] = React.useState({ w: 0, h: 0 });
  const src = GRAIN[variant];
  const cols = box.w ? Math.ceil(box.w / 256) : 0;
  const rows = box.h ? Math.ceil(box.h / 256) : 0;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={e => {
        const { width, height } = e.nativeEvent.layout;
        if (Math.abs(width - box.w) > 1 || Math.abs(height - box.h) > 1) setBox({ w: width, h: height });
      }}
    >
      {Array.from({ length: rows }).map((_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {Array.from({ length: cols }).map((__, c) => (
            <Image key={c} source={src} style={{ width: 256, height: 256 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

export function PaperScreen({ children, style, texture = 'paper' }: {
  children?: React.ReactNode; style?: StyleProp<ViewStyle>; texture?: 'paper' | 'kraft';
}) {
  return (
    <View style={[styles.screen, style]}>
      <PaperTexture variant={texture} />
      {children}
    </View>
  );
}

/* ---------------- 胶带 ---------------- */
/** 贴在卡片边上的一小条胶带。sowii 用它把照片"粘"在本子上 */
export function Tape({ rotate = -4, width = 62, top = -9, left }: { rotate?: number; width?: number; top?: number; left?: number }) {
  return (
    <View
      style={[
        styles.tape,
        { width, top, left, transform: [{ rotate: `${rotate}deg` }] },
      ]}
      pointerEvents="none"
    />
  );
}

/* ---------------- 苔米贴纸（真透明，「站在纸面上」） ----------------
   内容页要让"它在这儿"，就贴一张贴纸；不要放带底的方照片（会像一块污渍）。
   底部一道极淡的落地影，让它像被粘在纸上，而不是浮着。 */
export function TimoSticker({ mood = 'good', size = 120, rotate = 0, style }: {
  mood?: Mood; size?: number; rotate?: number; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ width: size, height: size, transform: [{ rotate: `${rotate}deg` }] }, style]}>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute', left: size * 0.22, right: size * 0.22, bottom: size * 0.03,
          height: size * 0.09, borderRadius: size * 0.045, backgroundColor: 'rgba(78,72,56,0.15)',
        }}
      />
      <Image source={MOOD_CUT[mood]} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
    </View>
  );
}

/* ---------------- 拍立得 / 压花相纸 ----------------
   优先级：uri > clip（与 S01 同源竖屏图）> seed+mood（5 张环境图哈希）
   ratio：图框宽/高比。clip 走竖屏 9/16，momentArt 走 16/9，正方形用 1。
   图永远 cover 填满，不会留白。 */
export function Polaroid({
  uri, seed, mood = 'good', h = 168, w, caption, onPress, tape = true, clip, ratio = 1,
}: {
  uri?: string | null; seed?: string; mood?: Mood; h?: number; w?: number; caption?: string; onPress?: () => void; tape?: boolean;
  clip?: FrameClip; ratio?: number;
}) {
  // 没传 w 时按 ratio 算；h 仍是图框"高"，w = h * ratio。
  const frameW = w ?? Math.round(h * ratio);
  const body = (
    <View style={styles.polaroid}>
      {tape ? <Tape rotate={-4} left={22} /> : null}
      <View style={[styles.photo, { width: frameW, height: h }]}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : clip ? (
          <Image source={CLIP_POSTER[clip]} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <MomentArt seed={seed ?? 'polaroid'} mood={mood} w="100%" h={h} />
        )}
      </View>
      {caption ? <Text style={styles.polaroidCap} numberOfLines={1}>{caption}</Text> : null}
    </View>
  );
  if (!onPress) return body;
  return <TouchableOpacity activeOpacity={0.9} onPress={onPress}>{body}</TouchableOpacity>;
}

/* ---------------- 苔笺（给苔米的小纸条） ---------------- */
export function NoteCard({ text, at, onPress, pinned }: { text: string; at?: number; onPress?: () => void; pinned?: boolean }) {
  const body = (
    <View style={[styles.note, pinned && styles.notePinned]}>
      <Tape rotate={3} width={48} left={undefined} />
      <Text style={styles.noteTxt}>{text}</Text>
      {at ? <Text style={styles.noteAt}>{new Date(at).getMonth() + 1} 月 {new Date(at).getDate()} 日</Text> : null}
    </View>
  );
  if (!onPress) return body;
  return <TouchableOpacity activeOpacity={0.9} onPress={onPress}>{body}</TouchableOpacity>;
}

/* ---------------- 日期分隔 ---------------- */
export function DayDivider({ label, right }: { label: string; right?: React.ReactNode }) {
  return (
    <View style={styles.divider}>
      <Text style={styles.dividerTxt}>{label}</Text>
      <View style={styles.dividerLine} />
      {right}
    </View>
  );
}

/* ---------------- 对话体记录行 ----------------
   sowii 的「全部记录」是"你做了什么 → 它怎么回应"的成对结构。
   这一行渲染的是角色的回应那一半（带头像 + 专属文案 + 媒体）。 */
export function ReplyRow({ caption, at, uri, seed, mood = 'good' }: {
  caption: string; at: number; uri?: string | null; seed?: string; mood?: Mood;
}) {
  const d = new Date(at);
  const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return (
    <View style={styles.reply}>
      <View style={styles.replyAvatar}>
        <TimoCharacter size={38} mood={mood} />
      </View>
      <View style={styles.replyBody}>
        <View style={styles.replyHead}>
          <Text style={styles.replyName}>苔米</Text>
          <Text style={styles.replyTime}>{t}</Text>
        </View>
        <Text style={styles.replyTxt}>{caption}</Text>
        <View style={styles.replyMedia}>
          {uri ? (
            <Image source={{ uri }} style={styles.replyThumb} resizeMode="cover" />
          ) : (
            <MomentArt seed={seed ?? String(at)} mood={mood} w={104} h={104} />
          )}
        </View>
      </View>
    </View>
  );
}

/** 用户那一半：我做了什么。
 *  带 stage 时渲染「照片 + 苔米实时叠加」——召唤出镜的记录要真的看得到它。
 *  stage 里存的是相机全屏上的位移，这里按屏幕比例映射进小格子。 */
export function MineRow({
  text, at, uri, stage, mood = 'good',
}: {
  text: string; at: number; uri?: string | null;
  stage?: { x: number; y: number; scale: number }; mood?: Mood;
}) {
  const d = new Date(at);
  const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return (
    <View style={styles.mine}>
      <Text style={styles.mineTxt}>{text}</Text>
      {uri ? (
        stage ? (
          <View style={[styles.mineThumb, { width: SHOT_W, height: SHOT_H, overflow: 'hidden' }]}>
            <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <View style={{
              position: 'absolute',
              left: SHOT_W / 2 - 65 + stage.x * (SHOT_W / SW),
              top: SHOT_H * 0.38 - 65 + stage.y * (SHOT_H / SH),
              transform: [{ scale: stage.scale }],
            }}>
              <TimoCharacter size={130} mood={mood} />
            </View>
          </View>
        ) : (
          <Image source={{ uri }} style={styles.mineThumb} resizeMode="cover" />
        )
      ) : null}
      <Text style={styles.mineTime}>{t}</Text>
    </View>
  );
}

/* ---------------- 按钮 ---------------- */
export function PaperButton({
  title, onPress, tone = 'moss', icon, disabled, full,
}: { title: string; onPress?: () => void; tone?: 'moss' | 'clay' | 'paper'; icon?: string; disabled?: boolean; full?: boolean }) {
  const bg = tone === 'clay' ? PAPER.clay : tone === 'paper' ? PAPER.card : PAPER.moss;
  const fg = tone === 'paper' ? PAPER.ink : PAPER.btnInk;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      disabled={disabled}
      style={[styles.btn, { backgroundColor: bg, borderWidth: tone === 'paper' ? 1 : 0, borderColor: PAPER.edge }, full && { alignSelf: 'stretch' }, disabled && { opacity: 0.5 }]}
    >
      {icon ? <Icon name={icon} size={17} color={fg} /> : null}
      <Text style={[styles.btnTxt, { color: fg }]}>{title}</Text>
    </TouchableOpacity>
  );
}

/* ---------------- 纸面标题栏 ---------------- */
export function PaperTopBar({
  title, onBack, right,
}: { title?: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <View style={top.bar}>
      {onBack ? (
        <TouchableOpacity onPress={onBack} style={top.back} activeOpacity={0.8}>
          <Icon name="back" size={20} color={PAPER.ink} />
        </TouchableOpacity>
      ) : null}
      <Text style={top.title} numberOfLines={1}>{title ?? ''}</Text>
      {right}
    </View>
  );
}

/* ---------------- 纸面行（设置 / 列表项） ---------------- */
export function PaperRow({
  icon, title, sub, onPress, right, toggle,
}: { icon?: string; title: string; sub?: string; onPress?: () => void; right?: React.ReactNode; toggle?: React.ReactNode }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={!onPress && !toggle} style={row.wrap} activeOpacity={0.85}>
      {icon ? (
        <View style={row.icon}><Icon name={icon} size={18} color={PAPER.mossDeep} /></View>
      ) : null}
      <View style={{ flex: 1, marginLeft: icon ? 12 : 0 }}>
        <Text style={row.title}>{title}</Text>
        {sub ? <Text style={row.sub}>{sub}</Text> : null}
      </View>
      {toggle ?? (right === undefined ? <Icon name="chevron" size={18} color={PAPER.ink3} /> : right)}
    </TouchableOpacity>
  );
}

/* ---------------- 桌面文具（故事页那种"平铺道具"） ----------------
   sowii 的故事页会在牛皮纸上平铺尺子 / 铅笔 / 橡皮——这些道具**不参与交互**，
   只负责告诉你"这是一张摊开的桌面"。手账感很大一部分来自这类"无用的装饰"，
   而我们之前的内容页一个都没有，所以读起来像功能列表。 */
export function DeskProps({ rotate = -7, rulerWidth = 168, style }: {
  rotate?: number; rulerWidth?: number; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View pointerEvents="none" style={[{ transform: [{ rotate: `${rotate}deg` }] }, style]}>
      {/* 尺子：一条带刻度的木色长条 */}
      <View style={[prop.ruler, { width: rulerWidth }]}>
        <View style={prop.ticks}>
          {Array.from({ length: 13 }).map((_, i) => (
            <View key={i} style={[prop.tick, { height: i % 5 === 0 ? 7 : 4 }]} />
          ))}
        </View>
      </View>
      {/* 铅笔：黄杆 + 木色笔尖 */}
      <View style={prop.pencilRow}>
        <View style={prop.pencilBody} />
        <View style={prop.pencilTip} />
      </View>
    </View>
  );
}

/* ---------------- 相纸网格单元 ----------------
   三档图源（按优先级）：
   1. uri（用户上传图） — 共创走这条
   2. clip（来自 S01 真实 live 段）— 记忆盒/共创列表用，与首页视频同源，每段不同
   3. seed + mood → MomentArt（哈希到 5 张环境图之一；fallback 用）
   ratio：图框宽/高比，clip 走 9/16 竖屏让竖图不再被裁成"光斑"。 */
export function PhotoTile({
  uri, seed, mood = 'good', h = 120, caption, onPress, clip, ratio = 1,
}: {
  uri?: string | null; seed?: string; mood?: Mood; h?: number; caption?: string; onPress?: () => void;
  clip?: FrameClip; ratio?: number;
}) {
  const body = (
    <View style={tile.wrap}>
      <View style={[tile.photo, { width: '100%', aspectRatio: ratio }]}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : clip ? (
          <Image source={CLIP_POSTER[clip]} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <MomentArt seed={seed ?? 'tile'} mood={mood} w="100%" h={h} />
        )}
      </View>
      {caption ? <Text style={tile.cap} numberOfLines={1}>{caption}</Text> : null}
    </View>
  );
  if (!onPress) return body;
  return <TouchableOpacity activeOpacity={0.9} onPress={onPress}>{body}</TouchableOpacity>;
}

/* ---------------- 开关（纸面版） ----------------
   ui.tsx 那个 Toggle 是给深色玻璃层做的（轨道是半透明白），
   放到奶油纸底上几乎看不见，所以这里另做一个。 */
export function PaperToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <TouchableOpacity onPress={onToggle} style={[tg.wrap, on && tg.wrapOn]} activeOpacity={0.9}>
      <View style={[tg.knob, on && tg.knobOn]} />
    </TouchableOpacity>
  );
}

/* ---------------- 纪念品徽章 ---------------- */
/** 没有 onPress 时就是纯装饰：不套按压反馈，不做"看起来能点"的假交互 */
export function Stamp({ title, got, sub, onPress }: { title: string; got?: boolean; sub?: string; onPress?: () => void }) {
  const body = (
    <View style={[styles.stamp, !got && styles.stampLocked]}>
      <View style={[styles.stampRing, !got && { borderColor: PAPER.edge }]}>
        <Icon name={got ? 'sparkle' : 'lock'} size={20} color={got ? PAPER.mossDeep : PAPER.ink3} />
      </View>
      <Text style={[styles.stampTxt, !got && { color: PAPER.ink3 }]} numberOfLines={1}>{title}</Text>
      {sub ? <Text style={[styles.stampSub, !got && { color: PAPER.ink3 }]} numberOfLines={1}>{sub}</Text> : null}
    </View>
  );
  if (!onPress) return body;
  return <TouchableOpacity activeOpacity={0.9} onPress={onPress}>{body}</TouchableOpacity>;
}

/* ---------------- 空态 ----------------
   空态不该是"一个居中图标 + 一大片空白"——那正是系统设置页的样子，也是本次观感落差的主因。
   苔米的空态是："它就在这儿，只是还没发生什么"：一张贴纸 + 一张手写便签。 */
export function PaperEmpty({ title, sub, icon = 'leaf', mood = 'flat', action }: {
  title: string; sub: string; icon?: string; mood?: Mood; action?: React.ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <TimoSticker mood={mood} size={150} rotate={-3} />
      <View style={styles.emptyNote}>
        <Tape rotate={-6} width={54} top={-10} left={20} />
        <View style={styles.emptySeal}><Icon name={icon} size={12} color={PAPER.mossDeep} /></View>
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySub}>{sub}</Text>
      </View>
      {action}
    </View>
  );
}

const top = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 18, paddingTop: 16, paddingBottom: 12,
  },
  back: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: PAPER.card,
    borderWidth: 1, borderColor: PAPER.edge, alignItems: 'center', justifyContent: 'center',
    ...PAPER_SHADOW.flat,
  },
  title: { flex: 1, ...PAPER_TYPE.title, fontSize: 22, fontWeight: '700', color: PAPER.ink, textAlign: 'left' },
});

const row = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: PAPER.card,
    borderRadius: PAPER_R.card, padding: 12, marginBottom: 8,
    borderWidth: 1, borderColor: PAPER.edge,
  },
  icon: { width: 38, height: 38, borderRadius: 12, backgroundColor: PAPER.mossWash, alignItems: 'center', justifyContent: 'center' },
  title: { ...PAPER_TYPE.body, fontWeight: '600', color: PAPER.ink },
  sub: { ...PAPER_TYPE.micro, marginTop: 2 },
});

const tg = StyleSheet.create({
  wrap: {
    width: 46, height: 27, borderRadius: 14, backgroundColor: PAPER.sunken,
    borderWidth: 1, borderColor: PAPER.edge, padding: 3, justifyContent: 'center',
  },
  wrapOn: { backgroundColor: PAPER.moss, borderColor: PAPER.mossDeep },
  knob: { width: 21, height: 21, borderRadius: 11, backgroundColor: PAPER.card },
  knobOn: { transform: [{ translateX: 19 }] },
});

/* 桌面文具（纯装饰，不参与交互） */
const prop = StyleSheet.create({
  ruler: {
    height: 15, borderRadius: 3, backgroundColor: PAPER.ruler, borderWidth: 1,
    borderColor: PAPER.edge, justifyContent: 'flex-end', paddingBottom: 1, overflow: 'hidden',
  },
  ticks: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 5 },
  tick: { width: 1, backgroundColor: PAPER.rulerTick },
  pencilRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginLeft: 14 },
  pencilBody: { width: 94, height: 9, borderRadius: 2, backgroundColor: PAPER.pencil, borderWidth: 1, borderColor: PAPER.hairline },
  pencilTip: {
    width: 0, height: 0, marginLeft: -1,
    borderTopWidth: 5, borderBottomWidth: 5, borderLeftWidth: 12,
    borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: PAPER.pencilWood,
  },
});

const tile = StyleSheet.create({
  wrap: {
    backgroundColor: PAPER.card, borderRadius: PAPER_R.card, padding: 6,
    borderWidth: 1, borderColor: PAPER.edge, ...PAPER_SHADOW.flat,
  },
  photo: { width: '100%', borderRadius: PAPER_R.photo, overflow: 'hidden', backgroundColor: PAPER.sunken },
  cap: { ...PAPER_TYPE.micro, marginTop: 6, textAlign: 'center', marginBottom: 2 },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PAPER.bg },
  tape: {
    position: 'absolute', height: 18, borderRadius: PAPER_R.tape, backgroundColor: PAPER.tape,
    zIndex: 2, alignSelf: 'center',
  },
  polaroid: {
    backgroundColor: PAPER.card, borderRadius: PAPER_R.card, padding: 8,
    borderWidth: 1, borderColor: PAPER.edge, ...PAPER_SHADOW.flat,
  },
  photo: { borderRadius: PAPER_R.photo, overflow: 'hidden', backgroundColor: PAPER.sunken },
  polaroidCap: { ...PAPER_TYPE.hand, textAlign: 'center', marginTop: 7, marginBottom: 2 },
  note: {
    backgroundColor: PAPER.note, borderRadius: 10, padding: 14,
    borderWidth: 1, borderColor: PAPER.dashline, borderStyle: 'dashed',
  },
  notePinned: { borderColor: PAPER.moss, borderStyle: 'solid' },
  noteTxt: { ...PAPER_TYPE.hand, fontSize: 15, lineHeight: 23 },
  noteAt: { ...PAPER_TYPE.micro, marginTop: 6, textAlign: 'right' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, marginBottom: 2 },
  dividerTxt: { ...PAPER_TYPE.stamp, fontSize: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: PAPER.hairline },
  reply: { flexDirection: 'row', gap: 10, paddingVertical: 10 },
  replyAvatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: PAPER.mossWash,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  replyBody: { flex: 1, gap: 4 },
  replyHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  replyName: { ...PAPER_TYPE.caption, fontWeight: '700', color: PAPER.ink },
  replyTime: { ...PAPER_TYPE.micro },
  replyTxt: { ...PAPER_TYPE.body },
  replyMedia: { marginTop: 4, alignSelf: 'flex-start', borderRadius: PAPER_R.photo, overflow: 'hidden' },
  replyThumb: { width: 104, height: 104, borderRadius: PAPER_R.photo },
  mine: { alignItems: 'flex-end', gap: 5, paddingVertical: 8 },
  mineTxt: { ...PAPER_TYPE.caption, color: PAPER.ink2 },
  mineThumb: { width: 76, height: 76, borderRadius: PAPER_R.photo },
  mineTime: { ...PAPER_TYPE.micro },
  btn: {
    height: 46, borderRadius: 23, paddingHorizontal: 20, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 7, alignSelf: 'flex-start',
    ...PAPER_SHADOW.flat,
  },
  btnTxt: { fontSize: 15, fontWeight: '700' },
  stamp: { width: 82, alignItems: 'center', gap: 6 },
  stampLocked: { opacity: 0.6 },
  stampRing: {
    width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: PAPER.moss,
    backgroundColor: PAPER.card, alignItems: 'center', justifyContent: 'center',
  },
  stampTxt: { ...PAPER_TYPE.micro, color: PAPER.ink2, textAlign: 'center' },
  stampSub: { ...PAPER_TYPE.micro, marginTop: 2, textAlign: 'center' },
  empty: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 16 },
  emptyNote: {
    alignSelf: 'stretch', backgroundColor: PAPER.note, borderRadius: 12,
    paddingVertical: 16, paddingHorizontal: 18, borderWidth: 1, borderColor: PAPER.dashline,
    borderStyle: 'dashed', alignItems: 'center', gap: 7, marginTop: 8,
  },
  emptySeal: {
    position: 'absolute', top: 11, right: 11, width: 26, height: 26, borderRadius: 13,
    backgroundColor: PAPER.card, borderWidth: 1, borderColor: PAPER.edge,
    alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { ...PAPER_TYPE.title, fontSize: 17, textAlign: 'center' },
  emptySub: { ...PAPER_TYPE.caption, textAlign: 'center' },
});
