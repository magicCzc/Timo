// 苔米 Timo · 本地持久化（local-first）
// 用 AsyncStorage 把内存 DB 落到设备，刷新/重开不丢；为后续接入云端后端预留同形接口。
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'timo_db_v1';
const SAVE_DEBOUNCE = 60; // ms

let timer: ReturnType<typeof setTimeout> | null = null;

/** 把整个 DB 写回设备（带防抖，避免高频 mutation 反复 IO） */
export function persist(getState: () => unknown) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      const raw = JSON.stringify(getState());
      AsyncStorage.setItem(STORAGE_KEY, raw).catch(() => {});
    } catch {
      /* 序列化失败时静默跳过，不影响 UI */
    }
  }, SAVE_DEBOUNCE);
}

/** 启动时读取已保存状态；返回 null 表示首次使用（走默认种子） */
export async function loadState<T>(): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** 清空（用于「退出账号 / 重置苔米」类需求） */
export async function clearState() {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
