'use strict';
// payNotify 云函数：微信支付回调（HTTP 接入）。
// 部署要点：云开发控制台开通本函数的「HTTP 访问服务」，把商户平台
// 支付回调地址指向该 HTTP 地址（步骤见 cloudfunctions/README.md）。
// 安全策略：不解析签名/不解密报文，一律以主动查单结果为准（幂等且防伪造）。
// 生产环境建议叠加「回调来源 IP 白名单 + 签名校验」双保险（TODO）。
const cloud = require('wx-server-sdk');
cloud.init({ env: process.env.TCB_ENV || undefined });

exports.main = async (event) => {
  const db = cloud.database();
  // HTTP 触发时 openid 不在上下文里，只能从回调参数取订单号再反查
  const body = (event && (event.body || event.queryStringParameters)) || {};
  const outTradeNo = typeof body === 'string' ? (/outTradeNo["']?\s*[:=]\s*["']?([A-Za-z0-9_]+)/.exec(body) || [])[1] : body.outTradeNo;
  if (!outTradeNo) return { code: 'FAIL', message: '缺少订单号' };

  try {
    const res = await cloud.cloudPay.queryOrder({ outTradeNo });
    if (!res || res.tradeState !== 'SUCCESS') {
      return { code: 'FAIL', message: '订单未支付' };
    }
    const hit = await db.collection('orders').where({ outTradeNo }).limit(1).get();
    const order = (hit.data || [])[0];
    if (!order) return { code: 'FAIL', message: '订单不存在' };
    if (order.status === 'paid') return { code: 'SUCCESS', message: '成功' };

    const now = Date.now();
    await db.collection('orders').doc(order._id).update({
      data: { status: 'paid', transactionId: res.transactionId || null, paidAt: now },
    });
    await db.collection('users').doc(order.openid).update({
      data: { entitlements: { [order.seriesId]: { by: 'pay', at: now } } },
    }).catch(() => {});
    return { code: 'SUCCESS', message: '成功' };
  } catch (e) {
    return { code: 'FAIL', message: '处理失败' };
  }
};
