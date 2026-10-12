// 苔米 Timo · 图标与共享组件
// 图标全部为 SVG 矢量节点（v1.1 要求：禁用图标字体 / emoji）
import React, { useEffect, useRef } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, ViewStyle, TextStyle, StyleProp, ActivityIndicator, Animated } from 'react-native';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { C, R, SP, SHADOW, TYPE, GLASS, MOTION } from './tokens';
import { band, type Mood } from './data';

/* ---------------- 尺寸联合（React Native DimensionValue 的子集） ---------------- */
type W = number | `${number}%` | 'auto';

/* ---------------- 图标 ---------------- */
const P: Record<string, string[]> = {
  home: ['M4 11.2 12 4.5l8 6.7V19a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z'],
  camera: ['M4 8.5h2.8L8 6.2h8l1.2 2.3H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z', 'M15.2 13.5a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0z'],
  box: ['M4 8.5 12 4.5l8 4v7l-8 4-8-4z', 'M4 8.5l8 4 8-4M12 12.5v7'],
  user: ['M15.4 8.5a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0z', 'M5.5 19.5c1.2-3.4 3.7-5 6.5-5s5.3 1.6 6.5 5'],
  bell: ['M6.5 10a5.5 5.5 0 1 1 11 0c0 4 1.5 5.5 1.5 5.5H5S6.5 14 6.5 10z', 'M10 18.5a2.2 2.2 0 0 0 4 0'],
  chevron: ['M9 5l7 7-7 7'],
  back: ['M15 5l-7 7 7 7'],
  leaf: ['M5 19c0-7 5-12 14-12 0 8-5 13-12 13H5z', 'M5 19c3-4 6-6 10-7.5'],
  heart: ['M12 19s-7-4.3-7-9a3.6 3.6 0 0 1 7-2.2A3.6 3.6 0 0 1 19 10c0 4.7-7 9-7 9z'],
  plus: ['M12 5v14M5 12h14'],
  sparkle: ['M12 4l1.9 5.1L19 11l-5.1 1.9L12 18l-1.9-5.1L5 11l5.1-1.9z'],
  scan: ['M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5', 'M4 12h16'],
  gift: ['M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z', 'M3 7h18v3H3zM12 7v13', 'M12 7S10.8 4 8.6 4a2 2 0 0 0 0 3M12 7s1.2-3 3.4-3a2 2 0 0 1 0 3'],
  palette: ['M12 4a8 8 0 0 0 0 16c1.2 0 1.8-.8 1.8-1.7 0-1.4-1.2-1.6-1.2-2.6 0-.9.8-1.6 1.8-1.6h1.4A4.2 4.2 0 0 0 20 10c0-3.9-3.6-6-8-6z'],
  users: ['M12.2 8.5a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0z', 'M3.5 19c1-3 3-4.4 5.5-4.4S13.5 16 14.5 19', 'M16 5.6a3.2 3.2 0 0 1 0 6.2M17.5 14.9c2 .6 3.3 2 4 4.1'],
  phone: ['M6.5 3h11a2.5 2.5 0 0 1 2.5 2.5v13A2.5 2.5 0 0 1 17.5 21h-11A2.5 2.5 0 0 1 4 18.5v-13A2.5 2.5 0 0 1 6.5 3z'],
  clock: ['M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0z', 'M12 7.5V12l3 1.8'],
  droplet: ['M12 4s5.5 6 5.5 9.5a5.5 5.5 0 1 1-11 0C6.5 10 12 4 12 4z'],
  bolt: ['M13 3 6.5 13.5H11l-1 7.5 7-11H12.5z'],
  dice: ['M4.5 4.5h15v15h-15z'],
  wifi: ['M4 9.5a12 12 0 0 1 16 0M7 13a8 8 0 0 1 10 0M10 16.4a4 4 0 0 1 4 0'],
  wifioff: ['M4 9.5a12 12 0 0 1 6-3.2M20 9.5a12 12 0 0 0-5-3.3M7 13a8 8 0 0 1 3-1.8M17 13a8 8 0 0 0-3-1.8M10 16.4a4 4 0 0 1 2-1', 'M3 4l18 16'],
  alert: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z', 'M12 8v5M12 16h.01'],
  moon: ['M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5z'],
  sun: ['M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z', 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4'],
  map: ['M9 4.5 3.5 6.8v12.7L9 17.2l6 2.3 5.5-2.3V4.5L15 6.8z', 'M9 4.5v12.7M15 6.8v12.7'],
  check: ['M5 12.5 9.5 17 19 7.5'],
  share: ['M12 15V4M8.5 7.5 12 4l3.5 3.5', 'M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6'],
  refresh: ['M20 12a8 8 0 1 1-2.4-5.7', 'M20 4.5V10h-5.5'],
  settings: ['M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', 'M12 3.5v2M12 18.5v2M4.9 7.8l1.7 1M17.4 15.2l1.7 1M4.9 16.2l1.7-1M17.4 8.8l1.7-1'],
  nfc: ['M6.5 6.5a9 9 0 0 1 11 0M9 9a5.5 5.5 0 0 1 6 0', 'M4 4a13 13 0 0 1 16 0M12 12.5v4'],
  play: ['M8 5.5 18 12 8 18.5z'],
  lock: ['M5.5 10.5h13v9h-13z', 'M8.5 10.5V8a3.5 3.5 0 1 1 7 0v2.5'],
  signal: ['M4 20v-4M9 20v-8M14 20v-12M19 20V6'],
  battery: ['M4 8h13v8H4z', 'M19 11v2'],
};
const CIRCLES: Record<string, [number, number, number][]> = {
  camera: [], dice: [[9, 9, 1], [15, 15, 1], [12, 12, 1]], palette: [[8, 10, 1], [12, 7.6, 1], [16, 10.4, 1]],
};

export function Icon({ name, size = 20, color = C.textPrimary }: { name: string; size?: number; color?: string }) {
  const paths = P[name] || [];
  const circles = CIRCLES[name] || [];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {paths.map((d, i) => (
        <Path key={i} d={d} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {circles.map((c, i) => (
        <Circle key={'c' + i} cx={c[0]} cy={c[1]} r={c[2]} fill={color} />
      ))}
    </Svg>
  );
}

/* ---------------- 基础 ---------------- */
export function Txt({ children, style, numberOfLines }: { children: React.ReactNode; style?: TextStyle | TextStyle[]; numberOfLines?: number }) {
  return <Text style={[{ color: C.textPrimary }, style]} numberOfLines={numberOfLines}>{children}</Text>;
}

export function Row({ children, style, gap = SP.m }: { children: React.ReactNode; style?: ViewStyle; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Spread({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.m }, style]}>{children}</View>;
}

/* ---------------- 卡片 ---------------- */
export function Card({ children, style, lg, tight }: { children: React.ReactNode; style?: ViewStyle; lg?: boolean; tight?: boolean }) {
  return (
    <View style={[styles.card, lg && { borderRadius: R.cardLg, padding: SP.xxl }, tight && { padding: SP.l, gap: SP.s }, style]}>
      {children}
    </View>
  );
}

/* ---------------- 占位插画块 / 真实图片 ---------------- */
export function Thumb({ w, h, r = R.thumb, label = 'IMAGE PLACEHOLDER', icon, uri }: { w?: W; h: number; r?: number; label?: string; icon?: string; uri?: string | null }) {
  return (
    <View style={[styles.thumb, { width: w ?? '100%', height: h, borderRadius: r }]}>
      {uri ? (
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      ) : icon ? (
        <Icon name={icon} size={26} color={C.brandDeep} />
      ) : (
        <Txt style={[TYPE.micro, { color: C.textTertiary, fontWeight: '600' }]}>{label}</Txt>
      )}
    </View>
  );
}

/* ---------------- 按钮 ---------------- */
export function Btn({ title, onPress, icon, style, ghost, disabled }: { title: string; onPress?: () => void; icon?: string; style?: ViewStyle; ghost?: boolean; disabled?: boolean }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} disabled={disabled}
      style={[ghost ? styles.btnGhost : styles.btn, style, disabled && { opacity: 0.5 }]}>
      {icon ? <Icon name={icon} size={ghost ? 15 : 18} color={ghost ? C.textPrimary : C.white} /> : null}
      <Txt style={[ghost ? { fontSize: 13, fontWeight: '600' } : { fontSize: 16, fontWeight: '700', color: C.white }]}>{title}</Txt>
    </TouchableOpacity>
  );
}

export function Chip({ title, active, onPress }: { title: string; active?: boolean; onPress?: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.chip, active && { backgroundColor: C.brandDeep, borderColor: C.brandDeep }]}>
      <Txt style={[TYPE.caption, { fontWeight: '600', color: active ? C.white : C.textSecondary }]}>{title}</Txt>
    </TouchableOpacity>
  );
}

export function Badge({ title, tone = 'green', icon }: { title: string; tone?: 'green' | 'warn' | 'new'; icon?: string }) {
  const bg = tone === 'new' ? C.accentOrange : tone === 'warn' ? C.accentYellow : C.tileGreen;
  const fg = tone === 'new' ? '#FFF8F0' : tone === 'warn' ? '#6B4E12' : '#B7CDA0';
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={13} color={fg} /> : null}
      <Txt style={[TYPE.micro, { fontWeight: '600', color: fg }]}>{title}</Txt>
    </View>
  );
}

export function Capsule({ title, icon }: { title: string; icon?: string }) {
  return (
    <View style={styles.capsule}>
      {icon ? <Icon name={icon} size={12} color="#fff" /> : null}
      <Txt style={[TYPE.caption, { color: '#fff', fontWeight: '600' }]}>{title}</Txt>
    </View>
  );
}

export function Meter({ value, tone }: { value: number; tone?: 'low' | 'mid' | 'high' }) {
  const color = tone === 'low' ? C.accentOrange : tone === 'mid' ? C.accentYellow : C.brand;
  return (
    <View style={styles.meterTrack}>
      <View style={[styles.meterFill, { width: `${value}%`, backgroundColor: color }]} />
    </View>
  );
}

export function Stat({ k, v, meter }: { k: string; v: string; meter?: number }) {
  return (
    <View style={styles.stat}>
      <Txt style={[TYPE.micro, { color: C.textTertiary, fontWeight: '600', letterSpacing: 0.5 }]}>{k}</Txt>
      <Txt style={[TYPE.titleSm, meter === undefined && { fontSize: 13 }]}>{v}</Txt>
      {meter !== undefined ? <Meter value={meter} tone={band(meter).k as any} /> : null}
    </View>
  );
}

export function Notice({ text, icon = 'alert' }: { text: string; icon?: string }) {
  return (
    <View style={styles.notice}>
      <Icon name={icon} size={14} color="#8A4F1E" />
      <Txt style={[TYPE.micro, { color: '#8A4F1E', fontWeight: '600', flex: 1 }]}>{text}</Txt>
    </View>
  );
}

export function EmptyState({ title, sub, icon = 'leaf' }: { title: string; sub: string; icon?: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Icon name={icon} size={40} color={C.brand} /></View>
      <Txt style={TYPE.title}>{title}</Txt>
      <Txt style={[TYPE.caption, { color: C.textSecondary, textAlign: 'center' }]}>{sub}</Txt>
    </View>
  );
}

export function Skeleton({ w, h }: { w: W; h: number }) {
  return <View style={{ width: w, height: h, borderRadius: R.thumb, backgroundColor: C.tileWarm }} />;
}

export function ListRow({ icon, title, sub, onPress, right }: { icon: string; title: string; sub?: string; onPress?: () => void; right?: React.ReactNode }) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.listRow} disabled={!onPress}>
      <View style={[styles.thumb, { width: 38, height: 38, borderRadius: 12, backgroundColor: C.tileGreen }]}>
        <Icon name={icon} size={20} color={C.brand} />
      </View>
      <View style={{ flex: 1, marginLeft: SP.xxl }}>
        <Txt style={TYPE.bodyBold}>{title}</Txt>
        {sub ? <Txt style={[TYPE.micro, { color: C.textSecondary, marginTop: 2 }]}>{sub}</Txt> : null}
      </View>
      {right ?? <Icon name="chevron" size={18} color={C.textTertiary} />}
    </TouchableOpacity>
  );
}

export function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <TouchableOpacity onPress={onToggle} style={[styles.toggle, on && { backgroundColor: C.brand }]}>
      <View style={[styles.knob, on && { transform: [{ translateX: 18 }] }]} />
    </TouchableOpacity>
  );
}

export function Loading() {
  return <ActivityIndicator color={C.brand} style={{ marginTop: SP.huge }} />;
}

/* ================= 在场式组件（presence-first） =================
   设计哲学：界面退后，生命在场。控件浮在场景上，用玻璃而非实心卡片；
   状态不靠进度条，靠缓慢的呼吸/光晕与轻声文字传达。 */

/* 呼吸：让任意内容缓慢地一张一弛，制造"活着"的观感 */
export function Breathe({ children, scale = 1.08, dur = MOTION.breathe, style }: { children: React.ReactNode; scale?: number; dur?: number; style?: ViewStyle }) {
  const ref = useRef(new Animated.Value(0));
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(ref.current, { toValue: 1, duration: dur, useNativeDriver: true }),
        Animated.timing(ref.current, { toValue: 0, duration: dur, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [dur]);
  const sc = ref.current.interpolate({ inputRange: [0, 1], outputRange: [1, scale] });
  return <Animated.View style={[style, { transform: [{ scale: sc }] }]}>{children}</Animated.View>;
}

/* 心情光环：取代 Stat/Meter。一颗会呼吸的色点 + 外圈，颜色即心情，无数字 */
const MOOD_TINT: Record<Mood, string> = { great: '#9CBE79', good: '#F6C96A', flat: '#7FA6C2', low: '#C4664A' };
export function MoodAura({ mood, size = 84 }: { mood: Mood; size?: number }) {
  const ref = useRef(new Animated.Value(0));
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(ref.current, { toValue: 1, duration: MOTION.breathe, useNativeDriver: true }),
        Animated.timing(ref.current, { toValue: 0, duration: MOTION.breathe, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, []);
  const col = MOOD_TINT[mood];
  const sc = ref.current.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] });
  const op = ref.current.interpolate({ inputRange: [0, 1], outputRange: [0.85, 0.22] });
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: col, opacity: op, transform: [{ scale: sc }] }} />
      <View style={{ width: size * 0.36, height: size * 0.36, borderRadius: size * 0.18, backgroundColor: col, opacity: 0.92 }} />
    </View>
  );
}

/* 玻璃面：半透明、透出背景，用于浮在场景上的控件（替代实心 Card） */
export function Glass({ children, style, pad = SP.l, radius = R.card }: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; pad?: number; radius?: number }) {
  return <View style={[styles.glass, { padding: pad, borderRadius: radius }, style]}>{children}</View>;
}

/* 圆形玻璃浮钮：铃铛、收藏等点缀，不再用卡片圆圈 */
export function FloatBtn({ icon, onPress, size = 44 }: { icon: string; onPress?: () => void; size?: number }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={[styles.floatBtn, { width: size, height: size, borderRadius: size / 2 }]}>
      <Icon name={icon} size={size * 0.42} color={C.textPrimary} />
    </TouchableOpacity>
  );
}

/* 对话条：AI 数字生命的头等交互——你跟它说话，而不是打开列表。常驻底部 */
export function ConverseBar({ hint, onPress }: { hint: string; onPress?: () => void }) {
  return (
    <TouchableOpacity activeOpacity={0.92} onPress={onPress} style={styles.converse}>
      <Icon name="sparkle" size={18} color={C.brand} />
      <Txt style={[TYPE.body, { color: C.textPrimary, flex: 1 }]}>{hint}</Txt>
      <Icon name="chevron" size={16} color={C.textTertiary} />
    </TouchableOpacity>
  );
}

/* 浮层退后栏：子页面顶部的"回去"入口。玻璃圆钮 + 轻声标题，
   不再用实心标题栏把内容压成"设置页" */
export function SceneTopBar({ title, onBack, right }: { title?: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <View style={styles.sceneTop}>
      <TouchableOpacity activeOpacity={0.85} onPress={onBack} style={styles.sceneTopBtn}>
        <Icon name="back" size={20} color={C.textPrimary} />
      </TouchableOpacity>
      <View style={{ flex: 1, marginLeft: SP.m }}>{title ? <Txt style={styles.sceneTopTitle}>{title}</Txt> : null}</View>
      {right}
    </View>
  );
}

/* 玻璃行：导航 / 设置项。轻玻璃浮层 + 柔色圆点图标，取代实心 ListRow */
export function GlassRow({ icon, title, sub, onPress, right, toggle }: { icon?: string; title: string; sub?: string; onPress?: () => void; right?: React.ReactNode; toggle?: React.ReactNode }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={!onPress && !toggle} style={styles.glassRow}>
      {icon ? (
        <View style={styles.glassRowIcon}><Icon name={icon} size={18} color={C.brand} /></View>
      ) : null}
      <View style={{ flex: 1, marginLeft: icon ? SP.l : 0 }}>
        <Txt style={TYPE.bodyBold}>{title}</Txt>
        {sub ? <Txt style={[TYPE.micro, { color: C.textSecondary, marginTop: 2 }]}>{sub}</Txt> : null}
      </View>
      {toggle ?? (right === undefined ? <Icon name="chevron" size={18} color={C.textTertiary} /> : right)}
    </TouchableOpacity>
  );
}

/* 轻声分区标题：替代厚重的 TYPE.title 块标题，用轻字重 + 字距，不靠盒子 */
export function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Spread style={{ marginTop: SP.m }}>
      <Txt style={styles.sectionLabel}>{children}</Txt>
      {right}
    </Spread>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.surfaceCard, borderRadius: R.card, padding: SP.xl,
    gap: SP.m, ...SHADOW.card,
  },
  thumb: { backgroundColor: C.tileWarm, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  btn: {
    height: 54, borderRadius: 27, backgroundColor: C.brandBtn,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SP.s,
    ...SHADOW.float,
  },
  btnGhost: {
    height: 38, borderRadius: 19, backgroundColor: C.surfaceHi,
    borderWidth: 1, borderColor: C.hairline, paddingHorizontal: SP.xl,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  chip: {
    height: 38, borderRadius: 19, paddingHorizontal: SP.xl,
    backgroundColor: C.surfaceCard, borderWidth: 1, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row',
  },
  badge: { height: 26, paddingHorizontal: SP.l, borderRadius: R.badge, flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  capsule: {
    height: 28, paddingHorizontal: SP.l, borderRadius: R.pill,
    backgroundColor: 'rgba(31,36,28,0.55)', flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  meterTrack: { width: '100%', height: 6, borderRadius: 3, backgroundColor: C.tileGreen, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 3 },
  stat: { flex: 1, backgroundColor: C.bgApp, borderRadius: R.thumb, padding: SP.l, alignItems: 'center', gap: 3 },
  notice: {
    flexDirection: 'row', alignItems: 'center', gap: SP.s,
    backgroundColor: 'rgba(224,139,79,0.12)', borderWidth: 1, borderColor: 'rgba(224,139,79,0.3)',
    borderRadius: R.badge, paddingVertical: 8, paddingHorizontal: SP.l,
  },
  empty: { alignItems: 'center', gap: SP.l, paddingVertical: SP.huge, paddingHorizontal: SP.block },
  emptyIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: C.tileGreen, alignItems: 'center', justifyContent: 'center' },
  listRow: {
    backgroundColor: C.surfaceCard, borderRadius: R.thumb, padding: SP.l,
    flexDirection: 'row', alignItems: 'center', marginBottom: SP.s,
    ...SHADOW.card,
  },
  toggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: C.hairline, padding: 3, justifyContent: 'center' },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  glass: { backgroundColor: GLASS.surface, borderWidth: 1, borderColor: GLASS.border, ...SHADOW.float },
  floatBtn: { backgroundColor: GLASS.surface, borderWidth: 1, borderColor: GLASS.border, alignItems: 'center', justifyContent: 'center', ...SHADOW.float },
  converse: {
    flexDirection: 'row', alignItems: 'center', gap: SP.m, paddingVertical: 14, paddingHorizontal: SP.xl,
    borderRadius: R.pill, backgroundColor: GLASS.surfaceStrong, borderWidth: 1, borderColor: GLASS.border, ...SHADOW.float,
  },
  sceneTop: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SP.padX, paddingBottom: SP.l, paddingTop: SP.s },
  sceneTopBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: GLASS.surface, borderWidth: 1, borderColor: GLASS.border, alignItems: 'center', justifyContent: 'center', ...SHADOW.float },
  sceneTopTitle: { fontSize: 17, fontWeight: '700', color: C.textPrimary },
  glassRow: {
    backgroundColor: GLASS.surface, borderWidth: 1, borderColor: GLASS.border, borderRadius: R.thumb,
    padding: SP.l, flexDirection: 'row', alignItems: 'center', marginBottom: SP.s, ...SHADOW.float,
  },
  glassRowIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(156,190,121,0.14)', alignItems: 'center', justifyContent: 'center' },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: C.textSecondary, letterSpacing: 0.6 },
});
