// 苔米 Timo · 云开发后端客户端（App 端）
//
// 与 timo-mp/utils/api.js 同构：同一批云函数、同一套 ok/offline 契约。
// 传输层差异：小程序走 wx.cloud.callFunction；App 走云开发的 HTTP 访问服务
// （云函数 → HTTP 访问服务 → 公网 HTTPS，openid 由云函数侧从 URL 中的
//  wxCloudApiToken/临时密钥换取 —— 接入步骤见 timo-mp/BACKEND.md 第 4 节）。
//
// 设计纪律（与小程序端一致）：
// 1) 永远有本地回退：未配置 / 超时 / 失败一律返回 { ok:false, offline:true }；
// 2) 不持 token、不传 openid（App 端的身份由云函数的 HTTP 访问鉴权解决）；
// 3) 所有调用必然 resolve，页面 .then 即可，不需要 try/catch。

import { CLOUD } from './config';

const TIMEOUT_MS = 8000;

let ready = false;
try {
  ready = !!CLOUD.httpBase;
} catch {
  ready = false;
}

/** 云后端是否可用（配置了 HTTP 访问基址才算可用） */
export function cloudReady(): boolean {
  return ready;
}

/**
 * 调用云函数（统一出口）。
 * @param name 云函数名（与小程序端一致）
 * @param data 业务参数
 */
export function call<T = any>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  if (!ready) return Promise.resolve({ ok: false, offline: true } as unknown as T);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, offline: true } as unknown as T), TIMEOUT_MS);
    fetch(CLOUD.httpBase + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
      .then((r) => r.json())
      .then((body) => {
        clearTimeout(timer);
        resolve(body && typeof body === 'object' ? (body as T) : ({ ok: false, code: 'BAD_SHAPE' } as unknown as T));
      })
      .catch(() => {
        clearTimeout(timer);
        resolve({ ok: false, offline: true } as unknown as T);
      });
  });
}

/* ---------------- 业务接口（与 timo-mp/utils/api.js 同构） ---------------- */

export const login = (nickname = '') =>
  call<{ ok: boolean; user?: { openid: string; nickname: string; friendCode: string; createdAt: number; activated: boolean }; isNew?: boolean }>('login', { nickname });

export const syncSave = (db: unknown, schemaVersion: number) =>
  call('syncSave', { db, schemaVersion });

export const syncLoad = () =>
  call<{ ok: boolean; db?: unknown }>('syncLoad', {});

export const coCreate = (input: { caption: string; place: string; clip?: string; characterId?: string; fileID?: string }) =>
  call<{ ok: boolean; fragment?: { id: string; caption: string; place: string; thumbUrl: string | null; time: number } }>('coCreate', input);

export const friendAdd = (code: string) =>
  call<{ ok: boolean; offline?: boolean; code?: string; friend?: { friendOpenid: string; name: string; owner: string; series: string } }>('friendAdd', { code });

export const socialMatch = (input: { characterId: string }) =>
  call<{ ok: boolean; offline?: boolean; code?: string; msg?: string; visit?: { id: string; visitorOpenid: string; visitorName: string; ownerName: string; at: number }; profile?: { name: string; owner: string; series: string } }>('socialMatch', input);

export const noteReply = (input: { noteId: string; text: string; clip: string; at: number; characterId?: string }) =>
  call<{ ok: boolean; replyText?: string }>('noteReply', input);

export const subscribeSend = (type: string, data: Record<string, unknown>) =>
  call('subscribeSend', { type, data });

export const payCreate = (seriesId: string, amount: number) =>
  call<{ ok: boolean; offline?: boolean; msg?: string; payment?: { timeStamp: string; nonceStr: string; package: string; signType: string; paySign: string }; outTradeNo?: string }>('payCreate', { seriesId, amount });

export const payQuery = (outTradeNo: string) =>
  call<{ ok: boolean; paid?: boolean; seriesId?: string }>('payQuery', { outTradeNo });

/** 账号删除（iOS 5.1.1(v)：提供账号删除入口）。云端清除该用户全部数据；离线返回 offline */
export const accountDelete = () =>
  call<{ ok: boolean; offline?: boolean; code?: string; msg?: string }>('accountDelete', {});

/**
 * App 端暂不直连云存储上传（需 COS SDK/临时密钥，见 BACKEND.md 待办），
 * 共创的照片以本地 URI 记录；接口形状与小程序端保持一致，后续补实现。
 */
export const uploadPhoto = (_uri: string): Promise<string | null> => Promise.resolve(null);
