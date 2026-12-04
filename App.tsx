// 苔米 Timo · 应用入口
import React, { useState, useMemo, useEffect } from 'react';
import { View, StyleSheet, BackHandler, Platform, AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { C, SP, GLASS } from './src/tokens';
import { NavContext, FloatingDock, isTab, type NavApi } from './src/nav';
import { DB, initData, settleTrips, currentMood, applyServerUser, adoptCloudSave, syncNow, dueNotes, applyNoteReplies, wasRestored, commit } from './src/data';
import * as api from './src/api';
import { replyFor } from './src/respond';
import { periodOf } from './src/model';
import { registerForNotifications, scheduleDailyReminder, scheduleNextClipHint, notifyNow } from './src/notifications';
import { installObservability, ErrorBoundary, recordError } from './src/observability';
import { useDataVersion } from './src/store';
import { Txt } from './src/ui';
import { TimoCharacter } from './src/art';
import { useTimoFonts } from './src/fonts';
import { S00, S01, S02, S03, S04, S06, S07, S08, S09 } from './src/screens-a';
import { S10, S11, S12, S13, S14, S15, S16 } from './src/screens-b';
import { S21, S22 } from './src/screens-c';

// v0.2 砍屏：05 潮玩 / 17 数字生命 / 18 添加好友 / 19 随机串门 / 20 记录 已下线
const SCREENS: Record<string, React.FC> = {
  '00': S00, '01': S01, '02': S02, '03': S03, '04': S04,
  '06': S06, '07': S07, '08': S08, '09': S09,
  '10': S10, '11': S11, '12': S12, '13': S13, '14': S14,
  '15': S15, '16': S16,
  '21': S21, '22': S22,
};

interface Route { id: string; params?: any }

/**
 * v4：云端握手。登录拿身份；本地无存档但云端有时（换机/重装）下拉采用。
 * 任一步失败都静默继续 —— 本地功能永远可用，云只是增强。
 */
async function bootstrapCloud(restored: boolean): Promise<void> {
  if (!api.cloudReady()) return;
  const r = await api.login(DB.user.nickname);
  if (!r.ok || !r.user) return;
  applyServerUser(r.user);
  commit(); // 身份变了必须落一次账：否则首启的种子/身份没有 pendingSync，永远推不上云
  if (restored) {
    await syncNow();
    return;
  }
  const lr = await api.syncLoad();
  if (lr.ok && lr.db && adoptCloudSave(lr.db as Parameters<typeof adoptCloudSave>[0])) {
    commit(); // 采用了云存档：本地状态已变化，需要回推一份对齐
    await syncNow();
  } else {
    await syncNow(); // 云端也没有：把当前身份推上去占位
  }
}

/**
 * v4：纸条回信双路径。云端 noteReply 生成回信（可平滑替换为模型）；
 * 离线时用本地 respond 引擎同源兜底。两条路产出同结构记录。
 */
async function settleNotesCloud(): Promise<number> {
  const due = dueNotes();
  if (!due.length) return 0;
  const items = await Promise.all(due.map(async (d) => {
    const fallback = replyFor(d.note.id, { period: periodOf(d.time), mood: currentMood(d.time), kind: 'note' });
    try {
      const r = await api.noteReply({ noteId: d.note.id, text: d.note.text, clip: d.clip, at: d.time, characterId: DB.activeCharacterId });
      return { noteId: d.note.id, clip: d.clip, time: d.time, replyText: (r.ok && r.replyText) || fallback };
    } catch {
      return { noteId: d.note.id, clip: d.clip, time: d.time, replyText: fallback };
    }
  }));
  return applyNoteReplies(items);
}

function BootScreen() {
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.splash}>
        <TimoCharacter size={140} mood="great" />
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const fontsReady = useTimoFonts();
  const [stack, setStack] = useState<Route[]>([]);
  const [bootFailed, setBootFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await installObservability();
        const restored = await initData(); // 先加载本地持久化状态（首次使用则保持默认种子）
        if (cancelled) return;
        setStack([{ id: DB.user.activated ? '01' : '15' }]);
        setReady(true);
        await registerForNotifications();
        await scheduleDailyReminder();
        await scheduleNextClipHint();
        // v4：云端握手（登录 + 换机下拉）。未配置 httpBase 时 api 全链路 offline，纯本地跑。
        await bootstrapCloud(restored);
        // 苔米"有空"时回纸条：它产生了新的一帧，才轮到回你（云端优先，本地回退）
        await settleNotesCloud();
        // 故事旅程：到点了它就回来，还带东西。这是"明天再打开"的兑现
        const cameBack = settleTrips();
        if (cameBack.length) {
          notifyNow('苔米回来了', '它带回了一件东西，去看看');
        }
        await syncNow();
      } catch (e) {
        recordError(e, 'runtime', 'bootstrap');
        if (!cancelled) {
          setBootFailed(true);
          setReady(true);
          setStack([{ id: '15' }]);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // v4：切后台时立刻上云一次（本地写操作只标记 dirty，不阻塞网络）
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') syncNow().catch(() => {});
    });
    return () => sub.remove();
  }, []);

  // Android 物理返回键：子页返回，主页交给系统。
  // 没有这段的话，Android 上在任何详情页按返回会直接退出应用。
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      let handled = false;
      setStack(s => {
        if (s.length > 1) { handled = true; return s.slice(0, -1); }
        return s;
      });
      return handled;
    });
    return () => sub.remove();
  }, []);

  const current = stack[stack.length - 1];
  const nav = useMemo(() => ({
    current: current?.id ?? '01',
    params: current?.params,
    go: (id: string, params?: any) =>
      setStack(s => (isTab(id) ? [{ id, params }] : [...s, { id, params }])),
    back: () => setStack(s => (s.length > 1 ? s.slice(0, -1) : s)),
  }), [current]);

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        {!ready || !fontsReady ? (
          <BootScreen />
        ) : (
          <NavContext.Provider value={nav}>
            <Root SCREENS={SCREENS} current={current} bootFailed={bootFailed} nav={nav} />
          </NavContext.Provider>
        )}
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

/** 铺满视频的画面层用深色玻璃 dock；台账页用纸面 dock */
const DARK_SCREENS = new Set(['00', '01', '02']);
const isDarkScreen = (id: string) => DARK_SCREENS.has(id);

/** 拆一层是为了让「数据版本」订阅只影响内容区，不影响导航容器本身 */
function Root({ SCREENS, current, bootFailed, nav }: {
  SCREENS: Record<string, React.FC>;
  current?: Route;
  bootFailed: boolean;
  nav: NavApi;
}) {
  useDataVersion();
  const Screen = SCREENS[current?.id ?? '01'] || S01;
  const isHome = !!current && isTab(current.id);
  return (
    <SafeAreaView style={styles.root}>
      {/* 状态栏颜色跟着当前屏的色板走：深色画面层用白字，台账纸页用深字。
          声明式 props 变化时会重新应用，深色屏切回纸页不会再留下看不见的白字 */}
      <StatusBar style={isDarkScreen(current?.id ?? '01') ? 'light' : 'dark'} />
      {bootFailed ? <BootWarning /> : null}
      <View style={styles.body}>
        <ErrorBoundary>
          <Screen />
        </ErrorBoundary>
      </View>
      {isHome ? <FloatingDock current={current.id} onGo={nav.go} tone={isDarkScreen(current.id) ? 'dark' : 'paper'} /> : null}
    </SafeAreaView>
  );
}

/** 启动没能读到本地状态时的诚实体面：不假装没事，也不吓唬人 */
function BootWarning() {
  return (
    <View style={styles.warn}>
      <Txt style={styles.warnTxt}>本地数据没能读出来，苔米暂时从今天重新开始</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bgApp },
  body: { flex: 1 },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  warn: {
    paddingVertical: SP.s, paddingHorizontal: SP.padX,
    backgroundColor: 'rgba(224,139,79,0.16)', borderBottomWidth: 1, borderBottomColor: GLASS.border,
  },
  warnTxt: { fontSize: 12, color: C.accentOrange, textAlign: 'center' },
});
