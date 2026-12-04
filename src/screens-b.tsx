// 苔米 Timo · 屏 10–19（全部已迁到台账色板）
import React from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, Text } from 'react-native';
import { C, PAPER, PAPER_TYPE, PAPER_R } from './tokens';
import { useNav } from './nav';
import { DB, activeCharacter, moodLabel, clockTime, commit, keeps, currentMood, todayView } from './data';
import { TimoCharacter, skinTint } from './art';
import { Icon } from './ui';
import { ErrorLogPanel } from './observability';
import { FEATURES, S } from './config';
import {
  PaperScreen,
  PaperTopBar,
  PaperRow,
  PaperButton,
  Polaroid,
  PhotoTile,
  NoteCard,
  DayDivider,
  TimoSticker,
  Tape,
} from './ledger';

const Page = ({ children }: { children: React.ReactNode }) => (
  <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 12, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
    {children}
  </ScrollView>
);

/* 小组件本体是深色的，嵌在纸上时用一个深色卡把它框出来 */
const Dark = ({ children, style }: { children: React.ReactNode; style?: any }) => (
  <View style={[styles.dark, style]}>{children}</View>
);

/* ============ 10 灵动岛与锁屏 ============ */
export function S10() {
  const nav = useNav();
  const events: [string, string, string][] = [
    ['共创生成中', '进度条 + 预计剩余秒数', '生成完成'],
    ['出门远行', 'ETA 倒计时', '到家'],
    ['睡眠', '唤醒倒计时', '醒来'],
    ['等待互动', '限时倒计时', '互动或超时'],
  ];
  return (
    <PaperScreen>
      <PaperTopBar title="灵动岛与锁屏" onBack={nav.back} />
      <Page>
        <NoteCard text="只有这四类事件能上岛。都需要 ActivityKit，属于待接的原生能力。" />
        {events.map(e => (
          <PaperRow key={e[0]} icon="bolt" title={e[0]} sub={e[1] + ' → ' + e[2]} right={null} />
        ))}
        <Text style={PAPER_TYPE.micro}>仅 iPhone 14 Pro 及后续 Pro 系列；其他机型回落为横幅通知</Text>
      </Page>
    </PaperScreen>
  );
}

/* ============ 11 待机显示 ============ */
export function S11() {
  const nav = useNav();
  const c = activeCharacter();
  const today = todayView();
  return (
    <PaperScreen>
      <PaperTopBar title="待机显示" onBack={nav.back} />
      <Page>
        <Polaroid seed={'standby-' + c.id} mood={currentMood()} h={188}
          caption={today.visible[0]?.caption ?? '它现在安安静静的'} />
        <NoteCard text="UI 文案用「轮播」，不要用「实时」；刷新走系统刷新预算，不做轮询。" />
        <Text style={PAPER_TYPE.micro}>iOS 不支持实时轮播，实际为充电期间的低频切换（约 15–60 分钟级）</Text>
      </Page>
    </PaperScreen>
  );
}

/* ============ 12 桌面小组件 ============ */
export function S12() {
  const nav = useNav();
  const c = activeCharacter();
  const cap = todayView().visible[0]?.caption ?? '它现在安安静静的';
  return (
    <PaperScreen>
      <PaperTopBar title="桌面小组件" onBack={nav.back} />
      <Page>
        <Text style={PAPER_TYPE.title}>systemSmall · 158×158</Text>
        <Dark style={{ width: 158 }}>
          <Text style={styles.darkTxt}>{cap}</Text>
          <Text style={styles.darkSub}>{clockTime(DB.runtime.lastUpdatedAt)}</Text>
        </Dark>

        <Text style={PAPER_TYPE.title}>systemMedium · 350×170</Text>
        <Dark>
          <Text style={styles.darkTxt}>{cap}</Text>
          <Text style={styles.darkSub}>今天滚了 {c.stepCount} 步 · {moodLabel(currentMood())}</Text>
        </Dark>

        <Text style={PAPER_TYPE.title}>systemLarge · 350×300</Text>
        <Dark>
          <Text style={styles.darkTxt}>{cap}</Text>
          <View style={styles.darkRow}>
            <Text style={styles.darkSub}>记忆 {keeps().length}</Text>
            <Text style={styles.darkSub}>来访 {DB.visits.length}</Text>
            <Text style={styles.darkSub}>{c.stepCount} 步</Text>
          </View>
        </Dark>

        <NoteCard text="小组件还没接进 Xcode target，这里只做规格说明。iOS 的桌面小组件由系统添加，不做应用内按钮。" />
      </Page>
    </PaperScreen>
  );
}

/* ============ 13 设计规范与刷新机制 ============ */
export function S13() {
  const nav = useNav();
  const tokens: [string, string][] = [
    ['paper-bg', PAPER.bg], ['paper-card', PAPER.card], ['moss', PAPER.moss],
    ['clay', PAPER.clay], ['ink', PAPER.ink], ['tape', PAPER.tape],
  ];
  const refresh: [string, string, string][] = [
    ['桌面组件', '系统时间线，每小时 1 次', '整点抖动 0–5 min'],
    ['锁屏实时活动', '事件发生启动 / 结束收起', '单次最长 12h'],
    ['灵动岛', '跟随 Live Activity', '事件期间才占用'],
    ['推送通知', '换地点 / 心情跨档 / 访客上门 / 48h 未打开', '每日 ≤3 条'],
    ['降级', '生成失败 / 无网络', '复用上一帧'],
  ];
  return (
    <PaperScreen>
      <PaperTopBar title="设计规范" onBack={nav.back} />
      <Page>
        <Text style={PAPER_TYPE.title}>颜色令牌</Text>
        <View style={styles.tokenBox}>
          {tokens.map(t => (
            <View key={t[0]} style={styles.tokenRow}>
              <View style={[styles.swatch, { backgroundColor: t[1] }]} />
              <Text style={styles.tokenName}>{t[0]}</Text>
              <Text style={styles.tokenVal}>{t[1]}</Text>
            </View>
          ))}
        </View>

        <Text style={PAPER_TYPE.title}>刷新机制</Text>
        {refresh.map(r => <PaperRow key={r[0]} icon="refresh" title={r[0]} sub={r[1] + ' · ' + r[2]} right={null} />)}

        <Text style={PAPER_TYPE.title}>四态</Text>
        <View style={styles.states}>
          {(['ready', 'loading', 'offline', 'error'] as const).map(st => (
            <TouchableOpacity key={st}
              onPress={() => { DB.runtime.feedState = st; commit(); }}
              style={[styles.state, DB.runtime.feedState === st && styles.stateOn]}>
              <Text style={[styles.stateTxt, DB.runtime.feedState === st && styles.stateTxtOn]}>
                {{ ready: '正常', loading: '加载', offline: '离线', error: '生成失败' }[st]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={PAPER_TYPE.micro}>切换后回到「今天」看效果</Text>

        {/* 错误日志面板：README 承诺「出问题时用户能一键发过来」，挂在这里（内部页） */}
        <Text style={PAPER_TYPE.title}>错误日志</Text>
        <ErrorLogPanel />
      </Page>
    </PaperScreen>
  );
}

/* ============ 14 IP 角色手册 ============ */
export function S14() {
  const nav = useNav();
  const no = [
    '不拟人：不做人脸、不做手指、不穿衣服（皮肤除外）',
    '不说话：没有台词气泡、没有字幕',
    '只有环境音：水声、风声、虫鸣',
    '不做惊悚、不做拟人化表情包',
  ];
  return (
    <PaperScreen>
      <PaperTopBar title="IP 角色手册" onBack={nav.back} />
      <Page>
        <View style={styles.moodGrid}>
          {(['great', 'good', 'flat', 'low'] as const).map(m => (
            <View key={m} style={styles.moodCell}>
              <PhotoTile seed={'ip-' + m} mood={m} h={128} caption={moodLabel(m)} />
            </View>
          ))}
        </View>
        <Text style={PAPER_TYPE.micro}>以上为 AI 生成立绘；带皮肤 tint 的角色回退矢量渲染</Text>
        <NoteCard text="日系吉卜力水彩治愈风；矮胖苔藓球，短手短脚，头顶两片嫩叶；环境是湿润的苔原，光是散射光。" />
        <Text style={PAPER_TYPE.title}>不画什么</Text>
        {no.map(x => <PaperRow key={x} icon="check" title={x} right={null} />)}
      </Page>
    </PaperScreen>
  );
}

/* ============ 15 未激活空态 · 相遇前 ============ */
export function S15() {
  const nav = useNav();
  return (
    <PaperScreen>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, paddingBottom: 24, gap: 14, flexGrow: 0, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center', gap: 6, paddingTop: 6 }}>
          <Tape rotate={-5} width={70} top={-2} left={54} />
          <TimoSticker mood="flat" size={198} rotate={-2} />
          <Text style={PAPER_TYPE.hand}>还没有苔米</Text>
        </View>
        <Text style={[PAPER_TYPE.body, { textAlign: 'center' }]}>
          它在一片苔原里等着被认领。靠近一次，就归你了。
        </Text>
        <PaperButton title="认领我的苔米" icon="leaf" onPress={() => nav.go(S.claim)} />
        <Text style={PAPER_TYPE.micro}>认领前不会向你要任何权限</Text>
      </ScrollView>
    </PaperScreen>
  );
}

/* ============ 16 装扮与皮肤 ============ */
export function S16() {
  const nav = useNav();
  const eq = DB.skins.find(s => s.equipped) || DB.skins[0];
  const pick = (id: string) => {
    DB.skins.forEach(s => { s.equipped = s.id === id; });
    commit();
  };
  return (
    <PaperScreen>
      <PaperTopBar title="装扮与皮肤" onBack={nav.back} />
      <Page>
        {/* 顶部：当前装备的角色贴纸（不是 Polaroid 风景图；皮肤只影响这个贴纸与装扮页，不改变 AI 生成片段） */}
        <View style={styles.skinHero}>
          <TimoCharacter
            size={188}
            tint={skinTint(eq.name)}
            mood="great"
          />
          <Text style={styles.skinHeroCap}>当前装备 · {eq.name}</Text>
        </View>
        <Text style={PAPER_TYPE.micro}>皮肤只影响静态展示与装扮页，不改变 AI 生成片段里的形象</Text>
        <DayDivider label={`皮肤 ${DB.skins.filter(s => s.unlocked).length}/${DB.skins.length}`} />
        <View style={styles.skinGrid}>
          {DB.skins.map(s => (
            <TouchableOpacity
              key={s.id}
              onPress={() => (s.unlocked ? pick(s.id) : undefined)}
              style={styles.skinCell}
              activeOpacity={0.85}
            >
              <View style={[styles.skinCard, s.equipped && styles.skinCardOn, !s.unlocked && styles.skinCardLocked]}>
                <View style={styles.skinArt}>
                  <TimoCharacter
                    size={88}
                    tint={skinTint(s.name)}
                    mood={s.unlocked ? 'great' : 'flat'}
                  />
                  {!s.unlocked ? (
                    <View style={styles.skinLockBadge}>
                      <Icon name="lock" size={18} color={PAPER.ink3} />
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.skinName, !s.unlocked && styles.skinNameLocked]}>{s.name}</Text>
                {!s.unlocked ? (
                  <Text style={styles.skinLock}>未解锁</Text>
                ) : s.equipped ? (
                  <Text style={styles.skinOn}>已装备</Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </Page>
    </PaperScreen>
  );
}

/* ============ 17 我的数字生命 · 已下线（v0.2 砍屏：单角色产品 §8.3） ============ */
/* ============ 18 添加好友 · 已下线（v0.2 砍屏：社交冻结 §8.3） ============ */
/* ============ 19 随机串门 · 已下线（v0.2 砍屏：串门改系统随机事件 §3.4） ============ */

const styles = StyleSheet.create({
  dark: {
    backgroundColor: C.surfaceCard, borderRadius: 14, padding: 14, gap: 4,
    borderWidth: 1, borderColor: PAPER.edge,
  },
  darkTxt: { color: C.textPrimary, fontSize: 14, fontWeight: '600' },
  darkSub: { color: 'rgba(242,244,236,0.72)', fontSize: 12 },
  darkRow: { flexDirection: 'row', gap: 14, marginTop: 6 },
  tokenBox: { backgroundColor: PAPER.card, borderRadius: PAPER_R.card, padding: 12, gap: 8, borderWidth: 1, borderColor: PAPER.edge },
  tokenRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 22, height: 22, borderRadius: 7, borderWidth: 1, borderColor: PAPER.edge },
  tokenName: { flex: 1, ...PAPER_TYPE.caption, color: PAPER.ink },
  tokenVal: { ...PAPER_TYPE.micro },
  states: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  state: { paddingVertical: 7, paddingHorizontal: 15, borderRadius: PAPER_R.pill, backgroundColor: PAPER.sunken, borderWidth: 1, borderColor: PAPER.edge },
  stateOn: { backgroundColor: PAPER.moss, borderColor: PAPER.mossDeep },
  stateTxt: { ...PAPER_TYPE.caption, color: PAPER.ink2 },
  stateTxtOn: { color: PAPER.btnInk, fontWeight: '600' },
  moodGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moodCell: { width: '48%' },
  skinGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  skinCell: { width: '48%' },
  skinCard: {
    backgroundColor: PAPER.card, borderRadius: PAPER_R.card, padding: 10, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: PAPER.edge,
  },
  skinCardOn: { borderWidth: 2, borderColor: PAPER.moss },
  /* 未解锁：降饱和 + 灰边，提示「有了但还看不见」 */
  skinCardLocked: { opacity: 0.55, borderStyle: 'dashed' },
  skinArt: { position: 'relative', width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  skinLockBadge: {
    position: 'absolute', right: 0, top: 0,
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: PAPER.bg, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: PAPER.edge,
  },
  skinName: { ...PAPER_TYPE.caption, fontWeight: '600', color: PAPER.ink },
  skinNameLocked: { color: PAPER.ink3 },
  skinLock: { ...PAPER_TYPE.micro, color: PAPER.ink3 },
  skinOn: { ...PAPER_TYPE.micro, color: PAPER.mossDeep, fontWeight: '700' },
  skinHero: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  skinHeroCap: { ...PAPER_TYPE.caption, color: PAPER.ink2, fontWeight: '600' },
});
