// 苔米 Timo · 屏 10–19
import React, { useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import { C, SP, R, TYPE, ATMOS, type Period } from './tokens';
import { Header, useNav } from './nav';
import { Icon, Txt, Card, Btn, Chip, Badge, Capsule, Notice, EmptyState, ListRow, Row, Spread, Skeleton, Glass, GlassRow, SceneTopBar, SectionLabel, Breathe, FloatBtn } from './ui';
import { DB, activeCharacter, moodLabel, clockTime, relTime, commit, keeps, todayView } from './data';
import { TimoCharacter, TimoScene, skinTint } from './art';
import * as Clipboard from 'expo-clipboard';
import { notifyNow } from './notifications';
import { FEATURES } from './config';

const Page = ({ children }: { children: React.ReactNode }) => (
  <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: SP.padX, paddingBottom: SP.block, gap: SP.l }} showsVerticalScrollIndicator={false}>
    {children}
  </ScrollView>
);
const Dark = ({ children, style }: { children: React.ReactNode; style?: any }) => (
  <Glass style={[{ padding: SP.xl, gap: SP.m }, style]}>{children}</Glass>
);
const DarkTxt = ({ children, style }: { children: React.ReactNode; style?: any }) => (
  <Txt style={[{ color: C.onDark }, style]}>{children}</Txt>
);
const periodOf = (): Period => {
  const h = new Date().getHours();
  return h < 6 ? 'night' : h < 11 ? 'dawn' : h < 17 ? 'day' : h < 19 ? 'dusk' : 'night';
};
/* 铺底场景：整屏苔原 + 时段光晕 + 暗角（子页共用） */
function SceneBG({ period }: { period: Period }) {
  const at = ATMOS[period];
  return (
    <>
      <View style={StyleSheet.absoluteFill}><TimoScene w="100%" h="100%" variant={period} /></View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.glow }]} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: at.vignette }]} pointerEvents="none" />
    </>
  );
}

/* ============ 10 灵动岛与锁屏 ============ */
export function S10() {
  const nav = useNav();
  const period = periodOf();
  const events: [string, string, string][] = [
    ['AI 共创生成中', '进度条 + 预计剩余秒数', '生成完成'],
    ['出门远行', 'ETA 倒计时', '到家'],
    ['睡眠 / 冬眠', '唤醒倒计时', '醒来'],
    ['等待互动', '限时倒计时', '互动或超时'],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: ATMOS[period].base }}>
      <SceneBG period={period} />
      <SceneTopBar title="灵动岛与锁屏" onBack={nav.back} right={<Badge title="iOS 16.1+" />} />
      <Page>
        <Dark style={{ backgroundColor: C.dark1, alignItems: 'center', gap: SP.block, padding: SP.xxxl }}>
          <View style={styles.island}>
            <Icon name="leaf" size={14} color="#fff" />
            <Txt style={[TYPE.caption, { color: '#fff', fontWeight: '700' }]}>00:42</Txt>
          </View>
          <View style={[styles.darkCard, { backgroundColor: C.dark3 }]}>
            <Spread>
              <Row gap={SP.m}>
                <View style={styles.miniThumb}><Icon name="leaf" size={20} color={C.onDark} /></View>
                <View>
                  <DarkTxt style={[TYPE.caption, { fontWeight: '600' }]}>出门远行</DarkTxt>
                  <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.6)' }]}>苔米正在往溪边走</Txt>
                </View>
              </Row>
              <DarkTxt style={[TYPE.titleSm, { fontSize: 16 }]}>12:30</DarkTxt>
            </Spread>
            <View style={styles.bar}><View style={[styles.barFill, { width: '62%' }]} /></View>
          </View>
          <View style={[styles.islandWide]}>
            <Row gap={SP.s}>
              <Icon name="sparkle" size={14} color="#fff" />
              <Txt style={[TYPE.caption, { color: '#fff', fontWeight: '600' }]}>共创生成中</Txt>
            </Row>
            <Txt style={[TYPE.caption, { color: '#fff', fontWeight: '700' }]}>剩余 18s</Txt>
          </View>
        </Dark>
        <Txt style={TYPE.title}>只有这四类事件能上岛</Txt>
        {events.map(e => (
          <GlassRow key={e[0]} icon="bolt" title={e[0]} sub={e[1] + ' → ' + e[2]} right={null} />
        ))}
        <Txt style={styles.quietNote}>仅 iPhone 14 Pro 及后续 Pro 系列；其他机型回落为横幅通知</Txt>
      </Page>
    </View>
  );
}

/* ============ 11 待机显示 ============ */
export function S11() {
  const nav = useNav();
  const period = periodOf();
  return (
    <View style={{ flex: 1, backgroundColor: ATMOS[period].base }}>
      <SceneBG period={period} />
      <SceneTopBar title="待机显示" onBack={nav.back} right={<Badge title="iOS 17+" />} />
      <Page>
        <Dark>
          <Row gap={SP.xl}>
            <View style={[styles.miniThumb, { width: 96, height: 96, borderRadius: 20 }]}>
              <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.45)' }]}>IMG</Txt>
            </View>
            <View style={{ flex: 1 }}>
              <DarkTxt style={[TYPE.title, { fontSize: 17 }]}>正在溪边喝水</DarkTxt>
              <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.6)', marginTop: 4 }]}>16:00 更新 · 轮播中</Txt>
            </View>
          </Row>
        </Dark>
        <Glass>
          <Txt style={TYPE.title}>落地口径</Txt>
          <Txt style={[TYPE.body, { color: C.textSecondary }]}>UI 文案用「轮播」，不要用「实时」；刷新走系统刷新预算，不做轮询。</Txt>
        </Glass>
        <Txt style={styles.quietNote}>iOS 不支持实时轮播，实际为充电期间的低频切换（约 15–60 分钟级）</Txt>
      </Page>
    </View>
  );
}

/* ============ 12 桌面小组件 ============ */
export function S12() {
  const nav = useNav();
  const period = periodOf();
  const c = activeCharacter();
  return (
    <View style={{ flex: 1, backgroundColor: ATMOS[period].base }}>
      <SceneBG period={period} />
      <SceneTopBar title="桌面小组件" onBack={nav.back} />
      <Page>
        <Txt style={TYPE.title}>systemSmall · 158×158</Txt>
        <Dark style={{ width: 158, backgroundColor: C.dark3, alignItems: 'center' }}>
          <View style={[styles.miniThumb, { width: 96, height: 96, borderRadius: 18 }]}>
            <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.45)' }]}>IMG</Txt>
          </View>
          <DarkTxt style={[TYPE.caption, { fontWeight: '600' }]}>正在溪边喝水</DarkTxt>
          <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.55)' }]}>{clockTime(DB.runtime.lastUpdatedAt)}</Txt>
        </Dark>

        <Txt style={TYPE.title}>systemMedium · 350×170</Txt>
        <Dark style={{ backgroundColor: C.dark3 }}>
          <Row gap={SP.l}>
            <View style={[styles.miniThumb, { width: 110, height: 110, borderRadius: 18 }]}>
              <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.45)' }]}>IMG</Txt>
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <DarkTxt style={[TYPE.bodyBold, { fontSize: 15 }]}>正在溪边喝水</DarkTxt>
              <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.6)' }]}>今天滚了 {c.stepCount} 步 · {moodLabel(c.mood)}</Txt>
              <View style={styles.bar}><View style={[styles.barFill, { width: `${c.energy}%` }]} /></View>
            </View>
          </Row>
        </Dark>

        <Txt style={TYPE.title}>systemLarge · 350×300</Txt>
        <Dark style={{ backgroundColor: C.dark3 }}>
          <View style={[styles.miniThumb, { width: '100%', height: 150, borderRadius: 18 }]}>
            <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.45)' }]}>IMG</Txt>
          </View>
          <Spread>
            <DarkTxt style={[TYPE.caption, { fontWeight: '600' }]}>正在溪边喝水</DarkTxt>
            <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.6)' }]}>{clockTime(DB.runtime.lastUpdatedAt)}</Txt>
          </Spread>
          <Spread>
            <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.6)' }]}>记忆 {keeps().length}</Txt>
            <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.6)' }]}>来访 {DB.visits.length}</Txt>
            <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.6)' }]}>{c.stepCount} 步</Txt>
          </Spread>
        </Dark>

        <Txt style={TYPE.title}>锁屏 accessory</Txt>
        <Row gap={SP.l}>
          <Dark style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: C.dark3, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="leaf" size={22} color={C.onDark} />
          </Dark>
          <Dark style={{ flex: 1, height: 76, backgroundColor: C.dark3, flexDirection: 'row', alignItems: 'center', gap: SP.m }}>
            <Icon name="leaf" size={20} color={C.onDark} />
            <View>
              <DarkTxt style={[TYPE.micro, { fontWeight: '600' }]}>溪边喝水</DarkTxt>
              <Txt style={[TYPE.micro, { color: 'rgba(242,244,236,0.6)' }]}>{clockTime(DB.runtime.lastUpdatedAt)}</Txt>
            </View>
          </Dark>
        </Row>
      </Page>
    </View>
  );
}

/* ============ 13 设计规范与刷新机制 ============ */
export function S13() {
  const nav = useNav();
  const period = periodOf();
  const tokens: [string, string][] = [
    ['bg-app', C.bgApp], ['surface-card', C.surfaceCard], ['brand', C.brand], ['brand-deep', C.brandDeep],
    ['accent-orange', C.accentOrange], ['accent-yellow', C.accentYellow], ['text-primary', C.textPrimary], ['hairline', C.hairline],
  ];
  const refresh: [string, string, string][] = [
    ['桌面组件', '系统时间线，每小时 1 次', '整点抖动 0–5 min'],
    ['锁屏实时活动', '事件发生启动 / 结束收起', '单次最长 12h'],
    ['灵动岛', '跟随 Live Activity', '事件期间才占用'],
    ['推送通知', '换地点 / 心情跨档 / 访客上门 / 48h 未打开', '每日 ≤3 条'],
    ['降级', '生成失败 / 无网络', '复用上一帧'],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: ATMOS[period].base }}>
      <SceneBG period={period} />
      <SceneTopBar title="设计规范" onBack={nav.back} />
      <Page>
        <Txt style={TYPE.title}>颜色令牌</Txt>
        <Glass style={{ gap: 6 }}>
          {tokens.map(t => (
            <Spread key={t[0]}>
              <Row gap={SP.m}>
                <View style={{ width: 22, height: 22, borderRadius: 7, backgroundColor: t[1], borderWidth: 1, borderColor: C.hairline }} />
                <Txt style={[TYPE.caption, { fontSize: 13 }]}>{t[0]}</Txt>
              </Row>
              <Txt style={[TYPE.micro, { color: C.textTertiary }]}>{t[1]}</Txt>
            </Spread>
          ))}
        </Glass>

        <Txt style={TYPE.title}>刷新机制</Txt>
        {refresh.map(r => <GlassRow key={r[0]} icon="refresh" title={r[0]} sub={r[1] + ' · ' + r[2]} right={null} />)}

        <Txt style={TYPE.title}>四态（v1.0 要求，v1.1 遗漏，本版保留）</Txt>
        <Row gap={SP.s} style={{ flexWrap: 'wrap' }}>
          {(['ready', 'loading', 'offline', 'error'] as const).map(s => (
            <Chip key={s} title={{ ready: '正常', loading: '加载', offline: '离线', error: '生成失败' }[s]}
              active={DB.runtime.feedState === s}
              onPress={() => { DB.runtime.feedState = s; commit(); }} />
          ))}
        </Row>
        <Txt style={TYPE.micro}>切换后回到「今天」看效果</Txt>
      </Page>
    </View>
  );
}

/* ============ 14 IP 角色手册 ============ */
export function S14() {
  const nav = useNav();
  const period = periodOf();
  const no = ['不拟人：不做人脸、不做手指、不穿衣服（皮肤除外）', '不说话：没有台词气泡、没有字幕', '只有环境音：水声、风声、虫鸣', '不做惊悚、不做拟人化表情包'];
  return (
    <View style={{ flex: 1, backgroundColor: ATMOS[period].base }}>
      <SceneBG period={period} />
      <SceneTopBar title="IP 角色手册" onBack={nav.back} />
      <Page>
        <Glass style={{ gap: SP.l }}>
          <Row gap={SP.m} style={{ flexWrap: 'wrap' }}>
            {(['great', 'good', 'flat', 'low'] as const).map(m => (
              <View key={m} style={{ width: '48%', alignItems: 'center', backgroundColor: C.tileGreen, borderRadius: 16, paddingVertical: SP.l }}>
                <TimoCharacter mood={m} size={120} />
                <Txt style={[TYPE.micro, { marginTop: 4 }]}>{({ great: '心情很好', good: '心情不错', flat: '有点发呆', low: '心情不佳' })[m]}</Txt>
              </View>
            ))}
          </Row>
          <Txt style={TYPE.micro}>以上为内置矢量角色；正式 IP 资产可替换皮肤色与叶形</Txt>
        </Glass>
        <Glass>
          <Txt style={TYPE.title}>画什么</Txt>
          <Txt style={[TYPE.body, { color: C.textSecondary }]}>日系吉卜力水彩治愈风；矮胖苔藓球，短手短脚，头顶两片嫩叶；环境是湿润的苔原，光是散射光。</Txt>
        </Glass>
        <Glass>
          <Txt style={TYPE.title}>不画什么</Txt>
          {no.map(x => (
            <Row key={x} gap={SP.m} style={{ alignItems: 'flex-start' }}>
              <Badge title="" icon="check" />
              <Txt style={[TYPE.body, { flex: 1, fontSize: 14 }]}>{x}</Txt>
            </Row>
          ))}
        </Glass>
      </Page>
    </View>
  );
}

/* ============ 15 未激活空态 · 相遇前 ============ */
export function S15() {
  const nav = useNav();
  return (
    <View style={s15.scene}>
      <Breathe><TimoCharacter size={230} mood="great" /></Breathe>
      <View style={s15.mid}>
        <Txt style={s15.title}>还没有苔米</Txt>
        <Txt style={s15.desc}>它在一片苔原里等着被认领。靠近一次，就归你了。</Txt>
      </View>
      <View style={s15.bottom}>
        <Btn title="激活我的苔米" icon="nfc" onPress={() => nav.go('07')} />
        <Txt style={s15.note}>激活前不会向你要任何权限</Txt>
      </View>
    </View>
  );
}

const s15 = StyleSheet.create({
  scene: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SP.padX, backgroundColor: C.bgApp },
  mid: { alignItems: 'center', gap: SP.m, marginTop: SP.block },
  title: { fontSize: 28, fontWeight: '800', color: C.textPrimary },
  desc: { fontSize: 15, color: C.textSecondary, textAlign: 'center', lineHeight: 22, maxWidth: 280 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: SP.block, paddingHorizontal: SP.padX, gap: SP.l, alignItems: 'center' },
  note: { fontSize: 11, color: C.textTertiary },
});

/* ============ 16 装扮与皮肤 ============ */
export function S16() {
  const nav = useNav();
  const period = periodOf();
  const eq = DB.skins.find(s => s.equipped) || DB.skins[0];
  const pick = (id: string) => {
    DB.skins.forEach(s => { s.equipped = s.id === id; });
    commit();
  };
  return (
    <View style={{ flex: 1, backgroundColor: ATMOS[period].base }}>
      <SceneBG period={period} />
      <SceneTopBar title="装扮与皮肤" onBack={nav.back} />
      <Page>
        <Glass style={s16.hero}>
          <Breathe><TimoCharacter size={180} tint={skinTint(eq.name)} mood="great" /></Breathe>
          <Txt style={TYPE.title}>{eq.name}</Txt>
          <Txt style={[TYPE.micro, { textAlign: 'center' }]}>皮肤只影响静态展示与装扮页，不改变 AI 生成片段里的形象</Txt>
        </Glass>
        <SectionLabel>皮肤</SectionLabel>
        <Row gap={SP.l} style={{ flexWrap: 'wrap' }}>
          {DB.skins.map(s => (
            <TouchableOpacity key={s.id} onPress={() => s.unlocked && pick(s.id)} style={{ width: '48%' }}>
              <Glass style={[s16.cell, { borderWidth: s.equipped ? 2 : 0, borderColor: C.brand }]}>
                <TimoCharacter size={100} tint={skinTint(s.name)} mood={s.unlocked ? 'great' : 'flat'} />
                <Row gap={6}>
                  <Txt style={[TYPE.caption, { fontWeight: '600' }]}>{s.name}</Txt>
                  {!s.unlocked ? <Badge title="未解锁" tone="new" /> : s.equipped ? <Badge title="已装备" /> : null}
                </Row>
              </Glass>
            </TouchableOpacity>
          ))}
        </Row>
      </Page>
    </View>
  );
}

const s16 = StyleSheet.create({
  hero: { alignItems: 'center', gap: SP.l },
  cell: { alignItems: 'center', gap: SP.m, padding: SP.l },
});

/* ============ 17 我的数字生命 ============ */
export function S17() {
  const nav = useNav();
  const period = periodOf();
  return (
    <View style={{ flex: 1, backgroundColor: ATMOS[period].base }}>
      <SceneBG period={period} />
      <SceneTopBar title="我的数字生命" onBack={nav.back} />
      <Page>
        {DB.characters.map(c => {
          const on = c.id === DB.activeCharacterId;
          return (
            <TouchableOpacity key={c.id} onPress={() => { DB.activeCharacterId = c.id; commit(); }}>
              <Glass style={[s17.row, on && { borderColor: C.brand, borderWidth: 2 }]}>
                <TimoCharacter mood={c.mood} size={60} />
                <View style={{ flex: 1 }}>
                  <Txt style={TYPE.bodyBold}>{c.name}{on ? ' · 当前' : ''}</Txt>
                  <Txt style={TYPE.micro}>{c.series} · 第 {c.bondDays} 天 · {moodLabel(c.mood)}</Txt>
                </View>
                {!on ? <Icon name="chevron" size={18} color={C.textTertiary} /> : <Badge title="当前" />}
              </Glass>
            </TouchableOpacity>
          );
        })}
        <Btn title="再激活一只" icon="plus" ghost onPress={() => nav.go('07')} />
        <Txt style={styles.quietNote}>{'上限 ' + DB.user.maxCharacters + ' 只；可在「我的苔米」顶部或本页快速切换当前数字生命'}</Txt>
      </Page>
    </View>
  );
}

const s17 = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SP.m, marginBottom: SP.s },
});

/* ============ 18 添加好友 ============ */
export function S18() {
  const nav = useNav();
  const period = periodOf();
  const srcLabel = { scan: '扫一扫', code: '好友码', random: '随机串门' } as const;
  const [copied, setCopied] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const addByCode = () => {
    const ok = /^([A-Za-z0-9]{4})-(\d{4})$/.test(code.trim());
    if (!ok) { setMsg('好友码格式应为 XXXX-####'); return; }
    const fid = 'u_new_' + Date.now();
    DB.friends.push({ id: 'fr_' + Date.now(), userId: DB.user.id, friendUserId: fid, source: 'code', status: 'accepted', createdAt: Date.now() });
    DB.friendProfiles[fid] = { name: '新朋友' + DB.friends.length, owner: '一位苔友', series: '苔原系列' };
    commit();
    setMsg('已添加，去「随机串门」或好友列表看看');
    setShowCode(false); setCode('');
  };

  return (
    <View style={{ flex: 1, backgroundColor: ATMOS[period].base }}>
      <SceneBG period={period} />
      <SceneTopBar title="添加好友" onBack={nav.back} />
      <Page>
        <Glass style={s18.codeCard}>
          <Txt style={s18.codeTxt}>{DB.user.friendCode}</Txt>
          <Txt style={[TYPE.micro, { textAlign: 'center' }]}>把这个码给朋友，两台手机就能互相串门</Txt>
          <Row gap={SP.m}>
            <Btn title={copied ? '已复制' : '复制'} icon="share" ghost onPress={async () => { try { await Clipboard.setStringAsync(DB.user.friendCode); } catch { /* 降级忽略 */ } setCopied(true); }} disabled={copied} />
            <Btn title="扫一扫" icon="scan" ghost onPress={() => setScanned(true)} />
          </Row>
          {copied ? <Notice text={'已复制好友码 ' + DB.user.friendCode} icon="check" /> : null}
          {scanned ? <Notice text="需要相机权限，请在系统弹窗中允许" icon="camera" /> : null}
        </Glass>

        <SectionLabel>三种加好友方式</SectionLabel>
        <GlassRow icon="scan" title="扫一扫" sub="两台手机面对面，扫完立即互访" onPress={() => setScanned(true)} />
        <GlassRow icon="user" title="输入好友码" sub="格式 XXXX-####" onPress={() => setShowCode(s => !s)} />
        <GlassRow icon="dice" title="随机串门" sub="同系列或同城，每日 3 次" onPress={() => nav.go('19')} />

        {showCode ? (
          <Glass style={s18.codeInput}>
            <TextInput
              value={code}
              onChangeText={setCode}
              placeholder="XXXX-####"
              placeholderTextColor={C.textTertiary}
              autoCapitalize="characters"
              style={[TYPE.bodyBold, { color: C.textPrimary }]}
            />
            <Row gap={SP.s} style={{ marginTop: SP.m }}>
              <Btn title="添加" icon="check" onPress={addByCode} style={{ flex: 1 }} />
              <Btn title="取消" ghost onPress={() => { setShowCode(false); setCode(''); }} />
            </Row>
          </Glass>
        ) : null}
        {msg ? <Notice text={msg} icon={msg.includes('格式') ? 'alert' : 'check'} /> : null}

        <SectionLabel right={<Txt style={TYPE.micro}>{DB.friends.length} 个</Txt>}>朋友</SectionLabel>
        {DB.friends.map(f => {
          const p = DB.friendProfiles[f.friendUserId];
          return <GlassRow key={f.id} icon="leaf" title={p.name} sub={p.owner + ' · ' + srcLabel[f.source]} right={<Txt style={TYPE.micro}>{p.series}</Txt>} />;
        })}
      </Page>
    </View>
  );
}

const s18 = StyleSheet.create({
  codeCard: { alignItems: 'center', gap: SP.l },
  codeTxt: { fontSize: 28, fontWeight: '800', letterSpacing: 2, color: C.textPrimary },
  codeInput: { gap: SP.s },
});

/* ============ 19 随机串门 ============ */
export function S19() {
  const nav = useNav();
  const period = periodOf();
  const [stage, setStage] = useState<'idle' | 'finding' | 'found'>('idle');
  const [pickId, setPickId] = useState<string | null>(null);

  const find = () => {
    setStage('finding');
    setPickId(null);
    setTimeout(() => {
      const keys = Object.keys(DB.friendProfiles);
      const id = keys[Math.floor(Math.random() * keys.length)];
      setPickId(id);
      setStage('found');
    }, 900);
  };

  const goVisit = () => {
    if (!pickId) return;
    const p = DB.friendProfiles[pickId];
    const id = 'v_' + Date.now();
    DB.visits.unshift({
      id, characterId: DB.activeCharacterId, visitorId: pickId, visitorName: p.name, ownerName: p.owner,
      at: Date.now(), moments: [
        { caption: '一起在溪边喝了口水', thumbUrl: null, time: Date.now() },
        { caption: '互相蹭了蹭', thumbUrl: null, time: Date.now() },
      ],
    });
    commit();
    notifyNow('串门结束', `你和 ${p.name} 一起度过了一段时光`);
    nav.go('09', { visitId: id });
  };

  const pick = pickId ? DB.friendProfiles[pickId] : null;
  return (
    <View style={{ flex: 1, backgroundColor: ATMOS[period].base }}>
      <SceneBG period={period} />
      <SceneTopBar title="随机串门" onBack={nav.back} />
      <Page>
        <Glass style={s19.hero}>
          <Breathe><TimoCharacter size={140} mood="good" /></Breathe>
          <Txt style={TYPE.title}>今天还能串 2 次门</Txt>
          <Txt style={TYPE.micro}>每日上限 3 次 · 拒绝后 3 天内不再遇到</Txt>
          <Btn title={stage === 'finding' ? '匹配中…' : '随机遇到一只'} icon="dice" onPress={find} disabled={stage === 'finding'} />
        </Glass>

        {stage === 'finding' ? (
          <Glass style={s19.mini}>
            <Skeleton w="100%" h={90} />
            <Txt style={TYPE.micro}>正在找同系列的苔米…</Txt>
          </Glass>
        ) : null}
        {stage === 'found' && pick ? (
          <Glass style={s19.mini}>
            <TimoCharacter size={90} mood="good" />
            <Txt style={[TYPE.caption, { fontWeight: '600' }]}>遇到了 {pick.name}</Txt>
            <Txt style={TYPE.micro}>{pick.owner} 的苔米 · {pick.series}</Txt>
            <Row gap={SP.m}>
              <Btn title="去串门" ghost onPress={goVisit} />
              <Btn title="换一只" ghost onPress={find} />
            </Row>
          </Glass>
        ) : null}

        <SectionLabel>匹配规则</SectionLabel>
        <View style={{ gap: SP.m }}>
          <Row gap={SP.m} style={{ alignItems: 'flex-start' }}><Badge title="1" /><Txt style={[TYPE.body, { flex: 1, fontSize: 14 }]}>只在同系列或同城（城市级，非精确坐标）里挑</Txt></Row>
          <Row gap={SP.m} style={{ alignItems: 'flex-start' }}><Badge title="2" /><Txt style={[TYPE.body, { flex: 1, fontSize: 14 }]}>串门后双方各生成一段「共同生活片段」，进各自记忆盒</Txt></Row>
          <Row gap={SP.m} style={{ alignItems: 'flex-start' }}><Badge title="3" /><Txt style={[TYPE.body, { flex: 1, fontSize: 14 }]}>全程只共享苔米的虚拟世界，不共享你的位置</Txt></Row>
        </View>
      </Page>
    </View>
  );
}

const s19 = StyleSheet.create({
  hero: { alignItems: 'center', gap: SP.l },
  mini: { alignItems: 'center', gap: SP.m },
});

const styles = StyleSheet.create({
  island: { width: 126, height: 36, borderRadius: 18, backgroundColor: '#000', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SP.s },
  islandWide: { width: '100%', height: 56, borderRadius: 28, backgroundColor: '#000', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SP.xl },
  darkCard: { width: '100%', borderRadius: 18, padding: SP.xl, gap: SP.m },
  miniThumb: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  bar: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.15)' },
  barFill: { height: '100%', borderRadius: 2, backgroundColor: C.brand },
  quietNote: { ...TYPE.micro, color: 'rgba(242,244,236,0.7)', textAlign: 'center', lineHeight: 18 },
});
