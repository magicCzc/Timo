// 苔米 Timo · 可观测性：错误边界 + 崩溃采集 + 可插拔上报
//
// 为什么不用现成的 SDK：项目跑在 Windows 开发机上，每多一个原生（native）依赖
// 就多一条 EAS 构建链路风险。这里的做法是先把「不丢错误」这件最小的事做扎实：
//   · 渲染错误 → ErrorBoundary 兜住，用户看到可理解的界面而不是白屏
//   · JS 运行时错误 → 全局 handler 捕获
//   · 错误写入本地环形缓冲（最近 50 条），用户可以在「我的」里导出给开发者
//   · setReporter() 留出唯一接入口，将来换 Sentry / BugSnag 只改这一行
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C, SP, TYPE, GLASS, R } from './tokens';

export interface ErrorRecord {
  id: string;
  at: number;
  message: string;
  stack?: string;
  scope: 'render' | 'runtime' | 'promise' | 'manual';
}

// Metro 会在编译期替换 __DEV__；这里补个类型声明，避免 tsc 报未定义
declare const __DEV__: boolean;

const KEY = 'timo_error_log_v1';
const MAX = 50;

let buffer: ErrorRecord[] = [];
let reporter: ((e: ErrorRecord) => void) | null = null;
let hydrated = false;

/** 接第三方上报的唯一入口。例：setReporter(e => Sentry.captureException(new Error(e.message))) */
export function setReporter(fn: (e: ErrorRecord) => void | Promise<void>): void {
  reporter = fn;
}

function writeBuffer() {
  AsyncStorage.setItem(KEY, JSON.stringify(buffer)).catch(() => {});
}

export function recordError(err: unknown, scope: ErrorRecord['scope'] = 'manual', _ctx?: string): ErrorRecord {
  const e = err as Error | undefined;
  const rec: ErrorRecord = {
    id: 'e_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    at: Date.now(),
    message: e?.message ?? String(err),
    stack: typeof e?.stack === 'string' ? e.stack.slice(0, 1200) : undefined,
    scope,
  };
  buffer.unshift(rec);
  if (buffer.length > MAX) buffer = buffer.slice(0, MAX);
  writeBuffer();
  if (reporter) {
    try { void reporter(rec); } catch { /* 上报本身失败不能再抛 */ }
  }
  if (__DEV__) console.warn('[timo]', scope, rec.message);
  return rec;
}

export const recentErrors = (): ErrorRecord[] => buffer.slice();
export const clearErrors = (): void => { buffer = []; writeBuffer(); };

/** 启动时调用一次：读取历史日志 + 挂全局处理器 */
export async function installObservability(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) buffer = JSON.parse(raw) as ErrorRecord[];
  } catch { buffer = []; }
  hydrated = true;

  // React Native / Hermes 的全局 JS 错误钩子
  const g = globalThis as Record<string, unknown>;
  const Utils = g.ErrorUtils as
    | {
        setGlobalHandler?: (cb: (e: unknown, isFatal?: boolean) => void) => void;
        getGlobalHandler?: () => ((e: unknown, isFatal?: boolean) => void) | undefined;
      }
    | undefined;
  const origHandler = Utils?.getGlobalHandler?.();
  if (Utils?.setGlobalHandler) {
    Utils.setGlobalHandler((err, fatal) => {
      recordError(err, 'runtime', fatal ? 'fatal' : undefined);
      if (origHandler) origHandler(err, fatal);
    });
  }

  // 未处理的 Promise 拒绝：AI / IO 类异步逻辑最常见的崩点
  const onRejection = (ev: { reason?: unknown }) => recordError(ev?.reason ?? 'unhandled rejection', 'promise');
  if (typeof window !== 'undefined') {
    window.addEventListener?.('unhandledrejection', onRejection);
    window.addEventListener?.('error', (ev: unknown) => {
      const e = ev as { error?: unknown; message?: string };
      recordError(e?.error ?? e?.message ?? 'window error', 'runtime');
    });
  }
}

export const isHydrated = () => hydrated;

/* ---------------- 错误边界 ---------------- */

interface BoundaryProps { children: React.ReactNode; fallbackLabel?: string; onRetry?: () => void }
interface BoundaryState { err: Error | null }

export class ErrorBoundary extends React.Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { err: null };

  static getDerivedStateFromError(err: Error): BoundaryState {
    return { err };
  }

  componentDidCatch(err: Error): void {
    recordError(err, 'render');
  }

  private onRetry = () => {
    this.setState({ err: null });
    this.props.onRetry?.();
  };

  render() {
    if (!this.state.err) return this.props.children;
    return (
      <View style={styles.wrap}>
        <Text style={styles.title}>这一帧没能画出来</Text>
        <Text style={styles.body}>
          苔米还在，只是这块画面出了点问题。错误已经记到本地日志，重启应用通常会好。
        </Text>
        <TouchableOpacity onPress={this.onRetry} style={styles.btn}>
          <Text style={styles.btnTxt}>再试一次</Text>
        </TouchableOpacity>
        {__DEV__ ? (
          <ScrollView style={styles.devBox} nestedScrollEnabled>
            <Text style={styles.devTxt}>{this.state.err.message}</Text>
          </ScrollView>
        ) : null}
      </View>
    );
  }
}

/** 给设备垫子级别的可复制错误清单（放「我的」里，出问题时让用户能一键发过来） */
export function ErrorLogPanel() {
  const list = recentErrors();
  return (
    <View style={styles.panel}>
      {list.length === 0 ? (
        <Text style={styles.body}>最近没有记录到错误。</Text>
      ) : (
        <ScrollView style={styles.devBox} nestedScrollEnabled>
          {list.map(e => (
            <Text key={e.id} style={styles.devTxt}>
              {new Date(e.at).toLocaleString()} · {e.scope} · {e.message}
            </Text>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1, backgroundColor: C.bgApp, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: SP.block, gap: SP.l,
  },
  title: { ...TYPE.title, color: C.textPrimary, textAlign: 'center' },
  body: { ...TYPE.body, color: C.textSecondary, textAlign: 'center', lineHeight: 22 },
  btn: {
    marginTop: SP.m, paddingHorizontal: SP.xxl, height: 44, borderRadius: R.pill,
    backgroundColor: C.brandBtn, alignItems: 'center', justifyContent: 'center',
  },
  btnTxt: { color: C.white, fontWeight: '700', fontSize: 15 },
  devBox: { maxHeight: 180, width: '100%', marginTop: SP.m },
  devTxt: { fontSize: 11, color: C.textTertiary, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  panel: { backgroundColor: GLASS.surface, borderRadius: R.thumb, padding: SP.l, borderWidth: 1, borderColor: GLASS.border },
});
