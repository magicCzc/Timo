// 苔米 Timo · 生活剧场媒体组件（v2 真视频版）
// 每个生活片段 = 一段 AI 图生视频（图生自同套写实剧照，角色/光感一致）。
// 依赖：expo-video（SDK 57 → ~57.0.5）。视频位于 assets/videos/（共 5 条，约 24MB）。
import React, { useEffect } from 'react';
import { View, Image, StyleSheet, DimensionValue } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { C, R, TYPE } from './tokens';
import { Icon, Txt } from './ui';
import { ClipKey } from './data';

/* 视频资产已就位 */
export const LIVE_READY = true;

export const CLIP_POSTER: Record<ClipKey, number> = {
  wake: require('../assets/art/timo-scene-dawn.jpg'),
  drink: require('../assets/art/timo-scene-day.jpg'),
  sun: require('../assets/art/timo-mood-good.jpg'),
  leaf: require('../assets/art/timo-scene-dusk.jpg'),
  sleep: require('../assets/art/timo-scene-night.jpg'),
};

const CLIP_VIDEO: Record<ClipKey, number> = {
  wake: require('../assets/videos/timo-live-wake.mp4'),
  drink: require('../assets/videos/timo-live-drink.mp4'),
  sun: require('../assets/videos/timo-live-sun.mp4'),
  leaf: require('../assets/videos/timo-live-leaf.mp4'),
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
  clip, ratio = 16 / 9, w = '100%', autoplay = false, fill = false, children,
}: {
  clip: ClipKey; ratio?: number; w?: DimensionValue; autoplay?: boolean; fill?: boolean;
  children?: React.ReactNode;
}) {
  const player = useVideoPlayer(CLIP_VIDEO[clip] as any, p => {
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
      {/* 全屏态（首页 live）：横屏素材在竖屏里若直接 cover 会被裁成中间一条（"只有一半"）。
          改用「模糊背景铺底 + 等比 contain 视频」的影院式处理，保证整段都看得见，四周用模糊虚化托住。 */}
      {fill ? (
        <Image source={CLIP_POSTER[clip]} style={s.fillBack} blurRadius={28} resizeMode="cover" />
      ) : (
        <Image source={CLIP_POSTER[clip]} style={StyleSheet.absoluteFill} resizeMode="cover" />
      )}
      <VideoView
        player={player}
        style={[StyleSheet.absoluteFill, { objectFit: fill ? 'contain' : 'cover' } as any]}
        contentFit={fill ? 'contain' : 'cover'}
        nativeControls={false}
      />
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
  // 全屏态模糊铺底：放大一点避免模糊采样露边，web 用 CSS filter、native 用 blurRadius
  fillBack: {
    ...StyleSheet.absoluteFill,
    transform: [{ scale: 1.18 }],
    ...({ filter: 'blur(26px)' } as any),
  },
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
