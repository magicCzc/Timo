// 苔米 Timo · 极简外部数据源订阅（零依赖）
//
// 背景：DB 是一个模块级可变对象。之前每个页面自己 `const [, force] = useState(0)`
// 然后在 mutation 后手工 `force(x => x + 1)`——漏一次就是「点了没反应」，
// 事实上已经漏过一次（潮玩解锁状态不同步）。
//
// 现在的做法：所有 mutation 统一走 data.ts 的 `commit()`，commit 内部调用 bump()，
// bump 通过 useSyncExternalStore 广播给所有在用 useDataVersion() 的组件。
// 组件不再需要记得刷新，也不可能出现「这一屏忘了刷」。
import { useSyncExternalStore } from 'react';

type Listener = () => void;

let version = 0;
const listeners = new Set<Listener>();

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function getVersion(): number {
  return version;
}

/** 数据变了。由 data.commit() 唯一调用点触发 */
export function bump(): void {
  version += 1;
  listeners.forEach(l => {
    try { l(); } catch { /* 单个订阅者出错不能拖垮其它屏 */ }
  });
}

/**
 * 订阅数据版本号。任何屏只要调了这个 hook，
 * 之后 DB 的任何一次 commit 都会让它重渲染。
 */
export function useDataVersion(): number {
  return useSyncExternalStore(subscribe, getVersion, getVersion);
}

/** 仅供测试：重置内部计数器 */
export function __resetForTest(): void {
  version = 0;
  listeners.clear();
}
