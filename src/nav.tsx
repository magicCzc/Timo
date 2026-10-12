// 苔米 Timo · 轻量导航
// 说明：为保证 Windows 环境下零导航依赖可跑通，先用自研栈式导航；
// 后续可替换为 @react-navigation/native-stack 以获得 iOS 原生手势返回。
import React, { createContext, useContext } from 'react';
import { View, TouchableOpacity, StyleSheet, Text } from 'react-native';
import { C, R, SP, LAYOUT, TYPE, PAPER, PAPER_SHADOW } from './tokens';
import { Icon } from './ui';

export const TABS = [
  { id: '01', label: '今天', icon: 'home' },
  { id: '03', label: '共创', icon: 'camera' },
  { id: '04', label: '记忆盒', icon: 'box' },
  { id: '06', label: '我的', icon: 'user' },
];

export const isTab = (id: string) => TABS.some(t => t.id === id);

export interface NavApi {
  go: (id: string, params?: any) => void;
  back: () => void;
  current: string;
  params: any;
}
export const NavContext = createContext<NavApi>({ go: () => {}, back: () => {}, current: '01', params: undefined });
export const useNav = () => useContext(NavContext);

/* ---------- Pill Tab Bar ---------- */
export function PillTabBar({ current, onGo }: { current: string; onGo: (id: string) => void }) {
  return (
    <View style={styles.host}>
      <View style={styles.pill}>
        {TABS.map(t => {
          const on = t.id === current;
          return (
            <TouchableOpacity key={t.id} activeOpacity={0.8} onPress={() => onGo(t.id)} style={[styles.item, on && styles.itemOn]}>
              <Icon name={t.icon} size={18} color={on ? C.white : C.textTertiary} />
              <Text style={[TYPE.label, { color: on ? C.white : C.textTertiary, marginTop: 3 }]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/* ---------- 页面头 ---------- */
export function Header({ title, back, right }: { title: string; back?: boolean; right?: React.ReactNode }) {
  const nav = useNav();
  return (
    <View style={styles.header}>
      {back ? (
        <TouchableOpacity onPress={nav.back} style={styles.backBtn}>
          <Icon name="back" size={22} color={C.textPrimary} />
        </TouchableOpacity>
      ) : null}
      <Text style={[TYPE.heading, { flex: 1, marginLeft: back ? SP.s : 0 }]}>{title}</Text>
      {right}
    </View>
  );
}

/* ---------- 悬浮 Dock（替代等权 Tab Bar） ----------
   tone 必须跟当前屏的色板一致：01 是铺满视频的深色画面层，用玻璃 dock；
   03/04/06 已经是奶油纸的台账页，玻璃 dock 会变成一条黑杠浮在纸上。 */
export function FloatingDock({ current, onGo, tone = 'dark' }: { current: string; onGo: (id: string) => void; tone?: 'dark' | 'paper' }) {
  const paper = tone === 'paper';
  return (
    <View style={styles.dockHost}>
      <View style={[styles.dock, paper && styles.dockPaper]}>
        {TABS.map(t => {
          const on = t.id === current;
          return (
            <TouchableOpacity key={t.id} activeOpacity={0.8} onPress={() => onGo(t.id)} style={styles.dockItem}>
              <Icon name={t.icon} size={on ? 23 : 20} color={on ? (paper ? PAPER.moss : C.brand) : (paper ? PAPER.ink3 : C.textTertiary)} />
              {on ? <View style={[styles.dockDot, paper && styles.dockDotPaper]} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { paddingTop: 12, paddingBottom: 21, paddingHorizontal: 21 },
  pill: {
    height: LAYOUT.pillHeight, borderRadius: LAYOUT.pillRadius, padding: 4,
    backgroundColor: 'rgba(29,35,23,0.9)', borderWidth: 1, borderColor: C.hairline,
    flexDirection: 'row', gap: SP.xs,
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.45, shadowRadius: 24, elevation: 6,
  },
  item: { flex: 1, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  itemOn: { backgroundColor: C.brand, shadowColor: C.brandDeep, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 4 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SP.padX, paddingBottom: SP.xl, paddingTop: SP.s },
  backBtn: { padding: 2 },
  dockHost: { alignItems: 'center', paddingTop: 8, paddingBottom: 20 },
  dock: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 30,
    backgroundColor: 'rgba(26,32,22,0.5)', borderWidth: 1, borderColor: 'rgba(242,244,236,0.14)',
    borderRadius: R.pill, paddingVertical: 12, paddingHorizontal: 26,
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.45, shadowRadius: 24, elevation: 6,
  },
  dockItem: { width: 30, alignItems: 'center', gap: 5 },
  dockDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: C.brand },
  dockPaper: {
    backgroundColor: PAPER.card, borderWidth: 1, borderColor: PAPER.edge, ...PAPER_SHADOW.lift,
  },
  dockDotPaper: { backgroundColor: PAPER.moss },
});
