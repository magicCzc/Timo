// 苔米 Timo · 本地通知
// 真机/模拟器：请求权限、按当天的排片安排「苔米有新的一帧」、每日提醒。
// Web / 非设备环境：自动降级为 no-op，不报错（Web 不支持推送）。
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { DB, todayView, commit } from './data';
import { PRODUCT } from './config';

// App 内如何展示通知
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** 注册推送并拿到 Expo Push Token；非设备环境返回 null */
export async function registerForNotifications(): Promise<string | null> {
  if (!Device.isDevice) return null;
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      if (req.status !== 'granted') return null;
    }
    const token = await Notifications.getExpoPushTokenAsync();
    return token.data;
  } catch {
    return null;
  }
}

/** 免打扰时段内不发任何东西 */
export function inQuietHours(at: number = Date.now()): boolean {
  const h = new Date(at).getHours();
  return h >= PRODUCT.quietFromHour || h < PRODUCT.quietToHour;
}

/** 按用户设置安排每日提醒（默认 20:00）。全部开关关闭则不打扰 */
export async function scheduleDailyReminder(hour = 20, minute = 0): Promise<void> {
  if (!Device.isDevice) return;
  const s = DB.runtime.settings;
  if (!s.place && !s.mood && !s.visit && !s.idle) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: '苔米在等你', body: '今天还没去看看它吗？' },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: Platform.OS === 'android' ? 'timo-default' : undefined,
      } as Notifications.NotificationTriggerInput,
    });
  } catch {
    /* 忽略调度失败 */
  }
}

/**
 * 依当天的排片，为「下一段还没出现的生活」安排一条定点通知。
 * 这是「观察型短片」产品形态的主要召回手段：苔米真的发生了新的事，才发一条。
 * 配额硬约束：同一段只通知一次，且落在免打扰时段就跳过。
 */
export async function scheduleNextClipHint(): Promise<void> {
  if (!Device.isDevice) return;
  const s = DB.runtime.settings;
  if (!s.mood && !s.place) return;
  const next = todayView().next;
  if (!next) return;

  const seen = DB.runtime.notifiedClipIds ?? [];
  if (seen.includes(next.id)) return;
  const inSixHours = next.time - Date.now() < 6 * 3600 * 1000;
  if (!inSixHours) return;
  if (inQuietHours(next.time)) return;

  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: '苔米有新的一帧', body: next.caption },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: next.time,
        channelId: Platform.OS === 'android' ? 'timo-default' : undefined,
      } as Notifications.NotificationTriggerInput,
    });
    DB.runtime.notifiedClipIds = [...seen, next.id].slice(-30);
    commit(); // 幂等账必须落盘：否则冷启动后可能对同一帧重复提醒
  } catch {
    /* 忽略调度失败 */
  }
}

/** 即时通知（如共创完成、串门结束）。免打扰时段自动压制 */
export async function notifyNow(title: string, body: string): Promise<void> {
  if (!Device.isDevice) return;
  if (inQuietHours()) return;
  const today = new Date().toDateString();
  if ((DB.runtime.pushSentOn ?? '') !== today) {
    DB.runtime.pushSentOn = today;
    DB.runtime.pushCountToday = 0; // 跨天必须归零：否则发满 3 条后永久静默
  }
  if ((DB.runtime.pushCountToday ?? 0) >= PRODUCT.maxDailyPushes) return;
  try {
    await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
    DB.runtime.pushCountToday = (DB.runtime.pushCountToday ?? 0) + 1;
    commit(); // 配额账落盘：否则重启后当天可超发
  } catch {
    /* 忽略 */
  }
}
