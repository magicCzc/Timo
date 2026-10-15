// 苔米 Timo · AI 写实美术资产管线（v3）
// 角色与场景由 AI 生成（照片级 3D 渲染风），构建期打包进 assets/art/。
// 设计原则：
//  - 组件 API 与 v2 完全一致（TimoCharacter / MomentArt / TimoScene），调用方零改动。
//  - 原色苔米 → AI 位图；带皮肤 tint 的角色 → 回退 v2 矢量渲染（皮肤专属 AI 立绘后续按需生成）。
//  - MomentArt 按 seed 确定性落到 晨/昼/暮/夜/雨 五帧之一，记忆盒每格都是不同时空。
import React, { useId } from 'react';
import { Image, View, StyleSheet, type DimensionValue } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect, G, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Mood } from './data';

/* ---------------- 皮肤色（矢量回退用） ---------------- */
export const SKIN_TINT: Record<string, string> = {
  '原色苔米': '#86B25C',
  '雨后的苔米': '#6FA0D8',
  '雨林探险': '#3F9D7A',
  '雾沼苔': '#9BB59A',
  '初雪': '#DCE6EA',
};
const DEFAULT_TINT = '#86B25C';
export const skinTint = (name?: string) => (name && SKIN_TINT[name]) || DEFAULT_TINT;

/* ---------------- 颜色工具（保留给皮肤回退与外部调用） ---------------- */
function hex2rgb(h: string): [number, number, number] {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
function rgb2hex(r: number, g: number, b: number) {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
/** 向目标色混合 t∈[0,1] */
export function mixColor(base: string, target: string, t: number) {
  const a = hex2rgb(base), b = hex2rgb(target);
  return rgb2hex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}
const lighten = (h: string, t = 0.35) => mixColor(h, '#FFFFFF', t);
const darken = (h: string, t = 0.25) => mixColor(h, '#2A3520', t);

/* ---------------- 确定性场景变体 ---------------- */
export type SceneVariant = 'dawn' | 'day' | 'dusk' | 'night' | 'rain';
const ORDER: SceneVariant[] = ['dawn', 'day', 'dusk', 'night', 'rain'];
const MOOD_BIAS: Record<Mood, number> = { great: 0, good: 1, flat: 3, low: 4 };

export function hashSeed(s: string) {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
  return h;
}
export function variantFor(seed: string, mood: Mood = 'good'): SceneVariant {
  return ORDER[(hashSeed(seed) + MOOD_BIAS[mood]) % 5];
}

/* ---------------- AI 位图资产（构建期 require，零网络依赖） ---------------- */
/** 心情立绘（带苔原环境）。当前的 TimoCharacter 已改用透明抠图 MOOD_CUT；
 *  这几张是"它在苔原里"的成品图，保留供需要方照片/环境语境的场景使用。 */
export const MOOD_IMG: Record<Mood, number> = {
  great: require('../assets/art/timo-mood-great.jpg'),
  good: require('../assets/art/timo-mood-good.jpg'),
  flat: require('../assets/art/timo-mood-flat.jpg'),
  low: require('../assets/art/timo-mood-low.jpg'),
};
/** 透明底抠图（无嘴、忠于本体，见 assets/art/CHARACTER-CONTRACT.md）。
 *  角色"站在纸面 / 站在画面上"一律用这个，不要用带底的方照片（那会像一块污渍）。 */
export const MOOD_CUT: Record<Mood, number> = {
  great: require('../assets/char/timo-cut-great.png'),
  good: require('../assets/char/timo-cut-good.png'),
  flat: require('../assets/char/timo-cut-flat.png'),
  low: require('../assets/char/timo-cut-low.png'),
};
/* 带环境的本体立绘（心情 4 张）——只在需要"它在苔原里"的场景底图上用 */
const SCENE_IMG: Record<SceneVariant, number> = {
  dawn: require('../assets/art/timo-scene-dawn.jpg'),
  day: require('../assets/art/timo-scene-day.jpg'),
  dusk: require('../assets/art/timo-scene-dusk.jpg'),
  night: require('../assets/art/timo-scene-night.jpg'),
  rain: require('../assets/art/timo-scene-rain.jpg'),
};

/* ---------------- 矢量回退（带皮肤 tint 的角色） ----------------
   严格对齐 assets/art/CHARACTER-CONTRACT.md §2：无嘴、琥珀棕大眼。
   原色苔米走 MOOD_CUT（真透明抠图，已无嘴），本组件只服务带 tint 的皮肤。 */
const LEAF = '#5E9B3E';
const LEAF_DARK = '#4C8233';
// 琥珀棕大眼：外圈深棕 + 虹膜暖棕 + 大颗白高光（与原色抠图同色系）。
const EYE_RIM = '#3A2A18';   // 眼周深棕（替代旧 EYE='#33402B' 的暗绿）
const EYE_IRIS = '#C5AC6C';  // 虹膜暖棕（同原色抠图最暖处）
const EYE_HILITE = '#FFFFFF'; // 高光
const CHEEK = '#F2A6A0';

// mouthPath 已删除（CHARACTER-CONTRACT §2.1 硬规则：无嘴，所有路径用眼睛/嫩叶/姿态/道具表达情绪）。

function CharacterGrad({ id, tint }: { id: string; tint: string }) {
  return (
    <Defs>
      <RadialGradient id={id} cx="0.36" cy="0.28" r="0.95">
        <Stop offset="0" stopColor={lighten(tint, 0.38)} />
        <Stop offset="0.55" stopColor={tint} />
        <Stop offset="1" stopColor={darken(tint, 0.28)} />
      </RadialGradient>
    </Defs>
  );
}

function CharacterBody({ mood, tint, gradId }: { mood: Mood; tint: string; gradId: string }) {
  const lowLeaf = mood === 'low';
  return (
    <>
      <Rect x={38} y={84} width={9} height={12} rx={4.5} fill={darken(tint, 0.12)} />
      <Rect x={53} y={84} width={9} height={12} rx={4.5} fill={darken(tint, 0.12)} />
      <Circle cx={50} cy={52} r={34} fill={`url(#${gradId})`} />
      <Ellipse cx={50} cy={72} rx={26} ry={12} fill={darken(tint, 0.35)} opacity={0.18} />
      <Ellipse cx={38} cy={36} rx={15} ry={10} fill="#FFFFFF" opacity={0.28} />
      <Ellipse cx={43} cy={33} rx={6} ry={4} fill="#FFFFFF" opacity={0.35} />
      <Circle cx={62} cy={44} r={2.4} fill={LEAF_DARK} opacity={0.5} />
      <Circle cx={68} cy={58} r={2} fill={LEAF_DARK} opacity={0.45} />
      <Circle cx={44} cy={66} r={2.2} fill={LEAF_DARK} opacity={0.45} />
      <Circle cx={56} cy={70} r={1.8} fill={LEAF_DARK} opacity={0.4} />
      <Circle cx={33} cy={48} r={1.8} fill={LEAF_DARK} opacity={0.35} />
      <G transform={lowLeaf ? 'rotate(18 50 26)' : ''}>
        <Path d="M50 30 C42 16 35 20 38 30 C44 33 49 32 50 30 Z" fill={LEAF} />
      </G>
      <G transform={lowLeaf ? 'rotate(-18 50 26)' : ''}>
        <Path d="M50 30 C58 16 65 20 62 30 C56 33 51 32 50 30 Z" fill={LEAF_DARK} />
      </G>
      {/* 琥珀棕大眼：眼周深棕外圈 + 暖棕虹膜 + 大颗白高光（与原色抠图同色系，无眼白框） */}
      <Circle cx={41} cy={52} r={3.6} fill={EYE_RIM} />
      <Circle cx={59} cy={52} r={3.6} fill={EYE_RIM} />
      <Circle cx={41} cy={52} r={2.6} fill={EYE_IRIS} />
      <Circle cx={59} cy={52} r={2.6} fill={EYE_IRIS} />
      <Circle cx={42.2} cy={50.8} r={1.1} fill={EYE_HILITE} />
      <Circle cx={60.2} cy={50.8} r={1.1} fill={EYE_HILITE} />
      {mood === 'great' || mood === 'good' ? (
        <G opacity={mood === 'great' ? 0.9 : 0.55}>
          <Ellipse cx={33} cy={60} rx={4} ry={2.6} fill={CHEEK} />
          <Ellipse cx={67} cy={60} rx={4} ry={2.6} fill={CHEEK} />
        </G>
      ) : null}
      {/* 嘴已删除（CHARACTER-CONTRACT §2.1 硬规则：无嘴） */}
      {mood === 'low' ? <Path d="M72 40 c0 4 3 6 3 9 a3 3 0 1 1 -6 0 c0 -3 3 -5 3 -9 Z" fill="#7FB6E8" /> : null}
    </>
  );
}

function SvgCharacter({ mood, tint, size }: { mood: Mood; tint: string; size: number }) {
  const gid = 'tg' + useId().replace(/:/g, '');
  return (
    <Svg width={size} height={size * 1.08} viewBox="0 0 100 108" fill="none">
      <CharacterGrad id={gid} tint={tint} />
      <Ellipse cx={50} cy={99} rx={28} ry={4.5} fill="#000" opacity={0.07} />
      <CharacterBody mood={mood} tint={tint} gradId={gid} />
    </Svg>
  );
}

/* ---------------- 角色（原色 → 透明抠图；皮肤 → 矢量回退） ----------------
   原色苔米走 MOOD_CUT（真透明），所以它出现在纸面 / 照片 / 场景上时是"站着的"，
   而不是一块带底的圆角方照片。带 tint 的皮肤仍回退到矢量渲染。 */
export function TimoCharacter({ mood = 'good', tint = DEFAULT_TINT, size = 120 }: { mood?: Mood; tint?: string; size?: number }) {
  if (tint !== DEFAULT_TINT) return <SvgCharacter mood={mood} tint={tint} size={size} />;
  return <Image source={MOOD_CUT[mood]} style={{ width: size, height: size }} resizeMode="contain" />;
}

/* ---------------- 角色 × 场景合成（AI 位图版） ----------------
   每个片段按 seed 确定性落到晨/昼/暮/夜/雨之一（心情参与偏置）：
   记忆盒网格因此每格都是不同时空的一帧，而非 8 张相同的脸。 */
export function MomentArt({ seed = 'timo', mood = 'good', w = 300, h = 180 }: { seed?: string; mood?: Mood; tint?: string; w?: DimensionValue; h?: number }) {
  const v = variantFor(seed, mood);
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#DCE6D2' }}>
      <Image source={SCENE_IMG[v]} style={StyleSheet.absoluteFill} resizeMode="cover" />
    </View>
  );
}

/* ---------------- 纯场景（封面用，AI 位图版） ---------------- */
export function TimoScene({ w = 300, h = 180, variant = 'day' }: { w?: DimensionValue; h?: DimensionValue; variant?: SceneVariant }) {
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#DCE6D2' }}>
      <Image source={SCENE_IMG[variant]} style={StyleSheet.absoluteFill} resizeMode="cover" />
    </View>
  );
}
