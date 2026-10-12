// 苔米 Timo · 台账组件库（v3，对标 sowii 的手账相册）
//
// 设计来源：sowii 的界面不是"卡片列表"，是**一本被翻开的手账**——
// 纸有厚度、照片是压花相纸、留言是便利贴、条目之间贴着胶带。
// 我们把这套拟物搬过来，只把橙换成苔绿，做成"苔原的台账"。
//
// 使用范围：所有内容页（记录 / 纸条 / 装扮 / 功能面板）。
// 铺满视频的画面层（首页 live）继续用 src/ui.tsx 的深色玻璃原语，不要混用。
import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { PAPER, PAPER_R, PAPER_SHADOW, PAPER_TYPE } from './tokens';
import { Icon } from './ui';
import { TimoCharacter, MomentArt } from './art';
import type { Mood } from './model';

/* ---------------- 纸底容器 ---------------- */
export function PaperScreen({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.screen, style]}>{children}</View>;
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

/* ---------------- 拍立得 / 压花相纸 ---------------- */
export function Polaroid({
  uri, seed, mood = 'good', h = 168, caption, onPress, tape = true,
}: {
  uri?: string | null; seed?: string; mood?: Mood; h?: number; caption?: string; onPress?: () => void; tape?: boolean;
}) {
  const body = (
    <View style={styles.polaroid}>
      {tape ? <Tape rotate={-4} left={22} /> : null}
      <View style={[styles.photo, { height: h }]}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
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

/** 用户那一半：我做了什么 */
export function MineRow({ text, at, uri }: { text: string; at: number; uri?: string | null }) {
  const d = new Date(at);
  const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return (
    <View style={styles.mine}>
      <Text style={styles.mineTxt}>{text}</Text>
      {uri ? <Image source={{ uri }} style={styles.mineThumb} resizeMode="cover" /> : null}
      <Text style={styles.mineTime}>{t}</Text>
    </View>
  );
}

/* ---------------- 按钮 ---------------- */
export function PaperButton({
  title, onPress, tone = 'moss', icon, disabled, full,
}: { title: string; onPress?: () => void; tone?: 'moss' | 'clay' | 'paper'; icon?: string; disabled?: boolean; full?: boolean }) {
  const bg = tone === 'clay' ? PAPER.clay : tone === 'paper' ? PAPER.card : PAPER.moss;
  const fg = tone === 'paper' ? PAPER.ink : '#FFFDF7';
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

/* ---------------- 纪念品徽章 ---------------- */
export function Stamp({ title, got, onPress }: { title: string; got?: boolean; onPress?: () => void }) {
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={[styles.stamp, !got && styles.stampLocked]}>
      <View style={[styles.stampRing, !got && { borderColor: PAPER.edge }]}>
        <Icon name={got ? 'sparkle' : 'lock'} size={20} color={got ? PAPER.mossDeep : PAPER.ink3} />
      </View>
      <Text style={[styles.stampTxt, !got && { color: PAPER.ink3 }]} numberOfLines={1}>{title}</Text>
    </TouchableOpacity>
  );
}

/* ---------------- 空态 ---------------- */
export function PaperEmpty({ title, sub, icon = 'leaf' }: { title: string; sub: string; icon?: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Icon name={icon} size={30} color={PAPER.moss} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySub}>{sub}</Text>
    </View>
  );
}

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
    backgroundColor: '#F9F1DC', borderRadius: 10, padding: 14,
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
  empty: { alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 32 },
  emptyIcon: {
    width: 68, height: 68, borderRadius: 34, backgroundColor: PAPER.mossWash,
    alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { ...PAPER_TYPE.title, fontSize: 17 },
  emptySub: { ...PAPER_TYPE.caption, textAlign: 'center' },
});
