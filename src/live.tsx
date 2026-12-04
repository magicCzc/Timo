// 苔米 Timo · 生活剧场媒体组件（v2 真视频版）
// 每个生活片段 = 一段 AI 图生视频（图生自同套写实剧照，角色/光感一致）。
// 依赖：expo-video（SDK 57 → ~57.0.5）。视频位于 assets/videos/（共 5 条，约 24MB）。
import React, { useEffect } from 'react';
import { View, Image, StyleSheet, DimensionValue } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { C, R, TYPE } from './tokens';
import { Icon, Txt } from './ui';
import type { FrameClip } from './schedule';

/* 视频资产已就位 */
export const LIVE_READY = true;

// away 状态帧不是一段实拍视频：它出门的画面用候场海报（S01 空态同款素材）
export const CLIP_POSTER: Record<FrameClip, number> = {
  wake: require('../assets/art/timo-scene-v-wake.jpg'),
  drink: require('../assets/art/timo-scene-v-drink.jpg'),
  sun: require('../assets/art/timo-scene-v-sun.jpg'),
  leaf: require('../assets/art/timo-scene-v-leaf.jpg'),
  sleep: require('../assets/art/timo-scene-v-sleep.jpg'),
  away: require('../assets/art/timo-scene-v-away.jpg'),
};

// 仅已生成竖屏版本的片段接入视频；sleep 暂以竖屏剧照静态呈现（图生视频额度耗尽，
// 待补 assets/videos/timo-live-sleep.mp4 后加入此表即可点亮）。
const CLIP_VIDEO: Partial<Record<FrameClip, number>> = {
  wake: require('../assets/videos/timo-live-wake.mp4'),
  drink: require('../assets/videos/timo-live-drink.mp4'),
  sun: require('../assets/videos/timo-live-sun.mp4'),
  leaf: require('../assets/videos/timo-live-leaf.mp4'),
  // 入睡段（21:00–21:30）竖屏：S01 末段自动播
  sleep: require('../assets/videos/timo-live-sleep.mp4'),
};

/* LIVE 角标：呼吸红点，sowii 生活剧场同款语言 */
export function LiveDot({ label = 'LIVE' }: { label?: string }) {
  return (
    <View style={s.liveWrap}>
      <View style={s.liveDot} />
      <Txt style={[TYPE.micro, { color: '#FFF', fontWeight: '700', letterSpacing: 1 }]}>{label}</Txt>
    </View>
  );
}

/* 媒体块：循环静音视频，剧照做首帧底图（视频加载前/失败时可见） */
export function LiveClip({
  clip, ratio = 9 / 16, w = '100%', autoplay = false, fill = false, children,
}: {
  clip: FrameClip; ratio?: number; w?: DimensionValue; autoplay?: boolean; fill?: boolean;
  children?: React.ReactNode;
}) {
  const src = CLIP_VIDEO[clip];
  const player = useVideoPlayer((src ?? null) as any, p => {
    p.loop = true;
    p.muted = true;
  });
  // autoplay 是"焦点态"：获得焦点播放，失去焦点暂停（垂直翻页流依赖这一点）
  useEffect(() => {
    if (autoplay) player.play();
    else player.pause();
    return () => { player.pause(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoplay, player]);
  return (
    <View style={fill ? StyleSheet.absoluteFill : { width: w, aspectRatio: ratio, borderRadius: R.cardLg, overflow: 'hidden', backgroundColor: C.tileGreen }}>
      {/* 竖屏剧照铺底：视频加载前/缺失（如 sleep）时可见；全屏态也用 cover 填满竖屏 */}
      <Image source={CLIP_POSTER[clip]} style={StyleSheet.absoluteFill} resizeMode="cover" />
      {src ? (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
        />
      ) : null}
      {/* 压暗层：保证字幕可读 */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,14,8,0.18)' }]} pointerEvents="none" />
      {children}
    </View>
  );
}

/* 角标胶囊（深底白字，压在媒体上） */
export function MediaChip({ icon, title, style }: { icon?: string; title: string; style?: any }) {
  return (
    <View style={[s.chip, style]}>
      {icon ? <Icon name={icon} size={12} color="#FFF" /> : null}
      <Txt style={[TYPE.micro, { color: '#FFF', fontWeight: '700' }]}>{title}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  liveWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(196,60,48,0.9)', borderRadius: R.pill,
    paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start',
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFF' },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(16,20,12,0.55)', borderRadius: R.pill,
    paddingHorizontal: 10, paddingVertical: 6, alignSelf: 'flex-start',
  },
});
