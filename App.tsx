// 苔米 Timo · 应用入口
import React, { useState, useMemo, useEffect } from 'react';
import { View, StyleSheet, BackHandler, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { C, SP, GLASS } from './src/tokens';
import { NavContext, FloatingDock, isTab, type NavApi } from './src/nav';
import { DB, initData, settleNotes, settleTrips, currentMood } from './src/data';
import { replyFor } from './src/respond';
import { periodOf } from './src/model';
import { registerForNotifications, scheduleDailyReminder, scheduleNextClipHint, notifyNow } from './src/notifications';
import { installObservability, ErrorBoundary, recordError } from './src/observability';
import { useDataVersion } from './src/store';
import { Txt } from './src/ui';
import { TimoCharacter } from './src/art';
import { useTimoFonts } from './src/fonts';
import { S00, S01, S02, S03, S04, S05, S06, S07, S08, S09 } from './src/screens-a';
import { S10, S11, S12, S13, S14, S15, S16, S17, S18, S19 } from './src/screens-b';
import { S20, S21, S22 } from './src/screens-c';

const SCREENS: Record<string, React.FC> = {
  '00': S00, '01': S01, '02': S02, '03': S03, '04': S04,
  '05': S05, '06': S06, '07': S07, '08': S08, '09': S09,
  '10': S10, '11': S11, '12': S12, '13': S13, '14': S14,
  '15': S15, '16': S16, '17': S17, '18': S18, '19': S19,
  '20': S20, '21': S21, '22': S22,
};

interface Route { id: string; params?: any }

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
        await initData(); // 先加载本地持久化状态（首次使用则保持默认种子）
        if (cancelled) return;
        setStack([{ id: DB.user.activated ? '01' : '15' }]);
        setReady(true);
        await registerForNotifications();
        await scheduleDailyReminder();
        await scheduleNextClipHint();
        // 苔米"有空"时回纸条：它产生了新的一帧，才轮到回你
        settleNotes((seedKey, clip, at) =>
          replyFor(seedKey, { period: periodOf(at), mood: currentMood(at), kind: 'note' }),
        );
        // 故事旅程：到点了它就回来，还带东西。这是"明天再打开"的兑现
        const cameBack = settleTrips();
        if (cameBack.length) {
          notifyNow('苔米回来了', '它带回了一件东西，去看看');
        }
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
