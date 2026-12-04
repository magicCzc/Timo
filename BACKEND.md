# 苔米 Timo · App 端云接入说明（timo-app/BACKEND.md）

小程序版（timo-mp）是后端的主接入方，部署步骤见
[`../timo-mp/BACKEND.md`](../timo-mp/BACKEND.md)。本文只讲 App 端的差异与待办。

## 与小程序端的同与异

| 维度 | timo-mp（小程序） | timo-app（Expo/RN） |
|---|---|---|
| 传输 | `wx.cloud.callFunction` | `fetch` 走云开发 HTTP 访问服务 |
| 鉴权 | 平台上下文自动带 openid | **待补**：HTTP 签名头（见下） |
| 契约 | `utils/api.js` | `src/api.ts`（函数名/返回结构一一对应） |
| 照片上传 | `wx.cloud.uploadFile` → fileID | 待办（COS SDK/临时密钥） |
| 支付 | cloudPay（Android 已通） | 待办（StoreKit + EAS 原生构建） |
| 离线回退 | `offline` 回落本地 | `cloudReady()` 为 false 时全链路本地 |

## 接入三步

1. 云开发控制台开通各函数的 HTTP 访问服务，拿基址
   （形如 `https://<env>-<hash>.ap-shanghai.app.tcloudbase.com/v1/functions/`）。
2. 填 `src/config.ts` 的 `CLOUD.httpBase`（末尾带 `/`）；留空 = 纯本地单机。
3. **补鉴权**：HTTP 访问默认需要签名（`Authorization` / `x-cloudbase-*` 头）。
   当前 `src/api.ts` 为最简无签名形态，适合内测/自签环境；**上线前必须补**
   （云开发 HTTP SDK 或经服务端代理转发），否则任何拿到 URL 的人都能调用
   login/syncSave 等接口。补签之前把 `FEATURES.cloud` 置 false 最安全。

## App 端待办（按优先级）

1. **HTTP 签名鉴权**（上线前置，见上）。
2. **共创照片直传云存储**：`src/api.ts` 的 `uploadPhoto` 当前返回 null（App 端共创
   以本地 URI 记录）。接法：云函数发临时密钥 → COS SDK 直传 → 拿 fileID 调 coCreate。
   小程序端已通的链路可复用同一云函数。
3. **支付唤起**：`payCreate/payQuery` 云函数已就绪，App 端需 StoreKit
   （`expo-in-app-purchases` 或原生模块）+ EAS 原生构建，完成后把
   `FEATURES.payments` 置 true，S05 的购买按钮自动出现。
4. **账号删除入口**：一旦提供云账号（openid）就应提供应用内删除
   （App Store 5.1.1(v)）：删 `users` / `saves` / `friends` / `visits` / `notes` /
   `orders` / `co_fragments` 中该 openid 的文档 + 清本地 AsyncStorage。

## 本地验证（不联网）

```bash
npm run check   # typecheck + 71 项 selftest + design-guard
npm run web     # 浏览器预览；CLOUD.httpBase 为空时全功能本地可用
```
